-- Dec 19 (Neeraj asked): backdate the Team's 30 starter questions over the past two weeks, so the feed doesn't read
-- "Just now" × 30. An exception to the seed rule "never backdated", for these 30 only.
-- Questions: 8 AM to 9 PM Dallas time, spread across 14 days up to today; answered ones older, the 5 with no
-- answers among the newest. Each reply keeps after its question and before now.
do $$
declare
  tz text := 'America/Chicago';
  n int := (select count(*) from questions where seed_key like 'top30-%');
  q record; a record; i int := 0; k int; t timestamptz; at_ timestamptz;
begin
  if n = 0 then return; end if;
  for q in select x.id from questions x where x.seed_key like 'top30-%'
           order by not exists (select 1 from answers y where y.question_id = x.id), random() loop
    t := (((now() at time zone tz)::date - (13 - (i * 14 / n)) + time '08:00') at time zone tz)
         + make_interval(mins => (random() * 780)::int);
    if t > now() - interval '40 minutes' then t := now() - interval '40 minutes' - make_interval(mins => (random() * 120)::int); end if;
    update questions set created_at = t where id = q.id;
    at_ := t; k := 0;
    for a in select id from answers where question_id = q.id and seed_key is not null order by seed_key loop
      k := k + 1;
      at_ := at_ + make_interval(mins => case when k = 1 then 20 + (random() * 400)::int else 30 + (random() * 900)::int end);
      if at_ > now() - interval '5 minutes' then at_ := t + (now() - interval '5 minutes' - t) * (k::float / 4); end if;
      update answers set created_at = at_ where id = a.id;
    end loop;
    i := i + 1;
  end loop;
end $$;
