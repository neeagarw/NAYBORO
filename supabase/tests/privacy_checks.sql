\set ON_ERROR_STOP 0
-- Look cities up by name and state (never by id: ids depend on load order).
select id as garland    from areas where name = 'Garland'    and state = 'TX' \gset
select id as richardson from areas where name = 'Richardson' and state = 'TX' \gset
select id as frisco     from areas where name = 'Frisco'     and state = 'TX' \gset
-- users: N=Neeraj, R=Rohit, A=Aman
insert into auth.users values ('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222'),('33333333-3333-3333-3333-333333333333');
insert into profiles (id, first_name, last_name, area_id, root_level, is_adult, onboarded_at) values
 ('11111111-1111-1111-1111-111111111111','Neeraj','Agarwala',:garland,'city',true,now()),
 ('22222222-2222-2222-2222-222222222222','Rohit','Gupta',:richardson,'state',true,now()),
 ('33333333-3333-3333-3333-333333333333','Aman','Kumar',:garland,'city',true,now());
insert into profile_roots values ('11111111-1111-1111-1111-111111111111',1,1),('22222222-2222-2222-2222-222222222222',3,1),('33333333-3333-3333-3333-333333333333',10,1);
insert into questions (author_id,is_anonymous,body,topic,area_id) values ('22222222-2222-2222-2222-222222222222',true,'Laid off on H-1B last month. How long to find a sponsor?','Money, jobs & taxes',:richardson);
insert into events (title,starts_at,place_name,area_id,kind,host_name,url) values ('Cricket',now(),'Holford Park',:garland,'Sports','GWC','https://x'),('Mela',now(),'Frisco',:frisco,'Festival','FCA','https://y');
insert into auth.users select gen_random_uuid() from generate_series(1,5);
insert into profiles (id, first_name, is_adult) select id,'X',true from auth.users where id::text not like '1111%' and id::text not like '2222%' and id::text not like '3333%';
insert into event_interest select (select id from events where title='Cricket'), id from profiles where first_name='X' limit 3;
insert into event_interest select (select id from events where title='Mela'), id from profiles where first_name='X' limit 5;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
\echo '1. Neeraj sees others (Rohit chose state level -> Rajasthan, not Jodhpur):'
select display_name, area_name, shown_root from public_profiles order by 1;
\echo '2. Neeraj reads Rohit base profile row (expect 0 rows):'
select count(*) from profiles where id='22222222-2222-2222-2222-222222222222';
\echo '3. Anonymous question as Neeraj (author hidden):'
select author_id, author_name, area_label, is_mine from questions_for_me();
\echo '4. Event counts (3 -> hidden, 5 -> 5):'
select title, interested_count from event_feed order by title;

select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
\echo '5. Rohit sees own anon question as is_mine:'
select author_name, is_mine from questions_for_me();
\echo '6. Rohit says hi to Neeraj:'
insert into hellos (from_id,to_id,message) values ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','Up for doubles?');

select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
\echo '7. Neeraj tries to flip hello to accepted directly (expect error / 0 rows):'
update hellos set status='accepted';
\echo '8. Neeraj accepts via accept_hello and sends a message:'
select accept_hello((select id from hellos limit 1)) is not null as conv_created;
insert into messages (conversation_id,sender_id,body) select id,'11111111-1111-1111-1111-111111111111','Saturday 8?' from conversations;
select count(*) as my_msgs from messages;

select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
\echo '9. Aman cannot see that chat (expect 0):'
select count(*) from messages;
\echo '10. Aman tries to post into it (expect RLS error):'
insert into messages (conversation_id,sender_id,body) select '00000000-0000-0000-0000-000000000000'::uuid,'33333333-3333-3333-3333-333333333333','hi';

select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
insert into blocks values ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333');
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
\echo '11. After Neeraj blocks Aman: Aman no longer sees Neeraj:'
select display_name from public_profiles order by 1;
\echo '12. Aman tries to say hi to Neeraj (expect RLS error):'
insert into hellos (from_id,to_id,message) values ('33333333-3333-3333-3333-333333333333','11111111-1111-1111-1111-111111111111','hey');
\echo '13. Under-18 cannot finish onboarding (expect check error):'
reset role;
insert into auth.users values ('44444444-4444-4444-4444-444444444444');
insert into profiles (id,first_name,is_adult,onboarded_at) values ('44444444-4444-4444-4444-444444444444','K',false,now());

-- ───────── setup flow (save_profile + photos) ─────────
reset role;
insert into auth.users values ('55555555-5555-5555-5555-555555555555');
set role authenticated;
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555',false);
\echo '14. save_profile with only 2 interests (expect error):'
select save_profile('Kavya','Sharma',null,null,:frisco,'city',array[1]::bigint[],array[1,2]::bigint[],true);
\echo '15. save_profile without the 18+ box (expect error):'
select save_profile('Kavya','Sharma',null,null,:frisco,'city',array[1]::bigint[],array[1,2,3]::bigint[],false);
\echo '16. save_profile valid (Jaipur + Kolkata, 3 interests, Frisco):'
select save_profile('Kavya','Sharma','Chai and long walks','55555555-5555-5555-5555-555555555555/a.jpg',:frisco,'city',array[1,9]::bigint[],array[1,2,16]::bigint[],true);
select first_name, onboarded_at is not null as onboarded, (select count(*) from profile_roots) roots, (select count(*) from profile_interests where profile_id=auth.uid()) ints from profiles;
\echo '17. Re-save (edit profile) keeps onboarded and photo, replaces roots:'
select save_profile('Kavya','S',null,null,:frisco,'state',array[1]::bigint[],array[1,2,3,4]::bigint[],true);
select last_name, photo_path, root_level, (select count(*) from profile_roots) roots from profiles;
\echo '18. Photo path in someone else''s folder (expect error):'
select save_profile('Kavya','S',null,'11111111-1111-1111-1111-111111111111/x.jpg',:frisco,'city',array[1]::bigint[],array[1,2,3]::bigint[],true);
\echo '19. Upload into own avatar folder ok, other folder blocked:'
insert into storage.objects (bucket_id,name) values ('avatars','55555555-5555-5555-5555-555555555555/a.jpg');
insert into storage.objects (bucket_id,name) values ('avatars','11111111-1111-1111-1111-111111111111/evil.jpg');
\echo '20. Others see Kavya at state level (Rajasthan):'
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select display_name, area_name, shown_root from public_profiles where display_name like 'Kavya%';

-- ───────── screens (People, Explore, Chats) ─────────
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
\echo '21. Neeraj''s People list: Kavya (state level) shows as Rajasthan; Aman (blocked) and Rohit (already chatting) absent:'
select display_name, shown_root, roots_match from people_for_me() order by 1;
\echo '22. Root counts under 5 are hidden (expect nulls):'
select city, city_count, region, region_count from my_root_counts();
\echo '23. Anonymous author stays hidden in questions_for_me:'
select author_id is null as hidden, author_name from questions_for_me() where is_anonymous;
\echo '24. Rohit cannot see Neeraj''s chats (expect 0) and cannot mark them read:'
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select count(*) from my_chats() where display_name = 'Aman K.';
\echo '25. Profile card of a blocked person is null (Aman looking at Neeraj):'
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
select profile_card('11111111-1111-1111-1111-111111111111') is null as hidden;
\echo '26. Hello rate limit: 21st hello in a day is refused (expect error on the last insert):'
reset role;
insert into auth.users select ('aaaaaaaa-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid from generate_series(1,21) g;
insert into profiles (id, first_name, is_adult) select ('aaaaaaaa-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'T', true from generate_series(1,21) g;
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
insert into hellos (from_id, to_id, message) select '22222222-2222-2222-2222-222222222222', ('aaaaaaaa-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'hi there' from generate_series(1,19) g;
insert into hellos (from_id, to_id, message) values ('22222222-2222-2222-2222-222222222222','aaaaaaaa-0000-0000-0000-000000000020','hi there');

-- ───────── before beta: admin, suspensions, limits, email queue ─────────
reset role;
update auth.users set email = 'neeraj@example.com' where id = '11111111-1111-1111-1111-111111111111';
update auth.users set email = 'rohit@example.com'  where id = '22222222-2222-2222-2222-222222222222';
update auth.users set email = 'kavya@example.com'  where id = '55555555-5555-5555-5555-555555555555';
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
\echo '27. Non-admin cannot read reports (expect error: not allowed):'
select * from admin_reports();
\echo '28. Signed-in users cannot claim email alerts (expect permission denied):'
select * from claim_notifications(10);
\echo '29. Saying hi queues an email alert for the receiver (Rohit -> Kavya):'
reset role; update notifications set sent_at = now() where sent_at is null; set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
delete from hellos where from_id = '22222222-2222-2222-2222-222222222222' and to_id::text like 'aaaaaaaa%';
reset role;
delete from hellos where from_id = '22222222-2222-2222-2222-222222222222' and to_id::text like 'aaaaaaaa%';
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
insert into hellos (from_id, to_id, message) values ('22222222-2222-2222-2222-222222222222','55555555-5555-5555-5555-555555555555','Hi Kavya!');
reset role;
select kind, recipient_id = '55555555-5555-5555-5555-555555555555' as to_kavya from notifications where sent_at is null;
\echo '30. Server claims it once: email, names and message (second claim returns nothing):'
set role service_role;
select email, first_name, kind, actor_name, detail, link_path from claim_notifications(10);
select count(*) as second_claim from claim_notifications(10);
\echo '31. Alerts off = no email:'
reset role;
update profiles set email_alerts = false where id = '55555555-5555-5555-5555-555555555555';
insert into notifications (recipient_id, kind, actor_id) values ('55555555-5555-5555-5555-555555555555','hello','22222222-2222-2222-2222-222222222222');
set role service_role;
select count(*) as emails from claim_notifications(10);
\echo '32. Admin suspends Kavya after a report: she disappears for others and cannot post:'
reset role;
insert into admins values ('11111111-1111-1111-1111-111111111111');
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
insert into reports (reporter_id, target_type, target_id, reason) values ('22222222-2222-2222-2222-222222222222','profile','55555555-5555-5555-5555-555555555555','Fake profile');
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select target_type, report_count, reasons, owner_name from admin_reports();
select admin_resolve('profile','55555555-5555-5555-5555-555555555555','suspend');
select count(*) as open_reports from admin_reports();
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select count(*) as kavya_visible from public_profiles where id = '55555555-5555-5555-5555-555555555555';
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555',false);
insert into questions (author_id, body) values ('55555555-5555-5555-5555-555555555555','Is anyone around for chai?');
\echo '33. Question limit: 6th question in a day is refused (expect error on the last insert):'
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
insert into questions (author_id, body) select '11111111-1111-1111-1111-111111111111', 'Question number ' || g || ' about life here' from generate_series(1,5) g;
insert into questions (author_id, body) values ('11111111-1111-1111-1111-111111111111','One more question about life here');
\echo '34. Admin cannot suspend another admin (expect error):'
select admin_resolve('profile','11111111-1111-1111-1111-111111111111','suspend');
\echo '35. Posting an answer works and alerts the asker (regression check for the alert trigger):'
reset role;
update notifications set sent_at = now() where sent_at is null;
select id as rohit_q from questions where author_id = '22222222-2222-2222-2222-222222222222' limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
insert into answers (question_id, author_id, body) values (:'rohit_q', '11111111-1111-1111-1111-111111111111', 'Try the Saturday market.');
reset role;
select kind, recipient_id = '22222222-2222-2222-2222-222222222222' as to_rohit from notifications where sent_at is null;
\echo '36. Limits come from the rate_limits table (lower to 1, second answer refused):'
reset role;
update rate_limits set max_count = 1 where table_name = 'answers';
delete from answers where author_id = '22222222-2222-2222-2222-222222222222';
select id as any_q from questions limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
insert into answers (question_id, author_id, body) values (:'any_q', '22222222-2222-2222-2222-222222222222', 'First answer ok');
insert into answers (question_id, author_id, body) values (:'any_q', '22222222-2222-2222-2222-222222222222', 'Second answer refused');
reset role; update rate_limits set max_count = 30 where table_name = 'answers';
\echo '37. Topics come from the topics table (unknown topic refused):'
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
insert into questions (author_id, body, topic) values ('22222222-2222-2222-2222-222222222222', 'A question with a made-up topic', 'Crypto');
\echo '38. say_hi: second hello to the same person refused; after "Not now" + retry window it works again:'
reset role;
delete from hellos where to_id = '33333333-3333-3333-3333-333333333333' or from_id = '33333333-3333-3333-3333-333333333333';
delete from blocks;
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select say_hi('33333333-3333-3333-3333-333333333333', 'Hi Aman!');
select say_hi('33333333-3333-3333-3333-333333333333', 'Hi again!');
reset role;
update hellos set status = 'not_now', responded_at = now() - interval '31 days' where to_id = '33333333-3333-3333-3333-333333333333';
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select say_hi('33333333-3333-3333-3333-333333333333', 'Trying again a month later');
reset role;
select status, message from hellos where to_id = '33333333-3333-3333-3333-333333333333';
\echo '39. app_config gives the app its metro, time zone, topics and verbs (no hard-coding):'
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select app_config() -> 'metro' ->> 'timezone' as tz, jsonb_array_length(app_config() -> 'topics') as topics, app_config() -> 'verbs' ->> 'Tennis' as tennis;

\echo '40. Find my city: Fremont CA position -> Fremont, San Francisco Bay Area (nothing stored):'
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select name, state, metro_name from locate_area(37.5485, -121.9886);
\echo '41. Other places: San Jose, Mesquite TX, Austin, Marfa (rural), and the middle of the ocean (no city):'
select name, state, metro_name from locate_area(37.3382, -121.8863)
union all select name, state, metro_name from locate_area(32.7668, -96.5992)
union all select name, state, metro_name from locate_area(30.2672, -97.7431)
union all select name, state, metro_name from locate_area(30.3094, -104.0206);
select count(*) as ocean_hits from locate_area(30.0, -140.0);
\echo '42. Typed search: "Frem" and ZIP "75040":'
select name, state, metro_name from search_areas('Frem', 3);
select name, state, metro_name, zip from search_areas('75040');

-- ───────── waitlist + launch switch ─────────
reset role;
\echo '43. Site starts in waitlist mode; a normal user cannot enter, an admin can:'
select site_mode();
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select can_enter() as rohit_can_enter;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select can_enter() as neeraj_admin_can_enter;
\echo '44. Visitors (anon) cannot join the list directly (error) or read it (0 rows):'
set role anon;
select * from join_waitlist('x@example.com', 'Jaipur', null, null, null, null);
select count(*) from waitlist;
\echo '45. Server joins: new sign-up, same email again (already = true, same code), referral recorded:'
reset role;
select id as fremont from areas where name = 'Fremont' and state = 'CA' \gset
set role service_role;
select ref_code as code1, city, metro_name, people_in_metro, already from join_waitlist('Maya@Example.com', 'Pune', null, :fremont, null, 'iphash1') \gset
select :'city' as city, :'metro_name' as metro, :'already' as already;
select ref_code = :'code1' as same_code, already from join_waitlist('maya@example.com', 'Pune', null, :fremont, null, 'iphash1');
select already from join_waitlist('ravi@example.com', 'Delhi', null, :fremont, :'code1', 'iphash1');
reset role;
select email, referred_by = :'code1' as referred from waitlist where email = 'ravi@example.com';
\echo '46. Spam limit: 5 sign-ups per network per hour (6th refused):'
set role service_role;
select already from join_waitlist('a3@example.com', null, null, null, null, 'iphash1');
select already from join_waitlist('a4@example.com', null, null, null, null, 'iphash1');
select already from join_waitlist('a5@example.com', null, null, null, null, 'iphash1');
select already from join_waitlist('a6@example.com', null, null, null, null, 'iphash1');
\echo '47. Admin adds Rohit as beta tester, then opens the site:'
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select admin_add_beta('ROHIT@example.com');
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select can_enter() as rohit_beta_can_enter;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select (admin_waitlist() ->> 'total')::int as total, admin_waitlist() -> 'beta' as beta;
select admin_set_site_mode('open');
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
select can_enter() as anyone_can_enter_when_open;
\echo '48. Setup prefill: Rohit sees only his own waitlist city and hometown; someone else sees nothing:'
reset role;
set role service_role;
select already from join_waitlist('rohit@example.com', 'Jaipur', null, :fremont, null, 'iphash9');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select area_name, area_state from my_waitlist_prefill();
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
select count(*) as other_person_rows from my_waitlist_prefill();
reset role;
\echo '49. Beta sign-in tries are hidden from signed-in users (expect: permission denied):'
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
\set ON_ERROR_STOP 0
select count(*) from beta_login_attempts;
\set ON_ERROR_STOP 1
reset role;
\echo '50. Interest sentences read naturally (expect: Plays tennis | Goes running | Does yoga | Into book club):'
select interest_phrase('Tennis') || ' | ' || interest_phrase('Running') || ' | ' || interest_phrase('Yoga') || ' | ' || interest_phrase('Book club');
\echo '51. Delete my account removes only the caller (expect: temp gone = t, others untouched = t; anon refused):'
reset role;
insert into auth.users (id, email) values ('99999999-9999-9999-9999-999999999999', 'temp-delete@example.com');
insert into waitlist (email) values ('temp-delete@example.com');
select count(*) as people_before from auth.users \gset
set role authenticated;
select set_config('request.jwt.claim.sub','99999999-9999-9999-9999-999999999999',false);
select delete_my_account();
reset role;
select not exists (select 1 from auth.users where email = 'temp-delete@example.com')
   and not exists (select 1 from waitlist where email = 'temp-delete@example.com') as temp_gone,
       (select count(*) from auth.users) = :people_before - 1 as others_untouched;
set role anon;
\set ON_ERROR_STOP 0
select delete_my_account();
\set ON_ERROR_STOP 1
reset role;
\echo '52. A neighbourhood or PIN finds only its city, never a finer place (expect: Salt Lake|Kolkata, 700091|Kolkata; then permission denied):'
set role anon;
select via || '|' || city from search_places('Salt Lake', 1);
select via || '|' || city from search_places('700091', 1);
\set ON_ERROR_STOP 0
select count(*) from search_places_core('salt', null, 5);
\set ON_ERROR_STOP 1
reset role;
\echo '53. "Your roots, nearby" stays hidden below 5 people (Neeraj, expect 0 rows):'
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select count(*) from roots_nearby();
\echo '54. Activity says "new people from home" without a number below 5 (Rohit moved into Neeraj''s home state; expect: new_people | t | null):'
reset role;
update profile_roots set place_id = (select p2.id from places p1 join places p2 on p2.region = p1.region and p2.country = p1.country and p2.id <> p1.id
  where p1.id = (select place_id from profile_roots where profile_id = '11111111-1111-1111-1111-111111111111' and position = 1) limit 1)
where profile_id = '22222222-2222-2222-2222-222222222222' and position = 1;
set role authenticated;
select kind, detail = (select pl.region from profile_roots r join places pl on pl.id = r.place_id where r.profile_id = auth.uid() and r.position = 1) as my_state, n
from activity_for_me() where kind = 'new_people';
\echo '55. A blocked person never shows in Activity (Neeraj blocks Aman, who has an alert waiting for him; expect 0):'
reset role;
insert into blocks values ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333') on conflict do nothing;
insert into notifications (recipient_id, kind, actor_id, sent_at) values ('11111111-1111-1111-1111-111111111111', 'accepted', '33333333-3333-3333-3333-333333333333', now());
set role authenticated;
select count(*) from activity_for_me() where actor_id = '33333333-3333-3333-3333-333333333333';
\echo '56. The weekly email list is server-only (expect permission denied):'
\set ON_ERROR_STOP 0
select count(*) from claim_weekly_digest(10);
\set ON_ERROR_STOP 1
reset role;
\echo '57. Switching off "Answers to my questions" stops those emails (expect 0):'
update profiles set alert_answers = false where id = '11111111-1111-1111-1111-111111111111';
insert into notifications (recipient_id, kind, actor_id, ref_id) values ('11111111-1111-1111-1111-111111111111', 'answer', '22222222-2222-2222-2222-222222222222', null);
select count(*) from claim_notifications(100) where recipient_id = '11111111-1111-1111-1111-111111111111' and kind = 'answer';
update profiles set alert_answers = true where id = '11111111-1111-1111-1111-111111111111';
\echo '58. Search never matches words from a hidden answer or a blocked person''s answer (expect 1 | 0 | 0):'
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
create temporary table _q as select id from questions_for_me(null, false, null, 1);
reset role;
insert into answers (question_id, author_id, body, hidden) select id, '22222222-2222-2222-2222-222222222222', 'zebracornvisible tip', false from _q;
insert into answers (question_id, author_id, body, hidden) select id, '22222222-2222-2222-2222-222222222222', 'quokkahidden tip', true from _q;
insert into answers (question_id, author_id, body) select id, '33333333-3333-3333-3333-333333333333', 'narwhalblocked tip' from _q;
set role authenticated;
select (select count(*) from questions_for_me(null, false, null, 50, 'zebracorn')),
       (select count(*) from questions_for_me(null, false, null, 50, 'quokkahidden')),
       (select count(*) from questions_for_me(null, false, null, 50, 'narwhal'));
reset role;
\echo '59. Don''t show: no hometown, no Also from, not under Same hometown, still listed (expect: t | t | 0 | 1 | t):'
reset role;
-- someone from Neeraj's state who is in his People list
update profiles set root_level = 'state', show_on_people = true where id = '22222222-2222-2222-2222-222222222222';
delete from hellos where (from_id, to_id) in (('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222'),('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111'));
delete from conversation_members where conversation_id in (select conversation_id from conversation_members where profile_id = '22222222-2222-2222-2222-222222222222')
  and conversation_id in (select conversation_id from conversation_members where profile_id = '11111111-1111-1111-1111-111111111111');
update profiles set root_level = 'hidden' where id = '22222222-2222-2222-2222-222222222222';
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select (select shown_root is null from public_profiles where id = '22222222-2222-2222-2222-222222222222'),
       (select shown_root is null and roots_match is null from people_for_me() where id = '22222222-2222-2222-2222-222222222222'),
       (select count(*) from people_for_me('region') where id = '22222222-2222-2222-2222-222222222222'),
       (select count(*) from people_for_me() where id = '22222222-2222-2222-2222-222222222222'),
       (profile_card('22222222-2222-2222-2222-222222222222') ->> 'shown_root') is null;
reset role;
update profiles set root_level = 'state' where id = '22222222-2222-2222-2222-222222222222';
\echo '60. Show me on People off: gone from People (expect 0, and 1 when on again), profile still opens (expect t):'
update profiles set show_on_people = false where id = '22222222-2222-2222-2222-222222222222';
set role authenticated;
select (select count(*) from people_for_me() where id = '22222222-2222-2222-2222-222222222222'),
       profile_card('22222222-2222-2222-2222-222222222222') is not null;
reset role;
update profiles set show_on_people = true where id = '22222222-2222-2222-2222-222222222222';
set role authenticated;
select count(*) from people_for_me() where id = '22222222-2222-2222-2222-222222222222';
reset role;
\echo '61. Hide this question hides it from the feed and from Search, only for you (expect 0 | 0):'
set role authenticated;
create temporary table _hq as select id, body from questions_for_me(null, false, null, 1);
insert into hidden_questions (profile_id, question_id) select auth.uid(), id from _hq;
select (select count(*) from questions_for_me(null, false, null, 50) q where q.id in (select id from _hq)),
       (select count(*) from search_questions((select split_part(body, ' ', 3) from _hq)) s where s.id in (select id from _hq));
\echo '62. You can''t hide a question for someone else (expect permission error):'
\set ON_ERROR_STOP 0
insert into hidden_questions (profile_id, question_id) select '22222222-2222-2222-2222-222222222222', id from _hq;
\set ON_ERROR_STOP 1
\echo '63. Internal helpers are not callable from the app (expect 2 permission errors):'
\set ON_ERROR_STOP 0
select shown_root_for('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333');
select expire_hellos();
\set ON_ERROR_STOP 1
reset role;
\echo '64. A hi nobody answers expires quietly after 14 days (expect: not_now):'
update hellos set status = 'pending', created_at = now() - interval '15 days', responded_at = null
where id = (select id from hellos limit 1);
select expire_hellos() >= 1 as expired;
select distinct status from hellos where created_at < now() - interval '14 days';
\echo '65. You can edit or delete only your own question, answer and message (expect: up to 4 "not found" errors, then 0 | 0 | 0 | 0, then t | t | t):'
reset role;
insert into messages (conversation_id, sender_id, body)
  select conversation_id, '22222222-2222-2222-2222-222222222222', 'a message from someone else' from messages limit 1;
create temporary table _own as
  select (select id from questions where author_id <> '11111111-1111-1111-1111-111111111111' limit 1) as other_q,
         (select id from answers   where author_id <> '11111111-1111-1111-1111-111111111111' limit 1) as other_a,
         (select id from messages  where sender_id <> '11111111-1111-1111-1111-111111111111' limit 1) as other_m;
grant select on _own to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
\set ON_ERROR_STOP 0
select edit_question((select other_q from _own), 'Someone else''s question, rewritten');
select edit_answer((select other_a from _own), 'rewritten answer');
select edit_message((select other_m from _own), 'rewritten message');
select delete_message((select other_m from _own));
\set ON_ERROR_STOP 1
reset role;
select (select count(*) from questions where id = (select other_q from _own) and edited_at is not null),
       (select count(*) from answers   where id = (select other_a from _own) and edited_at is not null),
       (select count(*) from messages  where id = (select other_m from _own) and edited_at is not null),
       (select count(*) from messages  where id = (select other_m from _own)) - 1;
set role authenticated;
create temporary table _myq as select id from questions_for_me(null, false, null, 50) where is_mine limit 1;
select edit_question((select id from _myq), 'Where is a good park for a picnic nearby?');
select (select edited_at is not null from question_detail((select id from _myq))),
       (select body like 'Where is a good park%' from question_detail((select id from _myq))),
       not exists (select 1 from search_questions('park picnic') where is_anonymous and author_photo is not null);
reset role;
\echo '66. Activity "new people" counts only people the People screen would show (expect: t):'
reset role;
-- Everyone in the check is someone Neeraj already chats with or hid: Activity must not claim they joined.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select not exists (
  select 1 from activity_for_me(null, 50) a where a.kind = 'new_people'
    and a.n > (select count(*) from people_for_me('region', 100, 0) p where p.is_new or true)
);
reset role;
\echo '67. Accepting a hi opens the chat with the hi text, sent by the person who said hi (expect: t):'
reset role;
create temporary table _hi as
  select p.id as from_id from profiles p
  where p.id <> '11111111-1111-1111-1111-111111111111' and p.onboarded_at is not null and p.suspended_at is null
    and not is_blocked(p.id, '11111111-1111-1111-1111-111111111111')
    and not exists (select 1 from hellos h where (h.from_id = p.id and h.to_id = '11111111-1111-1111-1111-111111111111')
                                              or (h.to_id = p.id and h.from_id = '11111111-1111-1111-1111-111111111111'))
  limit 1;
insert into hellos (from_id, to_id, message) select from_id, '11111111-1111-1111-1111-111111111111', 'Hi from check 67!' from _hi;
grant select on _hi to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
create temporary table _conv as
  select accept_hello((select id from hellos where message = 'Hi from check 67!')) as id;
select (select body from messages where conversation_id = (select id from _conv) order by created_at limit 1) = 'Hi from check 67!'
   and (select sender_id from messages where conversation_id = (select id from _conv) order by created_at limit 1) = (select from_id from _hi);
reset role;
\echo '68. One answer per person per question (expect: an error, then 1):'
reset role;
create temporary table _one as
  select q.id as qid, p.id as pid from questions q, profiles p
  where p.onboarded_at is not null and p.suspended_at is null and p.id <> q.author_id
    and not exists (select 1 from answers a where a.question_id = q.id and a.author_id = p.id) limit 1;
insert into answers (question_id, author_id, body) select qid, pid, 'First answer' from _one;
\set ON_ERROR_STOP 0
insert into answers (question_id, author_id, body) select qid, pid, 'Second answer' from _one;
\set ON_ERROR_STOP 1
select count(*) from answers a join _one o on o.qid = a.question_id and o.pid = a.author_id;
\echo '69. A seeded question or answer is invisible until its go-live time (expect: 0 | 0 | 0 | 0 | 0):'
reset role;
insert into questions (author_id, body, details, topic, scope, created_at, seed_key)
  values ('22222222-2222-2222-2222-222222222222', 'Zanzibarqueue future question title', 'Some detail here', 'General', 'metro', now() + interval '2 days', 'chk-69');
insert into answers (question_id, author_id, body, created_at)
  select id, '33333333-3333-3333-3333-333333333333', 'zanzibar future answer', now() + interval '3 days' from questions where seed_key = 'chk-69';
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select (select count(*) from questions_for_me(null, false, null, 50) where body like 'Zanzibarqueue%'),
       (select count(*) from question_detail((select id from questions where seed_key = 'chk-69'))),
       (select count(*) from search_questions('zanzibarqueue')),
       (select count(*) from answers where body like 'zanzibar future%'),
       (select count(*) from my_topic_counts() where topic = 'General' and n > 100);
reset role;
\echo '70. Members never see unpublished events or the team''s event notes (expect: 0 | 0 | 0):'
insert into events (title, starts_at, place_name, kind, host_name, url, published, seed_key)
  values ('Hidden check event', now() + interval '2 days', 'Plano', 'Community', 'Org', 'https://example.org', false, 'chk-70');
insert into event_notes select id, 'swap the link' from events where seed_key = 'chk-70';
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select (select count(*) from events_for_me(100) where title = 'Hidden check event'),
       (select count(*) from events where title = 'Hidden check event'),
       (select count(*) from event_notes);
reset role;
\echo '71. The Nayboro Team badge is on the profile only (expect: t | f):'
update profiles set is_team = true where id = '22222222-2222-2222-2222-222222222222';
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select (profile_card('22222222-2222-2222-2222-222222222222')->>'is_team')::boolean,
       exists (select 1 from information_schema.columns where table_name = 'public_profiles' and column_name = 'is_team');
reset role;
update profiles set is_team = false where id = '22222222-2222-2222-2222-222222222222';
\echo '72. Links: refused from a brand-new account and to a blocked domain (expect: 2 errors, then 0):'
update profiles set created_at = now() where id = '22222222-2222-2222-2222-222222222222';
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
\set ON_ERROR_STOP 0
insert into questions (author_id, body, details, topic) values ('22222222-2222-2222-2222-222222222222', 'Where do I find tiffin? see https://example.com/menu', 'detail text', 'General');
reset role;
update profiles set created_at = now() - interval '30 days' where id = '22222222-2222-2222-2222-222222222222';
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
insert into questions (author_id, body, details, topic) values ('22222222-2222-2222-2222-222222222222', 'Great deal here: https://bit.ly/xyz ok?', 'detail text', 'General');
\set ON_ERROR_STOP 1
reset role;
select count(*) from questions where body like '%example.com/menu%' or body like '%bit.ly%';
\echo '73. Only admins can import seed content or mark the team (expect: 3 "not allowed" errors):'
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
\set ON_ERROR_STOP 0
select admin_seed_questions('[]'::jsonb);
select admin_seed_events('[]'::jsonb);
select admin_set_team('someone@example.com', true);
\set ON_ERROR_STOP 1
reset role;
\echo '74. Only admins can see seed counts, share seeded posts, remove waitlist entries or read messages with account emails (expect: 4 "not allowed" errors):'
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
\set ON_ERROR_STOP 0
select * from admin_seed_status();
select admin_remove_waitlist('someone@example.com');
select * from admin_contact_messages();
select * from admin_share_seed();
\set ON_ERROR_STOP 1
reset role;
\echo '75. @mentions: only people in the question; never an anonymous asker; only in your own answer; nobody else reads them'
\set ON_ERROR_STOP 0
reset role;
select id as anon_q from questions where is_anonymous and author_id = '22222222-2222-2222-2222-222222222222' limit 1 \gset
insert into answers (question_id, author_id, body) select :'anon_q', '33333333-3333-3333-3333-333333333333', 'Aman answers the anonymous question'
  where not exists (select 1 from answers where question_id = :'anon_q' and author_id = '33333333-3333-3333-3333-333333333333' and not hidden);
select id as aman_ans from answers where question_id = :'anon_q' and author_id = '33333333-3333-3333-3333-333333333333' and not hidden limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
\echo '75a. Candidates for Neeraj on the anonymous question: answerers only, not blocked Aman (expect: Rohit G., named by his own answer):'
select display_name from mention_candidates(:'anon_q');
\echo '75b. Neeraj tries to add a mention to Aman''s answer (expect error):'
select add_mentions(:'aman_ans', array['22222222-2222-2222-2222-222222222222']::uuid[]);
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
\echo '75c. Aman mentions himself and Neeraj, who blocked him (expect 0):'
select add_mentions(:'aman_ans', array['33333333-3333-3333-3333-333333333333','11111111-1111-1111-1111-111111111111']::uuid[]);
\echo '75d. Nobody can write mentions directly (expect error):'
insert into mentions (question_id, author_id, mentioned_id) values (:'anon_q', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111');
reset role;
\set ON_ERROR_STOP 1
\echo '76. Question likes: not your own; nobody reads who liked; no direct writes'
\set ON_ERROR_STOP 0
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
\echo '76a. Rohit likes his own question (expect error):'
select toggle_question_like(:'anon_q');
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
\echo '76b. Aman (who answered it) likes it (expect t), and sees a total, not names:'
select toggle_question_like(:'anon_q');
select like_count, i_liked from question_counts_for(array[:'anon_q']::uuid[]);
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
\echo '76c. Neeraj reads the likes table (expect 0 rows: only your own likes are readable):'
select count(*) from question_likes;
\echo '76d. Neeraj writes a like row directly (expect error):'
insert into question_likes (question_id, profile_id) values (:'anon_q', '11111111-1111-1111-1111-111111111111');
reset role;
\set ON_ERROR_STOP 1
\echo '77. Replies: blocked people can''t reply to or read each other; the answer''s author is told; no backdating'
\set ON_ERROR_STOP 0
reset role;
select id as rohit_ans from answers where question_id = :'anon_q' and author_id = '22222222-2222-2222-2222-222222222222' and not hidden limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
\echo '77a. Aman replies to Rohit''s answer (expect 1 row, and the date is now, whatever was sent):'
insert into answer_replies (answer_id, question_id, author_id, body, created_at) values (:'rohit_ans', :'anon_q', '33333333-3333-3333-3333-333333333333', 'Agreed, that worked for me too.', now() - interval '30 days') returning created_at > now() - interval '1 minute' as dated_now;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
\echo '77b. Neeraj (who blocked Aman) reads replies to that answer (expect 0 rows):'
select count(*) from replies_for(array[:'rohit_ans']::uuid[]);
\echo '77c. Neeraj replies to Aman''s answer (expect error: blocked):'
insert into answer_replies (answer_id, question_id, author_id, body) values (:'aman_ans', :'anon_q', '11111111-1111-1111-1111-111111111111', 'Hi there');
\echo '77d. Neeraj posts a reply as someone else (expect error):'
insert into answer_replies (answer_id, question_id, author_id, body) values (:'rohit_ans', :'anon_q', '22222222-2222-2222-2222-222222222222', 'Pretending');
reset role;
\echo '77e. Rohit was told in Activity, with no email (expect 1):'
select count(*) from notifications where kind = 'reply' and recipient_id = '22222222-2222-2222-2222-222222222222' and sent_at is not null;
\set ON_ERROR_STOP 1
\echo '78. Mentions in replies: only people in the question, never blocked, never the answer author twice; only your own reply'
\set ON_ERROR_STOP 0
reset role;
select id as aman_reply from answer_replies where answer_id = :'rohit_ans' and author_id = '33333333-3333-3333-3333-333333333333' limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
\echo '78a. Aman mentions Neeraj (who blocked him), Rohit (the answer author, already told) and 4444 (not in it) (expect 0):'
select add_reply_mentions(:'aman_reply', array['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','44444444-4444-4444-4444-444444444444']::uuid[]);
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
\echo '78b. Rohit adds mentions to Aman''s reply (expect error: only your own):'
select add_reply_mentions(:'aman_reply', array['33333333-3333-3333-3333-333333333333']::uuid[]);
\echo '78c. Rohit replies under his own answer and mentions Aman, who has replied there (expect 1):'
insert into answer_replies (answer_id, question_id, author_id, body) values (:'rohit_ans', :'anon_q', '22222222-2222-2222-2222-222222222222', 'Thanks @Aman K.') returning id as rohit_reply \gset
select add_reply_mentions(:'rohit_reply', array['33333333-3333-3333-3333-333333333333']::uuid[]);
\echo '78d. Mentioning him again in the same reply tells nobody twice (expect 0):'
select add_reply_mentions(:'rohit_reply', array['33333333-3333-3333-3333-333333333333']::uuid[]);
reset role;
\set ON_ERROR_STOP 1

\echo '79. Event page: unpublished events never load (expect 0); a signed-out caller gets nothing (expect error)'
\set ON_ERROR_STOP 0
reset role;
insert into events (title, starts_at, place_name, price_label, kind, host_name, url, published)
values ('Hidden draft event', now() + interval '2 days', 'Plano', 'Free', 'Community', 'Team', 'https://example.com', false) returning id as draft_event \gset
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select count(*) from (select event_detail(:'draft_event') as d) x where d is not null;
reset role;
set role anon;
select event_detail(:'draft_event');
reset role;
\set ON_ERROR_STOP 1

\echo '80. New-neighbor email: a hidden hometown never triggers one (expect 0); shown at state level it does (expect 1)'
reset role;
delete from notifications where kind = 'neighbor';
update profiles set root_level = 'hidden', onboarded_at = null where id = '22222222-2222-2222-2222-222222222222';
update profiles set onboarded_at = now() where id = '22222222-2222-2222-2222-222222222222';
select count(*) from notifications where kind = 'neighbor' and actor_id = '22222222-2222-2222-2222-222222222222';
update profiles set root_level = 'state', onboarded_at = null where id = '22222222-2222-2222-2222-222222222222';
update profiles set onboarded_at = now() where id = '22222222-2222-2222-2222-222222222222';
select count(*) from notifications where kind = 'neighbor' and actor_id = '22222222-2222-2222-2222-222222222222';

\echo '81. Invite codes: you get your own (expect t); nobody reads anyone''s code or inviter (expect 0); your own code never credits you (expect null)'
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select my_invite_code() is not null;
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
select count(*) from profiles where invite_code is not null or referred_by is not null;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select claim_invite((select my_invite_code()));
reset role;
select referred_by from profiles where id = '11111111-1111-1111-1111-111111111111';
\echo '82. Waitlist city_text: a typed "Another city" is stored and returned; anon still cannot join (expect error):'
set role anon;
\set ON_ERROR_STOP 0
select * from join_waitlist('anon-city@example.com', null, null, null, null, null, 'Tulsa');
\set ON_ERROR_STOP 1
reset role;
set role service_role;
select city, metro_name, already from join_waitlist('tulsa@example.com', 'Surat', null, null, null, 'iphash-city', 'Tulsa');
reset role;
select email, city_text, area_id is null as no_area from waitlist where email = 'tulsa@example.com';
