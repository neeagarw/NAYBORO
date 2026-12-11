-- Feed cards end with  ♡ likes · 💬 answers · Share  (design, Dec 11). Liking a question is new: like answers'
-- "Helpful", one row per person, counted with one batched call. Counts are plain totals of likes (not a group of
-- people by roots or interests), so the "never below 5" rule doesn't apply; who liked is never shown.
create table if not exists question_likes (
  question_id uuid not null references questions(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (question_id, profile_id)
);
create index if not exists question_likes_profile_idx on question_likes (profile_id);
alter table question_likes enable row level security;
drop policy if exists "likes: your own" on question_likes;
create policy "likes: your own" on question_likes for select to authenticated using (profile_id = auth.uid());
-- writes only through toggle_question_like()

-- Like or unlike a question you can see (not your own). Returns the new state.
create or replace function toggle_question_like(p_question uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from profiles where id = me and suspended_at is not null) then
    raise exception 'Your account is paused. Contact us if you think this is a mistake.';
  end if;
  if not exists (select 1 from questions q where q.id = p_question and q.author_id <> me and not q.hidden
                 and q.created_at <= now() and can_see_question(q)) then
    raise exception 'You can''t like this question.';
  end if;
  delete from question_likes where question_id = p_question and profile_id = me;
  if found then return false; end if;
  insert into question_likes (question_id, profile_id) values (p_question, me);
  return true;
end $$;
revoke execute on function toggle_question_like(uuid) from public, anon;
grant execute on function toggle_question_like(uuid) to authenticated;

-- Likes and answer counts for up to 50 questions you can see, in one call (the feed batches its cards).
create or replace function question_counts_for(qids uuid[])
returns table (question_id uuid, like_count bigint, i_liked boolean, answer_count bigint)
language sql stable security definer set search_path = public as $$
  select q.id,
         (select count(*) from question_likes l join profiles p on p.id = l.profile_id
           where l.question_id = q.id and p.suspended_at is null),
         exists (select 1 from question_likes l where l.question_id = q.id and l.profile_id = auth.uid()),
         (select count(*) from answers a join profiles p on p.id = a.author_id
           where a.question_id = q.id and not a.hidden and a.created_at <= now() and p.suspended_at is null
             and not is_blocked(auth.uid(), a.author_id))
  from questions q
  where auth.uid() is not null and q.id = any(qids[1:50]) and not q.hidden and q.created_at <= now() and can_see_question(q);
$$;
revoke execute on function question_counts_for(uuid[]) from public, anon;
grant execute on function question_counts_for(uuid[]) to authenticated;
