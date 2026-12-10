-- Events: "Near me" replaces the "Free" chip (design feedback, Dec 10). An event is near you when its city is
-- within your metro's near_km of your city (city centre to city centre; the same rule as "near" questions).
-- Only true/false leaves the database: never a distance or a position (product rule 2).
drop function if exists events_for_me(int);
drop view if exists event_feed;
create view event_feed as
  select e.id, e.title, e.starts_at, e.ends_at, e.place_name, e.area_id, e.price_label, e.kind, e.host_name, e.url, e.created_at,
         safe_count((select count(*) from event_interest i where i.event_id = e.id)) as interested_count,
         exists (select 1 from event_interest i where i.event_id = e.id and i.profile_id = auth.uid()) as i_am_interested,
         e.time_label, e.city, e.free, e.icon, e.link_kind, e.address,
         coalesce((
           select 6371 * 2 * asin(sqrt(power(sin(radians(ea.lat - ma.lat) / 2), 2)
                  + cos(radians(ma.lat)) * cos(radians(ea.lat)) * power(sin(radians(ea.lng - ma.lng) / 2), 2))) <= m.near_km
           from areas ea, profiles p join areas ma on ma.id = p.area_id join metros m on m.code = ma.metro
           where ea.id = e.area_id and p.id = auth.uid() and ea.metro = ma.metro
         ), false) as near_me
  from events e
  where auth.uid() is not null and e.published;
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
