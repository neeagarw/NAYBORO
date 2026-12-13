-- The event page (Events design handoff, Dec 13): one event with everything the list leaves out
-- (description, address, host, organizer link). Same rules as the list: signed in, published, your metro,
-- not over yet. Interest stays a safe count (5+) as in event_feed.

create or replace function event_detail(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(f) || jsonb_build_object('description', ev.description)
  from event_feed f
  join events ev on ev.id = f.id
  left join areas a on a.id = f.area_id
  where f.id = p_id
    and coalesce(f.ends_at, f.starts_at + interval '3 hours') > now()
    and (a.metro is null or a.metro = (me_area()).metro);
$$;
revoke execute on function event_detail(uuid) from public, anon;
grant execute on function event_detail(uuid) to authenticated;
