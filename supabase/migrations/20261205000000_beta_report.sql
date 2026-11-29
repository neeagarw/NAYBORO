-- Beta report, Nov 28 (rounds 5-6): screens that disagreed with each other.
--  * Activity's "New people from <state> joined" counted people that People never shows (already chatting, hidden,
--    hidden from People). It now counts exactly what the "Same hometown" filter lists; my_root_counts matches too.
--  * An accepted hi now opens the chat with the hi's text, and existing empty chats get their hi back.
--  * my_chats says whether you've opened a chat (so "New chat" clears once you have).
--  * Suggested searches are only offered when they find something.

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

create or replace function public.my_root_counts()
 RETURNS TABLE(city text, city_count bigint, region text, region_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select a.metro from profiles p join areas a on a.id = p.area_id where p.id = auth.uid()),
  mine as (select pl.* from profile_roots r join places pl on pl.id = r.place_id where r.profile_id = auth.uid() and r.position = 1),
  others as (
    select p.id, p.root_level, bool_or(pl.id = (select id from mine)) as same_city
    from me join areas a on a.metro = me.metro join profiles p on p.area_id = a.id
    join profile_roots r on r.profile_id = p.id join places pl on pl.id = r.place_id
    where p.id <> auth.uid() and p.onboarded_at is not null and p.suspended_at is null
      and pl.region = (select region from mine) and pl.country = (select country from mine)
      and p.show_on_people
      and not is_blocked(auth.uid(), p.id)
      and not exists (select 1 from hidden_suggestions h where h.profile_id = auth.uid() and h.hidden_id = p.id)
      and not exists (select 1 from conversation_members x join conversation_members y on y.conversation_id = x.conversation_id
                      where x.profile_id = auth.uid() and y.profile_id = p.id)
      and not exists (select 1 from hellos h where h.from_id = auth.uid() and h.to_id = p.id and h.status = 'pending')
    group by p.id, p.root_level
  )
  select mine.city,
         safe_count((select count(*) from others o where o.root_level = 'city' and o.same_city)),
         mine.region,
         safe_count((select count(*) from others o where o.root_level in ('city', 'state')))
  from mine;
$function$;

drop function if exists my_chats(int, int);
create function public.my_chats(p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(conversation_id uuid, other_id uuid, display_name text, photo_path text, last_body text, last_from_me boolean, last_at timestamp with time zone, unread boolean, muted boolean, opened boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select m.conversation_id, o.profile_id,
         op.first_name || coalesce(' ' || upper(left(op.last_name, 1)) || '.', ''), op.photo_path,
         lm.body, lm.sender_id = auth.uid(), coalesce(lm.created_at, c.created_at),
         coalesce(lm.sender_id <> auth.uid() and lm.created_at > m.last_read_at, false), m.muted,
         m.last_read_at > c.created_at + interval '2 seconds'
  from conversation_members m
  join conversations c on c.id = m.conversation_id
  join conversation_members o on o.conversation_id = m.conversation_id and o.profile_id <> m.profile_id
  join profiles op on op.id = o.profile_id and op.suspended_at is null
  left join lateral (select x.body, x.sender_id, x.created_at from messages x
                     where x.conversation_id = m.conversation_id order by x.created_at desc, x.id desc limit 1) lm on true
  where m.profile_id = auth.uid() and not is_blocked(auth.uid(), o.profile_id)
  order by coalesce(lm.created_at, c.created_at) desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$function$;
grant execute on function my_chats(int, int) to authenticated;

create or replace function public.accept_hello(h uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  row  hellos;
  conv uuid;
begin
  select * into row from hellos where id = h and to_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'hello not found'; end if;
  if is_blocked(row.from_id, row.to_id) then raise exception 'blocked'; end if;

  update hellos set status = 'accepted', responded_at = now() where id = h;
  insert into conversations (hello_id) values (h) returning id into conv;
  insert into conversation_members (conversation_id, profile_id)
    values (conv, row.from_id), (conv, row.to_id);
  -- The hi they wrote opens the chat, so you both see why you connected.
  if coalesce(btrim(row.message), '') <> '' then
    insert into messages (conversation_id, sender_id, body, created_at) values (conv, row.from_id, row.message, row.created_at);
  end if;
  return conv;
end;
$function$;

create or replace function public.popular_searches()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Only suggest searches that find something for this person (a suggestion that finds nothing teaches people
  -- that search is broken).
  select coalesce(jsonb_agg(t.term order by t.n), '[]'::jsonb)
  from jsonb_array_elements_text(coalesce((select value from app_settings where key = 'popular_searches'), '[]'::jsonb))
       with ordinality as t(term, n)
  where exists (select 1 from search_questions(t.term, 0, 1));
$function$;

-- Chats accepted before this change: put the hi back as the first message (only where the chat is still empty).
insert into messages (conversation_id, sender_id, body, created_at)
select c.id, h.from_id, h.message, h.created_at
from conversations c join hellos h on h.id = c.hello_id
where coalesce(btrim(h.message), '') <> ''
  and not exists (select 1 from messages m where m.conversation_id = c.id)
  and not exists (select 1 from profiles p where p.id = h.from_id and p.suspended_at is not null);   -- guard_write refuses paused senders
