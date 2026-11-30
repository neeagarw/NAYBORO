-- Design review (Nov 29, night): events say where their link goes, and never show a made-up time.
--  * link_kind: 'organizer' (the organizer's own site), 'tickets' (a ticket seller) or 'guide' (a local event guide).
--    The card labels the link by it: Organizer site, Tickets, Event guide.
--  * Seeded events with only a date say "Time to be announced" (they showed 12:00 AM to 11:59 PM).
--  * Ali Wong Live: verified 8:00 PM, Ticketmaster link.
-- Same values as src/data/seed/events.json.
alter table events add column if not exists link_kind text not null default 'organizer'
  check (link_kind in ('organizer', 'tickets', 'guide'));

update events e set time_label = v.time, url = v.url, link_kind = v.link
from (values
  ('dfw-e-kartika-maasa-rudrabhishekam-20261130', '7:30 to 8:30 PM', 'https://cmdfw.org/events/kartika-maasa-monday-rudrabhishekam-4/', 'organizer'),
  ('dfw-e-karthika-masa-celebrations-20261109', 'Temple hours', 'https://dallashanuman.org/events/karthika-masa', 'organizer'),
  ('dfw-e-shiva-abhishekam-pradosham-20261205', '6:00 PM', 'https://www.dfwhindutemple.org/', 'organizer'),
  ('dfw-e-big-d-bhangra-competition-2026-20261205', '5:30 to 10:00 PM', 'https://www.eventbrite.com/e/big-d-bhangra-competition-2026-tickets-2004098049214', 'tickets'),
  ('dfw-e-chinmaya-mission-dfw-annual-banquet-20261205', 'Seating 4 PM, banquet 5 PM', 'https://cmdfw.org/events/cmdfw-annual-banquet/', 'organizer'),
  ('dfw-e-mata-ki-chowki-20261212', '5:00 PM', 'https://www.dfwhindutemple.org/', 'organizer'),
  ('dfw-e-gita-amrutham-family-workshop-gita-jayanti-20261212', '5 PM workshop; 6 to 8 PM Gita Amrutham', 'https://www.radhakrishnatemple.net/gita-jayanti/', 'organizer'),
  ('dfw-e-devi-ambaji-aradhana-20261213', '4:00 PM', 'https://www.dfwhindutemple.org/', 'organizer'),
  ('dfw-e-bhagavad-gita-jayanti-celebration-20261218', 'Fri 6 to 8:30 PM bhajans; Sat 9:30 AM parayanam; Sun 10:30 AM satsang + maha prasad, 4 PM kids show', 'https://www.radhakrishnatemple.net/gita-jayanti/', 'organizer'),
  ('dfw-e-ayyappa-pooja-mandala-season-20261219', '6:00 PM', 'https://www.dfwhindutemple.org/', 'organizer'),
  ('dfw-e-vaikunta-ekadashi-20261220', 'Time to be announced', 'https://www.dfwhindutemple.org/', 'organizer'),
  ('dfw-e-dfw-united-indian-christmas-2026-20261223', '5:00 to 10:00 PM', 'https://www.eventbrite.com/e/dfw-united-indian-christmas-2026-tickets-2003900830327', 'tickets'),
  ('dfw-e-sathyanarayana-puja-20261223', '6:30 PM', 'https://www.dfwhindutemple.org/', 'organizer'),
  ('dfw-e-spandana-music-dance-competitions-20270108', 'Time to be announced', 'https://dallashanuman.org/cultural-programs/spandana-competitions-2027', 'organizer'),
  ('dfw-e-imran-khan-live-in-dallas-20270123', '9:00 PM to 2:00 AM', 'https://events.sulekha.com/imran-khan-live-in-dallas-at-rayleigh-underground_event-in_irving-tx_403018', 'guide'),
  ('dfw-e-holiday-at-the-arboretum-12-days-of-christmas-20261111', 'Day 9 AM to 5 PM; night 5 to 10 PM', 'https://www.dallasarboretum.org/events-activities/holiday-at-the-arboretum/', 'organizer'),
  ('dfw-e-dallas-zoo-lights-20261113', '5:30 to 9 PM, select nights', 'https://www.dallaszoo.com/event/lights/', 'organizer'),
  ('dfw-e-christmas-in-the-square-20261120', '6 to 10 PM nightly', 'https://www.visitfrisco.com/blog/christmas-lights-in-frisco', 'guide'),
  ('dfw-e-cowboys-christmas-extravaganza-at-the-star-20261120', 'Fri and Sat at 6 PM', 'https://www.visitfrisco.com/blog/unwrap-some-holiday-fun-in-frisco', 'guide'),
  ('dfw-e-texas-christkindl-market-20261127', '11 AM to 8 PM', 'https://txchristkindlmarket.com/', 'organizer'),
  ('dfw-e-prairie-lights-20261126', '6 to 10 PM nightly', 'https://www.gptx.org/Community-Calendar/Prairie-Lights-2026', 'organizer'),
  ('dfw-e-ice-at-gaylord-texan-20261113', 'Time to be announced', 'https://tickets.gaylordtexan.com/eventperformances.asp?evt=243', 'tickets'),
  ('dfw-e-deerfield-holiday-lights-20261201', '7 to 10 PM weekdays; 7 to 11 PM weekends', 'https://thescoutguide.com/plano-frisco/editorial/2026-holiday-guide-events-pop-ups-tree-lightings-festive-things-to-do-in-dfw/', 'guide'),
  ('dfw-e-holly-jolly-celebration-tree-lighting-20261205', '4 to 8 PM; tree lighting + drone show 6 PM', 'https://thescoutguide.com/plano-frisco/editorial/2026-holiday-guide-events-pop-ups-tree-lightings-festive-things-to-do-in-dfw/', 'guide'),
  ('dfw-e-holiday-in-the-park-parade-of-lights-20261205', '5 to 9 PM; parade 6:45 PM', 'https://thescoutguide.com/plano-frisco/editorial/2026-holiday-guide-events-pop-ups-tree-lightings-festive-things-to-do-in-dfw/', 'guide'),
  ('dfw-e-red-white-merry-plano-holiday-parade-20261212', '2 to 3:30 PM', 'https://thescoutguide.com/plano-frisco/editorial/2026-holiday-guide-events-pop-ups-tree-lightings-festive-things-to-do-in-dfw/', 'guide'),
  ('dfw-e-the-trains-at-northpark-20261114', 'Mall hours', 'https://rmhdallas.org/event/the-trains-at-northpark/', 'organizer'),
  ('dfw-e-disney-descendants-zombies-camp-rock-worlds-collid-20261203', '7:00 PM (doors 5:30)', 'https://www.americanairlinescenter.com/events/detail/disney-descendants-worlds-collide', 'organizer'),
  ('dfw-e-grapevine-parade-of-lights-20261203', '7:00 PM', 'https://mommypoppins.com/dallas-kids/christmashanukkah/must-do-christmas-events-holiday-activities-dallas-kids', 'guide'),
  ('dfw-e-dallas-holiday-parade-20261205', 'Morning (from 8:30 AM)', 'https://www.visitdallas.com/events/dallas-holiday-parade/', 'guide'),
  ('dfw-e-klyde-warren-park-tree-lighting-20261205', '4 to 7 PM', 'https://www.visitdallas.com/blog/things-to-do-this-december/', 'guide'),
  ('dfw-e-ali-wong-live-20261205', '8:00 PM', 'https://www.ticketmaster.com/ali-wong-live-dallas-texas-12-05-2026/event/0C00650BA25B587B', 'tickets'),
  ('dfw-e-bmw-dallas-marathon-weekend-20261211', 'Fri 7 PM mile; Sat 8 AM 5K/10K; Sun 8 AM marathon + half', 'https://dallasmarathon.com', 'organizer'),
  ('dfw-e-holidays-with-the-dso-20261211', 'Various', 'https://www.visitdallas.com/blog/things-to-do-this-december/', 'guide'),
  ('dfw-e-trans-siberian-orchestra-the-ghosts-of-christmas-e-20261213', '3:00 PM & 7:30 PM', 'https://www.ticketmaster.com/transsiberian-orchestra-the-ghosts-of-christmas-dallas-texas-12-13-2026/event/0C00650E8C60591D', 'tickets'),
  ('dfw-e-matt-rife-stay-golden-world-tour-20261218', '8:00 PM', 'https://dickiesarena.com/event/2026-12-19-matt-rife/', 'organizer'),
  ('dfw-e-six-flags-holiday-in-the-park-20261121', 'Select dates', 'https://www.vonbk.com/post/best-christmas-holiday-events-dallas-2026', 'guide'),
  ('dfw-e-dallas-cowboys-vs-jacksonville-jaguars-20261227', '7:20 PM (NBC)', 'https://www.dallascowboys.com/schedule', 'organizer'),
  ('dfw-e-lone-star-nye-fireworks-at-reunion-tower-20261231', 'Fireworks at midnight', 'https://www.visitdallas.com/blog/things-to-do-this-december/', 'guide'),
  ('dfw-e-new-year-s-eve-with-the-dso-20261231', 'Evening', 'https://www.visitdallas.com/blog/things-to-do-this-december/', 'guide'),
  ('dfw-e-goodyear-cotton-bowl-classic-cfp-quarterfinal-20270101', 'Time to be announced', 'https://attstadium.com/events/goodyear-cotton-bowl-classic/', 'organizer'),
  ('dfw-e-dallas-cowboys-vs-new-york-giants-20270103', '12:00 PM (FOX)', 'https://www.dallascowboys.com/schedule', 'organizer'),
  ('dfw-e-addison-aglow-20261201', 'Various', 'https://mommypoppins.com/dallas-kids/christmashanukkah/must-do-christmas-events-holiday-activities-dallas-kids', 'guide'),
  ('dfw-e-galleria-dallas-christmas-tree-20261127', 'Mall hours', 'https://bucketlisters.com/inspiration/the-ultimate-dallas-winter-bucket-list', 'guide')
) as v(key, time, url, link)
where e.seed_key = v.key;

drop function if exists events_for_me(int);
drop view if exists event_feed;
-- Runs as its owner (like before), so interest counts stay whole; it lists published events only.
create view event_feed as
  select e.id, e.title, e.starts_at, e.ends_at, e.place_name, e.area_id, e.price_label, e.kind, e.host_name, e.url, e.created_at,
         safe_count((select count(*) from event_interest i where i.event_id = e.id)) as interested_count,
         exists (select 1 from event_interest i where i.event_id = e.id and i.profile_id = auth.uid()) as i_am_interested,
         e.time_label, e.city, e.free, e.icon, e.link_kind, e.address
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

create or replace function public.admin_seed_events(p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb; eid uuid; added int := 0; skipped int := 0; tz text := 'America/Chicago';
begin
  perform assert_admin();
  for r in select * from jsonb_array_elements(p_rows) loop
    if exists (select 1 from events where seed_key = r->>'key') then skipped := skipped + 1; continue; end if;
    insert into events (title, starts_at, ends_at, place_name, area_id, price_label, kind, host_name, url,
                        time_label, city, address, free, icon, description, published, seed_key, link_kind)
    values (r->>'title', ((r->>'start')::date + time '00:00') at time zone tz,
            ((r->>'end')::date + time '23:59:59') at time zone tz,
            r->>'venue',
            (select a.id from areas a where lower(a.name) = lower(r->>'city') and a.metro = (select code from metros where name ilike 'Dallas%' limit 1) order by a.id limit 1),
            r->>'price', r->>'kind', r->>'host', r->>'url',
            nullif(r->>'time', ''), r->>'city', nullif(r->>'address', ''), r->>'free', r->>'icon', nullif(r->>'description', ''),
            (r->>'publish')::boolean, r->>'key', coalesce(nullif(r->>'link', ''), 'organizer'))
    returning id into eid;
    if coalesce(r->>'note', '') <> '' then insert into event_notes values (eid, r->>'note'); end if;
    added := added + 1;
  end loop;
  return jsonb_build_object('added', added, 'skipped', skipped,
    'waiting', (select count(*) from events where seed_key is not null and not published));
end $function$;

-- A link the team pastes in Admin › Seed content is the organizer's own page ("Organizer's page" field).
create or replace function admin_publish_event(p_id uuid, p_url text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_admin();
  if nullif(btrim(p_url), '') is not null and p_url !~* '^https://' then raise exception 'The link must start with https://'; end if;
  update events set url = coalesce(nullif(btrim(p_url), ''), url),
                    link_kind = case when nullif(btrim(p_url), '') is not null then 'organizer' else link_kind end
  where id = p_id;
  if (select url from events where id = p_id) !~* '^https://' then raise exception 'Add the organizer''s https:// link first.'; end if;
  update events set published = true where id = p_id;
  delete from event_notes where event_id = p_id;
end $$;
