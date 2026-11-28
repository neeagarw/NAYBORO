-- Backend rules from the Phase 0 redesign (Ankur, Nov 27):
--   * "Don't show" hometown: no hometown on cards, no "Also from", never under Same hometown; still ranked higher
--     in For you for people from the same place (without a label); still counted in totals.
--   * Two hometowns: matching uses both; a card shows the one the viewer shares, otherwise the first.
--   * "Show me on People" switch: off = not in People, suggestions or hometown-card faces. Asking, answering and
--     existing chats keep working.
--   * Hometown card: only when 10+ people share the viewer's roots in the metro; under 10 at city level fall back to
--     state, then country. Faces only for people who show at least that level. Still no distances (rule 2).
--   * A hi nobody answers quietly expires after 14 days (same as "Not now": the sender is never told).
--   * The note on a hi is optional.
--   * "Hide this question" for the reader; Search screen (typo-tolerant); My questions; Events I'm interested in.

insert into app_settings (key, value, note) values
  ('roots_card_min', '10', 'The hometown card on Explore needs at least this many people sharing your roots in the metro'),
  ('hello_expire_days', '14', 'A hi nobody answers quietly expires after this many days'),
  ('popular_searches', '["tiffin", "paneer", "cricket", "temple", "doctor", "Hindi classes"]', 'Chips on the empty Search screen')
on conflict (key) do nothing;

-- ───────── Show me on People ─────────
alter table profiles add column if not exists show_on_people boolean not null default true;

create or replace function set_show_on_people(p_on boolean) returns void
language sql security definer set search_path = public as $$
  update profiles set show_on_people = p_on where id = auth.uid();
$$;

-- ───────── the note on a hi is optional ─────────
alter table hellos drop constraint if exists hellos_message_check;
alter table hellos alter column message drop not null;
alter table hellos add constraint hellos_message_check check (message is null or char_length(message) <= 200);

create or replace function say_hi(p_to uuid, p_message text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  prev hellos;
  note text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_to = me then raise exception 'You can''t say hi to yourself.'; end if;
  if is_blocked(me, p_to) or not exists (select 1 from public_profiles where id = p_to) then raise exception 'not found'; end if;
  select * into prev from hellos where from_id = me and to_id = p_to;
  if found then
    if prev.status = 'not_now' and prev.responded_at < now() - make_interval(days => setting_int('hello_retry_days')) then
      perform guard_check('hellos', me);
      update hellos set status = 'pending', message = note, created_at = now(), responded_at = null where id = prev.id;
      return 'sent';
    end if;
    raise exception 'You already said hi to this person.';
  end if;
  insert into hellos (from_id, to_id, message) values (me, p_to, note);
  return 'sent';
end $$;

-- A hi nobody answers expires quietly: it becomes "Not now" (the sender sees no change until they could say hi again).
-- Run by the daily cron (server only).
create or replace function expire_hellos() returns int
language sql security definer set search_path = public as $$
  with x as (
    update hellos set status = 'not_now', responded_at = now()
    where status = 'pending' and created_at < now() - make_interval(days => setting_int('hello_expire_days'))
    returning 1)
  select count(*)::int from x;
$$;
create index if not exists hellos_pending_age on hellos (created_at) where status = 'pending';

-- ───────── which hometown a viewer sees ─────────
-- The person's root that best matches the viewer's (2 = same city, 1 = same state, 0 = none; then their first).
create or replace function best_root(viewer uuid, person uuid)
returns table (place_id bigint, city text, region text, country text, m int)
language sql stable security definer set search_path = public as $$
  select pl.id, pl.city, pl.region, pl.country,
         case when exists (select 1 from profile_roots v where v.profile_id = viewer and v.place_id = pl.id) then 2
              when exists (select 1 from profile_roots v join places vp on vp.id = v.place_id
                           where v.profile_id = viewer and vp.region = pl.region and vp.country = pl.country) then 1
              else 0 end
  from profile_roots r join places pl on pl.id = r.place_id
  where r.profile_id = person
  order by 5 desc, r.position
  limit 1;
$$;

-- What a viewer sees as someone's hometown: the one they share, at the level the person chose; null for Don't show.
create or replace function shown_root_for(viewer uuid, person uuid) returns text
language sql stable security definer set search_path = public as $$
  select case p.root_level when 'city' then b.city when 'state' then b.region when 'country' then b.country end
  from profiles p, best_root(viewer, person) b where p.id = person;
$$;

-- "city:Jaipur" / "region:Rajasthan" / null: the "Also from" line. Never finer than the person chose, never for Don't show.
create or replace function shared_roots(viewer uuid, person uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when b.m = 2 and p.root_level = 'city' then 'city:' || b.city
    when b.m >= 1 and p.root_level in ('city', 'state') then 'region:' || b.region
  end
  from profiles p, best_root(viewer, person) b where p.id = person;
$$;

-- Others' profiles: Don't show = no hometown. (New columns go at the end so the view can be replaced in place.)
create or replace view public_profiles with (security_barrier = true) as
  select p.id,
         p.first_name || coalesce(' ' || upper(left(p.last_name, 1)) || '.', '') as display_name,
         p.photo_path, p.intro, p.languages, p.phone_verified,
         p.created_at > now() - make_interval(days => setting_int('new_member_days')) as is_new,
         a.name as area_name, a.metro,
         case p.root_level when 'city' then pl.city when 'state' then pl.region when 'country' then pl.country end as shown_root,
         p.root_level,
         case when p.root_level in ('city', 'state') then pl.region end as shown_region,
         p.created_at as joined_at,
         p.show_on_people
  from profiles p
  left join areas a on a.id = p.area_id
  left join profile_roots r on r.profile_id = p.id and r.position = 1
  left join places pl on pl.id = r.place_id
  where p.onboarded_at is not null and (p.suspended_at is null or p.id = auth.uid())
    and auth.uid() is not null and not is_blocked(auth.uid(), p.id);

-- ───────── People ─────────
drop function if exists people_for_me(text, int, int);
create function people_for_me(p_filter text default null, p_limit int default 40, p_offset int default 0)
returns table (id uuid, display_name text, photo_path text, intro text, area_name text, shown_root text, is_new boolean,
               roots_match text, shared_interests text[], interests text[], score int, joined_at timestamptz)
language sql stable security definer set search_path = public as $$
  with me as (
    select p.id, a.id as area_id, a.metro from profiles p join areas a on a.id = p.area_id where p.id = auth.uid()
  ), my_places as (
    select pl.id, pl.region, pl.country from profile_roots r join places pl on pl.id = r.place_id where r.profile_id = auth.uid()
  ), my_ints as (
    select interest_id from profile_interests where profile_id = auth.uid()
  ), int_match as (
    select x.profile_id, count(*)::int as n from profile_interests x join my_ints using (interest_id) group by x.profile_id
  ), matches as (
    -- People with any hometown in one of my states (two places: matching uses both): 2 = same city, 1 = same state.
    -- Only rows from my own states are read, so this stays small.
    select r.profile_id, max(case when pl.id in (select id from my_places) then 2 else 1 end) as m
    from profile_roots r join places pl on pl.id = r.place_id
    where (pl.region, pl.country) in (select region, country from my_places)
    group by r.profile_id
  ), cand as (
    select p.id, p.created_at, p.root_level, p.area_id, coalesce(mt.m, 0) as m,
           coalesce(im.n, 0) as n_ints
    from me
    join areas a on a.metro = me.metro
    join profiles p on p.area_id = a.id
    left join matches mt on mt.profile_id = p.id
    left join int_match im on im.profile_id = p.id
    where p.id <> me.id and p.onboarded_at is not null and p.suspended_at is null and p.show_on_people
      and not exists (select 1 from blocks b where (b.blocker_id = me.id and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = me.id))
      and not exists (select 1 from hidden_suggestions h where h.profile_id = me.id and h.hidden_id = p.id)
      and not exists (select 1 from conversation_members x join conversation_members y on y.conversation_id = x.conversation_id
                      where x.profile_id = me.id and y.profile_id = p.id)
      and not exists (select 1 from hellos h where h.from_id = me.id and h.to_id = p.id and h.status = 'pending')
  ), ranked as (
    -- The real hometown counts for ranking even when it's hidden or shown only as a country (no label then).
    select c.*, (case when c.m = 2 then 3 when c.m = 1 then 2 else 0 end
                 + c.n_ints + case when c.area_id = (select area_id from me) then 1 else 0 end)::int as score,
           c.created_at > now() - make_interval(days => setting_int('new_member_days')) as is_new
    from cand c
    where p_filter is null
       or (p_filter = 'new'    and c.created_at > now() - make_interval(days => setting_int('new_member_days')))
       or (p_filter = 'city'   and c.m = 2 and c.root_level = 'city')
       or (p_filter = 'region' and c.m >= 1 and c.root_level in ('city', 'state'))
       or (p_filter not in ('new', 'city', 'region') and exists (
            select 1 from profile_interests x join interests i on i.id = x.interest_id where x.profile_id = c.id and i.label = p_filter))
    order by score desc, c.created_at desc, c.id
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  -- Which hometown to show (the one I share, else their first) is worked out for this page only.
  select r.id,
         pr.first_name || coalesce(' ' || upper(left(pr.last_name, 1)) || '.', ''),
         pr.photo_path, pr.intro, ar.name,
         case r.root_level when 'city' then br.city when 'state' then br.region when 'country' then br.country end,
         r.is_new,
         case when br.m = 2 and r.root_level = 'city' then 'city:' || br.city
              when br.m >= 1 and r.root_level in ('city', 'state') then 'region:' || br.region end,
         array(select i.label from profile_interests x join interests i on i.id = x.interest_id
               where x.profile_id = r.id and x.interest_id in (select interest_id from my_ints) order by i.sort),
         array(select i.label from profile_interests x join interests i on i.id = x.interest_id where x.profile_id = r.id order by i.sort),
         r.score, r.created_at
  from ranked r join profiles pr on pr.id = r.id join areas ar on ar.id = r.area_id
  left join lateral best_root(auth.uid(), r.id) br on true
  order by r.score desc, r.created_at desc, r.id;
$$;

revoke execute on function people_for_me(text, int, int) from public, anon;
grant execute on function people_for_me(text, int, int) to authenticated;

-- Chip counts ("Jaipur · 12", "Rajasthan · 40"): the people those chips would list (shown at that level, on People).
create or replace function my_root_counts()
returns table (city text, city_count bigint, region text, region_count bigint)
language sql stable security definer set search_path = public as $$
  with me as (select a.metro from profiles p join areas a on a.id = p.area_id where p.id = auth.uid()),
  mine as (select pl.* from profile_roots r join places pl on pl.id = r.place_id where r.profile_id = auth.uid() and r.position = 1),
  others as (
    select p.id, p.root_level, bool_or(pl.id = (select id from mine)) as same_city
    from me join areas a on a.metro = me.metro join profiles p on p.area_id = a.id
    join profile_roots r on r.profile_id = p.id join places pl on pl.id = r.place_id
    where p.id <> auth.uid() and p.onboarded_at is not null and p.suspended_at is null and p.show_on_people
      and pl.region = (select region from mine) and pl.country = (select country from mine)
      and not is_blocked(auth.uid(), p.id)
    group by p.id, p.root_level
  )
  select mine.city,
         safe_count((select count(*) from others o where o.root_level = 'city' and o.same_city)),
         mine.region,
         safe_count((select count(*) from others o where o.root_level in ('city', 'state')))
  from mine;
$$;

-- ───────── Hometown card on Explore ─────────
-- Level: city if 10+ people from my city live in the metro, else state, else country; nothing under 10.
-- Totals count everyone with those roots (Don't show and People-off included, the doc's rule); faces only people
-- on People who show at least that level. "in_my_city" is a safe count (5+). Never a distance.
drop function if exists roots_nearby();
create function roots_nearby()
returns table (level text, label text, metro_name text, area_name text, total bigint, in_my_city bigint, faces jsonb)
language sql stable security definer set search_path = public as $$
  with me as (
    select p.area_id, a.name as area_name, a.metro, m.name as metro_name
    from profiles p join areas a on a.id = p.area_id join metros m on m.code = a.metro where p.id = auth.uid()
  ),
  mine as (
    select pl.id, pl.city, pl.region, pl.country from profile_roots r join places pl on pl.id = r.place_id
    where r.profile_id = auth.uid() and r.position = 1
  ),
  them as (   -- everyone in my metro with a hometown in my country, and how close it is to mine
    select p.id, p.area_id, p.onboarded_at, p.root_level, p.show_on_people,
           max(case when pl.id = mine.id then 3 when pl.region = mine.region then 2 else 1 end) as closeness
    from me, mine
    join places pl on pl.country = mine.country
    join profile_roots pr on pr.place_id = pl.id
    join profiles p on p.id = pr.profile_id
    join areas a on a.id = p.area_id
    where a.metro = me.metro and p.id <> auth.uid() and p.onboarded_at is not null and p.suspended_at is null
      and not is_blocked(auth.uid(), p.id)
    group by p.id, p.area_id, p.onboarded_at, p.root_level, p.show_on_people
  ),
  pick as (
    select case when (select count(*) from them where closeness >= 3) >= setting_int('roots_card_min') then 3
                when (select count(*) from them where closeness >= 2) >= setting_int('roots_card_min') then 2
                when (select count(*) from them) >= setting_int('roots_card_min') then 1 end as lvl
  ),
  chosen as (select them.* from them, pick where pick.lvl is not null and them.closeness >= pick.lvl)
  select case pick.lvl when 3 then 'city' when 2 then 'state' else 'country' end,
         case pick.lvl when 3 then mine.city when 2 then mine.region else mine.country end,
         me.metro_name, me.area_name,
         (select count(*) from chosen),
         safe_count((select count(*) from chosen where chosen.area_id = me.area_id)),
         (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.display_name, 'photo', f.photo_path)), '[]')
          from (select pp.id, pp.display_name, pp.photo_path from chosen c join public_profiles pp on pp.id = c.id
                where c.show_on_people
                  and (c.root_level = 'city' or (c.root_level = 'state' and pick.lvl <= 2) or (c.root_level = 'country' and pick.lvl = 1))
                order by c.onboarded_at desc limit 3) f)
  from me, mine, pick
  where pick.lvl is not null;
$$;

-- ───────── hometown shown in Chats and on profiles: the one you share ─────────
create or replace function inbox_hellos()
returns table (id uuid, from_id uuid, display_name text, photo_path text, shown_root text, message text, common text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select h.id, h.from_id, pp.display_name, pp.photo_path, shown_root_for(auth.uid(), h.from_id), h.message,
         coalesce(
           case when shared_roots(auth.uid(), h.from_id) like 'city:%' then 'Also from ' || split_part(shared_roots(auth.uid(), h.from_id), ':', 2)
                when shared_roots(auth.uid(), h.from_id) like 'region:%' then 'Both from ' || split_part(shared_roots(auth.uid(), h.from_id), ':', 2) end,
           (select interest_phrase(i.label)
            from profile_interests x join profile_interests y on y.interest_id = x.interest_id and y.profile_id = h.from_id
            join interests i on i.id = x.interest_id where x.profile_id = auth.uid() order by i.sort limit 1),
           'Lives in ' || pp.area_name),
         h.created_at
  from hellos h join public_profiles pp on pp.id = h.from_id
  where h.to_id = auth.uid() and h.status = 'pending'
  order by h.created_at desc
  limit 100;
$$;

create or replace function profile_card(p uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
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
    'hello_state', st, 'hello_id', hello_id, 'conversation_id', conv);
end $$;

-- ───────── Ask: a question can be up to 300 characters ─────────
alter table questions drop constraint if exists questions_body_check;
alter table questions add constraint questions_body_check check (char_length(body) between 10 and 300);

-- Chat header: "From Rajasthan · Lives near Dallas–Fort Worth" (the hometown you share, at their level; never a distance).
create or replace function chat_header(conv uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when is_member(conv) then jsonb_build_object(
    'other_id', pp.id, 'display_name', pp.display_name, 'first_name', split_part(pp.display_name, ' ', 1),
    'photo_path', pp.photo_path, 'area_name', pp.area_name,
    'muted', (select muted from conversation_members where conversation_id = conv and profile_id = auth.uid()),
    'subtitle', concat_ws(' · ', 'From ' || shown_root_for(auth.uid(), pp.id),
                          'Lives near ' || (select m.name from metros m where m.code = pp.metro)),
    'context', null)
  end
  from conversation_members o
  join public_profiles pp on pp.id = o.profile_id
  where o.conversation_id = conv and o.profile_id <> auth.uid();
$$;

-- Activity rows open the exact question (answers, "found your answer helpful").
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
    select x.kind, x.actor_id, x.ref_id, x.created_at from notifications x, me
    where x.recipient_id = me.id and x.kind in ('answer', 'hello', 'accepted') and x.created_at > now() - interval '60 days'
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

-- ───────── Hide this question (only for you) ─────────
create table if not exists hidden_questions (
  profile_id  uuid not null references profiles on delete cascade,
  question_id uuid not null references questions on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (profile_id, question_id)
);
create index if not exists hidden_questions_question on hidden_questions (question_id);
alter table hidden_questions enable row level security;
create policy "see own hidden questions" on hidden_questions for select to authenticated using (profile_id = auth.uid());
create policy "hide a question"          on hidden_questions for insert to authenticated with check (profile_id = auth.uid());
create policy "unhide a question"        on hidden_questions for delete to authenticated using (profile_id = auth.uid());

-- Visibility of a question to the signed-in person (shared by the feed and Search).
create or replace function can_see_question(q questions) returns boolean
language sql stable security definer set search_path = public as $$
  with me as (
    select a.id, a.name, a.metro, a.lat, a.lng, m.near_km
    from profiles p join areas a on a.id = p.area_id join metros m on m.code = a.metro where p.id = auth.uid()
  )
  select not q.hidden
    and not exists (select 1 from hidden_questions h where h.profile_id = auth.uid() and h.question_id = q.id)
    and exists (select 1 from profiles au where au.id = q.author_id and au.suspended_at is null)
    and not is_blocked(auth.uid(), q.author_id)
    and (q.author_id = auth.uid()
      or exists (select 1 from areas qa, me where qa.id = q.area_id and qa.metro = me.metro
                 and (q.scope = 'metro'
                      or (q.scope = 'near' and 6371 * 2 * asin(sqrt(power(sin(radians(qa.lat - me.lat) / 2), 2)
                          + cos(radians(me.lat)) * cos(radians(qa.lat)) * power(sin(radians(qa.lng - me.lng) / 2), 2))) <= me.near_km)))
      or (q.scope = 'other' and lower(q.target_city) = lower((select name from me))));
$$;

create or replace function questions_for_me(p_topic text default null, p_unanswered boolean default false,
                                            p_before timestamptz default null, p_limit int default 20, p_q text default null)
returns table (id uuid, body text, details text, topic text, is_anonymous boolean, author_id uuid, author_name text,
               area_label text, is_mine boolean, answer_count bigint, created_at timestamptz)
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
         q.created_at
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

-- ───────── Search screen ─────────
-- Words match as prefixes/stems in questions and answers (full-text, GIN), and a question also matches a word that is
-- close to one of its own words ("panner" finds "paneer", pg_trgm). Your own area's questions come first, then the
-- best matches, then the newest. 20 at a time; "total" is for "2 questions around Dallas".
create extension if not exists pg_trgm;
create index if not exists questions_trgm on questions using gin (lower(body) gin_trgm_ops);

create or replace function search_questions(p_q text, p_offset int default 0, p_limit int default 20)
returns table (id uuid, body text, topic text, answer_count bigint, created_at timestamptz, total bigint)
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
         s.created_at, count(*) over ()
  from seen s
  order by (s.area_id = my_area) desc nulls last, s.score desc, s.created_at desc
  offset greatest(coalesce(p_offset, 0), 0) limit least(greatest(coalesce(p_limit, 20), 1), 50);
end $$;

-- One question (Search results and Activity open it), with the same visibility rules as the feed.
create or replace function question_detail(p_id uuid)
returns table (id uuid, body text, details text, topic text, is_anonymous boolean, author_id uuid, author_name text,
               area_label text, is_mine boolean, answer_count bigint, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select q.id, q.body, q.details, q.topic, q.is_anonymous,
         case when q.is_anonymous then null else q.author_id end,
         case when q.is_anonymous then 'Anonymous' else au.first_name || coalesce(' ' || upper(left(au.last_name, 1)) || '.', '') end,
         null::text, q.author_id = auth.uid(),
         (select count(*) from answers x join profiles xa on xa.id = x.author_id where x.question_id = q.id and not x.hidden and xa.suspended_at is null),
         q.created_at
  from questions q join profiles au on au.id = q.author_id
  where q.id = p_id and can_see_question(q);
$$;

create or replace function popular_searches() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select value from app_settings where key = 'popular_searches'), '[]'::jsonb);
$$;

-- ───────── Events: "6 from Rajasthan interested" ─────────
-- Per event, how many interested people share your home state: a safe count (5+, else null). Counts only, never names.
create or replace function event_roots_interest(p_ids uuid[])
returns table (event_id uuid, label text, n bigint)
language sql stable security definer set search_path = public as $$
  with mine as (
    select pl.region, pl.country from profile_roots r join places pl on pl.id = r.place_id
    where r.profile_id = auth.uid() and r.position = 1
  )
  select e.id, mine.region,
         safe_count((select count(distinct i.profile_id) from event_interest i
                     join profile_roots pr on pr.profile_id = i.profile_id join places pl on pl.id = pr.place_id
                     where i.event_id = e.id and pl.region = mine.region and pl.country = mine.country))
  from unnest(p_ids[1:100]) as e(id), mine;
$$;

-- ───────── You tab lists ─────────
-- "My questions · Only you can see this list" (anonymous ones included: they're yours).
create or replace function my_questions(p_before timestamptz default null, p_limit int default 30)
returns table (id uuid, body text, topic text, is_anonymous boolean, answer_count bigint, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select q.id, q.body, q.topic, q.is_anonymous,
         (select count(*) from answers x join profiles xa on xa.id = x.author_id where x.question_id = q.id and not x.hidden and xa.suspended_at is null),
         q.created_at
  from questions q
  where q.author_id = auth.uid() and (p_before is null or q.created_at < p_before)
  order by q.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;

create or replace function my_counts() returns table (questions bigint, events bigint)
language sql stable security definer set search_path = public as $$
  select (select count(*) from questions where author_id = auth.uid()),
         (select count(*) from event_interest i join events e on e.id = i.event_id where i.profile_id = auth.uid() and e.starts_at > now());
$$;

-- ───────── permissions ─────────
-- Internal helpers (they don't check blocks themselves): only other functions call them.
revoke execute on function expire_hellos(), best_root(uuid, uuid), can_see_question(questions),
  shown_root_for(uuid, uuid), shared_roots(uuid, uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function expire_hellos() to service_role;
  end if;
end $$;
revoke execute on function set_show_on_people(boolean), roots_nearby(), search_questions(text, int, int), popular_searches(), question_detail(uuid), event_roots_interest(uuid[]),
  my_questions(timestamptz, int), my_counts() from public, anon;
grant execute on function set_show_on_people(boolean), roots_nearby(), search_questions(text, int, int), popular_searches(), question_detail(uuid), event_roots_interest(uuid[]),
  my_questions(timestamptz, int), my_counts() to authenticated;
