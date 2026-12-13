"""Strict, exploratory user testing (Dec 12): three fresh members poke at everything, and every check is recorded
as PASS or FAIL instead of stopping at the first problem. Run after waitlist_flow.py and setup_flow.py (site open).
Results: e2e/out/strict_report.txt and screenshots e2e/out/t_*.png."""
import os, re, subprocess, uuid, traceback
from playwright.sync_api import sync_playwright, expect

B = "http://localhost:3123"
OUT = "e2e/out"
psql = lambda sql: subprocess.run(["psql", "-d", "e2e", "-qtAc", sql], check=True, capture_output=True, text=True).stdout.strip()
uid = lambda email: str(uuid.uuid5(uuid.NAMESPACE_URL, email))
results = []

def check(name, fn):
    try:
        fn(); results.append(("PASS", name, ""))
    except Exception as e:
        msg = str(e).strip().splitlines()
        results.append(("FAIL", name, " | ".join(l.strip() for l in msg[:4])[:400]))

def shot(pg, name):
    pg.wait_for_timeout(300); pg.screenshot(path=f"{OUT}/t_{name}.png")

def join(browser, email, first, last, town, interests, city_zip, w=390):
    ctx = browser.new_context(viewport={"width": w, "height": 844})
    ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=B)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("dialog", lambda d: (errs.append("dialog: " + d.message), d.dismiss()))
    pg.goto(B + "/login?next=/setup")
    pg.get_by_label("Email").fill(email); pg.get_by_role("button", name="Send me a code").click()
    pg.get_by_label("6-digit code").fill("123456"); expect(pg).to_have_url(re.compile(r"/setup$"))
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

def card(pg, title):
    return pg.locator("main:visible article").filter(has=pg.get_by_role("heading", name=title, exact=True))

def ask(pg, title, details, topic="General", anon=False):
    pg.goto(B + "/explore/ask")
    pg.get_by_label("Your question").fill(title); pg.get_by_label("Details").fill(details)
    pg.get_by_role("button", name=topic, exact=True).click()
    if anon: pg.get_by_role("switch").first.click()
    pg.get_by_role("button", name="Post question").click()

for t in ["t1", "t2", "t3"]:
    psql(f"delete from profiles where id = '{uid(t + '@example.com')}'; delete from auth.users where id = '{uid(t + '@example.com')}';")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    c1, T1, e1 = join(browser, "t1@example.com", "Tara", "One", "Jaipur", ["Cricket", "Cooking", "Chai meetups"], "75040")
    c2, T2, e2 = join(browser, "t2@example.com", "Tushar", "Two", "Kolkata", ["Cricket", "Tennis", "Cooking"], "75024")
    c3, T3, e3 = join(browser, "t3@example.com", "Tina", "Three", "Pune", ["Cooking", "Tennis", "Chai meetups"], "75040")
    # Fresh accounts can't post links for 3 days; age t3 only, so both rules get tested
    psql(f"update profiles set created_at = now() - interval '10 days' where id = '{uid('t3@example.com')}'")

    # ── Ask: validation, double tap, unicode ──
    def ask_validation():
        T1.goto(B + "/explore/ask")
        T1.get_by_label("Your question").fill("Too short")   # 9 chars
        T1.get_by_label("Details").fill("          ")
        expect(T1.get_by_role("button", name="Post question")).to_be_disabled()
    check("Ask: 9-character question and blank details can't be posted", ask_validation)

    Q1 = "Best place for पानी पुरी in Garland? 🍽️"
    def ask_unicode_double_tap():
        T1.goto(B + "/explore/ask")
        T1.get_by_label("Your question").fill(Q1); T1.get_by_label("Details").fill("Looking for spicy पानी पुरी near Firewheel, weekends.")
        T1.get_by_role("button", name="Food & shopping", exact=True).click()
        T1.get_by_role("button", name="Post question").dblclick()
        T1.wait_for_timeout(1500)
        n = psql(f"select count(*) from questions where author_id = '{uid('t1@example.com')}' and body like 'Best place for%'")
        assert n == "1", f"double tap created {n} questions"
    check("Ask: Hindi + emoji question posts once even when Post is double-tapped", ask_unicode_double_tap)

    def ask_link_new_account():
        T1.goto(B + "/explore/ask")
        T1.get_by_label("Your question").fill("Has anyone used this tiffin site?")
        T1.get_by_label("Details").fill("Found https://example-tiffin.com while searching, is it any good?")
        T1.get_by_role("button", name="Food & shopping", exact=True).click()
        T1.get_by_role("button", name="Post question").click()
        expect(T1.get_by_text(re.compile("New accounts can.t post links"))).to_be_visible()
    check("Ask: a 1-day-old account can't post a link (clear message)", ask_link_new_account)

    def ask_max_len():
        T1.goto(B + "/explore/ask")
        T1.get_by_label("Your question").fill("x" * 400)
        assert len(T1.get_by_label("Your question").input_value()) == 300
    check("Ask: question stops at 300 characters", ask_max_len)

    # ── Feed card for T2 ──
    T2.goto(B + "/explore")
    def feed_card_shows():
        c = card(T2, Q1); expect(c).to_be_visible()
        expect(c.get_by_text("Food & shopping")).to_be_visible()
        expect(c.get_by_role("button", name="Answer", exact=True)).to_be_visible()
        expect(c.get_by_role("button", name=re.compile(r"^Like, 0$"))).to_be_visible()
        expect(c.get_by_role("button", name="Share")).to_be_visible()
    check("Feed: new question shows with topic, ♡ 0, Answer, Share", feed_card_shows)

    # ── Answers inline ──
    def answer_blank_disabled():
        c = card(T2, Q1); c.get_by_role("button", name="Answer", exact=True).click()
        c.get_by_label("Your answer").fill("   ")
        expect(c.get_by_role("button", name="Post answer")).to_be_disabled()
    check("Answer: blank answer can't be sent", answer_blank_disabled)

    A2 = "Try Chaat Corner on Belt Line, the पानी पुरी is great 👍"
    def answer_post_and_once():
        c = card(T2, Q1)
        c.get_by_label("Your answer").fill(A2)
        c.get_by_role("button", name="Post answer").dblclick()
        T2.wait_for_timeout(1500)
        n = psql(f"select count(*) from answers where author_id = '{uid('t2@example.com')}'")
        assert n == "1", f"{n} answers"
        expect(c).to_contain_text("Chaat Corner"); expect(c.get_by_role("button", name="1 answer")).to_be_visible()
        expect(c.get_by_role("button", name="Edit your answer…")).to_be_visible()   # one answer each
    check("Answer: posts once on double tap, shows in the card, then 'Edit your answer…'", answer_post_and_once)

    def own_question_no_box():
        T1.goto(B + "/explore"); c = card(T1, Q1)
        c.get_by_role("button", name="1 answer").click()
        expect(c.get_by_label("Your answer")).to_have_count(0)
        expect(c).to_contain_text("Chaat Corner")
        expect(c.get_by_role("button", name=re.compile("^Like"))).to_have_count(0)   # can't like your own
    check("Own question: answers show, no answer box, no like button", own_question_no_box)

    def asker_told():
        T1.goto(B + "/activity"); expect(T1.get_by_text(re.compile(r"Tushar T\. answered your question"))).to_be_visible()
    check("Activity: asker sees 'Tushar T. answered your question'", asker_told)

    # ── XSS & links in answers ──
    def xss_text():
        T3.goto(B + "/explore"); c = card(T3, Q1)
        c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        c.get_by_label("Your answer").fill('<img src=x onerror="window.__xss=1"> <script>window.__xss=2</script> Try https://www.yelp.com/biz/chaat')
        c.get_by_role("button", name="Post answer").click()
        expect(c.get_by_text(re.compile("<img src=x"))).to_be_visible()
        assert T3.evaluate("window.__xss") is None, "script ran"
        expect(c.get_by_role("link", name=re.compile("yelp.com"))).to_be_visible()
    check("Answer: HTML is shown as text (no script runs); links become links", xss_text)

    # ── Replies ──
    def reply_flow():
        T1.goto(B + "/explore"); c = card(T1, Q1)
        c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        c.get_by_role("button", name="Reply").first.click()
        box = c.get_by_label(re.compile("^Reply to"))
        expect(box).to_be_focused()
        box.fill("a"); expect(c.get_by_role("button", name="Post reply")).to_be_disabled()
        box.fill("Thanks! Is it open on Mondays?")
        c.get_by_role("button", name="Post reply").dblclick(); T1.wait_for_timeout(1500)
        n = psql(f"select count(*) from answer_replies where author_id = '{uid('t1@example.com')}'")
        assert n == "1", f"{n} replies"
        expect(c).to_contain_text("Is it open on Mondays?")
    check("Reply: 1 char blocked; posts once on double tap; shows under the answer", reply_flow)

    def reply_notifies():
        T2.goto(B + "/activity"); expect(T2.get_by_text(re.compile(r"Tara O\. replied to your answer"))).to_be_visible()
    check("Activity: answer author sees 'Tara O. replied to your answer'", reply_notifies)

    def reply_counts_on_card():
        T3.goto(B + "/explore"); c = card(T3, Q1)
        c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        expect(c).to_contain_text("Is it open on Mondays?")
    check("Reply: other members see it too", reply_counts_on_card)

    def reply_max():
        c = card(T3, Q1); c.get_by_role("button", name="Reply").first.click()
        box = c.get_by_label(re.compile("^Reply to")); box.fill("y" * 500)
        assert len(box.input_value()) == 400
        box.fill(""); box.press("Escape")
    check("Reply: stops at 400 characters; Esc closes", reply_max)

    # ── Mentions ──
    def mention_flow():
        T3.goto(B + "/explore"); c = card(T3, Q1)
        c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        c.get_by_role("button", name="Edit your answer…").click()   # t3 already answered (xss test): edit adds mentions
        box = T3.get_by_role("dialog").get_by_role("textbox")
        box.press("End"); box.press_sequentially(" @Tu")
        T3.get_by_role("listbox", name="People to mention").get_by_role("option", name="Tushar T.").click()
        T3.get_by_role("button", name="Save").click()
        T3.wait_for_timeout(800)
        assert psql(f"select count(*) from mentions where mentioned_id = '{uid('t2@example.com')}'") == "1"
    check("Mention: picking @Tushar T. while editing an answer saves the mention", mention_flow)

    def mention_activity():
        T2.goto(B + "/activity"); expect(T2.get_by_text(re.compile(r"Tina T\. mentioned you"))).to_be_visible()
    check("Activity: 'Tina T. mentioned you'", mention_activity)

    def mention_outsider():
        n0 = psql("select count(*) from mentions")
        c = card(T3, Q1)
        T3.goto(B + "/explore"); c = card(T3, Q1)
        c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        c.get_by_role("button", name="Reply").first.click()
        c.get_by_label(re.compile("^Reply to")).fill("Ask @Rohit G. too")
        c.get_by_role("button", name="Post reply").click(); T3.wait_for_timeout(800)
        assert psql("select count(*) from mentions") == n0
    check("Mention: typing a name of someone not in the question tells nobody", mention_outsider)

    def reply_mentions():
        T1.goto(B + "/explore"); c = card(T1, Q1)
        c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        ans = c.locator("div.flex.items-start.gap-2").filter(has_text="Chaat Corner").first
        ans.get_by_role("button", name="Reply", exact=True).first.click()
        box = c.get_by_label("Reply to Tushar T.")
        expect(box).to_have_value("@Tushar T. ")                       # starts with the person you reply to
        expect(c.get_by_role("button", name="Post reply")).to_be_disabled()   # just the name isn't a reply
        box.press_sequentially("thanks! @Ti")
        T1.get_by_role("listbox", name="People to mention").get_by_role("option", name="Tina T.").click()
        expect(box).to_have_value("@Tushar T. thanks! @Tina T. ")
        box.press_sequentially("you too")
        c.get_by_role("button", name="Post reply").click(); T1.wait_for_timeout(1200)
        assert psql(f"select count(*) from mentions where reply_id is not null and mentioned_id = '{uid('t3@example.com')}'") == "1"
        assert psql(f"select count(*) from mentions where reply_id is not null and mentioned_id = '{uid('t2@example.com')}'") == "0"  # told by the reply itself
        T3.goto(B + "/activity"); expect(T3.get_by_text(re.compile(r"Tara O\. mentioned you"))).to_be_visible()
    check("Reply mentions: box starts with @Name; @ picker works in replies; picked person told once", reply_mentions)

    def reply_to_reply():
        T2.goto(B + "/explore"); c = card(T2, Q1)
        c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        c.get_by_role("button", name="Reply to Tara O.").first.click()
        expect(c.get_by_label(re.compile("^Reply to")).first).to_have_value("@Tara O. ")
        c.get_by_label(re.compile("^Reply to")).first.press("Escape")
    check("Reply to a reply: its own Reply button starts the box with @that person", reply_to_reply)

    # ── Likes ──
    def like_flow():
        T2.goto(B + "/explore"); c = card(T2, Q1)
        btn = lambda: c.get_by_role("button", name=re.compile(r"^Like, \d+$"))
        for _ in range(5): btn().click(); T2.wait_for_timeout(150)
        T2.wait_for_timeout(1500)
        expect(btn()).to_have_attribute("aria-pressed", "true")
        assert psql(f"select count(*) from question_likes where profile_id = '{uid('t2@example.com')}'") == "1"
        T1.goto(B + "/explore"); expect(card(T1, Q1)).to_contain_text("1")
    check("Like: 5 fast taps end liked (odd), saved once; asker sees the count", like_flow)

    # ── Share ──
    def share_copies():
        T2.goto(B + "/explore"); c = card(T2, Q1)
        c.get_by_role("button", name="Share").click()
        expect(T2.get_by_text("Link copied")).to_be_visible()
        assert "/explore/q/" in T2.evaluate("navigator.clipboard.readText()")
    check("Share (computer): copies the question link with a 'Link copied' note", share_copies)

    # ── Keyboard ──
    def keyboard_answers():
        T3.goto(B + "/explore"); c = card(T3, Q1)
        b = c.get_by_role("button", name=re.compile(r"^\d+ answers?$")); b.focus(); T3.keyboard.press("Enter")
        expect(b).to_have_attribute("aria-expanded", "true")
        T3.keyboard.press("Enter"); expect(b).to_have_attribute("aria-expanded", "false")
    check("Keyboard: Enter on 💬 opens and closes the answers", keyboard_answers)

    # ── Edit and delete with replies ──
    def edit_keeps_replies():
        T2.goto(B + "/explore"); c = card(T2, Q1)
        c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        c.get_by_role("button", name="Edit your answer…").click()
        T2.get_by_role("dialog").get_by_role("textbox").fill(A2 + " (edited)")
        T2.get_by_role("button", name="Save").click(); T2.wait_for_timeout(800)
        T2.goto(B + "/explore"); c = card(T2, Q1); c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        expect(c).to_contain_text("(edited)"); expect(c).to_contain_text("Is it open on Mondays?")
    check("Edit answer: text updates, replies stay", edit_keeps_replies)

    # ── Block ──
    def block_hides():
        T1.goto(B + f"/p/{uid('t2@example.com')}")
        T1.get_by_role("button", name=re.compile("More options")).click()
        T1.get_by_role("button", name=re.compile("^Block")).click()
        T1.get_by_role("button", name=re.compile("^Block")).last.click()
        T1.wait_for_timeout(800)
        T1.goto(B + "/explore"); c = card(T1, Q1); c.get_by_role("button", name=re.compile(r"^\d+ answers?$|^Answer$")).click()
        expect(c).not_to_contain_text("Chaat Corner")
    check("Block: after Tara blocks Tushar, his answer disappears from her card", block_hides)

    def blocked_cant_reply():
        T2.goto(B + "/explore"); c = card(T2, Q1)
        expect(c).to_have_count(0)   # he can't see her question any more
    check("Block: Tushar no longer sees Tara's question", blocked_cant_reply)

    def blocked_count():
        T1.goto(B + "/explore"); c = card(T1, Q1)
        label = c.get_by_role("button", name=re.compile(r"^\d+ answers?$|^Answer$")).get_attribute("aria-label")
        assert label in ("1 answer", "Answer"), label
    check("Block: the answer count on Tara's card leaves out the blocked person's answer", blocked_count)

    # ── Layout at 320 px ──
    def no_overflow_320():
        bad = []
        T3.set_viewport_size({"width": 320, "height": 640})
        for path in ["/explore", "/explore?tab=events", "/people", "/chats", "/you", "/activity", "/explore/ask", "/you/edit", "/help"]:
            T3.goto(B + path); T3.wait_for_timeout(600)
            if T3.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1"): bad.append(path)
            # Anything sticking out past the screen edge (outside a sideways-scrolling row) lets an iPhone wiggle the page
            out = T3.evaluate("""() => { const W = document.documentElement.clientWidth;
              const inScroller = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
              return [...document.querySelectorAll('body *')].filter(e => { if (!e.offsetParent || getComputedStyle(e).position === 'fixed') return false;
                const b = e.getBoundingClientRect(); return (b.right > W + 0.5 || b.left < -0.5) && b.width > 0 && !inScroller(e); })
                .slice(0, 3).map(e => (e.className?.toString?.() || e.nodeName).slice(0, 50)); }""")
            if out: bad.append(f"{path} sticks out: {out}")
        T3.set_viewport_size({"width": 390, "height": 844})
        assert not bad, f"sideways scroll on {bad}"
    check("320 px phone: no sideways scrolling, nothing sticks out past the screen edge", no_overflow_320)

    def name_not_squeezed():
        T3.set_viewport_size({"width": 320, "height": 640}); T3.goto(B + "/explore")
        names = T3.locator("main:visible article a[href^='/p/'], main:visible article a[href='/you']")
        cut = [n.inner_text() for n in names.all()[:6] if n.evaluate("e => e.scrollWidth > e.clientWidth")]
        T3.set_viewport_size({"width": 390, "height": 844})
        assert not cut, f"names cut off: {cut}"
    check("320 px phone: author names on feed cards aren't cut off", name_not_squeezed)

    # ── Delete answer removes its replies ──
    def delete_answer():
        T3.goto(B + "/explore"); c = card(T3, Q1)
        c.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
        c.get_by_role("button", name="More options for your answer").click()
        T3.get_by_role("button", name="Delete answer").click()
        T3.get_by_role("dialog", name="Delete").get_by_role("button", name="Delete", exact=True).click()
        T3.wait_for_timeout(800)
        assert psql(f"select count(*) from answers where author_id = '{uid('t3@example.com')}' and not hidden") == "0"
    check("Delete: your own answer can be deleted", delete_answer)

    for name, errs in [("Tara", e1), ("Tushar", e2), ("Tina", e3)]:
        results.append(("PASS" if not errs else "FAIL", f"No page crashes or pop-up dialogs for {name}", "; ".join(errs)[:300]))

    shot(T1, "end_t1"); shot(T2, "end_t2")
    browser.close()

with open(f"{OUT}/strict_report.txt", "w") as f:
    for r in results: f.write(" | ".join(r) + "\n")
print(f"STRICT: {sum(r[0] == 'PASS' for r in results)} passed, {sum(r[0] == 'FAIL' for r in results)} failed")
for r in results:
    if r[0] == "FAIL": print("FAIL:", r[1], "->", r[2])
if any(r[0] == "FAIL" for r in results): raise SystemExit(1)
