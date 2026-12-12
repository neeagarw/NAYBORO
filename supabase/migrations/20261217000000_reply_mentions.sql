-- @mentions in replies (Dec 12). Typing @ in a reply now lists the same people as in an answer, plus anyone who
-- has replied in that question. A mention in a reply is saved with reply_id and the person sees
-- "X mentioned you" in Activity. The answer's author is already told by the reply itself, so they get no second note.

alter table mentions add column if not exists reply_id uuid references answer_replies(id) on delete cascade;
-- One person can now be mentioned in an answer and in several replies to it: one row each.
alter table mentions drop constraint if exists mentions_answer_id_mentioned_id_key;
create unique index if not exists mentions_answer_once on mentions (answer_id, mentioned_id) where reply_id is null;
create unique index if not exists mentions_reply_once on mentions (reply_id, mentioned_id) where reply_id is not null;
create index if not exists mentions_reply_idx on mentions (reply_id);

-- add_mentions checks "already mentioned in this answer"; keep that to the answer itself, not its replies.
create or replace function add_mentions(p_answer uuid, p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare
  qid uuid;
  n int := 0;
  pid uuid;
begin
  select a.question_id into qid from answers a where a.id = p_answer and a.author_id = auth.uid() and not a.hidden;
  if qid is null then raise exception 'You can only mention people in your own answer.'; end if;
  for pid in select distinct unnest(p_ids[1:5]) loop
    if exists (select 1 from mention_candidates(qid) c where c.id = pid)
       and not exists (select 1 from mentions m where m.answer_id = p_answer and m.reply_id is null and m.mentioned_id = pid) then
      insert into mentions (question_id, answer_id, author_id, mentioned_id) values (qid, p_answer, auth.uid(), pid);
      insert into notifications (recipient_id, kind, actor_id, ref_id, sent_at) values (pid, 'mention', auth.uid(), qid, now());
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function add_mentions(uuid, uuid[]) from public, anon;
grant execute on function add_mentions(uuid, uuid[]) to authenticated;

-- Who you can @mention: the asker (named), answerers and now repliers, minus you, blocks and paused accounts.
create or replace function mention_candidates(p_question uuid)
returns table (id uuid, display_name text, photo_path text)
language sql stable security definer set search_path = public as $$
  with people as (
    select q.author_id as pid from questions q
    where q.id = p_question and not q.is_anonymous and not q.hidden and q.created_at <= now()
    union
    select a.author_id from answers a
    where a.question_id = p_question and not a.hidden and a.created_at <= now()
    union
    select r.author_id from answer_replies r
    where r.question_id = p_question and not r.hidden
  ),
  allowed as (select 1 from questions q where q.id = p_question and can_see_question(q))
  select p.id, p.first_name || coalesce(' ' || upper(left(p.last_name, 1)) || '.', ''), p.photo_path
  from people x join profiles p on p.id = x.pid
  where auth.uid() is not null and p.id <> auth.uid() and p.suspended_at is null
    and not is_blocked(auth.uid(), p.id)
    and exists (select 1 from allowed)
  order by 2
  limit 50;
$$;
revoke execute on function mention_candidates(uuid) from public, anon;
grant execute on function mention_candidates(uuid) to authenticated;

-- Save the mentions in your reply (up to 5). Anyone not allowed, and the answer's author, is skipped.
create or replace function add_reply_mentions(p_reply uuid, p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
  pid uuid;
begin
  select x.id, x.answer_id, x.question_id, a.author_id as answer_author into r
  from answer_replies x join answers a on a.id = x.answer_id
  where x.id = p_reply and x.author_id = auth.uid() and not x.hidden;
  if r.id is null then raise exception 'You can only mention people in your own reply.'; end if;
  for pid in select distinct unnest(p_ids[1:5]) loop
    if pid <> r.answer_author
       and exists (select 1 from mention_candidates(r.question_id) c where c.id = pid)
       and not exists (select 1 from mentions m where m.reply_id = p_reply and m.mentioned_id = pid) then
      insert into mentions (question_id, answer_id, reply_id, author_id, mentioned_id) values (r.question_id, r.answer_id, p_reply, auth.uid(), pid);
      insert into notifications (recipient_id, kind, actor_id, ref_id, sent_at) values (pid, 'mention', auth.uid(), r.question_id, now());
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function add_reply_mentions(uuid, uuid[]) from public, anon;
grant execute on function add_reply_mentions(uuid, uuid[]) to authenticated;
