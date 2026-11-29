-- Phase 0 seed content (PRD Nov 29): Nayboro Team accounts, 10 topic chips, 500 seeded questions that go live over
-- time (drip, real times, never backdated), and 45 seeded events with Nayboro's own icons.

-- ───────── Topics: the sheet's 31 topics and the old chips merge into 10 ─────────
insert into topics (name, sort, tone, keywords, active) values
  ('Moving & city', 1, 'blue', '{}', true), ('Housing & home', 2, 'yellow', '{}', true),
  ('Kids & schools', 3, 'purple', '{}', true), ('Food & shopping', 4, 'orange', '{}', true),
  ('Health', 5, 'pink', '{}', true), ('Money & work', 6, 'green', '{}', true),
  ('India & family', 7, 'orange', '{}', true), ('Festivals & temples', 8, 'yellow', '{}', true),
  ('Things to do', 9, 'blue', '{}', true), ('General', 99, 'grey', '{}', true)
on conflict (name) do update set sort = excluded.sort, tone = excluded.tone, active = true;
update questions set topic = case topic
  when 'Groceries' then 'Food & shopping' when 'Food' then 'Food & shopping' when 'Schools' then 'Kids & schools'
  when 'Sports' then 'Things to do' when 'Immigration' then 'Money & work' when 'Housing' then 'Housing & home'
  when 'Travel' then 'India & family' when 'Life here' then 'Moving & city' else topic end
where topic in ('Groceries', 'Food', 'Schools', 'Sports', 'Immigration', 'Housing', 'Travel', 'Life here');
alter table questions alter column topic drop default;
delete from topics t where t.name not in ('Moving & city', 'Housing & home', 'Kids & schools', 'Food & shopping', 'Health',
  'Money & work', 'India & family', 'Festivals & temples', 'Things to do', 'General')
  and not exists (select 1 from questions q where q.topic = t.name);
alter table questions alter column topic set default 'General';

-- ───────── Nayboro Team accounts ─────────
alter table profiles add column if not exists is_team boolean not null default false;
comment on column profiles.is_team is 'Real Nayboro team member: a small "Nayboro Team" badge on their profile only (never on posts).';

create or replace function admin_set_team(p_email text, p_on boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  perform assert_admin();
  select u.id into pid from auth.users u join profiles p on p.id = u.id where lower(u.email) = lower(btrim(p_email)) and p.onboarded_at is not null;
  if pid is null then raise exception 'No finished account with that email.'; end if;
  update profiles set is_team = p_on where id = pid;
  return pid;
end $$;
create or replace function admin_team()
returns table (id uuid, display_name text, email text, questions bigint, answers bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name || coalesce(' ' || upper(left(p.last_name, 1)) || '.', ''), u.email::text,
         (select count(*) from questions q where q.author_id = p.id), (select count(*) from answers a where a.author_id = p.id)
  from profiles p join auth.users u on u.id = p.id
  where p.is_team and is_admin() order by 2;
$$;
revoke execute on function admin_set_team(text, boolean), admin_team() from public, anon;
grant execute on function admin_set_team(text, boolean), admin_team() to authenticated;

CREATE OR REPLACE FUNCTION public.profile_card(p uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  pp public_profiles;
  st text := 'none';
  conv uuid;
  hello_id uuid;
  ev jsonb;
  tz text := coalesce((select m.timezone from metros m where m.code = (me_area()).metro), 'UTC');
begin
  select * into pp from public_profiles where id = p;
  if not found or p = auth.uid() then return null; end if;

  select a.conversation_id into conv from conversation_members a join conversation_members b on b.conversation_id = a.conversation_id
  where a.profile_id = auth.uid() and b.profile_id = p limit 1;
  if conv is not null then st := 'connected';
  elsif exists (select 1 from hellos where from_id = auth.uid() and to_id = p
                and (status = 'pending' or (status = 'not_now' and responded_at >= now() - make_interval(days => setting_int('hello_retry_days'))))) then st := 'sent';
  else
    select h.id into hello_id from hellos h where h.from_id = p and h.to_id = auth.uid() and h.status = 'pending';
    if hello_id is not null then st := 'received'; end if;
  end if;

  select jsonb_build_object('title', e.title, 'mon', upper(to_char(e.starts_at at time zone tz, 'Mon')),
                            'day', extract(day from e.starts_at at time zone tz)::int)
    into ev
  from events e
  where e.starts_at > now()
    and exists (select 1 from event_interest i where i.event_id = e.id and i.profile_id = auth.uid())
    and exists (select 1 from event_interest i where i.event_id = e.id and i.profile_id = p)
  order by e.starts_at limit 1;

  return jsonb_build_object(
    'id', pp.id, 'display_name', pp.display_name, 'first_name', split_part(pp.display_name, ' ', 1),
    'photo_path', pp.photo_path, 'intro', pp.intro, 'area_name', pp.area_name,
    'shown_root', shown_root_for(auth.uid(), p),
    'metro_name', (select m.name from metros m where m.code = pp.metro),
    'joined', to_char(pp.joined_at at time zone tz, 'FMMonth YYYY'),
    'phone_verified', pp.phone_verified, 'is_new', pp.is_new,
    'roots_match', shared_roots(auth.uid(), p),
    'interests', to_jsonb(interest_labels(p)),
    'shared_interests', to_jsonb(shared_interest_labels(auth.uid(), p)),
    'languages', to_jsonb(pp.languages),
    'my_languages', to_jsonb((select languages from profiles where id = auth.uid())),
    'shared_event', ev,
    'is_team', (select is_team from profiles where id = p),
    'hello_state', st, 'hello_id', hello_id, 'conversation_id', conv);
end $function$;

-- ───────── Seeding never trips the spam limit or sends alerts ─────────
create or replace function public.guard_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  rl rate_limits;
  actor uuid;
  n bigint;
begin
  -- The team's seeding import (admin_seed_questions) is not a member posting: no spam limit.
  if current_setting('nayboro.seeding', true) = 'on' then return new; end if;
  select * into rl from rate_limits where table_name = tg_table_name;
  if not found then return new; end if;
  actor := (to_jsonb(new) ->> rl.actor_column)::uuid;
  if exists (select 1 from profiles where id = actor and suspended_at is not null) then
    raise exception 'Your account is paused. Contact us if you think this is a mistake.';
  end if;
  execute format('select count(*) from %I.%I where %I = $1 and created_at > now() - $2',
                 tg_table_schema, tg_table_name, rl.actor_column)
    into n using actor, rl.per_window;
  if n >= rl.max_count then raise exception '%', rl.message; end if;
  return new;
end;
$function$;

create or replace function public.queue_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r uuid; k text; a uuid; ref uuid;
begin
  -- Seeding sends nobody alerts.
  if current_setting('nayboro.seeding', true) = 'on' then return new; end if;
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
$function$;

-- ───────── Go-live times ─────────
-- A seeded question or answer is stored with the moment it goes live (created_at), in the future at import.
-- Everything that shows questions or answers hides rows whose moment hasn't come, so they appear over the coming
-- days with their real time. (Members' own posts are created now, so nothing changes for them.)
alter table questions add column if not exists seed_key text unique;
alter table answers add column if not exists seed_key text unique;
drop policy if exists "answers read" on answers;
create policy "answers read" on answers for select to authenticated
  using (not hidden and created_at <= now() and not is_blocked(auth.uid(), author_id));

create or replace function public.answers_for(qids uuid[])
 RETURNS TABLE(id uuid, question_id uuid, author_id uuid, display_name text, photo_path text, area_name text, roots_tag text, body text, helpful_count bigint, i_found_helpful boolean, is_mine boolean, created_at timestamp with time zone, edited_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with a as (
    select x.* from answers x join profiles p on p.id = x.author_id
    where x.question_id = any(qids[1:50]) and (not x.hidden and x.created_at <= now()) and p.suspended_at is null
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

create or replace function public.can_see_question(q questions)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (
    select a.id, a.name, a.metro, a.lat, a.lng, m.near_km
    from profiles p join areas a on a.id = p.area_id join metros m on m.code = a.metro where p.id = auth.uid()
  )
  select (not q.hidden and q.created_at <= now())
    and not exists (select 1 from hidden_questions h where h.profile_id = auth.uid() and h.question_id = q.id)
    and exists (select 1 from profiles au where au.id = q.author_id and au.suspended_at is null)
    and not is_blocked(auth.uid(), q.author_id)
    and (q.author_id = auth.uid()
      or exists (select 1 from areas qa, me where qa.id = q.area_id and qa.metro = me.metro
                 and (q.scope = 'metro'
                      or (q.scope = 'near' and 6371 * 2 * asin(sqrt(power(sin(radians(qa.lat - me.lat) / 2), 2)
                          + cos(radians(me.lat)) * cos(radians(qa.lat)) * power(sin(radians(qa.lng - me.lng) / 2), 2))) <= me.near_km)))
      or (q.scope = 'other' and lower(q.target_city) = lower((select name from me))));
$function$;

create or replace function public.my_questions(p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 30)
 RETURNS TABLE(id uuid, body text, topic text, is_anonymous boolean, answer_count bigint, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select q.id, q.body, q.topic, q.is_anonymous,
         (select count(*) from answers x join profiles xa on xa.id = x.author_id where x.question_id = q.id and (not x.hidden and x.created_at <= now()) and xa.suspended_at is null),
         q.created_at
  from questions q
  where q.author_id = auth.uid() and (p_before is null or q.created_at < p_before)
  order by q.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 50);
$function$;

create or replace function public.my_topic_counts()
 RETURNS TABLE(topic text, n bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (
    select a.id, a.name, a.metro, a.lat, a.lng, m.near_km
    from profiles p join areas a on a.id = p.area_id join metros m on m.code = a.metro where p.id = auth.uid()
  ), metro_areas as (
    select a.id from areas a join me on a.metro = me.metro
  ), near_areas as (
    select a.id from areas a join me on a.metro = me.metro
    where 6371 * 2 * asin(sqrt(power(sin(radians(a.lat - me.lat) / 2), 2)
          + cos(radians(me.lat)) * cos(radians(a.lat)) * power(sin(radians(a.lng - me.lng) / 2), 2))) <= me.near_km
  )
  select q.topic, count(*)
  from questions q
  join profiles au on au.id = q.author_id
  left join areas qa on qa.id = q.area_id
  where (not q.hidden and q.created_at <= now()) and au.suspended_at is null
    and (q.author_id = auth.uid()
      or (q.scope = 'near'  and q.area_id in (select id from near_areas))
      or (q.scope = 'metro' and q.area_id in (select id from metro_areas))
      or (q.scope = 'other' and lower(q.target_city) = lower((select name from me))))
    and not is_blocked(auth.uid(), q.author_id)
    and not exists (select 1 from hidden_questions h where h.profile_id = auth.uid() and h.question_id = q.id)
  group by q.topic;
$function$;

create or replace function public.question_detail(p_id uuid)
 RETURNS TABLE(id uuid, body text, details text, topic text, is_anonymous boolean, author_id uuid, author_name text, area_label text, is_mine boolean, answer_count bigint, created_at timestamp with time zone, author_photo text, edited_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select q.id, q.body, q.details, q.topic, q.is_anonymous,
         case when q.is_anonymous then null else q.author_id end,
         case when q.is_anonymous then 'Anonymous' else au.first_name || coalesce(' ' || upper(left(au.last_name, 1)) || '.', '') end,
         null::text, q.author_id = auth.uid(),
         (select count(*) from answers x join profiles xa on xa.id = x.author_id where x.question_id = q.id and (not x.hidden and x.created_at <= now()) and xa.suspended_at is null),
         q.created_at,
         case when q.is_anonymous then null else au.photo_path end,
         q.edited_at
  from questions q join profiles au on au.id = q.author_id
  where q.id = p_id and can_see_question(q);
$function$;

create or replace function public.questions_for_me(p_topic text DEFAULT NULL::text, p_unanswered boolean DEFAULT false, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 20, p_q text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, body text, details text, topic text, is_anonymous boolean, author_id uuid, author_name text, area_label text, is_mine boolean, answer_count bigint, created_at timestamp with time zone, author_photo text, edited_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with s as (select search_tsquery(p_q) as tq),
  hits as (
    select q2.id from questions q2, s
    where s.tq is not null and to_tsvector('english', q2.body || ' ' || coalesce(q2.details, '')) @@ s.tq
    union
    select x.question_id from answers x join profiles xa on xa.id = x.author_id, s
    where s.tq is not null and to_tsvector('english', x.body) @@ s.tq
      and (not x.hidden and x.created_at <= now()) and xa.suspended_at is null and not is_blocked(auth.uid(), x.author_id)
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
          where x.question_id = q.id and (not x.hidden and x.created_at <= now()) and xa.suspended_at is null),
         q.created_at,
         case when q.is_anonymous then null else au.photo_path end,
         q.edited_at
  from questions q
  join profiles au on au.id = q.author_id
  left join areas qa on qa.id = q.area_id
  where (not q.hidden and q.created_at <= now()) and au.suspended_at is null
    and (p_before is null or q.created_at < p_before)
    and (q.author_id = auth.uid()
      or (q.scope = 'near'  and q.area_id in (select id from near_areas))
      or (q.scope = 'metro' and q.area_id in (select id from metro_areas))
      or (q.scope = 'other' and lower(q.target_city) = lower((select name from me))))
    and (p_topic is null or q.topic = p_topic)
    and (not p_unanswered or not exists (select 1 from answers x where x.question_id = q.id and (not x.hidden and x.created_at <= now())))
    and not is_blocked(auth.uid(), q.author_id)
    and not exists (select 1 from hidden_questions h where h.profile_id = auth.uid() and h.question_id = q.id)
    and ((select tq from s) is null or q.id in (select id from hits))
  order by q.created_at desc, q.id desc
  limit least(greatest(p_limit, 1), 50);
$function$;

-- Load pg_trgm in this session first: until its library is loaded, Supabase refuses the function's
-- "set pg_trgm.word_similarity_threshold" ("permission denied to set parameter").
set local search_path = public, extensions;
select word_similarity('a', 'a');
reset search_path;

create or replace function public.search_questions(p_q text, p_offset integer DEFAULT 0, p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, body text, topic text, answer_count bigint, created_at timestamp with time zone, total bigint, author_name text, is_anonymous boolean, author_photo text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET "pg_trgm.word_similarity_threshold" TO '0.45'
AS $function$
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
      and (not x.hidden and x.created_at <= now()) and xa.suspended_at is null and not is_blocked(auth.uid(), x.author_id)
    union all
    select q.id, word_similarity(words, lower(q.body)) from questions q where words <% lower(q.body)
  ), best as (
    select h.id, max(h.score) as score from hits h group by h.id
  ), seen as (
    select q.*, b.score from best b join questions q on q.id = b.id where can_see_question(q)
  )
  select s.id, s.body, s.topic,
         (select count(*) from answers x join profiles xa on xa.id = x.author_id
          where x.question_id = s.id and (not x.hidden and x.created_at <= now()) and xa.suspended_at is null),
         s.created_at, count(*) over (),
         case when s.is_anonymous then 'Anonymous' else au.first_name || coalesce(' ' || upper(left(au.last_name, 1)) || '.', '') end,
         s.is_anonymous,
         case when s.is_anonymous then null else au.photo_path end
  from seen s join profiles au on au.id = s.author_id
  order by (s.area_id = my_area) desc nulls last, s.score desc, s.created_at desc
  offset greatest(coalesce(p_offset, 0), 0) limit least(greatest(coalesce(p_limit, 20), 1), 50);
end $function$;

create or replace function public.my_counts()
 RETURNS TABLE(questions bigint, events bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select (select count(*) from questions where author_id = auth.uid()),
         (select count(*) from event_interest i join events e on e.id = i.event_id where i.profile_id = auth.uid() and e.starts_at > now());
$function$;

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

-- ───────── Import: the seeded questions ─────────
-- p_rows (in go-live order): [{key, topic, area, title, detail, a1, a2}]. Team accounts take turns asking; the
-- answers come from two other team members. Times: about 150 spread over the rest of today, then about 20 a day
-- (8 AM to 10 PM Dallas time). Re-running skips rows already imported (seed_key).
create or replace function admin_seed_questions(p_rows jsonb, p_today int default 150, p_per_day int default 20)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  team uuid[] := array(select id from profiles where is_team and onboarded_at is not null and suspended_at is null order by created_at, id);
  n int := coalesce(array_length(team, 1), 0);
  tz text := 'America/Chicago';
  r jsonb; i int := 0; added int := 0; skipped int := 0;
  t0 timestamptz := now(); t_end timestamptz; t timestamptz; d int; slot int;
  asker uuid; ans1 uuid; ans2 uuid; qid uuid; area bigint; a1t timestamptz;
begin
  perform assert_admin();
  if n < 3 then raise exception 'Mark at least 3 Nayboro Team accounts first (Admin › Seed content).'; end if;
  perform set_config('nayboro.seeding', 'on', true);
  -- Today's window ends at 10 PM Dallas time (or two hours from now, if later).
  t_end := greatest(((t0 at time zone tz)::date + time '22:00') at time zone tz, t0 + interval '2 hours');
  for r in select * from jsonb_array_elements(p_rows) loop
    if exists (select 1 from questions where seed_key = r->>'key') then skipped := skipped + 1; i := i + 1; continue; end if;
    if i < p_today then
      t := t0 + (t_end - t0) * (i::float / p_today);   -- the first one is live at once
    else
      d := (i - p_today) / p_per_day + 1; slot := (i - p_today) % p_per_day;
      t := (((t0 at time zone tz)::date + d + time '08:00') at time zone tz)
           + make_interval(mins => (slot * 840 / p_per_day) + (random() * 25)::int);
    end if;
    asker := team[1 + (i % n)]; ans1 := team[1 + ((i + 1) % n)]; ans2 := team[1 + ((i + 2) % n)];
    area := (select a.id from areas a join metros m on m.code = a.metro
             where lower(a.name) = lower(r->>'area') and m.code = (select metro from areas where id = (select area_id from profiles where id = asker))
             order by a.id limit 1);
    insert into questions (author_id, body, details, topic, scope, created_at, seed_key)
    values (asker, r->>'title', nullif(r->>'detail', ''), r->>'topic', 'metro', t, r->>'key') returning id into qid;
    if area is not null then update questions set area_id = area where id = qid; end if;
    if coalesce(r->>'a1', '') <> '' then
      a1t := t + make_interval(mins => 25 + (random() * 500)::int);
      insert into answers (question_id, author_id, body, created_at, seed_key) values (qid, ans1, r->>'a1', a1t, (r->>'key') || '-a1');
      if coalesce(r->>'a2', '') <> '' then
        insert into answers (question_id, author_id, body, created_at, seed_key)
        values (qid, ans2, r->>'a2', a1t + make_interval(mins => 30 + (random() * 800)::int), (r->>'key') || '-a2');
      end if;
    end if;
    added := added + 1; i := i + 1;
  end loop;
  return jsonb_build_object('added', added, 'skipped', skipped,
    'live_now', (select count(*) from questions where seed_key is not null and created_at <= now()),
    'last_goes_live', (select max(created_at) from questions where seed_key is not null));
end $$;
revoke execute on function admin_seed_questions(jsonb, int, int) from public, anon;
grant execute on function admin_seed_questions(jsonb, int, int) to authenticated;

-- ───────── Events: the seeded list ─────────
alter table events
  add column if not exists time_label text,
  add column if not exists city text,
  add column if not exists address text,
  add column if not exists free text check (free in ('yes', 'no', 'check')),
  add column if not exists icon text,
  add column if not exists description text,
  add column if not exists published boolean not null default true,
  add column if not exists seed_key text unique;
-- Team-only notes ("swap the link", "confirm the time"): never shown, never readable by members.
create table if not exists event_notes (
  event_id uuid primary key references events (id) on delete cascade,
  verify_note text not null
);
alter table event_notes enable row level security;
create policy "admins read event notes" on event_notes for select to authenticated using (is_admin());
drop policy if exists "read events" on events;
create policy "read events" on events for select to authenticated using (published or is_admin());

drop function if exists events_for_me(int);
drop view if exists event_feed;
-- Runs as its owner (like before), so interest counts stay whole; it lists published events only.
create view event_feed as
  select e.id, e.title, e.starts_at, e.ends_at, e.place_name, e.area_id, e.price_label, e.kind, e.host_name, e.url, e.created_at,
         safe_count((select count(*) from event_interest i where i.event_id = e.id)) as interested_count,
         exists (select 1 from event_interest i where i.event_id = e.id and i.profile_id = auth.uid()) as i_am_interested,
         e.time_label, e.city, e.free, e.icon
  from events e
  where auth.uid() is not null and e.published;
-- Upcoming and running events; one hides itself once it has ended (or 3 hours after it starts, with no end).
create function events_for_me(p_limit int default 50)
returns setof event_feed language sql stable security definer set search_path = public as $$
  select e.* from event_feed e left join areas a on a.id = e.area_id
  where coalesce(e.ends_at, e.starts_at + interval '3 hours') > now()
    and (a.metro is null or a.metro = (me_area()).metro)
  order by e.starts_at, e.title
  limit least(greatest(p_limit, 1), 100);
$$;
revoke execute on function events_for_me(int) from public, anon;
grant execute on function events_for_me(int) to authenticated;
grant select on event_feed to authenticated;

-- p_rows: [{key, title, kind, start, end, time, venue, address, city, price, free, host, url, icon, description, note, publish}]
-- start/end are dates (YYYY-MM-DD); the event runs from the start of its first day to the end of its last, Dallas time.
-- Rows that need a check (Free? = Check, or a note to swap a link / confirm details) wait unpublished in Admin.
create or replace function admin_seed_events(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; eid uuid; added int := 0; skipped int := 0; tz text := 'America/Chicago';
begin
  perform assert_admin();
  for r in select * from jsonb_array_elements(p_rows) loop
    if exists (select 1 from events where seed_key = r->>'key') then skipped := skipped + 1; continue; end if;
    insert into events (title, starts_at, ends_at, place_name, area_id, price_label, kind, host_name, url,
                        time_label, city, address, free, icon, description, published, seed_key)
    values (r->>'title', ((r->>'start')::date + time '00:00') at time zone tz,
            ((r->>'end')::date + time '23:59:59') at time zone tz,
            r->>'venue',
            (select a.id from areas a where lower(a.name) = lower(r->>'city') and a.metro = (select code from metros where name ilike 'Dallas%' limit 1) order by a.id limit 1),
            r->>'price', r->>'kind', r->>'host', r->>'url',
            nullif(r->>'time', ''), r->>'city', nullif(r->>'address', ''), r->>'free', r->>'icon', nullif(r->>'description', ''),
            (r->>'publish')::boolean, r->>'key')
    returning id into eid;
    if coalesce(r->>'note', '') <> '' then insert into event_notes values (eid, r->>'note'); end if;
    added := added + 1;
  end loop;
  return jsonb_build_object('added', added, 'skipped', skipped,
    'waiting', (select count(*) from events where seed_key is not null and not published));
end $$;
create or replace function admin_publish_event(p_id uuid, p_url text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_admin();
  if nullif(btrim(p_url), '') is not null and p_url !~* '^https://' then raise exception 'The link must start with https://'; end if;
  update events set url = coalesce(nullif(btrim(p_url), ''), url) where id = p_id;
  if (select url from events where id = p_id) !~* '^https://' then raise exception 'Add the organizer''s https:// link first.'; end if;
  update events set published = true where id = p_id;
  delete from event_notes where event_id = p_id;
end $$;
revoke execute on function admin_seed_events(jsonb), admin_publish_event(uuid, text) from public, anon;
grant execute on function admin_seed_events(jsonb), admin_publish_event(uuid, text) to authenticated;

-- ───────── Links members post ─────────
-- A link in a question, answer or message is refused when the account is brand new (spam), or when it points to a
-- blocked domain (link shorteners hide where they go). The app shows a warning with the real domain before opening
-- any member's link.
insert into app_settings (key, value) values ('link_min_account_days', '3') on conflict (key) do nothing;
create table if not exists blocked_domains (
  domain text primary key check (domain = lower(domain)),
  reason text not null default 'blocked',
  created_at timestamptz not null default now()
);
alter table blocked_domains enable row level security;
create policy "admins read blocked domains" on blocked_domains for select to authenticated using (is_admin());
insert into blocked_domains (domain, reason) values
  ('bit.ly', 'link shortener'), ('tinyurl.com', 'link shortener'), ('t.co', 'link shortener'), ('goo.gl', 'link shortener'),
  ('is.gd', 'link shortener'), ('ow.ly', 'link shortener'), ('buff.ly', 'link shortener'), ('cutt.ly', 'link shortener'),
  ('rb.gy', 'link shortener'), ('shorturl.at', 'link shortener'), ('tiny.cc', 'link shortener')
on conflict (domain) do nothing;

-- The domains of every link in a text ("https://www.Example.com/x" → example.com).
create or replace function link_domains(p text)
returns text[] language sql immutable set search_path = public as $$
  select coalesce(array_agg(distinct lower(regexp_replace(m[2], '^www\.', ''))), '{}')
  from regexp_matches(coalesce(p, ''), '(https?://|www\.)([a-z0-9][a-z0-9.-]*\.[a-z]{2,})', 'gi') as m;
$$;

create or replace function check_links()
returns trigger language plpgsql security definer set search_path = public as $$
declare txt text; who uuid; doms text[]; bad text;
begin
  if current_setting('nayboro.seeding', true) = 'on' then return new; end if;
  -- Nested IFs, not one AND chain: new.details / new.sender_id don't exist on every table.
  if tg_table_name = 'questions' then txt := new.body || ' ' || coalesce(new.details, ''); who := new.author_id;
  elsif tg_table_name = 'answers' then txt := new.body; who := new.author_id;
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
end $$;
drop trigger if exists check_links on questions;
drop trigger if exists check_links on answers;
drop trigger if exists check_links on messages;
create trigger check_links before insert or update of body, details on questions for each row execute function check_links();
create trigger check_links before insert or update of body on answers for each row execute function check_links();
create trigger check_links before insert or update of body on messages for each row execute function check_links();
