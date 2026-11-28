-- Before-launch fix list (Ankur + Muse, Nov 28).
--   * Avatars: the feed, a question page and Search get the author's photo, so one person looks the same everywhere.
--   * Search rows show the author and date like the feed.
--   * Activity: one row per person + action + item; the same alert is never queued twice within a week.
--   * Your own content: edit and delete your questions, answers and chat messages ("edited" is shown).
--   * Settings › My area: a plain "Change area" (set_my_area).
--   * Chats list preview: the real last message (ties broken by id, same order as the thread).

-- "edited" labels on questions, answers and messages.
alter table questions add column if not exists edited_at timestamptz;
alter table answers   add column if not exists edited_at timestamptz;
alter table messages  add column if not exists edited_at timestamptz;

-- ───────── one alert per person + action + item ─────────
create or replace function queue_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare r uuid; k text; a uuid; ref uuid;
begin
  if tg_table_name = 'hellos' then
    if tg_op = 'INSERT' then r := new.to_id; k := 'hello'; a := new.from_id; ref := new.id;
    elsif new.status = 'accepted' and old.status <> 'accepted' then r := new.from_id; k := 'accepted'; a := new.to_id; ref := new.id;
    elsif new.status = 'pending' and old.status <> 'pending' then r := new.to_id; k := 'hello'; a := new.from_id; ref := new.id;
    end if;
  elsif tg_table_name = 'answers' then
    select q.author_id, 'answer', new.author_id, q.id into r, k, a, ref from questions q
    where q.id = new.question_id and q.author_id <> new.author_id;
  end if;
  if r is not null and not exists (
      select 1 from notifications n where n.recipient_id = r and n.kind = k and n.actor_id = a and n.ref_id = ref
        and n.created_at > now() - interval '7 days') then
    insert into notifications (recipient_id, kind, actor_id, ref_id) values (r, k, a, ref);
  end if;
  return new;
end;
$$;

create or replace function activity_for_me(p_before timestamptz default null, p_limit int default 30)
returns table (kind text, actor_id uuid, actor_name text, actor_photo text, detail text, place text,
               n bigint, starts_at timestamptz, link text, at timestamptz, unread boolean)
language sql stable security definer set search_path = public as $$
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
    where x.recipient_id = me.id and x.kind in ('answer', 'hello', 'accepted') and x.created_at > now() - interval '60 days'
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
                        when 'hello'  then (select h.message from hellos h where h.id = al.ref_id) end as detail,
           null::text as place, null::bigint as n, null::timestamptz as starts_at,
           case al.kind when 'answer' then '/explore/q/' || al.ref_id::text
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
    -- New people from your home region in your metro this week. Counted only if they show at least their state.
    select 'new_people', null, null, null, r.region, null, safe_count(count(*)), null, '/people?chip=region', max(p.onboarded_at)
    from me, my_region r
    join places pl on pl.region = r.region and pl.country = r.country
    join profile_roots pr on pr.place_id = pl.id and pr.position = 1
    join profiles p on p.id = pr.profile_id
    join areas a on a.id = p.area_id
    where a.metro = me.metro and p.id <> me.id and p.root_level in ('city', 'state')
      and p.onboarded_at > now() - interval '7 days' and p.suspended_at is null and not is_blocked(auth.uid(), p.id)
    group by r.region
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
$$;

-- ───────── one avatar everywhere: author photos for the feed, question page and Search ─────────
drop function if exists questions_for_me(text, boolean, timestamptz, int, text);
create function questions_for_me(p_topic text default null, p_unanswered boolean default false,
                                            p_before timestamptz default null, p_limit int default 20, p_q text default null)
returns table (id uuid, body text, details text, topic text, is_anonymous boolean, author_id uuid, author_name text,
               area_label text, is_mine boolean, answer_count bigint, created_at timestamptz, author_photo text,
               edited_at timestamptz)
language sql stable security definer set search_path = public as $$
  with s as (select search_tsquery(p_q) as tq),
  hits as (
    select q2.id from questions q2, s
    where s.tq is not null and to_tsvector('english', q2.body || ' ' || coalesce(q2.details, '')) @@ s.tq
    union
    select x.question_id from answers x join profiles xa on xa.id = x.author_id, s
    where s.tq is not null and to_tsvector('english', x.body) @@ s.tq
      and not x.hidden and xa.suspended_at is null and not is_blocked(auth.uid(), x.author_id)
  ), me as (
    select a.id, a.name, a.metro, a.lat, a.lng, m.near_km
    from profiles p join areas a on a.id = p.area_id join metros m on m.code = a.metro where p.id = auth.uid()
  ), metro_areas as (
    select a.id from areas a join me on a.metro = me.metro
  ), near_areas as (
    select a.id from areas a join me on a.metro = me.metro
    where 6371 * 2 * asin(sqrt(power(sin(radians(a.lat - me.lat) / 2), 2)
          + cos(radians(me.lat)) * cos(radians(a.lat)) * power(sin(radians(a.lng - me.lng) / 2), 2))) <= me.near_km
  )
  select q.id, q.body, q.details, q.topic, q.is_anonymous,
         case when q.is_anonymous then null else q.author_id end,
         case when q.is_anonymous then 'Anonymous' else au.first_name || coalesce(' ' || upper(left(au.last_name, 1)) || '.', '') end,
         qa.name || case when q.is_anonymous then ' area' else '' end,
         q.author_id = auth.uid(),
         (select count(*) from answers x join profiles xa on xa.id = x.author_id
          where x.question_id = q.id and not x.hidden and xa.suspended_at is null),
         q.created_at,
         case when q.is_anonymous then null else au.photo_path end,
         q.edited_at
  from questions q
  join profiles au on au.id = q.author_id
  left join areas qa on qa.id = q.area_id
  where not q.hidden and au.suspended_at is null
    and (p_before is null or q.created_at < p_before)
    and (q.author_id = auth.uid()
      or (q.scope = 'near'  and q.area_id in (select id from near_areas))
      or (q.scope = 'metro' and q.area_id in (select id from metro_areas))
      or (q.scope = 'other' and lower(q.target_city) = lower((select name from me))))
    and (p_topic is null or q.topic = p_topic)
    and (not p_unanswered or not exists (select 1 from answers x where x.question_id = q.id and not x.hidden))
    and not is_blocked(auth.uid(), q.author_id)
    and not exists (select 1 from hidden_questions h where h.profile_id = auth.uid() and h.question_id = q.id)
    and ((select tq from s) is null or q.id in (select id from hits))
  order by q.created_at desc
  limit least(greatest(p_limit, 1), 50);
$$;
revoke execute on function questions_for_me(text, boolean, timestamptz, int, text) from public, anon;
grant execute on function questions_for_me(text, boolean, timestamptz, int, text) to authenticated;

drop function if exists question_detail(uuid);
create function question_detail(p_id uuid)
returns table (id uuid, body text, details text, topic text, is_anonymous boolean, author_id uuid, author_name text,
               area_label text, is_mine boolean, answer_count bigint, created_at timestamptz, author_photo text,
               edited_at timestamptz)
language sql stable security definer set search_path = public as $$
  select q.id, q.body, q.details, q.topic, q.is_anonymous,
         case when q.is_anonymous then null else q.author_id end,
         case when q.is_anonymous then 'Anonymous' else au.first_name || coalesce(' ' || upper(left(au.last_name, 1)) || '.', '') end,
         null::text, q.author_id = auth.uid(),
         (select count(*) from answers x join profiles xa on xa.id = x.author_id where x.question_id = q.id and not x.hidden and xa.suspended_at is null),
         q.created_at,
         case when q.is_anonymous then null else au.photo_path end,
         q.edited_at
  from questions q join profiles au on au.id = q.author_id
  where q.id = p_id and can_see_question(q);
$$;
revoke execute on function question_detail(uuid) from public, anon;
grant execute on function question_detail(uuid) to authenticated;

-- Load pg_trgm in this session first: until its library is loaded, Supabase refuses the function's
-- "set pg_trgm.word_similarity_threshold" ("permission denied to set parameter").
set local search_path = public, extensions;
select word_similarity('a', 'a');
reset search_path;

drop function if exists search_questions(text, int, int);
create function search_questions(p_q text, p_offset int default 0, p_limit int default 20)
returns table (id uuid, body text, topic text, answer_count bigint, created_at timestamptz, total bigint,
               author_name text, is_anonymous boolean, author_photo text)
language plpgsql stable security definer set search_path = public, extensions
set pg_trgm.word_similarity_threshold = 0.45 as $$
declare
  tq tsquery := search_tsquery(p_q);
  words text := lower(btrim(coalesce(p_q, '')));
  my_area bigint := (select area_id from profiles where profiles.id = auth.uid());
begin
  if length(words) < 2 then return; end if;
  return query
  with hits as (
    select q.id, 1.0::real as score from questions q
    where tq is not null and to_tsvector('english', q.body || ' ' || coalesce(q.details, '')) @@ tq
    union all
    select x.question_id, 0.8::real from answers x join profiles xa on xa.id = x.author_id
    where tq is not null and to_tsvector('english', x.body) @@ tq
      and not x.hidden and xa.suspended_at is null and not is_blocked(auth.uid(), x.author_id)
    union all
    select q.id, word_similarity(words, lower(q.body)) from questions q where words <% lower(q.body)
  ), best as (
    select h.id, max(h.score) as score from hits h group by h.id
  ), seen as (
    select q.*, b.score from best b join questions q on q.id = b.id where can_see_question(q)
  )
  select s.id, s.body, s.topic,
         (select count(*) from answers x join profiles xa on xa.id = x.author_id
          where x.question_id = s.id and not x.hidden and xa.suspended_at is null),
         s.created_at, count(*) over (),
         case when s.is_anonymous then 'Anonymous' else au.first_name || coalesce(' ' || upper(left(au.last_name, 1)) || '.', '') end,
         s.is_anonymous,
         case when s.is_anonymous then null else au.photo_path end
  from seen s join profiles au on au.id = s.author_id
  order by (s.area_id = my_area) desc nulls last, s.score desc, s.created_at desc
  offset greatest(coalesce(p_offset, 0), 0) limit least(greatest(coalesce(p_limit, 20), 1), 50);
end $$;
revoke execute on function search_questions(text, int, int) from public, anon;
grant execute on function search_questions(text, int, int) to authenticated;

-- ───────── edit and delete your own questions, answers and messages ─────────

create or replace function edit_question(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(p_body, ''))) not between 10 and 300 then raise exception 'A question needs 10 to 300 characters.'; end if;
  update questions set body = btrim(p_body), edited_at = now() where id = p_id and author_id = auth.uid();
  if not found then raise exception 'not found'; end if;
end $$;

create or replace function edit_answer(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(p_body, ''))) not between 3 and 600 then raise exception 'An answer needs 3 to 600 characters.'; end if;
  update answers set body = btrim(p_body), edited_at = now() where id = p_id and author_id = auth.uid();
  if not found then raise exception 'not found'; end if;
end $$;

create or replace function edit_message(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 2000 then raise exception 'Write a message first.'; end if;
  update messages set body = btrim(p_body), edited_at = now() where id = p_id and sender_id = auth.uid();
  if not found then raise exception 'not found'; end if;
end $$;

create or replace function delete_message(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from messages where id = p_id and sender_id = auth.uid();
$$;

-- ───────── Settings › My area ─────────
create or replace function set_my_area(p_area bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from areas where id = p_area) then raise exception 'pick your city'; end if;
  update profiles set area_id = p_area where id = auth.uid();
end $$;

-- ───────── Chats list: the real last message (same order as the thread) ─────────
create or replace function my_chats(p_limit integer default 50, p_offset integer default 0)
returns table (conversation_id uuid, other_id uuid, display_name text, photo_path text, last_body text, last_from_me boolean,
               last_at timestamptz, unread boolean, muted boolean)
language sql stable security definer set search_path = public as $$
  select m.conversation_id, o.profile_id,
         op.first_name || coalesce(' ' || upper(left(op.last_name, 1)) || '.', ''), op.photo_path,
         lm.body, lm.sender_id = auth.uid(), coalesce(lm.created_at, c.created_at),
         coalesce(lm.sender_id <> auth.uid() and lm.created_at > m.last_read_at, false), m.muted
  from conversation_members m
  join conversations c on c.id = m.conversation_id
  join conversation_members o on o.conversation_id = m.conversation_id and o.profile_id <> m.profile_id
  join profiles op on op.id = o.profile_id and op.suspended_at is null
  left join lateral (select x.body, x.sender_id, x.created_at from messages x
                     where x.conversation_id = m.conversation_id order by x.created_at desc, x.id desc limit 1) lm on true
  where m.profile_id = auth.uid() and not is_blocked(auth.uid(), o.profile_id)
  order by coalesce(lm.created_at, c.created_at) desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$$;

revoke execute on function edit_question(uuid, text), edit_answer(uuid, text), edit_message(uuid, text), delete_message(uuid),
  set_my_area(bigint) from public, anon;
grant execute on function edit_question(uuid, text), edit_answer(uuid, text), edit_message(uuid, text), delete_message(uuid),
  set_my_area(bigint) to authenticated;

-- Answers show their time and "edited".
drop function if exists answers_for(uuid[]);
create function public.answers_for(qids uuid[])
 RETURNS TABLE(id uuid, question_id uuid, author_id uuid, display_name text, photo_path text, area_name text, roots_tag text, body text, helpful_count bigint, i_found_helpful boolean, is_mine boolean, created_at timestamp with time zone, edited_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with a as (
    select x.* from answers x join profiles p on p.id = x.author_id
    where x.question_id = any(qids[1:50]) and not x.hidden and p.suspended_at is null
      and not is_blocked(auth.uid(), x.author_id)
  ), h as (
    select answer_id, count(*) as n, bool_or(profile_id = auth.uid()) as mine from answer_helpful
    where answer_id in (select id from a) group by answer_id
  )
  select a.id, a.question_id, a.author_id,
         p.first_name || coalesce(' ' || upper(left(p.last_name, 1)) || '.', ''), p.photo_path, ar.name,
         case when a.author_id = auth.uid() then null
              else 'From ' || split_part(shared_roots(auth.uid(), a.author_id), ':', 2) end,
         a.body, coalesce(h.n, 0), coalesce(h.mine, false), a.author_id = auth.uid(), a.created_at, a.edited_at
  from a join profiles p on p.id = a.author_id left join areas ar on ar.id = p.area_id left join h on h.answer_id = a.id
  order by coalesce(h.n, 0) desc, a.created_at;
$function$;
grant execute on function answers_for(uuid[]) to authenticated;

-- Topic words: outdoor questions were landing in Food ("Good parks for a picnic lunch?"). The Ask screen now picks the
-- topic with the most matching words; these give Sports and Life here the words people actually use.
update topics set keywords = (select array_agg(distinct w) from unnest(keywords || array['picnic','lake','walk','walking','soccer','basketball','volleyball','golf','sports','outdoor','outdoors','kids activities']) w) where name = 'Sports';
update topics set keywords = (select array_agg(distinct w) from unnest(keywords || array['community','festival','diwali','holi','volunteer','doctor','dentist','driving','license','weather']) w) where name = 'Life here';
