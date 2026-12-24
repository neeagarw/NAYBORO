-- RLS attack probe (Dec 23, 2026): a signed-in user must not read or write
-- another user's private rows, and anon must read nothing private.
-- Run after privacy_checks.sql (reuses its users: 1111=Neeraj, 2222=Rohit, 3333=Aman).
\set ON_ERROR_STOP 1
do $$
declare n int;
begin
  if exists (select 1 from pg_tables where schemaname='public' and rowsecurity=false) then
    raise exception 'RLS missing on a public table';
  end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
do $$
declare n int;
begin
  select count(*) into n from profiles where id <> auth.uid();
  if n <> 0 then raise exception 'FAIL: read other profiles %', n; end if;
  select count(*) into n from messages m where not exists (
    select 1 from conversation_members cm where cm.conversation_id=m.conversation_id and cm.profile_id=auth.uid());
  if n <> 0 then raise exception 'FAIL: read other messages %', n; end if;
  select count(*) into n from hellos where auth.uid() not in (from_id,to_id);
  if n <> 0 then raise exception 'FAIL: read other hellos %', n; end if;
  select count(*) into n from notifications where recipient_id <> auth.uid();
  if n <> 0 then raise exception 'FAIL: read other notifications %', n; end if;
  select count(*) into n from waitlist;
  if n <> 0 then raise exception 'FAIL: read waitlist %', n; end if;
  select count(*) into n from beta_testers;
  if n <> 0 then raise exception 'FAIL: read beta_testers %', n; end if;
  select count(*) into n from reports where reporter_id <> auth.uid();
  if n <> 0 then raise exception 'FAIL: read other reports %', n; end if;
  select count(*) into n from contact_messages;
  if n <> 0 then raise exception 'FAIL: read contact_messages %', n; end if;
  update profiles set first_name='HACKED' where id <> auth.uid();
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: updated other profile'; end if;
  begin
    insert into admins(profile_id) values (auth.uid());
    raise exception 'FAIL: made self admin';
  exception when insufficient_privilege or check_violation then null;
  end;
end $$;
reset role;
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$
declare n int;
begin
  select count(*) into n from profiles;
  if n <> 0 then raise exception 'FAIL: anon read profiles'; end if;
  select count(*) into n from messages;
  if n <> 0 then raise exception 'FAIL: anon read messages'; end if;
  select count(*) into n from waitlist;
  if n <> 0 then raise exception 'FAIL: anon read waitlist'; end if;
end $$;
reset role;
\echo 'RLS PROBE PASS'
