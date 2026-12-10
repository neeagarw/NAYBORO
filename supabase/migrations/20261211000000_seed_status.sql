-- Admin › Seed content counted seeded questions straight from `questions`, which is owner-only under RLS,
-- so it always said "Not imported yet". This admin-only function counts them, and how many are live.
create or replace function admin_seed_status()
returns table (questions int, live int, answers int, live_answers int, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_admin();
  return query
    select (select count(*)::int from questions where seed_key is not null),
           (select count(*)::int from questions where seed_key is not null and not hidden and created_at <= now()),
           (select count(*)::int from answers a join questions q on q.id = a.question_id where q.seed_key is not null),
           (select count(*)::int from answers a join questions q on q.id = a.question_id where q.seed_key is not null and not a.hidden and a.created_at <= now()),
           (select max(created_at) from questions where seed_key is not null);
end $$;
revoke execute on function admin_seed_status() from public, anon;
grant execute on function admin_seed_status() to authenticated;
