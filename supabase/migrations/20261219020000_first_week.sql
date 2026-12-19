-- Dec 19 review ("at zero users, only 4 must-fix"):
-- 1. "Someone from your state joined near you" email (kind 'neighbor'): the reason to come back while it's quiet.
-- 2. Personal invite links: every member has an invite code; whoever joins through it is remembered (referred_by).
-- 3. first_actions(): what the after-setup screen offers (say hi to someone from home, answer a question, invite).
-- 4. team_ids(): Team accounts' posts are labelled "Nayboro Team" in the feed (they were only badged on profiles).

-- ───────── 1. New-neighbor alerts ─────────
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind = any (array['hello', 'accepted', 'answer', 'helpful', 'mention', 'reply', 'neighbor']));
create index if not exists notifications_recipient_kind_time on notifications (recipient_id, kind, created_at desc);

-- When someone finishes setup, members in the same metro who share a home state hear about it (by email, under the
-- "New people from home" switch). Only if the newcomer shows on People and shows at least their state (rule 3: the
-- email says "from Gujarat", never finer, and never for a hidden or country-only hometown). At most one such email a
-- day per person. Deferred to the end of the transaction: save_profile writes the hometowns after the profile row.
create or replace function notify_new_neighbor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('nayboro.seeding', true) = 'on' then return null; end if;
  if new.onboarded_at is null then return null; end if;
  if tg_op = 'UPDATE' then
    if old.onboarded_at is not null then return null; end if;
  end if;
  if not new.show_on_people or new.is_team or new.suspended_at is not null or new.root_level not in ('city', 'state') then return null; end if;
  insert into notifications (recipient_id, kind, actor_id, ref_id)
  select distinct p.id, 'neighbor', new.id, null::uuid
  from areas mine
  join areas a on a.metro = mine.metro
  join profiles p on p.area_id = a.id
  where mine.id = new.area_id
    and p.id <> new.id and p.onboarded_at is not null and p.suspended_at is null
    and exists (select 1 from profile_roots r join places pl on pl.id = r.place_id
                join profile_roots nr on nr.profile_id = new.id join places npl on npl.id = nr.place_id
                where r.profile_id = p.id and pl.region = npl.region and pl.country = npl.country)
    and not is_blocked(p.id, new.id)
    and not exists (select 1 from notifications x where x.recipient_id = p.id and x.kind = 'neighbor'
                    and x.created_at > now() - interval '20 hours');
  return null;
end $$;
drop trigger if exists notify_new_neighbor on profiles;
create constraint trigger notify_new_neighbor after insert or update of onboarded_at on profiles
  deferrable initially deferred for each row execute function notify_new_neighbor();

-- The sender: the 'neighbor' line says who, from which state (the one the two share, at most as fine as the
-- newcomer chose) and near which city; the button opens their profile.
create or replace function claim_notifications(p_limit int default 100)
returns table (id bigint, recipient_id uuid, email text, first_name text, kind text,
               actor_name text, detail text, link_path text)
language plpgsql security definer set search_path = public, auth as $$
begin
  return query
  with picked as (
    update notifications n set sent_at = now()
    where n.id in (select x.id from notifications x where x.sent_at is null
                   and x.created_at > now() - interval '2 days' order by x.id limit p_limit for update skip locked)
    returning n.*
  )
  select p.id, p.recipient_id, u.email::text, r.first_name, p.kind,
         a.first_name || coalesce(' ' || upper(left(a.last_name, 1)) || '.', ''),
         case p.kind
           when 'hello'    then (select h.message from hellos h where h.id = p.ref_id)
           when 'accepted' then null
           when 'answer'   then (select q.body from questions q where q.id = p.ref_id)
           when 'neighbor' then (select pl.region from profile_roots nr join places pl on pl.id = nr.place_id
                                 where nr.profile_id = p.actor_id
                                   and exists (select 1 from profile_roots rr join places rp on rp.id = rr.place_id
                                               where rr.profile_id = p.recipient_id and rp.region = pl.region and rp.country = pl.country)
                                 order by nr.position limit 1)
                                || E'\t' || (select ar.name from areas ar where ar.id = a.area_id) end,
         case p.kind
           when 'hello'    then '/chats'
           when 'accepted' then coalesce('/chats/' || (select c.id::text from conversations c where c.hello_id = p.ref_id), '/chats')
           when 'answer'   then '/explore'
           when 'neighbor' then '/p/' || p.actor_id::text end
  from picked p
  join profiles r on r.id = p.recipient_id
  join auth.users u on u.id = p.recipient_id
  left join profiles a on a.id = p.actor_id
  where r.email_alerts and r.suspended_at is null and u.email is not null
    and p.kind in ('hello', 'accepted', 'answer', 'neighbor')
    and ((p.kind = 'answer' and r.alert_answers) or (p.kind in ('hello', 'accepted') and r.alert_hellos)
         or (p.kind = 'neighbor' and r.alert_new_people and a.show_on_people and a.root_level in ('city', 'state')))
    and (a.id is null or a.suspended_at is null)
    and not is_blocked(p.recipient_id, p.actor_id);
end;
$$;
revoke execute on function claim_notifications(int) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function claim_notifications(int) to service_role;
  end if;
end $$;

-- ───────── 2. Personal invite links ─────────
alter table profiles add column if not exists invite_code text unique;
alter table profiles add column if not exists referred_by uuid references profiles on delete set null;
create index if not exists profiles_referred_by on profiles (referred_by) where referred_by is not null;
comment on column profiles.invite_code is 'Personal invite link /r/<code>. Made on first use.';
comment on column profiles.referred_by is 'Who invited this member (their personal link), for counting invites that joined.';

-- Your code (made the first time you ask). Eight letters and digits, no look-alikes.
create or replace function my_invite_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select invite_code into c from profiles where id = auth.uid();
  if c is not null then return c; end if;
  loop
    c := (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 8));
    begin
      update profiles set invite_code = c where id = auth.uid() and invite_code is null;
      exit;
    exception when unique_violation then null;   -- taken: try another
    end;
  end loop;
  return (select invite_code from profiles where id = auth.uid());
end $$;

-- Called once after setup with the code the visitor arrived with. Unknown codes (or waitlist codes) are ignored,
-- your own code doesn't count, and the first inviter stays.
create or replace function claim_invite(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  if auth.uid() is null or p_code is null then return; end if;
  select id into who from profiles where invite_code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
  if who is null or who = auth.uid() then return; end if;
  update profiles set referred_by = who where id = auth.uid() and referred_by is null;
end $$;

-- ───────── 3. The after-setup screen ─────────
-- Up to 3 people from People (same ranking and privacy as People), one question worth answering (not yours, fewest
-- answers first, then newest), your invite code, and what the alert promise should name (your home state and city).
create or replace function first_actions() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  return jsonb_build_object(
    'people', coalesce((select jsonb_agg(to_jsonb(x)) from (
        select id, display_name, photo_path, area_name, shown_root, roots_match, shared_interests
        from people_for_me(null, 3, 0)) x), '[]'),
    'question', (select to_jsonb(q) from (
        select id, body, topic, answer_count from questions_for_me(null, false, null, 40, null)
        where not is_mine order by answer_count, created_at desc limit 1) q),
    'invite_code', my_invite_code(),
    'region', (select pl.region from profile_roots r join places pl on pl.id = r.place_id where r.profile_id = me order by r.position limit 1),
    'city', (select a.name from profiles p join areas a on a.id = p.area_id where p.id = me));
end $$;

-- ───────── 4. Team label ─────────
-- The real Nayboro Team accounts (already badged on their profiles), so the feed can label their posts.
create or replace function team_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from profiles where is_team and suspended_at is null;
$$;
comment on column profiles.is_team is 'Real Nayboro team member: a "Nayboro Team" badge on their profile and their posts (Dec 19).';

revoke execute on function my_invite_code(), claim_invite(text), first_actions(), team_ids() from public, anon;
grant execute on function my_invite_code(), claim_invite(text), first_actions(), team_ids() to authenticated;
revoke execute on function notify_new_neighbor() from public, anon, authenticated;
