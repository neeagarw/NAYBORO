-- Replies to answers (Dec 11): one level, like "Reply" under a comment. Same rules as answers: you see a
-- reply only where you can see the question and you haven't blocked each other; spam limit and link rules
-- apply; reports can hide it. The answer's author sees "X replied to your answer" in Activity (no email).
create table if not exists answer_replies (
  id uuid primary key default gen_random_uuid(),
  answer_id uuid not null references answers(id) on delete cascade,
  question_id uuid not null references questions(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 400),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index if not exists answer_replies_answer_idx on answer_replies (answer_id, created_at);
create index if not exists answer_replies_author_idx on answer_replies (author_id, created_at desc);
create index if not exists answer_replies_question_idx on answer_replies (question_id);
alter table answer_replies enable row level security;
-- can_see_question() takes a whole row and isn't granted to members; this asks it by id, for the policy below.
create or replace function can_see_question_id(p_question uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from questions q where q.id = p_question and not q.hidden and q.created_at <= now() and can_see_question(q));
$$;
revoke execute on function can_see_question_id(uuid) from public, anon;
grant execute on function can_see_question_id(uuid) to authenticated;
drop policy if exists "replies read" on answer_replies;
create policy "replies read" on answer_replies for select to authenticated
  using (not hidden and created_at <= now() and not is_blocked(auth.uid(), author_id) and can_see_question_id(question_id));
drop policy if exists "replies write own" on answer_replies;
create policy "replies write own" on answer_replies for insert to authenticated with check (author_id = auth.uid());
drop policy if exists "replies delete own" on answer_replies;
create policy "replies delete own" on answer_replies for delete to authenticated using (author_id = auth.uid());

-- A reply belongs to the answer's question, to an answer you can see, by someone who hasn't blocked you.
create or replace function reply_check() returns trigger language plpgsql security definer set search_path = public as $$
declare a answers;
begin
  select * into a from answers where id = new.answer_id;
  if a.id is null or a.hidden or a.created_at > now() then raise exception 'That answer is gone.'; end if;
  if is_blocked(new.author_id, a.author_id) then raise exception 'You can''t reply to this answer.'; end if;
  if not exists (select 1 from questions q where q.id = a.question_id and not q.hidden and can_see_question(q)) then
    raise exception 'You can''t reply to this answer.';
  end if;
  new.question_id := a.question_id;
  new.hidden := false;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists reply_check on answer_replies;
create trigger reply_check before insert on answer_replies for each row execute function reply_check();
drop trigger if exists guard_write on answer_replies;
create trigger guard_write before insert on answer_replies for each row execute function guard_write();
drop trigger if exists check_links on answer_replies;
create trigger check_links before insert on answer_replies for each row execute function check_links();
insert into rate_limits (table_name, actor_column, max_count, per_window, message)
values ('answer_replies', 'author_id', 60, interval '1 day', 'You have posted a lot of replies today. Try again tomorrow.')
on conflict (table_name) do nothing;

-- Tell the answer's author (Activity only: marked sent so no email goes out).
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind = any (array['hello', 'accepted', 'answer', 'helpful', 'mention', 'reply']));
create or replace function notify_reply() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select author_id into owner from answers where id = new.answer_id;
  if owner is not null and owner <> new.author_id then
    insert into notifications (recipient_id, kind, actor_id, ref_id, sent_at) values (owner, 'reply', new.author_id, new.question_id, now());
  end if;
  return new;
end $$;
drop trigger if exists notify_reply on answer_replies;
create trigger notify_reply after insert on answer_replies for each row execute function notify_reply();

-- Replies to a set of answers (the ones on screen), oldest first, with the names to show.
create or replace function replies_for(aids uuid[])
returns table (id uuid, answer_id uuid, author_id uuid, display_name text, photo_path text, body text, is_mine boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.answer_id, r.author_id, p.first_name || coalesce(' ' || upper(left(p.last_name, 1)) || '.', ''), p.photo_path,
         r.body, r.author_id = auth.uid(), r.created_at
  from answer_replies r join profiles p on p.id = r.author_id
  where auth.uid() is not null and r.answer_id = any(aids[1:60]) and not r.hidden and r.created_at <= now()
    and p.suspended_at is null and not is_blocked(auth.uid(), r.author_id)
    and exists (select 1 from questions q where q.id = r.question_id and can_see_question(q))
  order by r.created_at
  limit 600;
$$;
revoke execute on function replies_for(uuid[]) from public, anon;
grant execute on function replies_for(uuid[]) to authenticated;

create or replace function public.check_links()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare txt text; who uuid; doms text[]; bad text;
begin
  if current_setting('nayboro.seeding', true) = 'on' then return new; end if;
  -- Nested IFs, not one AND chain: new.details / new.sender_id don't exist on every table.
  if tg_table_name = 'questions' then txt := new.body || ' ' || coalesce(new.details, ''); who := new.author_id;
  elsif tg_table_name = 'answers' then txt := new.body; who := new.author_id;
  elsif tg_table_name = 'answer_replies' then txt := new.body; who := new.author_id;
  else txt := new.body; who := new.sender_id;
  end if;
  doms := link_domains(txt);
  if cardinality(doms) = 0 then return new; end if;
  if (select created_at from profiles where id = who) > now() - make_interval(days => setting_int('link_min_account_days')) then
    raise exception 'New accounts can''t post links yet. Try again in a few days.';
  end if;
  select d into bad from unnest(doms) d
  where exists (select 1 from blocked_domains b where d = b.domain or d like '%.' || b.domain) limit 1;
  if bad is not null then raise exception 'Links to % aren''t allowed on Nayboro.', bad; end if;
  return new;
end $function$;

create or replace function public.activity_for_me(p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 30)
 RETURNS TABLE(kind text, actor_id uuid, actor_name text, actor_photo text, detail text, place text, n bigint, starts_at timestamp with time zone, link text, at timestamp with time zone, unread boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (
    select p.id, p.activity_seen_at, p.area_id, a.metro from profiles p left join areas a on a.id = p.area_id
    where p.id = auth.uid()
  ),
  my_region as (
    select pl.region, pl.country from profile_roots r join places pl on pl.id = r.place_id
    where r.profile_id = auth.uid() and r.position = 1
  ),
  alerts as (
    -- One row per person + action + item (two answers from Kavya to one question = one row, the latest).
    select distinct on (x.kind, x.actor_id, x.ref_id) x.kind, x.actor_id, x.ref_id, x.created_at from notifications x, me
    where x.recipient_id = me.id and x.kind in ('answer', 'hello', 'accepted', 'mention', 'reply') and x.created_at > now() - interval '60 days'
    order by x.kind, x.actor_id, x.ref_id, x.created_at desc
  ),
  helpful as (
    select x.ref_id, max(x.created_at) as at from notifications x, me
    where x.recipient_id = me.id and x.kind = 'helpful' and x.created_at > now() - interval '60 days'
    group by x.ref_id
  ),
  rows as (
    select al.kind, al.actor_id,
           ap.first_name || coalesce(' ' || upper(left(ap.last_name, 1)) || '.', '') as actor_name, ap.photo_path as actor_photo,
           case al.kind when 'answer' then (select q.body from questions q where q.id = al.ref_id)
                        when 'mention' then (select q.body from questions q where q.id = al.ref_id)
                        when 'reply' then (select q.body from questions q where q.id = al.ref_id)
                        when 'hello'  then (select h.message from hellos h where h.id = al.ref_id) end as detail,
           null::text as place, null::bigint as n, null::timestamptz as starts_at,
           case al.kind when 'answer' then '/explore/q/' || al.ref_id::text
                        when 'mention' then '/explore/q/' || al.ref_id::text
                        when 'reply' then '/explore/q/' || al.ref_id::text
                        when 'hello'  then '/chats'
                        else coalesce('/chats/' || (select c.id::text from conversations c where c.hello_id = al.ref_id), '/chats') end as link,
           al.created_at as at
    from alerts al join profiles ap on ap.id = al.actor_id
    where ap.suspended_at is null and not is_blocked(auth.uid(), al.actor_id)
      -- a hello that was already answered is no longer news
      and (al.kind <> 'hello' or exists (select 1 from hellos h where h.id = al.ref_id and h.status = 'pending'))
    union all
    select 'helpful', null, null, null,
           (select q.body from answers an join questions q on q.id = an.question_id where an.id = h.ref_id),
           null, (select count(*) from answer_helpful ah where ah.answer_id = h.ref_id), null,
           coalesce('/explore/q/' || (select an.question_id::text from answers an where an.id = h.ref_id), '/explore'), h.at
    from helpful h where exists (select 1 from answer_helpful ah where ah.answer_id = h.ref_id)
    union all
    -- New people from your home region in your metro this week: exactly the people the "Same hometown" filter on
    -- People lists (shown there, not hidden, not already chatting, no hi pending), so the two always agree.
    select 'new_people', null, null, null, r.region, null, safe_count(count(distinct p.id)), null, '/people?chip=region', max(p.onboarded_at)
    from me, my_region r
    join places pl on pl.region = r.region and pl.country = r.country
    join profile_roots pr on pr.place_id = pl.id
    join profiles p on p.id = pr.profile_id
    join areas a on a.id = p.area_id
    where a.metro = me.metro and p.id <> me.id and p.root_level in ('city', 'state')
      and p.onboarded_at > now() - interval '7 days' and p.suspended_at is null
      and p.show_on_people
      and not is_blocked(auth.uid(), p.id)
      and not exists (select 1 from hidden_suggestions h where h.profile_id = auth.uid() and h.hidden_id = p.id)
      and not exists (select 1 from conversation_members x join conversation_members y on y.conversation_id = x.conversation_id
                      where x.profile_id = auth.uid() and y.profile_id = p.id)
      and not exists (select 1 from hellos h where h.from_id = auth.uid() and h.to_id = p.id and h.status = 'pending')
    group by r.region
    having safe_count(count(distinct p.id)) is not null
    union all
    -- Events you're interested in, from three days before they start.
    select 'event', null, null, null, e.title, coalesce(ea.name, e.place_name), null, e.starts_at, '/explore?tab=events',
           greatest(ei.created_at, e.starts_at - interval '3 days')
    from me join event_interest ei on ei.profile_id = me.id join events e on e.id = ei.event_id
    left join areas ea on ea.id = e.area_id
    where e.starts_at > now() and e.starts_at < now() + interval '3 days'
  )
  select r.kind, r.actor_id, r.actor_name, r.actor_photo, r.detail, r.place, r.n, r.starts_at, r.link, r.at, r.at > me.activity_seen_at
  from rows r, me
  where p_before is null or r.at < p_before
  order by r.at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
$function$;

create or replace function public.has_new_activity()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (
    select p.id, p.activity_seen_at as seen, a.metro from profiles p left join areas a on a.id = p.area_id where p.id = auth.uid()
  )
  select exists (
      select 1 from notifications x, me
      where x.recipient_id = me.id and x.created_at > me.seen and x.kind in ('answer', 'hello', 'accepted', 'helpful', 'mention', 'reply')
        and (x.kind <> 'hello' or exists (select 1 from hellos h where h.id = x.ref_id and h.status = 'pending'))
        and (x.actor_id is null or not is_blocked(me.id, x.actor_id)))
    or exists (
      select 1 from me join event_interest ei on ei.profile_id = me.id join events e on e.id = ei.event_id
      where e.starts_at > now() and e.starts_at < now() + interval '3 days'
        and greatest(ei.created_at, e.starts_at - interval '3 days') > me.seen)
    or exists (
      select 1 from me, profile_roots r join places mine on mine.id = r.place_id,
        profiles p join areas a on a.id = p.area_id
        join profile_roots pr on pr.profile_id = p.id and pr.position = 1 join places pl on pl.id = pr.place_id
      where r.profile_id = me.id and r.position = 1
        and p.onboarded_at > greatest(me.seen, now() - interval '7 days') and p.id <> me.id
        and a.metro = me.metro and pl.region = mine.region and pl.country = mine.country
        and p.root_level in ('city', 'state') and p.suspended_at is null and not is_blocked(me.id, p.id));
$function$;

create or replace function public.admin_reports()
 RETURNS TABLE(target_type report_target, target_id uuid, report_count bigint, reasons text[], first_reported timestamp with time zone, owner_id uuid, owner_name text, owner_suspended boolean, content text, hidden boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform assert_admin();
  return query
  select r.target_type, r.target_id, count(*), array_agg(distinct r.reason), min(r.created_at),
         o.id, o.first_name || coalesce(' ' || o.last_name, ''), o.suspended_at is not null,
         case r.target_type
           when 'profile'  then coalesce(o.intro, '(no intro)')
           when 'question' then (select q.body from questions q where q.id = r.target_id)
           when 'answer'   then (select a.body from answers a where a.id = r.target_id)
           when 'reply'    then (select x.body from answer_replies x where x.id = r.target_id)
           when 'message'  then (select m.body from messages m where m.id = r.target_id) end,
         case r.target_type
           when 'question' then (select q.hidden from questions q where q.id = r.target_id)
           when 'answer'   then (select a.hidden from answers a where a.id = r.target_id)
           when 'reply'    then (select x.hidden from answer_replies x where x.id = r.target_id) end
  from reports r
  left join lateral (
    select p.* from profiles p where p.id = case r.target_type
      when 'profile'  then r.target_id
      when 'question' then (select q.author_id from questions q where q.id = r.target_id)
      when 'answer'   then (select a.author_id from answers a where a.id = r.target_id)
      when 'reply'    then (select x.author_id from answer_replies x where x.id = r.target_id)
      when 'message'  then (select m.sender_id from messages m where m.id = r.target_id) end
  ) o on true
  where r.status = 'open'
  group by r.target_type, r.target_id, o.id, o.first_name, o.last_name, o.suspended_at, o.intro
  order by count(*) desc, min(r.created_at);
end;
$function$;

create or replace function public.admin_resolve(p_type report_target, p_target uuid, p_action text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare owner uuid;
begin
  perform assert_admin();
  if p_action = 'hide' then
    if p_type = 'question' then update questions set hidden = true where id = p_target;
    elsif p_type = 'answer' then update answers set hidden = true where id = p_target;
    elsif p_type = 'reply' then update answer_replies set hidden = true where id = p_target;
    else raise exception 'only questions, answers and replies can be hidden'; end if;
  elsif p_action = 'suspend' then
    owner := case p_type
      when 'profile'  then p_target
      when 'question' then (select author_id from questions where id = p_target)
      when 'answer'   then (select author_id from answers where id = p_target)
      when 'reply'    then (select author_id from answer_replies where id = p_target)
      when 'message'  then (select sender_id from messages where id = p_target) end;
    if owner in (select profile_id from admins) then raise exception 'cannot suspend an admin'; end if;
    update profiles set suspended_at = now() where id = owner;
  elsif p_action <> 'dismiss' then raise exception 'unknown action';
  end if;
  update reports set status = case when p_action = 'dismiss' then 'dismissed'::report_status else 'actioned'::report_status end
  where target_type = p_type and target_id = p_target and status = 'open';
end;
$function$;
