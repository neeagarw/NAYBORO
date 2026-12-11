-- @mentions in answers (Dec 10). You can mention only people already in that question: the asker (unless
-- anonymous) and anyone who answered. Never yourself, never anyone blocked either way, never a paused account.
-- The answer keeps the plain text ("@Priya S."); this table records who was mentioned, and they see
-- "X mentioned you" in Activity. Writes go only through add_mentions().
create table if not exists mentions (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references questions(id) on delete cascade,
  answer_id uuid references answers(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade,
  mentioned_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (answer_id, mentioned_id)
);
create index if not exists mentions_mentioned_idx on mentions (mentioned_id, created_at desc);
create index if not exists mentions_question_idx on mentions (question_id);
create index if not exists mentions_author_idx on mentions (author_id);
alter table mentions enable row level security;
drop policy if exists "mentions: the two people involved" on mentions;
create policy "mentions: the two people involved" on mentions for select to authenticated
  using (author_id = auth.uid() or mentioned_id = auth.uid());
-- no insert/update/delete policies: add_mentions() is the only way in

alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind = any (array['hello', 'accepted', 'answer', 'helpful', 'mention']));

-- Who you can @mention in a question: its asker (named) and its answerers, minus you, blocks and paused accounts.
create or replace function mention_candidates(p_question uuid)
returns table (id uuid, display_name text, photo_path text)
language sql stable security definer set search_path = public as $$
  with people as (
    select q.author_id as pid from questions q
    where q.id = p_question and not q.is_anonymous and not q.hidden and q.created_at <= now()
    union
    select a.author_id from answers a
    where a.question_id = p_question and not a.hidden and a.created_at <= now()
  ),
  allowed as (select 1 from questions q where q.id = p_question and can_see_question(q))
  select p.id, p.first_name || coalesce(' ' || upper(left(p.last_name, 1)) || '.', ''), p.photo_path
  from people x join profiles p on p.id = x.pid
  where auth.uid() is not null and p.id <> auth.uid() and p.suspended_at is null
    and not is_blocked(auth.uid(), p.id)
    and exists (select 1 from allowed)
  order by 2
  limit 50;
$$;
revoke execute on function mention_candidates(uuid) from public, anon;
grant execute on function mention_candidates(uuid) to authenticated;

-- Save the mentions in your answer (up to 5) and tell each person once in Activity. Anyone not allowed is skipped.
create or replace function add_mentions(p_answer uuid, p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare
  qid uuid;
  n int := 0;
  pid uuid;
begin
  select a.question_id into qid from answers a where a.id = p_answer and a.author_id = auth.uid() and not a.hidden;
  if qid is null then raise exception 'You can only mention people in your own answer.'; end if;
  for pid in select distinct unnest(p_ids[1:5]) loop
    if exists (select 1 from mention_candidates(qid) c where c.id = pid)
       and not exists (select 1 from mentions m where m.answer_id = p_answer and m.mentioned_id = pid) then
      insert into mentions (question_id, answer_id, author_id, mentioned_id) values (qid, p_answer, auth.uid(), pid);
      -- Activity only: marked sent so the email job never picks it up
      insert into notifications (recipient_id, kind, actor_id, ref_id, sent_at) values (pid, 'mention', auth.uid(), qid, now());
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function add_mentions(uuid, uuid[]) from public, anon;
grant execute on function add_mentions(uuid, uuid[]) to authenticated;

-- Activity: "X mentioned you" (links to the question).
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
    where x.recipient_id = me.id and x.kind in ('answer', 'hello', 'accepted', 'mention') and x.created_at > now() - interval '60 days'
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
                        when 'hello'  then (select h.message from hellos h where h.id = al.ref_id) end as detail,
           null::text as place, null::bigint as n, null::timestamptz as starts_at,
           case al.kind when 'answer' then '/explore/q/' || al.ref_id::text
                        when 'mention' then '/explore/q/' || al.ref_id::text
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

-- The bell's dot counts mentions too.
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
      where x.recipient_id = me.id and x.created_at > me.seen and x.kind in ('answer', 'hello', 'accepted', 'helpful', 'mention')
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
