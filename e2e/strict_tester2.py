"""Strict tester, round 2 (Dec 12): hellos, chat, privacy, People, search, anonymous questions, events, reports,
profile editing, sign-up rules, sign-out and account deletion. Four fresh members; every check is PASS or FAIL.
Run after waitlist_flow.py and setup_flow.py (site open). Results: e2e/out/strict2_report.txt."""
import os, re, subprocess, uuid
from auth_helper import password_sign_in
from playwright.sync_api import sync_playwright, expect

B = "http://localhost:3123"
OUT = "e2e/out"
psql = lambda sql: subprocess.run(["psql", "-d", "e2e", "-qtAc", sql], check=True, capture_output=True, text=True).stdout.strip()
uid = lambda email: str(uuid.uuid5(uuid.NAMESPACE_URL, email))
results = []
PAGES = {}

def check(name, fn):
    try:
        fn(); results.append(("PASS", name, ""))
    except Exception as e:
        msg = str(e).strip().splitlines()
        slug = re.sub(r"[^a-z0-9]+", "_", name.lower())[:40]
        for tag, pg in list(PAGES.items()):
            try: pg.screenshot(path=f"{OUT}/t2_{slug}_{tag}.png")
            except Exception: pass
        results.append(("FAIL", name, " | ".join(l.strip() for l in msg[:4])[:400]))

def sign_in(ctx, email):
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("dialog", lambda d: (errs.append("dialog: " + d.message), d.dismiss()))
    pg.goto(B + "/login?next=/setup")
    password_sign_in(pg, email)
    return pg, errs

def join(browser, email, first, last, town, interests, city_zip):
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    pg, errs = sign_in(ctx, email); expect(pg).to_have_url(re.compile(r"/setup$"))
    pg.get_by_label("First name").fill(first); pg.get_by_label("Last name").fill(last)
    pg.get_by_role("checkbox").check(); pg.get_by_role("button", name="Continue").click()
    pg.get_by_role("button", name="Enter my city instead").click()
    pg.get_by_label("Your city or ZIP").fill(city_zip); pg.get_by_role("button", name=re.compile(r", TX " + city_zip)).first.click()
    pg.get_by_role("button", name="Continue").click()
    pg.get_by_label("Hometown").fill(town[:3]); pg.get_by_role("button", name=re.compile("^" + town)).first.click()
    pg.get_by_role("button", name="Continue").click()
    for i in interests: pg.get_by_role("button", name=i, exact=True).click()
    pg.get_by_role("button", name="Finish").click()
    expect(pg.get_by_role("heading", name=re.compile("You're in"))).to_be_visible()
    return ctx, pg, errs

for t in ["uma", "yash", "ira", "zara", "minor"]:
    e = f"{t}2@example.com"
    psql(f"delete from profiles where id = '{uid(e)}'; delete from auth.users where id = '{uid(e)}';")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    cu, U, eu = join(browser, "uma2@example.com", "Uma", "Patel", "Jaipur", ["Cricket", "Cooking", "Tennis"], "75040")
    cy, Y, ey = join(browser, "yash2@example.com", "Yash", "Rao", "Jaipur", ["Cricket", "Tennis", "Cooking"], "75024")
    ci, I, ei = join(browser, "ira2@example.com", "Ira", "Nair", "Pune", ["Cooking", "Tennis", "Chai meetups"], "75040")
    cz, Z, ez = join(browser, "zara2@example.com", "Zara", "Qureshi", "Mumbai", ["Cooking", "Tennis", "Chai meetups"], "75040")
    PAGES.update(U=U, Y=Y, I=I, Z=Z)
    UMA, YASH, IRA, ZARA = (uid(f"{n}2@example.com") for n in ["uma", "yash", "ira", "zara"])

    # ── Sign-up rules ──
    def under_18_blocked():
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        pg, _ = sign_in(ctx, "minor2@example.com"); expect(pg).to_have_url(re.compile(r"/setup$"))
        pg.get_by_label("First name").fill("Minnie"); pg.get_by_label("Last name").fill("Test")
        expect(pg.get_by_role("button", name="Continue")).to_be_disabled()
        ctx.close()
    check("Sign-up: Continue stays off until 'I'm 18 or older' is ticked", under_18_blocked)

    def signed_out_redirect():
        ctx = browser.new_context(); pg = ctx.new_page()
        for path in ["/explore", "/chats", "/you/settings", f"/p/{UMA}"]:
            pg.goto(B + path); expect(pg).to_have_url(re.compile(r"/\?next="))
        ctx.close()
    check("Signed out: every private screen sends you to sign-in", signed_out_redirect)

    # ── Hellos ──
    def hello_note_cap_and_once():
        U.goto(B + f"/p/{YASH}")
        U.get_by_role("button", name="Say hi to Yash").click()
        note = U.get_by_label(re.compile("^Your note"))
        note.fill("Hi Yash! " + "x" * 300)
        assert len(note.input_value()) == 200, len(note.input_value())
        expect(U.get_by_text("200/200")).to_be_visible()
        note.fill("Hi Yash! Fellow Jaipur person in Dallas, cricket sometime?")
        U.get_by_role("button", name="Send hi").dblclick(); U.wait_for_timeout(1200)
        assert psql(f"select count(*) from hellos where from_id = '{UMA}' and to_id = '{YASH}'") == "1"
        expect(U.get_by_role("button", name="Hi sent")).to_be_visible()
    check("Say hi: note stops at 200 (counter shows it); double tap sends one hi; button becomes 'Hi sent'", hello_note_cap_and_once)

    def hello_again_blocked():
        U.reload()
        expect(U.get_by_role("button", name="Hi sent")).to_be_visible()
        expect(U.get_by_role("button", name="Say hi to Yash")).to_have_count(0)
    check("Say hi: after a reload you can't send Yash a second hi", hello_again_blocked)

    def no_chat_before_accept():
        assert psql(f"select count(*) from conversations c join conversation_members m on m.conversation_id = c.id where m.profile_id = '{UMA}'") == "0"
        U.goto(B + "/chats"); expect(U.locator("main:visible")).to_contain_text("Yash R.")
        expect(U.locator("main:visible").get_by_text("WAITING FOR A REPLY")).to_be_visible()
    check("Hello rule: no chat exists until Yash accepts; Uma sees 'Waiting for a reply'", no_chat_before_accept)

    def accept_opens_chat():
        Y.goto(B + "/chats")
        sec = Y.locator("section:visible").filter(has_text="Uma P.")
        expect(sec).to_contain_text("cricket sometime?")
        expect(sec).to_contain_text("From Rajasthan")   # Uma shows her state (the default level)
        sec.get_by_role("button", name="Accept").dblclick()
        expect(Y).to_have_url(re.compile(r"/chats/[0-9a-f-]{36}$"))
        Y.wait_for_timeout(800)
        assert psql(f"select count(*) from conversation_members where profile_id = '{YASH}'") == "1"
    check("Accept: Yash sees the note and Uma's hometown at her chosen level; double-tap Accept makes one chat", accept_opens_chat)

    CONV = psql(f"select conversation_id from conversation_members where profile_id = '{YASH}' limit 1")

    def chat_rules():
        Y.goto(B + f"/chats/{CONV}")
        box = Y.get_by_label("Message", exact=True)
        box.fill("   "); expect(Y.get_by_role("button", name="Send (type something first)")).to_be_disabled()
        box.fill("z" * 2500); assert len(box.input_value()) == 2000
        box.fill('<b onmouseover="x">bold?</b> Cricket at Breckinridge Park this Sunday?')
        box.press("Enter"); box.press("Enter"); Y.wait_for_timeout(1000)
        assert psql(f"select count(*) from messages where conversation_id = '{CONV}' and body like '%Breckinridge%'") == "1"
        expect(Y.locator("main:visible").get_by_text(re.compile("<b onmouseover"))).to_be_visible()
    check("Chat: blank can't send; stops at 2,000 characters; Enter twice sends once; HTML shows as text", chat_rules)

    def unread_badge():
        U.goto(B + "/explore"); U.wait_for_timeout(500)
        expect(U.get_by_role("link", name=re.compile(r"Chats.*1"))).to_be_visible()
    check("Chats tab shows an unread count for Uma's new message", unread_badge)

    def outsider_cant_open_chat():
        I.goto(B + f"/chats/{CONV}")
        expect(I.get_by_text("We couldn't find that")).to_be_visible()
        expect(I.locator("body")).not_to_contain_text("Breckinridge")
    check("Privacy: someone else opening Uma and Yash's chat link sees 'We couldn't find that', not the messages", outsider_cant_open_chat)

    def chat_starters():
        U.goto(B + f"/chats/{CONV}")
        expect(U.locator("main:visible")).to_contain_text("Breckinridge")
        U.get_by_label("Message", exact=True).fill("Yes! What time?"); U.keyboard.press("Enter")
        expect(U.locator("main:visible").get_by_text("Yes! What time?")).to_be_visible()
        U.get_by_role("button", name="Safety tips").click(); expect(U.get_by_role("dialog", name="Chatting safely")).to_be_visible()
        U.get_by_role("button", name="Got it").click()
    check("Chat: Uma reads Yash's message, replies, and Safety tips open and close", chat_starters)

    # ── Privacy settings ──
    def hometown_hidden():
        Y.goto(B + "/you/settings")
        Y.get_by_role("button", name=re.compile("^Hometown shown as")).click()
        Y.get_by_role("button", name=re.compile("^Don't show")).click()
        expect(Y.get_by_role("button", name="Hometown shown as Don't show")).to_be_visible()
        I.goto(B + f"/p/{YASH}")
        expect(I.get_by_role("heading", name="Yash R.")).to_be_visible()
        expect(I.locator("main:visible")).not_to_contain_text("Jaipur")
        expect(I.locator("main:visible")).not_to_contain_text("Rajasthan")
    check("Privacy: hometown set to Don't show disappears from Yash's profile for others", hometown_hidden)

    def hidden_from_people():
        Z.goto(B + "/you/settings")
        Z.get_by_role("switch", name=re.compile("^Show me on People")).click()
        expect(Z.get_by_text("You're hidden.")).to_be_visible()
        I.goto(B + "/people"); I.wait_for_timeout(800)
        expect(I.locator("main:visible")).not_to_contain_text("Zara Q.")
        assert psql(f"set role authenticated; select set_config('request.jwt.claim.sub','{IRA}',false); select count(*) from people_for_me() where id = '{ZARA}'").splitlines()[-1] == "0"
    check("Privacy: 'Show me on People' off removes Zara from others' People", hidden_from_people)

    def no_coordinates_stored():
        cols = psql("select string_agg(column_name, ',') from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name ~ '(lat|lng|lon|coord|geo|address)'")
        assert not cols, cols
    check("Privacy: profiles store no coordinates or address columns", no_coordinates_stored)

    # ── Anonymous questions ──
    ANON = "Any good immigration lawyers near Plano who speak Hindi?"
    def anon_question_hidden():
        Z.goto(B + "/explore/ask")
        Z.get_by_label("Your question").fill(ANON)
        Z.get_by_label("Details").fill("Need a consultation in January, ideally weekend hours.")
        Z.get_by_role("button", name="General", exact=True).click()
        Z.get_by_role("switch", name=re.compile("^Ask anonymously")).click()
        Z.get_by_role("button", name="Post question").click(); Z.wait_for_timeout(1200)
        qid = psql(f"select id from questions where body = '{ANON}'"); assert qid
        I.goto(B + f"/explore/q/{qid}")
        expect(I.get_by_text("Anonymous", exact=True).first).to_be_visible()
        html = I.content()
        assert "Zara" not in html and "Qureshi" not in html and ZARA not in html, "author leaks into the page"
        assert psql(f"set role authenticated; select set_config('request.jwt.claim.sub','{IRA}',false); select coalesce(author_id::text,'null') from question_detail('{qid}')").splitlines()[-1] == "null"
    check("Anonymous question: shows 'Anonymous'; Zara's name and id appear nowhere in the page", anon_question_hidden)

    def anon_rpc_hidden():
        out = psql(f"set role authenticated; select set_config('request.jwt.claim.sub','{IRA}',false); select coalesce(author_id::text,'null') from questions_for_me(null::text, false, null::timestamptz, 100, null::text) where body = '{ANON}'")
        assert out.splitlines()[-1] == "null", out
    check("Anonymous question: the database gives other members no author id", anon_rpc_hidden)

    # ── Search ──
    def search_works():
        I.goto(B + "/explore/search")
        box = I.get_by_role("searchbox")
        box.fill("immigraton lawyer"); I.wait_for_timeout(1200)            # typo on purpose
        expect(I.get_by_text(re.compile("immigration lawyers near Plano"))).to_be_visible()
        box.fill("%' or 1=1 -- ;drop table questions"); I.wait_for_timeout(1200)
        expect(I.locator("main:visible").get_by_text(re.compile("Something went wrong"))).to_have_count(0)
        assert psql("select count(*) > 0 from questions") == "t"
        box.fill("zzqqxx nothing like this"); I.wait_for_timeout(1200)
        expect(I.get_by_role("link", name=re.compile("Ask"))).to_be_visible()
    check("Search: finds with a typo; SQL-looking text is harmless; nothing found offers 'Ask it'", search_works)

    # ── Events ──
    def event_interested_persists():
        I.goto(B + "/explore?tab=events"); I.wait_for_timeout(800)
        btn = I.locator("main:visible").get_by_role("button", name=re.compile("^Save ")).first
        before = btn.get_attribute("aria-pressed"); btn.click(); I.wait_for_timeout(800)
        I.reload(); I.wait_for_timeout(800)
        after = I.locator("main:visible").get_by_role("button", name=re.compile("^Save ")).first.get_attribute("aria-pressed")
        assert before != after, (before, after)
    check("Events: the bookmark is remembered after a reload", event_interested_persists)

    def event_link_warns():
        I.goto(B + "/explore?tab=events"); I.wait_for_timeout(800)
        I.locator("main:visible article").first.click(position={"x": 120, "y": 30})
        expect(I).to_have_url(re.compile(r"/explore/e/"))
        I.get_by_role("link", name=re.compile(r"^(Organizer site|Tickets|Event guide)")).click()
        expect(I.get_by_role("dialog", name=re.compile("^Opening"))).to_be_visible()
        I.keyboard.press("Escape"); expect(I.get_by_role("dialog")).to_have_count(0)
    check("Events: a row opens the event page; its organizer link explains where it goes; Esc closes it", event_link_warns)

    def event_page_rules():
        r = subprocess.run(["psql", "-d", "e2e", "-qtAc", f"set role authenticated; select set_config('request.jwt.claim.sub','{IRA}',false); select count(*) from events e where not published and event_detail(e.id) is not null;"], capture_output=True, text=True)
        assert r.stdout.strip().splitlines()[-1] == "0", r.stdout + r.stderr
        I.goto(B + f"/explore/e/{uuid.uuid4()}"); expect(I.get_by_text("We couldn't find that")).to_be_visible()
    check("Event page: unpublished events never load; a wrong link says 'We couldn't find that'", event_page_rules)

    def event_past_hidden():
        out = psql(f"set role authenticated; select set_config('request.jwt.claim.sub','{IRA}',false); select count(*) from events_for_me() where coalesce(ends_at, starts_at) < now() - interval '1 day'")
        assert out.splitlines()[-1] == "0", out
    check("Events: nothing that ended more than a day ago is listed", event_past_hidden)

    # ── Profile editing ──
    def edit_profile_rules():
        I.goto(B + "/you/edit")
        fn = I.get_by_label("First name")
        fn.fill(""); expect(I.get_by_role("button", name="Save")).to_be_disabled()
        fn.fill("I" * 80); assert len(fn.input_value()) <= 40, len(fn.input_value())
        fn.fill("Ira")
        bio = I.get_by_label(re.compile("^(About|Bio)")) if I.get_by_label(re.compile("^(About|Bio)")).count() else None
        if bio: bio.fill("Call me on 9725551234 or ira@example.com")
        I.get_by_role("button", name="Save").click(); I.wait_for_timeout(800)
    check("Edit profile: blank first name can't be saved; first name has a length limit", edit_profile_rules)

    # ── Block & report from chat ──
    def report_from_chat():
        U.goto(B + f"/chats/{CONV}")
        U.get_by_role("button", name="More options for this chat").click()
        U.get_by_role("button", name="Report Yash R.").click()
        U.get_by_role("button", name="Inappropriate messages").click()
        expect(U.get_by_text(re.compile("review"))).to_be_visible()
        assert psql(f"select count(*) from reports where reporter_id = '{UMA}'") == "1"
    check("Report from chat: one tap from ⋯, confirms, saves one report", report_from_chat)

    def block_from_chat():
        U.goto(B + f"/chats/{CONV}")
        U.get_by_role("button", name="More options for this chat").click()
        U.get_by_role("button", name="Block Yash R.").click()
        U.get_by_role("dialog", name="Block Yash R.").get_by_role("button", name="Block Yash R.").click()
        U.wait_for_timeout(1000)
        U.goto(B + "/chats"); expect(U.locator("main:visible")).not_to_contain_text("Yash R.")
        Y.goto(B + "/chats"); expect(Y.locator("main:visible")).not_to_contain_text("Uma P.")
        Y.goto(B + f"/chats/{CONV}"); expect(Y.get_by_text("We couldn't find that")).to_be_visible()
        Y.goto(B + f"/p/{UMA}"); expect(Y.get_by_text("We couldn't find that")).to_be_visible()
    check("Block from chat: the chat and both profiles vanish for both people", block_from_chat)

    def blocked_cant_hello():
        out = psql(f"set role authenticated; select set_config('request.jwt.claim.sub','{YASH}',false); select say_hi('{UMA}', 'hello again')") if False else None
        r = subprocess.run(["psql", "-d", "e2e", "-qtAc", f"set role authenticated; select set_config('request.jwt.claim.sub','{YASH}',false); select say_hi('{UMA}', 'hello again');"], capture_output=True, text=True)
        assert r.returncode != 0 or "error" in r.stderr.lower(), r.stdout
    check("Block: the blocked person can't send a new hi, even directly to the database", blocked_cant_hello)

    def unblock_lists():
        U.goto(B + "/you/settings"); U.get_by_role("link", name=re.compile("^Blocked people")).click()
        expect(U.get_by_text("Yash R.")).to_be_visible()
    check("Settings › Blocked people lists Yash", unblock_lists)

    # ── Not found & errors ──
    def not_found_pages():
        for path in [f"/explore/q/{uuid.uuid4()}", f"/p/{uuid.uuid4()}", f"/chats/{uuid.uuid4()}", "/p/not-an-id"]:
            I.goto(B + path); expect(I.get_by_text("We couldn't find that")).to_be_visible()
    check("Missing question, profile or chat links show 'We couldn't find that'", not_found_pages)

    def not_found_title():
        I.goto(B + f"/p/{uuid.uuid4()}"); I.wait_for_timeout(500)
        assert "Profile" not in I.title(), I.title()
    check("A missing profile's tab title doesn't still say 'Profile'", not_found_title)

    # ── Rate limits ──
    def question_rate_limit():
        msgs = []
        for n in range(12):
            r = subprocess.run(["psql", "-d", "e2e", "-qtAc", f"set role authenticated; select set_config('request.jwt.claim.sub','{IRA}',false); insert into questions (author_id, body, details, topic, area_id) select '{IRA}', 'Rate limit test question number {n} here?', 'Testing the spam limit for questions today.', 'General', area_id from profiles where id = '{IRA}';"], capture_output=True, text=True)
            if r.returncode != 0: msgs.append(r.stderr.strip()); break
        assert msgs, "no limit after 12 questions"
        assert re.search(r"ERROR:\s+You", msgs[0]), msgs[0]          # starts with "You…" so the app shows it
    check("Spam limit: posting questions again and again is stopped with a 'You…' message the app can show", question_rate_limit)

    def own_unanswered_no_answer_button():
        I.goto(B + "/explore")
        own = I.locator("main:visible article").filter(has_text="Rate limit test question number 0 here?")
        expect(own).to_be_visible()
        expect(own.get_by_role("button", name="Answer", exact=True)).to_have_count(0)   # you can't answer yourself
        expect(own.get_by_text("0 answers")).to_be_visible()
    check("Own question with no answers: no 'Answer' button that does nothing; shows 💬 0", own_unanswered_no_answer_button)

    def keyboard_hides_tabs():
        ctx = browser.new_context(viewport={"width": 390, "height": 664}, is_mobile=True, has_touch=True)
        pg, _ = sign_in(ctx, "ira2@example.com"); expect(pg).to_have_url(re.compile(r"/(explore|people)"))
        pg.goto(B + "/explore"); pg.wait_for_timeout(800)
        nav = pg.get_by_role("navigation", name="Main"); ask = pg.get_by_role("link", name="Ask a question")
        expect(nav).to_be_visible(); expect(ask.first).to_be_visible()
        title = pg.locator("main:visible article").filter(has=pg.get_by_role("button", name="Answer", exact=True)).first.get_by_role("heading").inner_text()
        card = pg.locator("main:visible article").filter(has=pg.get_by_role("heading", name=title, exact=True))
        card.get_by_role("button", name="Answer", exact=True).click()
        expect(card.get_by_label("Your answer")).to_be_focused()
        expect(nav).to_be_hidden(); expect(ask.first).to_be_hidden()      # typing: tabs and + step aside
        pg.get_by_role("searchbox").first.blur() if False else pg.evaluate("document.activeElement.blur()")
        expect(nav).to_be_visible()
        # The + steps aside while scrolling down (it used to cover cards); scrolling back up brings it back
        pg.mouse.move(200, 300); pg.mouse.wheel(0, -600); expect(ask.first).to_be_visible()
        ctx.close()
    check("Phone keyboard: while typing, the tab bar and + button hide; they come back afterwards", keyboard_hides_tabs)

    # ── Sign out & delete ──
    def logout_back_button():
        ctx = browser.new_context(); pg, _ = sign_in(ctx, "ira2@example.com"); expect(pg).to_have_url(re.compile(r"/(explore|people)"))
        pg.goto(B + "/chats"); pg.goto(B + "/you"); pg.get_by_role("button", name="Log out").click(); expect(pg).to_have_url(B + "/")
        pg.go_back(); pg.wait_for_timeout(800)
        pg.goto(B + "/chats"); expect(pg).to_have_url(re.compile(r"/\?next="))
        ctx.close()
    check("Log out: going back to Chats afterwards asks you to sign in", logout_back_button)

    def delete_account():
        Z.goto(B + "/you/settings"); Z.get_by_role("button", name="Delete account").click()
        Z.get_by_role("button", name="Delete my account forever").click()
        expect(Z.get_by_role("status").filter(has_text="has been deleted")).to_be_visible()
        assert psql(f"select count(*) from profiles where id = '{ZARA}'") == "0"
        assert psql(f"select count(*) from questions where author_id = '{ZARA}'") == "0"
        I.goto(B + "/explore"); expect(I.locator("main:visible")).not_to_contain_text("immigration lawyers near Plano")
    check("Delete account: profile and questions are gone, also from others' feed", delete_account)

    for name, errs in [("Uma", eu), ("Yash", ey), ("Ira", ei), ("Zara", ez)]:
        results.append(("PASS" if not errs else "FAIL", f"No page crashes or pop-ups for {name}", "; ".join(errs)[:300]))
    browser.close()

with open(f"{OUT}/strict2_report.txt", "w") as f:
    for r in results: f.write(" | ".join(r) + "\n")
print(f"STRICT2: {sum(r[0] == 'PASS' for r in results)} passed, {sum(r[0] == 'FAIL' for r in results)} failed")
for r in results:
    if r[0] == "FAIL": print("FAIL:", r[1], "->", r[2])
if any(r[0] == "FAIL" for r in results): raise SystemExit(1)
