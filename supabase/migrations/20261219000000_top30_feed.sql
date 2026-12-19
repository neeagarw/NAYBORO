-- Dec 19 (Neeraj): the feed's 10 new categories, and the Nayboro Team's 30 starter questions in place of the 500.
-- 1. Topics: 10 chips (+ General). Every question, members' included, moves to its new category; keywords carry over.
-- 2. Only the Team's seeded posts are deleted (seed_key set); members' own questions and answers stay.
-- 3. The 30 (src/data/seed/questions.json, from the "Nayboro top 30 questions with answers" Sheet) are posted now
--    by the Team accounts in turn; their replies come from other Team accounts and arrive over the next hours.
--    Never backdated, no alerts (seeding mode). Admin › Seed content (admin_seed_questions) now also takes a3.

-- ───────── 1. Topics ─────────
insert into topics (name, sort, tone, keywords, active) values
  ('Neighborhoods & moving', 1, 'blue', '{}', true),
  ('Cars & getting around', 2, 'grey', '{car,cars,driving,driver,license,licence,dps,toll,tolls,tolltag,ntta,mechanic,registration,inspection,dart,parking,commute,uber,lyft,airport}', true),
  ('Housing & home', 3, 'yellow', '{}', true),
  ('Food & groceries', 4, 'orange', '{}', true),
  ('Kids & schools', 5, 'purple', '{}', true),
  ('Health & doctors', 6, 'pink', '{}', true),
  ('Money, jobs & taxes', 7, 'green', '{}', true),
  ('India & family', 8, 'orange', '{}', true),
  ('Festivals & faith', 9, 'yellow', '{}', true),
  ('Friends, sports & weekends', 10, 'blue', '{}', true),
  ('General', 99, 'grey', '{}', true)
on conflict (name) do update set sort = excluded.sort, tone = excluded.tone, active = true;

create temp table topic_map (old text, new text);
insert into topic_map values
  ('Moving & city', 'Neighborhoods & moving'), ('Food & shopping', 'Food & groceries'), ('Health', 'Health & doctors'),
  ('Money & work', 'Money, jobs & taxes'), ('Festivals & temples', 'Festivals & faith'), ('Things to do', 'Friends, sports & weekends'),
  ('Groceries', 'Food & groceries'), ('Food', 'Food & groceries'), ('Schools', 'Kids & schools'), ('Sports', 'Friends, sports & weekends'),
  ('Immigration', 'Money, jobs & taxes'), ('Housing', 'Housing & home'), ('Travel', 'India & family'), ('Life here', 'Neighborhoods & moving');

update topics t set keywords = array(select distinct w from unnest(t.keywords || coalesce(
    (select array_agg(k) from topic_map m join topics o on o.name = m.old, unnest(o.keywords) k where m.new = t.name), '{}')) w order by w)
where t.name in (select new from topic_map);
-- Car words belong to Cars & getting around, not Neighborhoods & moving.
update topics set keywords = array(select w from unnest(keywords) w
  where w not in (select unnest(keywords) from topics where name = 'Cars & getting around'))
where name = 'Neighborhoods & moving';

update questions q set topic = m.new from topic_map m where q.topic = m.old;
delete from topics t where t.name in (select old from topic_map) and not exists (select 1 from questions q where q.topic = t.name);
update topics set active = false where name in (select old from topic_map);
drop table topic_map;

-- ───────── 2. The Team's old seeded posts go (answers, replies, likes and mentions go with them) ─────────
delete from questions where seed_key is not null and seed_key not like 'top30-%';
delete from answers where seed_key is not null and seed_key not like 'top30-%';

-- ───────── 3. Admin import: up to three seeded answers, each from a different team member (never the asker) ─────────
create or replace function admin_seed_questions(p_rows jsonb, p_today int default 150, p_per_day int default 20)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  team uuid[] := array(select id from profiles where is_team and onboarded_at is not null and suspended_at is null order by created_at, id);
  n int := coalesce(array_length(team, 1), 0);
  tz text := 'America/Chicago';
  r jsonb; i int := 0; added int := 0; skipped int := 0;
  t0 timestamptz := now(); t_end timestamptz; t timestamptz; d int; slot int;
  asker uuid; qid uuid; area bigint; ans_t timestamptz; k int; body text;
begin
  perform assert_admin();
  if n < 3 then raise exception 'Mark at least 3 Nayboro Team accounts first (Admin › Seed content).'; end if;
  perform set_config('nayboro.seeding', 'on', true);
  t_end := greatest(((t0 at time zone tz)::date + time '22:00') at time zone tz, t0 + interval '2 hours');
  for r in select * from jsonb_array_elements(p_rows) loop
    if exists (select 1 from questions where seed_key = r->>'key') then skipped := skipped + 1; i := i + 1; continue; end if;
    if i < p_today then
      t := t0 + (t_end - t0) * (i::float / p_today);
    else
      d := (i - p_today) / p_per_day + 1; slot := (i - p_today) % p_per_day;
      t := (((t0 at time zone tz)::date + d + time '08:00') at time zone tz)
           + make_interval(mins => (slot * 840 / p_per_day) + (random() * 25)::int);
    end if;
    asker := team[1 + (i % n)];
    area := (select a.id from areas a join metros m on m.code = a.metro
             where lower(a.name) = lower(r->>'area') and m.code = (select metro from areas where id = (select area_id from profiles where id = asker))
             order by a.id limit 1);
    insert into questions (author_id, body, details, topic, scope, created_at, seed_key)
    values (asker, r->>'title', nullif(r->>'detail', ''), r->>'topic', 'metro', t, r->>'key') returning id into qid;
    if area is not null then update questions set area_id = area where id = qid; end if;
    ans_t := t;
    for k in 1..3 loop
      body := coalesce(r->>('a' || k), '');
      exit when body = '' or k >= n;   -- k >= n would wrap round to the asker
      ans_t := ans_t + make_interval(mins => case when k = 1 then 25 + (random() * 500)::int else 30 + (random() * 800)::int end);
      insert into answers (question_id, author_id, body, created_at, seed_key)
      values (qid, team[1 + ((i + k) % n)], body, ans_t, (r->>'key') || '-a' || k);
    end loop;
    added := added + 1; i := i + 1;
  end loop;
  return jsonb_build_object('added', added, 'skipped', skipped,
    'live_now', (select count(*) from questions where seed_key is not null and created_at <= now()),
    'last_goes_live', (select max(created_at) from questions where seed_key is not null));
end $$;
revoke execute on function admin_seed_questions(jsonb, int, int) from public, anon;
grant execute on function admin_seed_questions(jsonb, int, int) to authenticated;

-- ───────── 4. Post the 30 now ─────────
-- Questions go up a few seconds apart starting now; replies follow over the next hours. Needs 3+ Team accounts
-- (a database without them, such as a fresh test one, skips this and imports from Admin › Seed content instead).
do $do$
declare
  team uuid[] := array(select id from profiles where is_team and onboarded_at is not null and suspended_at is null order by created_at, id);
  n int := coalesce(array_length(team, 1), 0);
  r jsonb; i int := 0; t timestamptz; qid uuid; asker uuid; area bigint; ans_t timestamptz; k int; body text;
begin
  if n < 3 then raise notice 'top30: fewer than 3 Nayboro Team accounts, nothing posted'; return; end if;
  perform set_config('nayboro.seeding', 'on', true);
  for r in select * from jsonb_array_elements($top30$[{"key": "top30-1", "topic": "Neighborhoods & moving", "area": "DFW", "title": "Which DFW suburbs are popular with Indian families?", "detail": "We're relocating to Dallas next summer and want to live somewhere with a good Indian community, temples and grocery stores nearby. Which suburbs should we start looking at?", "a1": "Pls decide school district first, then house. Irving is central and near airport. For families Plano, Frisco, Allen, McKinney, Coppell, Prosper are good. One request, drive there at 5 PM once before signing. 635 traffic you will know then.", "a2": "Earlier people used to pick house near temple, now near Patel Brothers. Both are correct only 😄", "a3": "Coppell schools v good but houses costly. Frisco/Prosper newer homes, little far tho. depends on ur budget n office location"}, {"key": "top30-4", "topic": "Cars & getting around", "area": "DFW", "title": "Can I drive in Texas with an Indian license?", "detail": "Visiting family. Can they drive here on their Indian license?", "a1": "Visitors can drive on Indian license for some time, keep International Driving Permit also. Rental company and insurence rules pls check. Once u are resident here, within 90 days Texas license is must. Written and driving test both at DPS.", "a2": "Test is easy. Merging on 6 lanes at 80 mph is the real exam 😄", "a3": ""}, {"key": "top30-7", "topic": "Housing & home", "area": "DFW", "title": "Can I rent an apartment without a US credit history?", "detail": "Just moved from India on a work visa. Apartments ask for credit scores. What are my options?", "a1": "Yes possible. Most big complexes take offer letter or pay stubs + bigger deposit. Some take co-signer or guarantor service or few months rent advance. Ask leasing office first before paying application fee, usualy its non refundable.", "a2": "India ka 800 credit score yahan zero hai bro 😂 fresh start", "a3": "Bigger complexes are easier than individual landlords for this, they have proper process for new ppl on work visa"}, {"key": "top30-10", "topic": "Food & groceries", "area": "DFW", "title": "Where can I buy fresh Indian vegetables like drumsticks, tindora and methi?", "detail": "Hard to find some vegetables. Which stores have the best fresh produce?", "a1": "Patel Brothers, India Bazaar mein drumstick, tindora, methi, curry leaves sab mil jata hai. Truck kis din aata hai pooch lo, us din jao, fresh milta hai. H Mart mein bhi karela, long beans, arbi acha aur sasta milta hai.", "a2": "Truck day pe 10 baje se pehle pahunchna, 12 baje tak methi gayab 😂", "a3": ""}, {"key": "top30-13", "topic": "Kids & schools", "area": "DFW", "title": "Which school districts are considered best in DFW?", "detail": "We have two kids in elementary school. Which ISDs do families usually prefer?", "a1": "Coppell, Frisco, Plano, Allen, Prosper, Lovejoy ISD, ye naam sabse zyada sunoge. Highland Park bhi, if budget allows. But har school alag hai na, address ka exact school TXschools.gov ya district site pe check karke hi lease sign karna.", "a2": "Yahan kitty party mein pehla sawaal 'kaise ho' nahi, 'kaunsa ISD?' hota hai 😂", "a3": "Pls dont go only by ratings, visit the school once. every school feels diff"}, {"key": "top30-16", "topic": "Health & doctors", "area": "DFW", "title": "How do I find a family doctor in DFW?", "detail": "New to the US and need a primary care doctor.", "a1": "Open insurance directory, filter in-network primary care near u, book new patient visit NOW while u are healthy. First slot is always next month only. Baylor Scott & White, Texas Health, Methodist, UT Southwestern have clinics everywere.", "a2": "Google is not ur family doctor bro, it thinks every headache is serious 😂", "a3": "Also urgent care for small things, ER only for real emergency. ER bill is crazy here"}, {"key": "top30-19", "topic": "Money, jobs & taxes", "area": "DFW", "title": "How do I build credit after moving to the US?", "detail": "No credit history. How do I start?", "a1": "Only country where u need credit to get credit 😂 Get secured or starter card, put 1 small bill, pay full every month. Keep balance low, dont close first card. Some banks give card to new people based on job and salary, ask them.", "a2": "Put Netflix on card and pay off. Ur binge watching is now building ur future 😎", "a3": ""}, {"key": "top30-22", "topic": "India & family", "area": "DFW", "title": "Where do I renew my Indian passport or apply for OCI from Dallas?", "detail": "Which consulate covers Texas?", "a1": "Texas comes under Indian Consulate Houston. Passport and OCI both through VFS Global. Fill form online first, then courier documents or book slot at Houston center. Sometimes consulate does camp in DFW also, keep watching.", "a2": "Read checklist 3 times, make 4 copies. Still they will ask the one paper left on printer 😄", "a3": ""}, {"key": "top30-25", "topic": "Festivals & faith", "area": "DFW", "title": "Which Hindu temples are in DFW?", "detail": "New to Dallas. Which temples are popular?", "a1": "Irving mein Ekta Mandir (DFW Hindu Temple) aur BAPS Mandir, Frisco mein Karya Siddhi Hanuman Temple, Allen mein Radha Krishna Temple, aur Sri Venkateswara temples bhi hain. Sabka alag feel hai, 2-3 jaake dekho. Timings website pe mil jayenge.", "a2": "Jab aunties aapke liye seat rakhne lagein, samajh lo yahi aapka mandir hai 😄", "a3": ""}, {"key": "top30-28", "topic": "Friends, sports & weekends", "area": "DFW", "title": "How can I make friends after moving to Dallas?", "detail": "Moved here a few months ago and don't know many people. How do others build a social circle?", "a1": "Adult friendship needs schedule bro 😅 join something weekly, cricket, badminton, temple volunteering, regional association, any hobby group. Same faces every week = friends in 3 months. And say hi to ur hometown people on Nayboro, thats why we are here 😄", "a2": "Say yes to everything for 1 month: 14 WhatsApp groups, 6 real friends, 300 good morning msgs 😂", "a3": ""}, {"key": "top30-2", "topic": "Neighborhoods & moving", "area": "DFW", "title": "First week checklist after moving to DFW?", "detail": "Just landed. What should I do first?", "a1": "phone and bank account first. Then electricity (in most of DFW u can choose ur own provider, check powertochoose.org), internet, TollTag, USPS adress change. DPS appointment book immediately bro, slots are weeks out. Kids school enrollment also same week.", "a2": "", "a3": ""}, {"key": "top30-5", "topic": "Cars & getting around", "area": "DFW", "title": "How do toll roads work in Dallas?", "detail": "There are toll roads everywhere. Do I need a TollTag?", "a1": "NTTA ka TollTag le lo bas. Auto pay hota hai aur mail wale bill se sasta padta hai. TxTag, EZ TAG bhi chalta hai. Rental car hai toh toll policy check karna, daily fee lagti hai.", "a2": "", "a3": ""}, {"key": "top30-8", "topic": "Housing & home", "area": "DFW", "title": "Should I protest my property tax appraisal?", "detail": "Got my appraisal notice and the value went up a lot. Is it worth protesting?", "a1": "Must protest. Everybody does it every year. Do it online on county appraisal district site, Dallas/Collin/Denton/Tarrant. Deadline mostly May 15 or 30 days after notice. Put comparable sales and photos of repairs. Many get setteled in informal review itself. Also pls check homestead exemption filed or not.", "a2": "", "a3": ""}, {"key": "top30-11", "topic": "Food & groceries", "area": "DFW", "title": "Home-cooked tiffin services in DFW?", "detail": "I'm single and working long hours. Is there a tiffin service in Dallas?", "a1": "Haan bahut hain. Irving, Plano, Frisco mein home cooks daily/weekly veg non-veg tiffin dete hain. Pehle 1 week try karo phir monthly lo. Menu kitna change hota hai aur packing reheat wali hai ki nahi, pooch lena.", "a2": "", "a3": ""}, {"key": "top30-14", "topic": "Kids & schools", "area": "DFW", "title": "How much does daycare cost in DFW?", "detail": "Planning for our first baby. What's the typical daycare cost in Dallas suburbs?", "a1": "Infant care in good suburbs approx $1,200 to $2,000+ per month. Older kids cheaper. Home daycare also cheaper. Good centers have waitlist so start visiting during pregnancy itself. Check licence and inspection history on Texas HHS child care search.", "a2": "Best daycare is calling parents from India for 6 months. Free, and food also 😄", "a3": "Home daycares are cheaper but check license on HHS site first, pls dont skip that"}, {"key": "top30-17", "topic": "Health & doctors", "area": "DFW", "title": "Health insurance for visiting parents?", "detail": "My parents are visiting from India for a few months. What kind of insurance do people buy?", "a1": "Buy visitor insurance before they land, not after. Compare max coverage, deductible, comprehensive or fixed benefit. Read pre-existing condition part properly, many plans cover only 'acute onset'. Check which hospitals accept also.", "a2": "They will say we never fall sick. Day 3 urgent care 😄 buy it anyway", "a3": ""}, {"key": "top30-20", "topic": "Money, jobs & taxes", "area": "DFW", "title": "How do people send money to India from the US?", "detail": "What's the best way to transfer money to India?", "a1": "Wise, Remitly, Xoom mostly, some banks also. Rate keeps changing so compare final rupees recieved, not only rate shown. Decide NRE or NRO properly, it matters for tax and for taking money back.", "a2": "Checked 3 apps, saved ₹200, told everybody at dinner 😄", "a3": ""}, {"key": "top30-23", "topic": "India & family", "area": "DFW", "title": "How do people find a travel companion for elderly parents flying to India?", "detail": "Parents flying alone.", "a1": "Community groups mein flight number aur date daal do, koi na koi same flight pe hota hai. Ticket ke time hi wheelchair book kar lo. Companion ko number aur photo pehle bhej dena.", "a2": "", "a3": ""}, {"key": "top30-26", "topic": "Festivals & faith", "area": "DFW", "title": "How do I book a priest for a puja or griha pravesh?", "detail": "Bought a new house and want to do griha pravesh. How do we arrange a priest?", "a1": "Most temples have priest booking for griha pravesh, home puja, naming ceremony, call office or check website. Independant panditji also available, timing more flexible. Ask samagri list, muhurat and dakshina upfront. For good dates book early only.", "a2": "Auspicious Saturday ko panditji airport se zyada busy hote hain 😄", "a3": ""}, {"key": "top30-29", "topic": "Friends, sports & weekends", "area": "DFW", "title": "How do I find people from my hometown in DFW?", "detail": "Want to meet people from my state.", "a1": "Regional associations aur unke festival events best hain. Nayboro pe People tab mein aapke hometown ya state ke log jo paas rehte hain dikhte hain. Hi bolo, chai pe bula lo!", "a2": "Party mein hometown bolo, 5 min mein koi bolega 'mera cousin bhi wahi se hai' aur aap family ho gaye 😄", "a3": "Associations ke festival events miss mat karo, wahi sabse zyada log milte hain"}, {"key": "top30-3", "topic": "Neighborhoods & moving", "area": "DFW", "title": "Recently moved to DFW? What surprised you most?", "detail": "Share your experience to help newcomers.", "a1": "Sab kuch itna bada hai yaar 😅 roads, parking, portions. But apne log jaldi mil gaye, temple, cricket, events jaate raho. Naye logon ko bolunga, starting mein jo bhi invite aaye haan bol do, thake ho tab bhi.", "a2": "Subah AC, raat ko heater, Tuesday ko ole 😂 Texas ka weather alag hi level", "a3": ""}, {"key": "top30-6", "topic": "Cars & getting around", "area": "DFW", "title": "Good mechanics in DFW?", "detail": "Where do people go for car repairs?", "a1": "", "a2": "", "a3": ""}, {"key": "top30-9", "topic": "Housing & home", "area": "DFW", "title": "Trusted electrician or handyman you'd recommend?", "detail": "For small jobs like fan installs and light fixtures.", "a1": "", "a2": "", "a3": ""}, {"key": "top30-12", "topic": "Food & groceries", "area": "Frisco", "title": "Best biryani in Frisco right now?", "detail": "Tell us your favorite and why.", "a1": "", "a2": "", "a3": ""}, {"key": "top30-15", "topic": "Kids & schools", "area": "DFW", "title": "Where can kids learn Indian languages in DFW?", "detail": "We want our kids to learn Hindi/Telugu/Tamil. Are there classes in Dallas?", "a1": "Temples aur associations mein weekend classes hoti hain, aur Irving, Plano, Frisco mein Hindi, Telugu, Tamil, Gujarati schools bhi hain. Online bhi chalta hai. But ghar pe roz bolna sabse important hai, warna class se kuch nahi hoga.", "a2": "", "a3": ""}, {"key": "top30-18", "topic": "Health & doctors", "area": "DFW", "title": "Where can I find doctors who speak Indian languages?", "detail": "My parents are more comfortable explaining symptoms in Hindi or Telugu.", "a1": "Irving, Plano, Frisco mein kaafi Indian doctors hain. Insurance directory mein language filter hota hai. Logon se poocho, sabko pata hota hai kaun doctor elders ke saath acha hai.", "a2": "", "a3": ""}, {"key": "top30-21", "topic": "Money, jobs & taxes", "area": "DFW", "title": "Where can I find an Indian CPA or tax preparer?", "detail": "Need help with US taxes and Indian income.", "a1": "DFW mein kaafi CPA hain jo NRI cases dekhte hain, FBAR, India income, foreign tax credit. Poochna US aur India dono side karte hain ki nahi, fees pehle fix karo. Jan-Feb mein start karo, April tak sab full ho jaate hain.", "a2": "", "a3": ""}, {"key": "top30-24", "topic": "India & family", "area": "DFW", "title": "Best time to book flights to India from Dallas?", "detail": "Fares are crazy around holidays.", "a1": "Dec, summer, Diwali, book months ahead, every desi in Texas has same plan 😂 midweek is cheaper usually. Put fare alerts and check one-stop routes via Europe and Middle East.", "a2": "Best time to book December was August. Second best is now, before mummy calls again 😄", "a3": "Google Flights pe price graph dekho, kaunsa week sasta hai turant pata chal jata hai"}, {"key": "top30-27", "topic": "Festivals & faith", "area": "DFW", "title": "Bengali families: which Durga Puja do you attend?", "detail": "Share your favorite.", "a1": "", "a2": "", "a3": ""}, {"key": "top30-30", "topic": "Friends, sports & weekends", "area": "DFW", "title": "Cricket teams looking for players?", "detail": "Post your team and area.", "a1": "", "a2": "", "a3": ""}]$top30$::jsonb) loop
    if exists (select 1 from questions where seed_key = r->>'key') then i := i + 1; continue; end if;
    t := now() + make_interval(secs => i * 7);
    asker := team[1 + (i % n)];
    area := (select a.id from areas a join metros m on m.code = a.metro
             where lower(a.name) = lower(r->>'area') and m.code = (select metro from areas where id = (select area_id from profiles where id = asker))
             order by a.id limit 1);
    insert into questions (author_id, body, details, topic, scope, created_at, seed_key)
    values (asker, r->>'title', nullif(r->>'detail', ''), r->>'topic', 'metro', t, r->>'key') returning id into qid;
    if area is not null then update questions set area_id = area where id = qid; end if;
    ans_t := t;
    for k in 1..3 loop
      body := coalesce(r->>('a' || k), '');
      exit when body = '' or k >= n;
      ans_t := ans_t + make_interval(mins => case when k = 1 then 10 + (random() * 170)::int else 20 + (random() * 240)::int end);
      insert into answers (question_id, author_id, body, created_at, seed_key)
      values (qid, team[1 + ((i + k) % n)], body, ans_t, (r->>'key') || '-a' || k);
    end loop;
    i := i + 1;
  end loop;
end $do$;
