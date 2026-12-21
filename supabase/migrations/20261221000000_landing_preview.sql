-- Dec 21 review: the logged-out home page shows honest proof that Nayboro is real: one question from the Nayboro
-- Team's starters with the Team's own answers (never a member's words or name: signed-out visitors see only staff),
-- and the next curated event in Dallas-Fort Worth. No member counts (Neeraj: no "be one of the first").
create or replace function landing_preview() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    -- the launch metro's time zone, for the event's date line
    'timezone', (select m.timezone from profiles t join areas a2 on a2.id = t.area_id join metros m on m.code = a2.metro where t.is_team order by t.created_at limit 1),
    'question', (
      select jsonb_build_object('body', q.body, 'topic', q.topic, 'answers', coalesce((
        select jsonb_agg(jsonb_build_object('name', p.first_name || coalesce(' ' || upper(left(p.last_name, 1)) || '.', ''), 'body', a.body) order by a.created_at)
        from answers a join profiles p on p.id = a.author_id
        where a.question_id = q.id and p.is_team and a.created_at <= now()), '[]'))
      from questions q join profiles qp on qp.id = q.author_id
      where q.seed_key in ('top30-10', 'top30-1', 'top30-13', 'top30-28') and qp.is_team and q.created_at <= now()
        and not q.is_anonymous
        and (select count(*) from answers a join profiles p on p.id = a.author_id where a.question_id = q.id and p.is_team and a.created_at <= now()) >= 2
      order by array_position(array['top30-10', 'top30-1', 'top30-13', 'top30-28'], q.seed_key) limit 1),
    'event', (
      select jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'place_name', e.place_name,
                                'price_label', e.price_label, 'kind', e.kind, 'icon', e.icon)
      from events e left join areas ar on ar.id = e.area_id
      where e.published and coalesce(e.ends_at, e.starts_at) > now()
        -- the Team's own metro (the launch metro), not a hard-coded code
        and (ar.metro is null or ar.metro = (select a2.metro from profiles t join areas a2 on a2.id = t.area_id where t.is_team order by t.created_at limit 1))
      order by e.starts_at limit 1));
$$;
revoke execute on function landing_preview() from public;
grant execute on function landing_preview() to anon, authenticated;
