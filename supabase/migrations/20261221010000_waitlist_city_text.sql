-- Waitlist: keep the typed city for "Another city" sign-ups (P0-2, Dec 21 fix pack).
-- The DFW select resolves to an area server-side; a typed city with no matching area
-- (a place Nayboro has not opened, or a spelling search cannot match) is stored as
-- city_text so the "open next" demand is never lost. City only, never an address.
alter table waitlist add column if not exists city_text text check (char_length(city_text) <= 120);

-- join_waitlist gains p_city_text (defaulted, so existing 6-argument callers keep working).
-- The old 6-argument function is dropped first: two overloads would make calls ambiguous.
drop function if exists join_waitlist(text, text, bigint, bigint, text, text);

create or replace function join_waitlist(p_email text, p_hometown text, p_place bigint, p_area bigint, p_ref text, p_ip_hash text, p_city_text text default null)
returns table (ref_code text, city text, metro_name text, people_in_metro bigint, already boolean)
language plpgsql security definer set search_path = public as $$
declare
  w waitlist;
  m text := (select a.metro from areas a where a.id = p_area);
  was boolean := false;
begin
  if p_ip_hash is not null and (select count(*) from waitlist x where x.ip_hash = p_ip_hash and x.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many sign-ups from this network. Please try again in an hour.';
  end if;
  select * into w from waitlist x where lower(x.email) = lower(btrim(p_email));
  if found then
    was := true;
  else
    insert into waitlist (email, hometown, place_id, area_id, metro, city_text, referred_by, ip_hash)
    values (lower(btrim(p_email)), nullif(btrim(p_hometown), ''), p_place, p_area, m,
            nullif(left(btrim(p_city_text), 120), ''),
            (select x.ref_code from waitlist x where x.ref_code = lower(btrim(p_ref))), p_ip_hash)
    returning * into w;
  end if;
  return query
  select w.ref_code, coalesce(a.name || ', ' || a.state, w.city_text), mt.name,
         safe_count((select count(*) from waitlist x where x.metro = w.metro)), was
  from (select 1) one left join areas a on a.id = w.area_id left join metros mt on mt.code = w.metro;
end;
$$;

revoke execute on function join_waitlist(text, text, bigint, bigint, text, text, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function join_waitlist(text, text, bigint, bigint, text, text, text) to service_role;
  end if;
end $$;

-- Admin list: a typed city shows when no area matched.
create or replace function admin_waitlist()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_admin();
  return jsonb_build_object(
    'mode', site_mode(),
    'total', (select count(*) from waitlist),
    'last_7_days', (select count(*) from waitlist where created_at > now() - interval '7 days'),
    'by_metro', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (
        select coalesce(m.name, 'City not given') as metro, count(*) as n from waitlist w left join metros m on m.code = w.metro
        group by m.name order by count(*) desc limit 50) x),
    'recent', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
        select w.email, w.first_name, w.hometown, coalesce(a.name || ', ' || a.state, w.city_text) as city, m.name as metro, w.created_at,
               (select count(*) from waitlist r where r.referred_by = w.ref_code) as invited
        from waitlist w left join areas a on a.id = w.area_id left join metros m on m.code = w.metro
        order by w.created_at desc limit 500) x),
    'beta', (select coalesce(jsonb_agg(b.email order by b.added_at desc), '[]') from beta_testers b)
  );
end;
$$;
