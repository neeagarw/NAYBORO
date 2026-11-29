-- Round 11 (Nov 29):
--  * One answer per person per question: a second answer is refused (the app offers "Edit your answer" instead).
--    Answers already in the data are left alone.
--  * The feed has a fixed order: newest first, then by id (two questions from the same moment no longer swap).
--  * my_topic_counts(): how many questions each topic has for this person, so Explore shows only topic chips that
--    lead somewhere. Same visibility rules as questions_for_me.

create or replace function one_answer_each()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not new.hidden and exists (select 1 from answers a where a.question_id = new.question_id and a.author_id = new.author_id and not a.hidden) then
    raise exception 'You already answered this question. Edit your answer instead.';
  end if;
  return new;
end;
$$;
drop trigger if exists one_answer_each on answers;
create trigger one_answer_each before insert on answers for each row execute function one_answer_each();
create index if not exists answers_question_author on answers (question_id, author_id);

create or replace function public.questions_for_me(p_topic text DEFAULT NULL::text, p_unanswered boolean DEFAULT false, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 20, p_q text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, body text, details text, topic text, is_anonymous boolean, author_id uuid, author_name text, area_label text, is_mine boolean, answer_count bigint, created_at timestamp with time zone, author_photo text, edited_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
         q.created_at,
         case when q.is_anonymous then null else au.photo_path end,
         q.edited_at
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
  order by q.created_at desc, q.id desc
  limit least(greatest(p_limit, 1), 50);
$function$;

create or replace function my_topic_counts()
returns table (topic text, n bigint)
language sql stable security definer set search_path = public
as $function$
  with me as (
    select a.id, a.name, a.metro, a.lat, a.lng, m.near_km
    from profiles p join areas a on a.id = p.area_id join metros m on m.code = a.metro where p.id = auth.uid()
  ), metro_areas as (
    select a.id from areas a join me on a.metro = me.metro
  ), near_areas as (
    select a.id from areas a join me on a.metro = me.metro
    where 6371 * 2 * asin(sqrt(power(sin(radians(a.lat - me.lat) / 2), 2)
          + cos(radians(me.lat)) * cos(radians(a.lat)) * power(sin(radians(a.lng - me.lng) / 2), 2))) <= me.near_km
  )
  select q.topic, count(*)
  from questions q
  join profiles au on au.id = q.author_id
  left join areas qa on qa.id = q.area_id
  where not q.hidden and au.suspended_at is null
    and (q.author_id = auth.uid()
      or (q.scope = 'near'  and q.area_id in (select id from near_areas))
      or (q.scope = 'metro' and q.area_id in (select id from metro_areas))
      or (q.scope = 'other' and lower(q.target_city) = lower((select name from me))))
    and not is_blocked(auth.uid(), q.author_id)
    and not exists (select 1 from hidden_questions h where h.profile_id = auth.uid() and h.question_id = q.id)
  group by q.topic;
$function$;
revoke execute on function my_topic_counts() from public, anon;
grant execute on function my_topic_counts() to authenticated;
