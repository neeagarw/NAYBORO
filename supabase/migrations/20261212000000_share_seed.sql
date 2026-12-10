-- Share the seeded questions that haven't gone live yet across the whole Nayboro Team, so members added after
-- the import (Rohan, Sneha) post too. Live posts never change author. Each upcoming question goes to the team
-- member with the fewest seeded questions so far; its seeded answers go to other members (never the asker,
-- never the same person twice). Changing author_id fires no triggers (they run on insert only).
create or replace function admin_share_seed()
returns table (moved_questions int, moved_answers int)
language plpgsql security definer set search_path = public as $$
declare
  team uuid[];
  n int;
  q record;
  a record;
  counts jsonb := '{}';
  pick uuid;
  asker_i int;
  k int;
  mq int := 0;
  ma int := 0;
begin
  perform assert_admin();
  select array_agg(id order by created_at, id) into team from profiles where is_team and suspended_at is null;
  n := coalesce(array_length(team, 1), 0);
  if n < 3 then raise exception 'Add at least 3 team accounts first.'; end if;
  -- Running totals start from what's already live (those stay as they are).
  select coalesce(jsonb_object_agg(t, (select count(*) from questions where seed_key is not null and author_id = t and created_at <= now())), '{}')
    into counts from unnest(team) t;
  for q in select id, author_id from questions where seed_key is not null and created_at > now() order by created_at, id loop
    select t into pick from unnest(team) with ordinality u(t, o) order by (counts->>t::text)::int, o limit 1;
    counts := jsonb_set(counts, array[pick::text], to_jsonb((counts->>pick::text)::int + 1));
    if pick <> q.author_id then
      update questions set author_id = pick where id = q.id; mq := mq + 1;
    end if;
    asker_i := array_position(team, pick);
    k := 0;
    for a in select id, author_id from answers where question_id = q.id and seed_key is not null order by created_at, id loop
      k := k + 1;   -- 1st answer: the next member after the asker, 2nd: the one after that
      if team[((asker_i - 1 + k) % n) + 1] <> a.author_id then
        update answers set author_id = team[((asker_i - 1 + k) % n) + 1] where id = a.id; ma := ma + 1;
      end if;
    end loop;
  end loop;
  return query select mq, ma;
end $$;
revoke execute on function admin_share_seed() from public, anon;
grant execute on function admin_share_seed() to authenticated;
