-- Beta round 13.
--  * Admin › Messages says which account sent a message as well as the reply address the person typed
--    (they can differ: someone signed in as A may ask for replies at B).
--  * Admin › Waitlist can remove a sign-up (test and mistyped entries from before the email checks).

drop function if exists admin_contact_messages();
create function admin_contact_messages()
returns table (id uuid, topic contact_topic, body text, reply_email text, name text, account_email text,
               created_at timestamptz, handled_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_admin();
  return query select c.id, c.topic, c.body, c.reply_email, p.first_name || coalesce(' ' || p.last_name, ''),
                      u.email::text, c.created_at, c.handled_at
  from contact_messages c
  left join profiles p on p.id = c.profile_id
  left join auth.users u on u.id = c.profile_id
  order by c.handled_at is not null, c.created_at desc limit 200;
end $$;
revoke execute on function admin_contact_messages() from public, anon;
grant execute on function admin_contact_messages() to authenticated;

create or replace function admin_remove_waitlist(p_email text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_admin();
  delete from waitlist where email = lower(btrim(p_email));
end $$;
revoke execute on function admin_remove_waitlist(text) from public, anon;
grant execute on function admin_remove_waitlist(text) to authenticated;
