"""End-to-end test of every main screen with two real users in separate browsers.
Run from the repo root via e2e/run.sh (needs the local stand-in for Supabase + demo data).

Neeraj (Jaipur → Garland) gets the mockup's starting state: 3 hellos, a chat with Aman.
Sana is a second real user. Neeraj says hi to Sana, Sana accepts, they chat both ways.
"""
import json, os, re, subprocess, urllib.error, urllib.parse, urllib.request, uuid
from auth_helper import password_sign_in
from playwright.sync_api import sync_playwright, expect

B = "http://localhost:3123"
OUT = "e2e/out"
os.makedirs(OUT, exist_ok=True)
psql = lambda sql: subprocess.run(["psql", "-d", "e2e", "-qtAc", sql], check=True, capture_output=True, text=True).stdout.strip()
uid = lambda email: str(uuid.uuid5(uuid.NAMESPACE_URL, email))
shots = []

def dispatch(secret="whsec_test"):
    """What the Supabase webhook does: ask the app to send queued email alerts."""
    req = urllib.request.Request(B + "/api/notifications/dispatch", method="POST", headers={"x-webhook-secret": secret})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, None

def emails():
    try: return [json.loads(l) for l in open(f"{OUT}/emails.jsonl")]
    except FileNotFoundError: return []

def shot(pg, name):
    pg.wait_for_timeout(400)
    pg.screenshot(path=f"{OUT}/{name}.png")
    shots.append(name)

def join(browser, email, first, last, town, interests, city_zip):
    ctx = browser.new_context(viewport={"width": 400, "height": 860})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B + "/login?next=/setup")
    password_sign_in(pg, email); expect(pg).to_have_url(re.compile(r"/setup$"))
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

psql("delete from profiles where id::text not like 'd0000000%'; delete from auth.users where id::text not like 'd0000000%';")
psql("delete from hidden_suggestions; delete from blocks; delete from reports; delete from contact_messages;")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)

    # ── Neeraj joins, gets the mockup's starting state ──
    a_ctx, A, a_errs = join(browser, "neeraj@example.com", "Neeraj", "Agarwala", "Jaipur", ["Tennis", "Cricket", "Chai meetups"], "75040")
    psql(f"select demo_welcome('{uid('neeraj@example.com')}')")

    # People
    A.goto(B + "/people")
    main = A.locator("main:visible")
    expect(A.get_by_text("Neighbors who share your roots or interests")).to_be_visible()
    expect(main.get_by_text("SUGGESTED FOR YOU")).to_be_visible()
    expect(main.get_by_text("MORE PEOPLE NEAR YOU")).to_be_visible(); expect(main.get_by_text("Newest first")).to_be_visible()
    expect(main).not_to_contain_text(" → ")                                         # "From Gujarat", never arrows
    expect(A.get_by_role("link", name=re.compile(r"^Chats ?, 4 new$"))).to_be_visible()   # 3 hellos + 1 unread chat
    shot(A, "s01_people")
    A.get_by_role("button", name="Same hometown").click()
    expect(main.get_by_text("SAME HOMETOWN")).to_be_visible()
    expect(main.get_by_role("link", name=re.compile("Kavya S\\.")).first).to_be_visible()
    A.get_by_role("button", name="For you").click()
    # Say hi straight from a suggestion card
    card = A.locator("section[aria-label='Suggested for you'] div.snap-start").first
    who = card.locator("b").first.inner_text().split(" ")[0]
    card.get_by_role("button", name="Say hi").click()
    expect(A.get_by_role("dialog", name=f"Say hi to {who}")).to_be_visible(); shot(A, "s01b_say_hi_sheet")
    A.get_by_role("button", name="Send hi").click()                                   # the note is optional
    expect(A.get_by_text(f"Hi sent. {who} will see it in Chats.")).to_be_visible()
    expect(card.get_by_text("Hi sent")).to_be_visible()

    # Rohit's profile: Rajasthan in common, tennis in common
    A.goto(B + "/p/d0000000-0000-0000-0000-000000000001")
    expect(A.get_by_role("heading", name="Rohit G.")).to_be_visible()
    expect(A.get_by_text("Both from Rajasthan")).to_be_visible()
    expect(A.get_by_text("Both play tennis")).to_be_visible()
    expect(A.get_by_text("Phone verified")).to_have_count(0)        # hidden until phone sign-in exists
    shot(A, "s02_profile")
    A.get_by_role("button", name="Say hi to Rohit").click()
    expect(A.get_by_text("From Jodhpur · Lives near Dallas–Fort Worth")).to_be_visible()
    A.get_by_role("button", name="Saw you're into tennis too. Up for a game sometime?").click()
    expect(A.get_by_text("51/200")).to_be_visible()                  # character count
    shot(A, "s03_say_hi")
    A.get_by_role("button", name="Send hi").click()
    expect(A.get_by_role("button", name="Hi sent")).to_be_visible()
    # Said hi: Rohit is no longer suggested on People (he waits in Chats instead)
    A.goto(B + "/people"); expect(A.locator("main:visible")).to_be_visible()
    expect(A.locator("main:visible").get_by_text("Rohit G.")).to_have_count(0)

    # Chats: 3 hellos, Aman unread, Ananya + Rohit waiting
    A.goto(B + "/chats")
    main = A.locator("main:visible")
    expect(main.get_by_text(re.compile(r"^NEW HI · \d$"))).to_be_visible()
    expect(A.get_by_text("A chat opens once someone accepts your hi")).to_be_visible()
    expect(main).to_contain_text("The Firewheel courts are usually free early.")
    expect(main.get_by_text("WAITING FOR A REPLY")).to_be_visible()
    expect(main).to_contain_text("Rohit G.")
    shot(A, "s04_chats")

    # Accept Kavya → opens chat, send a message
    A.locator("section:visible").filter(has_text="Kavya S.").get_by_role("button", name="Accept").click()
    expect(A).to_have_url(re.compile(r"/chats/[0-9a-f-]{36}$"))
    # The chat opens with Kavya's hi, so you see why you connected
    kavya_hi = psql("select h.message from hellos h join conversations c on c.hello_id = h.id order by c.created_at desc limit 1")
    assert kavya_hi, "Kavya's hi has text"
    expect(A.locator("main:visible").get_by_text(kavya_hi)).to_be_visible()
    A.get_by_label("Message").fill("Hi Kavya! Chai this weekend in Frisco?"); A.keyboard.press("Enter")
    expect(A.locator("main:visible").get_by_text("Hi Kavya! Chai this weekend in Frisco?")).to_be_visible()
    # Your own message: tap → Edit (shows "edited") → Delete with a confirm
    A.get_by_role("button", name=re.compile("^Hi Kavya.*tap to edit")).click()
    A.get_by_role("button", name="Edit message").click()
    A.get_by_label("Message", exact=True).last.fill("Hi Kavya! Chai this Sunday in Frisco?")
    A.get_by_role("button", name="Save").click()
    expect(A.locator("main:visible")).to_contain_text("Chai this Sunday"); expect(A.locator("main:visible")).to_contain_text("· edited")
    A.get_by_label("Message", exact=True).first.fill("Second message to delete"); A.keyboard.press("Enter")
    A.get_by_role("button", name=re.compile("^Second message.*tap to edit")).click()
    A.get_by_role("button", name="Delete message").click(); A.get_by_role("button", name="Delete", exact=True).click()
    expect(A.locator("main:visible")).not_to_contain_text("Second message to delete")
    assert psql("select count(*) from messages where body = 'Second message to delete'") == "0"

    # Chat with Aman (mockup thread)
    A.goto(B + "/chats")
    A.locator("main:visible").get_by_role("link", name=re.compile("Aman K\\.")).click()
    expect(A.get_by_text(re.compile(r"Lives near Dallas–Fort Worth$"))).to_be_visible()
    expect(A.locator("header:visible + div")).to_contain_text("Keep personal details private until you trust someone.")
    expect(A.locator("main:visible")).to_contain_text("Tennis next Saturday at 8?")
    # Opening a chat really marks it read in the database (the badge counts from there)
    unread_sql = f"""select count(*) from conversation_members m where m.profile_id='{uid('neeraj@example.com')}'
      and exists (select 1 from messages x where x.conversation_id=m.conversation_id and x.sender_id<>m.profile_id and x.created_at>m.last_read_at)"""
    for _ in range(20):
        if psql(unread_sql) == "0": break
        A.wait_for_timeout(250)
    assert psql(unread_sql) == "0", "opening a chat should mark it read"
    A.get_by_label("Message").fill("Sounds good, see you at 8!"); A.get_by_role("button", name="Send").click()
    expect(A.locator("main:visible").get_by_text("Sounds good, see you at 8!")).to_be_visible()
    shot(A, "s05_chat")
    A.get_by_role("button", name="Safety tips").click(); expect(A.get_by_role("dialog", name="Chatting safely")).to_be_visible(); shot(A, "s06_safety")
    A.get_by_role("button", name="Got it").click()
    A.get_by_role("button", name="More options for this chat").click(); A.get_by_role("button", name="Mute", exact=True).click()
    expect(A.get_by_text("Chat muted.")).to_be_visible()
    assert psql(f"select muted from conversation_members where profile_id='{uid('neeraj@example.com')}' and muted") == "t"

    # Explore: questions
    A.goto(B + "/explore")
    main = A.locator("main:visible")
    expect(main.get_by_text("Where can I get fresh methi and curry leaves near Garland?")).to_be_visible()
    h1b = A.locator("article:visible").filter(has_text="Laid off on H-1B")
    expect(h1b).to_contain_text("Anonymous")
    expect(h1b).not_to_contain_text("Garland area"); expect(h1b).not_to_contain_text("From Rajasthan")   # name and time only
    expect(h1b.locator("div").first.get_by_role("link")).to_have_count(0)   # anonymous author: no profile link
    shot(A, "s07_explore")
    # Instagram-style top bar: hides while scrolling down, comes back on the first scroll up
    title = A.get_by_role("heading", name="Explore", level=1)
    A.set_viewport_size({"width": 390, "height": 600})
    box = "main:visible >> xpath=.."
    A.locator(box).evaluate("el => el.scrollTo(0, 400)"); A.wait_for_timeout(400)
    assert A.locator(box).evaluate("el => el.scrollTop") > 100, "explore column should scroll"
    assert title.evaluate("h => h.getBoundingClientRect().bottom") <= 0, "top bar should hide on scroll down"
    A.locator(box).evaluate("el => el.scrollTo(0, 380)"); A.wait_for_timeout(30)
    part = title.evaluate("h => h.closest('.sticky').getBoundingClientRect().bottom")
    assert part > 0, "top bar should start sliding back with the first pixels of scrolling up"
    A.locator(box).evaluate("el => el.scrollTo(0, 300)"); A.wait_for_timeout(400)
    assert title.evaluate("h => h.getBoundingClientRect().top") >= 0, "top bar should come back on scroll up"
    A.locator(box).evaluate("el => el.scrollTo(0, 0)")
    A.set_viewport_size({"width": 400, "height": 860})
    # Tapping a question author's name opens their profile
    methi = A.locator("article:visible").filter(has_text="Where can I get fresh methi")
    methi.locator("div").first.get_by_role("link").first.click()
    expect(A).to_have_url(re.compile(r"/p/[0-9a-f-]{36}$"))
    A.goto(B + "/explore")
    # Every topic chip shows exactly the questions with that topic (the Food chip once claimed "no questions")
    me = uid("neeraj@example.com")
    for topic in psql("select distinct topic from questions where not hidden").split("\n"):
        A.get_by_role("toolbar", name="Filter questions").get_by_role("button", name=topic, exact=True).click()
        cards = A.locator("article:visible")
        expect(cards.first).to_be_visible()
        for t in cards.locator("span.rounded-full.font-bold").all_inner_texts():
            assert t == topic, (topic, t)
        expect(A.get_by_text(f"No questions about {topic} yet")).to_have_count(0)
    A.get_by_role("toolbar", name="Filter questions").get_by_role("button", name="All", exact=True).click()
    # No "Unanswered" chip: an unanswered count reads as a backlog and puts newcomers off (removed Dec 13)
    expect(A.get_by_role("button", name=re.compile(r"^Unanswered"))).to_have_count(0)
    tiffin = A.locator("article:visible").filter(has_text="Any good tiffin service in Plano?")
    # Feed cards end with ♡ · 💬 · Share; 💬 opens the answers and the answer box right in the card (no new screen)
    tiffin.get_by_role("button", name="Answer", exact=True).click()
    expect(A).to_have_url(re.compile(r"/explore(\?.*)?$")); expect(tiffin.get_by_label("Your answer")).to_be_focused()
    tiffin.get_by_label("Your answer").fill("Try the home kitchen near Legacy and Coit, they deliver lunch boxes.")
    tiffin.get_by_role("button", name="Post answer").click()
    expect(A.get_by_text("Answer posted")).to_be_visible(); expect(tiffin).to_contain_text("Try the home kitchen")
    expect(tiffin.get_by_role("button", name="1 answer")).to_have_attribute("aria-expanded", "true")
    # Back on Explore the card counts the answer
    A.goto(B + "/explore")
    expect(A.locator("article:visible").filter(has_text="Any good tiffin service in Plano?").get_by_role("button", name="1 answer")).to_be_visible()
    # Explore: Questions | Events is a real tab list: one Tab stop, arrow keys switch, each tab owns its panel
    qtab = A.get_by_role("tab", name="Questions"); qtab.focus(); A.keyboard.press("ArrowRight")
    expect(A.get_by_role("tab", name="Events")).to_be_focused(); expect(A.get_by_role("tab", name="Events")).to_have_attribute("aria-selected", "true")
    expect(A.get_by_role("tabpanel", name="Events")).to_be_visible(); expect(qtab).to_have_attribute("tabindex", "-1")
    A.keyboard.press("ArrowLeft"); expect(qtab).to_be_focused(); expect(A.get_by_role("tabpanel", name="Questions")).to_be_visible()
    # Explore: events (design handoff, Dec 13): rows grouped under time headers. Each row: category icon tile,
    # title, one date line, one place line, a bookmark. No "I'm interested" button or organizer link on the list.
    A.get_by_role("tab", name="Events").click()
    expect(A).to_have_url(re.compile(r"tab=events"))
    ev = A.locator("main:visible")
    cricket = ev.locator("article").filter(has_text="Saturday morning cricket meetup")
    popup = ev.locator("article").filter(has_text="Rajasthani food pop-up")
    expect(cricket).not_to_contain_text(re.compile(r"\d+ (from \w+ )?interested"))          # 3 interested is hidden (rule 4)
    expect(cricket).to_contain_text("Holford Park, Garland · Free")                       # line 3: place · price
    expect(popup).to_contain_text("Richardson · $15")                                    # price wins over the count
    expect(popup.locator("img[src='/event-icons/nayboro-event-potluck-food.svg']")).to_have_count(1)   # Food → potluck icon
    expect(cricket.locator("img[src='/event-icons/nayboro-event-sports-cricket.svg']")).to_have_count(1)  # its own icon, from the title
    expect(ev.locator("article img[src$='.png']")).to_have_count(0)                      # never a photo
    expect(ev).not_to_contain_text(re.compile(r"\b(MON|TUE|WED|THU|FRI|SAT|SUN), [A-Z]{3}\b"))  # sentence case, never ALL CAPS
    expect(cricket).to_contain_text(re.compile(r"Sat, [A-Z][a-z]{2} \d{1,2} · 8 AM"))     # ":00" dropped on whole hours
    expect(ev.get_by_role("button", name=re.compile("interested", re.I))).to_have_count(0)
    expect(ev.get_by_role("link", name=re.compile("Organizer site"))).to_have_count(0)
    expect(popup.get_by_role("link")).to_have_count(1)                                   # one link per row for keyboards
    expect(ev.get_by_role("heading", level=3, name=re.compile(r"^(On now|Today|Tomorrow|This week|This weekend|Next week|[A-Z][a-z]+)"))).not_to_have_count(0)
    # The bookmark saves without a question; Saved lists it, and the filter is in the address
    save = cricket.get_by_role("button", name="Save Saturday morning cricket meetup")
    save.click(); expect(save).to_have_attribute("aria-pressed", "true")
    bar = A.get_by_role("toolbar", name="Filter events")
    expect(bar.get_by_role("button")).to_have_text(["All", "This weekend", "Near me", "Free", re.compile(r"^Saved")])
    # Free: only free events
    bar.get_by_role("button", name="Free", exact=True).click()
    expect(A.locator("main:visible")).to_contain_text("Saturday morning cricket meetup"); expect(A.locator("main:visible")).not_to_contain_text("Rajasthani food pop-up")
    bar.get_by_role("button", name="All", exact=True).click()
    # Row 2: category chips with their icon (only those with events); they combine with row 1 and survive a reload
    cats = A.get_by_role("toolbar", name="Event categories")
    # Handoff v3: 11 categories in a fixed order; only the ones with events get a chip
    order = ["Worship", "Festivals", "Music & shows", "Food", "Sports", "Outdoors", "Kids", "Learning", "Social", "Arts", "Community"]
    texts = cats.get_by_role("button").all_inner_texts()
    assert "Food" in texts and "Sports" in texts and texts == [c for c in order if c in texts], texts
    expect(cats.get_by_role("button", name="Food", exact=True).locator("img[src='/event-icons/nayboro-event-potluck-food.svg']")).to_have_count(1)
    food = cats.get_by_role("button", name="Food", exact=True)
    food.click(); expect(food).to_have_attribute("aria-pressed", "true")
    ev = A.locator("main:visible")
    expect(ev).to_contain_text("Rajasthani food pop-up"); expect(ev).to_contain_text("Newcomers potluck"); expect(ev).not_to_contain_text("Saturday morning cricket meetup")
    bar.get_by_role("button", name="Near me").click()                                    # Food + Near me: Irving drops out
    expect(ev).to_contain_text("Rajasthani food pop-up"); expect(ev).not_to_contain_text("Newcomers potluck")
    expect(A).to_have_url(re.compile(r"chip=Near\+me&cat=food$")); A.reload()
    expect(A.get_by_role("toolbar", name="Event categories").get_by_role("button", name="Food", exact=True)).to_have_attribute("aria-pressed", "true")
    expect(A.locator("main:visible")).not_to_contain_text("Newcomers potluck")
    A.get_by_role("toolbar", name="Event categories").get_by_role("button", name="Food", exact=True).click()   # tap again to clear
    bar = A.get_by_role("toolbar", name="Filter events"); bar.get_by_role("button", name="All", exact=True).click()
    expect(A.locator("main:visible")).to_contain_text("Saturday morning cricket meetup")
    ev = A.locator("main:visible")
    bar.get_by_role("button", name=re.compile(r"^Saved")).click()
    expect(ev).to_contain_text("Saturday morning cricket meetup"); expect(ev).not_to_contain_text("Rajasthani food pop-up")
    expect(A).to_have_url(re.compile(r"chip=Saved")); A.reload()
    expect(A.locator("main:visible")).to_contain_text("Saturday morning cricket meetup"); expect(A.locator("main:visible")).not_to_contain_text("Rajasthani food pop-up")
    # "Near me": cities close to Garland stay (Richardson), farther ones go (Frisco, Irving); never a distance
    bar = A.get_by_role("toolbar", name="Filter events")
    bar.get_by_role("button", name="Near me").click()
    expect(A.locator("main:visible")).to_contain_text("Rajasthani food pop-up")
    expect(A.locator("main:visible")).not_to_contain_text("Winter Mela"); expect(A.locator("main:visible")).not_to_contain_text("Newcomers potluck")
    expect(A.locator("main:visible")).not_to_contain_text(re.compile(r"\d\s?(km|mi|miles)\b"))
    # "This weekend" shows the coming Fri to Sun, or says there's nothing and offers all events
    bar.get_by_role("button", name="This weekend").click()
    main = A.locator("main:visible")
    if main.locator("article").count() == 0:
        expect(main.get_by_text("No events this weekend yet.")).to_be_visible()
        expect(main.get_by_role("button", name="See all events")).to_be_visible()
    bar.get_by_role("button", name="All", exact=True).click()
    # Tapping a row opens the event page: schedule, place with directions, price, host, interest, organizer link
    popup = A.locator("main:visible article").filter(has_text="Rajasthani food pop-up")
    popup.click(position={"x": 120, "y": 30})
    expect(A).to_have_url(re.compile(r"/explore/e/[0-9a-f-]{36}$"))
    expect(A.get_by_role("heading", level=1, name="Rajasthani food pop-up")).to_be_visible()
    expect(A.get_by_text("Hosted by")).to_be_visible(); expect(A.get_by_text("DFW Desi Kitchens", exact=True)).to_be_visible()
    expect(A.get_by_text(re.compile(r"\d+ (people near you are|from Rajasthan) interested"))).to_be_visible()
    expect(A.get_by_text("12 PM to 4 PM")).to_be_visible(); expect(A.get_by_text("$15", exact=True)).to_be_visible()
    expect(A.get_by_role("link", name=re.compile("^Directions"))).to_have_attribute("href", re.compile(r"google\.com/maps/search"))
    # The first trip to an organizer's page explains where it goes and that we aren't affiliated
    A.get_by_role("link", name=re.compile("^Organizer site")).click()
    panel = A.get_by_role("dialog", name=re.compile(r"^Opening the organizer.s page"))
    expect(panel).to_contain_text("isn't affiliated"); expect(panel).to_contain_text("example.com")
    panel.get_by_role("button", name="Cancel").click()
    A.get_by_role("button", name="About these events").click()
    expect(A.get_by_role("dialog")).to_contain_text("Our team picks these DFW events"); A.get_by_role("button", name="Got it").click()
    page_save = A.get_by_role("button", name="Save", exact=True)
    page_save.click(); expect(A.get_by_role("button", name="Saved", exact=True)).to_have_attribute("aria-pressed", "true")
    shot(A, "s08b_event_page")
    A.get_by_role("button", name="Back").click(); expect(A).to_have_url(re.compile(r"/explore"))
    A.goto(B + "/explore?tab=events")
    shot(A, "s08_events")

    # ── Search screen: question words, answer words, typos, popular searches, nothing found → "Ask it" ──
    A.goto(B + "/explore"); A.get_by_role("link", name="Search questions").click(); expect(A).to_have_url(re.compile(r"/explore/search$"))
    expect(A.get_by_role("region", name="Try searching for")).to_be_visible()
    box = A.get_by_role("searchbox", name="Search questions around Garland")
    box.press_sequentially("meth")
    expect(A.get_by_role("status")).to_have_text("1 question matches ‘meth’")
    expect(A.get_by_role("link", name=re.compile("fresh methi and curry leaves"))).to_be_visible()
    box.fill("belt line"); expect(A.get_by_role("link", name=re.compile("fresh methi and curry leaves"))).to_be_visible()   # only in an answer
    box.fill("crickt"); expect(A.get_by_role("link", name=re.compile("cricket", re.I)).first).to_be_visible()             # typo
    shot(A, "s08b_search")
    A.get_by_role("link", name=re.compile("cricket", re.I)).first.click(); expect(A).to_have_url(re.compile(r"/explore/q/[0-9a-f-]{36}$"))
    expect(A.locator("article:visible")).to_have_count(1)
    A.goto(B + "/explore/search"); box = A.get_by_role("searchbox", name="Search questions around Garland")
    box.fill("idli batter"); expect(A.get_by_text("No questions about ‘idli batter’ yet")).to_be_visible()
    A.get_by_role("link", name="Ask it").click(); expect(A).to_have_url(re.compile(r"/explore/ask\?q=idli"))
    expect(A.get_by_label("Your question")).to_have_value("idli batter")

    # Typing with real key presses keeps every space (Ask and Help once dropped the first one)
    A.goto(B + "/explore/ask")
    A.get_by_label("Your question").click(); A.keyboard.type("Test hi there friends", delay=40)
    expect(A.get_by_label("Your question")).to_have_value("Test hi there friends")
    A.goto(B + "/help")
    msg = A.locator("textarea:visible").first
    msg.click(); A.keyboard.type("Test validation only do not send", delay=40)
    expect(msg).to_have_value("Test validation only do not send")

    # Ask an anonymous question (the typing test above left a draft: it comes back, then we replace it)
    A.goto(B + "/explore/ask"); expect(A.get_by_label("Your question")).to_have_value("Test hi there friends")
    A.get_by_label("Your question").fill("Any weekend cricket groups around Garland?")
    expect(A.get_by_text("42 / 300")).to_be_visible()
    # Every question needs details, and the asker picks the topic (required): Post waits for both
    expect(A.get_by_role("button", name="Post question")).to_be_disabled(); expect(A.get_by_text("Still needed: details, a topic.")).to_be_visible()
    A.get_by_label("Details").fill("We play tape-ball on Sunday mornings and need a regular group.")
    expect(A.get_by_role("button", name="Post question")).to_be_disabled(); expect(A.get_by_text("Still needed: a topic.")).to_be_visible()
    A.get_by_role("group", name=re.compile("^Topic")).get_by_role("button", name="Friends, sports & weekends").click()
    A.get_by_role("switch", name=re.compile("^Ask anonymously")).click()
    expect(A.get_by_text("Posting as Anonymous")).to_be_visible()
    # The draft survives a refresh: text, details, topic and anonymity come back together
    A.wait_for_timeout(300); A.reload()
    expect(A.get_by_label("Your question")).to_have_value("Any weekend cricket groups around Garland?")
    expect(A.get_by_label("Details")).to_have_value("We play tape-ball on Sunday mornings and need a regular group.")
    expect(A.get_by_text("Posting as Anonymous")).to_be_visible(); expect(A.get_by_role("button", name="Post question")).to_be_enabled()
    shot(A, "s09_ask")
    A.get_by_role("button", name="Post question").click()
    expect(A.get_by_role("heading", name="Your question is live")).to_be_visible(); shot(A, "s09b_posted")
    A.get_by_role("link", name="Back to Explore").click(); expect(A).to_have_url(re.compile(r"/explore$"))
    expect(A.locator("article:visible").first).to_contain_text("You (anonymous)")
    A.goto(B + "/explore/ask"); expect(A.get_by_label("Your question")).to_have_value("")      # posting cleared the draft
    A.goto(B + "/explore")
    # Your own question: ⋯ → Edit question (shows "edited"); the title opens the question page
    A.locator("article:visible").first.get_by_role("button", name="More options for this question").click()
    A.get_by_role("button", name="Edit question").click()
    A.get_by_label("Text").fill("Any weekend cricket groups around Garland or Rowlett?")
    A.get_by_role("button", name="Save").click()
    expect(A.locator("article:visible").first).to_contain_text("Garland or Rowlett?"); expect(A.locator("article:visible").first).to_contain_text("edited")
    A.locator("article:visible").first.get_by_role("link", name=re.compile("Garland or Rowlett")).click()
    expect(A).to_have_url(re.compile(r"/explore/q/[0-9a-f-]{36}$"))
    A.go_back(); expect(A).to_have_url(re.compile(r"/explore$"))
    # Selling is refused
    A.goto(B + "/explore/ask")
    A.get_by_label("Your question").fill("Selling my car, whatsapp me for price")
    expect(A.get_by_text("This looks like selling or an ad.")).to_be_visible()
    expect(A.get_by_role("button", name="Post question")).to_be_disabled()

    # Help
    A.goto(B + "/help?topic=event")
    expect(A.get_by_role("button", name="Suggest an event")).to_have_attribute("aria-pressed", "true")
    expect(A.get_by_label("Reply to")).to_have_value("neeraj@example.com")
    A.get_by_label("Your message").fill("Diwali mela at Frisco Commons on Dec 5, frisco.org/mela")
    shot(A, "s10_help")
    A.get_by_role("button", name="Send message").click()
    expect(A.get_by_text("Thanks, we got it")).to_be_visible()
    assert psql("select count(*) from contact_messages where topic='event'") == "1"

    # Block Vikram from his profile → gone from People and his hello disappears
    A.goto(B + "/p/d0000000-0000-0000-0000-000000000008")
    A.get_by_role("button", name="More options for Vikram").click(); A.get_by_role("button", name="Block Vikram").click()
    A.get_by_role("button", name="Block Vikram").click()
    expect(A).to_have_url(re.compile(r"/people$"))
    expect(A.locator("main:visible")).not_to_contain_text("Vikram")
    A.goto(B + "/chats"); expect(A.locator("main:visible")).not_to_contain_text("Vikram")
    # You → Blocked people lists him; unblock works (then block again for the rest of the run)
    A.goto(B + "/you/settings"); A.get_by_role("link", name=re.compile("^Blocked people")).click()
    expect(A.get_by_role("heading", name="Blocked people")).to_be_visible(); shot(A, "s10b_blocked")
    A.get_by_role("button", name="Unblock").click(); expect(A.get_by_text("Vikram B. is unblocked")).to_be_visible()
    assert psql("select count(*) from blocks") == "0"
    psql(f"insert into blocks (blocker_id, blocked_id) values ('{uid('neeraj@example.com')}', 'd0000000-0000-0000-0000-000000000008')")

    # ── You › Edit: one plain screen; Save keeps the photo and goes back to You ──
    A.goto(B + "/you"); A.get_by_role("link", name="Edit", exact=True).click()
    expect(A).to_have_url(re.compile(r"/you/edit$")); expect(A.get_by_role("heading", name="Edit profile")).to_be_visible()
    A.get_by_label("About you").fill("Weekend tennis, always up for chai."); shot(A, "s10c_edit_profile")
    A.get_by_role("button", name="Save").click(); expect(A).to_have_url(re.compile(r"/you$"))
    assert psql(f"select intro from profiles where id = '{uid('neeraj@example.com')}'") == "Weekend tennis, always up for chai."
    # Settings › My area: change city, then change back
    A.goto(B + "/you/settings"); A.get_by_role("link", name=re.compile("^My area")).click()
    expect(A).to_have_url(re.compile(r"/you/area$"))
    area0 = psql(f"select area_id from profiles where id = '{uid('neeraj@example.com')}'")
    A.get_by_role("button", name="Enter my city instead").click()
    A.get_by_label("Your city or ZIP").fill("Frisco"); A.get_by_role("button", name=re.compile(r"^Frisco, TX")).first.click()
    A.get_by_role("button", name="Save").click(); expect(A).to_have_url(re.compile(r"/you/settings$"))
    assert psql(f"select a.name from profiles p join areas a on a.id = p.area_id where p.id = '{uid('neeraj@example.com')}'") == "Frisco"
    psql(f"update profiles set area_id = {area0} where id = '{uid('neeraj@example.com')}'")

    # ── Feed cards (design, Dec 11): topic on the right, ♡ like · 💬 answers · Share, no answers in the feed ──
    A.goto(B + "/explore")
    feed = A.locator("main:visible")
    expect(feed.get_by_role("button", name=re.compile(r"^More options for .+answer"))).to_have_count(0)
    card = feed.locator("article").filter(has=A.get_by_role("button", name=re.compile(r"^Like, \d+$"))).first
    qtitle = card.get_by_role("heading").inner_text()
    card = feed.locator("article").filter(has=A.get_by_role("heading", name=qtitle, exact=True))
    likes = int(re.search(r"\d+", card.get_by_role("button", name=re.compile(r"^Like")).get_attribute("aria-label")).group())
    card.get_by_role("button", name=re.compile(r"^Like")).click()
    expect(card.get_by_role("button", name=f"Like, {likes + 1}")).to_have_attribute("aria-pressed", "true")
    A.reload(); expect(card.get_by_role("button", name=f"Like, {likes + 1}")).to_have_attribute("aria-pressed", "true")   # saved
    card.get_by_role("button", name=re.compile(r"^Like")).click(); expect(card.get_by_role("button", name=f"Like, {likes}")).to_have_attribute("aria-pressed", "false")
    expect(card.get_by_role("button", name="Share")).to_be_visible()

    # ── @mentions: in a card's answers, type "@", pick someone in the question, post; they get "mentioned you" ──
    target = feed.locator("article").filter(has=A.get_by_role("button", name=re.compile(r"^\d+ answers?$"))).filter(has=A.get_by_role("button", name=re.compile(r"^Like"))).first
    ttitle = target.get_by_role("heading").inner_text()
    target = feed.locator("article").filter(has=A.get_by_role("heading", name=ttitle, exact=True))
    target.get_by_role("button", name=re.compile(r"^\d+ answers?$")).click()
    who = re.match(r"More options for (.+)'s answer", target.get_by_role("button", name=re.compile(r"^More options for .+'s answer$")).first.get_attribute("aria-label")).group(1)
    box = target.get_by_label("Your answer")
    box.press_sequentially("Good tip! @" + who[:2])
    A.get_by_role("listbox", name="People to mention").get_by_role("option", name=who).click()
    expect(box).to_have_value(f"Good tip! @{who} ")
    box.press_sequentially("thanks, I went there too.")
    target.get_by_role("button", name="Post answer").click(); expect(A.get_by_text("Answer posted")).to_be_visible()
    expect(target.locator("b", has_text=f"@{who}").first).to_be_visible()   # shown in bold
    # Replies: "Reply" under an answer opens a small box; the reply shows under it, and its author is told in Activity
    target.get_by_role("button", name="Reply").first.click()
    rbox = target.get_by_label(re.compile(r"^Reply to "))
    expect(rbox).to_be_focused(); rbox.fill("Which one did you like best?")
    target.get_by_role("button", name="Post reply").click(); expect(A.get_by_text("Reply posted")).to_be_visible()
    expect(target).to_contain_text("Which one did you like best?")
    assert psql("select count(*) from notifications where kind = 'reply' and sent_at is not null") in ("0", "1")   # 0 when the answer was your own
    target.get_by_role("button", name="Delete your reply").click(); expect(target).not_to_contain_text("Which one did you like best?")
    assert psql(f"select count(*) from mentions m join profiles p on p.id = m.mentioned_id where p.first_name || ' ' || left(p.last_name, 1) || '.' = '{who}'") == "1"
    assert psql("select count(*) from notifications where kind = 'mention' and sent_at is not null") == "1"   # Activity only, no email
    # ── Explore: "Your roots, nearby" (a safe count, no distances) → See them opens People on that filter ──
    A.goto(B + "/explore")
    card = A.get_by_role("region", name="Your roots, nearby")
    expect(card).to_contain_text(re.compile(r"\d+ people from (Jaipur|Rajasthan|India) live around Dallas–Fort Worth")); expect(card).not_to_contain_text("miles")
    shot(A, "s10c_roots_card")
    card.get_by_role("link", name="See them").click(); expect(A).to_have_url(re.compile(r"/people\?chip=region$"))
    expect(A.get_by_role("button", name="Same hometown")).to_have_attribute("aria-pressed", "true")

    # ── Activity: the bell shows a dot for something new; the list splits New / Earlier; seen after a visit ──
    psql(f"insert into notifications (recipient_id, kind, actor_id, sent_at) values ('{uid('neeraj@example.com')}', 'accepted', 'd0000000-0000-0000-0000-000000000002', now())")
    A.goto(B + "/explore"); A.get_by_role("link", name="Activity, new items").click()
    expect(A.get_by_role("heading", name="Activity")).to_be_visible()
    new = A.get_by_role("region", name="New"); expect(new).to_contain_text("Kavya S. accepted your hi"); expect(new).to_contain_text("Start chatting")
    shot(A, "s10d_activity")
    A.get_by_role("button", name="Mark all read").click(); expect(A.get_by_role("region", name="New")).to_have_count(0)
    A.goto(B + "/explore"); expect(A.get_by_role("link", name="Activity", exact=True)).to_be_visible()
    # What screen readers get (the accessibility tree) keeps words apart: no "Profile60%", "Helpful ·0", "K.answered"
    for path in ["/you", "/activity", "/explore", "/explore?tab=events", "/p/d0000000-0000-0000-0000-000000000002"]:
        A.goto(B + path); A.wait_for_load_state("networkidle")
        tree = A.locator("body").aria_snapshot()
        bad = re.findall(r"Profile\d|Helpful ·\d|[a-z]\.(?:answered|accepted|asked)|Joined[A-Z]|around[A-Z]|[a-z](?:Lives|From|Joined)\b", tree)
        assert not bad, (path, bad)

    # Report Arjun
    A.goto(B + "/p/d0000000-0000-0000-0000-000000000006")
    A.get_by_role("button", name="More options for Arjun").click(); A.get_by_role("button", name=re.compile("^Report Arjun")).click()
    A.get_by_role("button", name="Fake profile").click(); expect(A.get_by_text("Our team will review this.")).to_be_visible()
    assert psql("select count(*) from reports where reason='Fake profile'") == "1"

    # ── Second real user: Sana (Jaipur → Plano) ──
    b_ctx, Bp, b_errs = join(browser, "sana@example.com", "Sana", "Mehra", "Jaipur", ["Tennis", "Book club", "Chai meetups"], "75023")
    sana = uid("sana@example.com")
    A.goto(B + f"/p/{sana}")
    expect(A.get_by_text("Both from Rajasthan")).to_be_visible()      # Sana shows her state (the new default)
    A.get_by_role("button", name="Say hi to Sana").click()
    A.get_by_label("Your note").fill("Hi Sana! Fellow Jaipur person, tennis sometime?")
    A.get_by_role("button", name="Send hi").click(); expect(A.get_by_role("button", name="Hi sent")).to_be_visible()

    Bp.goto(B + "/chats")
    sec = Bp.locator("section:visible").filter(has_text="Neeraj A.")
    expect(sec).to_contain_text("From Rajasthan")
    expect(sec).to_contain_text("Fellow Jaipur person, tennis sometime?")
    shot(Bp, "s11_sana_hello")
    sec.get_by_role("button", name="Accept").click()
    expect(Bp).to_have_url(re.compile(r"/chats/[0-9a-f-]{36}$"))
    Bp.get_by_label("Message").fill("Yes! Saturday morning works."); Bp.keyboard.press("Enter")
    expect(Bp.locator("main:visible").get_by_text("Yes! Saturday morning works.")).to_be_visible()

    A.goto(B + "/chats")
    row = A.locator("main:visible").get_by_role("link", name=re.compile("Sana M\\."))
    expect(row).to_contain_text("Yes! Saturday morning works.")
    row.click()
    expect(A.locator("main:visible").get_by_text("Yes! Saturday morning works.")).to_be_visible()
    A.get_by_label("Message").fill("Great, Firewheel at 8?"); A.keyboard.press("Enter")
    Bp.reload(); expect(Bp.locator("main:visible").get_by_text("Great, Firewheel at 8?")).to_be_visible()
    shot(Bp, "s12_sana_chat")

    # Sana can't open Neeraj's chat with Aman (not a member) → 404
    aman_conv = psql(f"select conversation_id from conversation_members where profile_id='d0000000-0000-0000-0000-000000000003' limit 1")
    Bp.goto(B + f"/chats/{aman_conv}")
    expect(Bp.get_by_role("heading", name="We couldn't find that")).to_be_visible()
    expect(Bp.locator("body")).not_to_contain_text("Firewheel")

    # ── Email alerts ──
    assert dispatch("wrong")[0] == 401
    psql("update notifications set sent_at = now() where sent_at is null")  # ignore alerts to demo people
    A.goto(B + f"/p/{sana}")
    # (Neeraj already said hi to Sana above and she accepted; send fresh activity for the alert test)
    q = psql(f"insert into questions (author_id, body, topic) values ('{sana}', 'Best place for chai near Plano on weekends?', 'Food & groceries') returning id")
    A.goto(B + "/explore")
    chai = A.locator("article:visible").filter(has_text="Best place for chai near Plano")
    chai.get_by_role("button", name="Answer", exact=True).click()
    chai.get_by_label("Your answer").fill("Try the cafe on 15th Street, great masala chai.")
    chai.get_by_role("button", name="Post answer").click(); expect(A.get_by_text("Answer posted")).to_be_visible()
    status, res = dispatch()
    assert status == 200 and res["emails"] == 1, res
    mail = emails()[-1]
    assert mail["to"] == ["sana@example.com"] and mail["subject"] == "Neeraj A. answered your question on Nayboro", mail["subject"]
    assert "Best place for chai near Plano" in mail["html"] and "Turn off email alerts" in mail["html"]
    assert dispatch()[1]["emails"] == 0                                # each alert goes out once
    # Unsubscribe from the email link (and a tampered link is refused)
    link = re.search(r'href="(http://localhost:3123/api/unsubscribe[^"]+)"', mail["html"]).group(1).replace("&amp;", "&")
    Bp.goto(link[:-3] + "xyz"); expect(Bp.get_by_role("heading", name="That link didn't work")).to_be_visible()
    assert psql(f"select email_alerts from profiles where id='{sana}'") == "t"
    Bp.goto(link); expect(Bp.get_by_role("heading", name="Email alerts are off")).to_be_visible()
    assert psql(f"select email_alerts from profiles where id='{sana}'") == "f"
    shot(Bp, "s13_unsubscribed")
    # Hello + accepted alerts, grouped into one email per person
    psql(f"update profiles set email_alerts = true where id='{sana}'")
    rid = psql("select id from profiles where id::text like 'd0000000%' and first_name='Rohit'")
    psql(f"insert into hellos (from_id, to_id, message) values ('{rid}', '{sana}', 'Hi Sana, doubles on Saturday?')")
    psql(f"insert into hellos (from_id, to_id, message) values ('d0000000-0000-0000-0000-000000000007', '{sana}', 'Hello from a fellow Jaipurite!')")
    status, res = dispatch()
    mail = emails()[-1]
    assert res["emails"] == 1 and mail["subject"] == "2 people said hi on Nayboro", (res, mail["subject"])
    assert "Hi Sana, doubles on Saturday?" in mail["text"]

    # ── Spam limit shows a friendly message ──
    me = uid("neeraj@example.com")
    psql(f"insert into questions (author_id, body) select '{me}', 'Filler question number ' || g from generate_series(1,4) g")
    A.goto(B + "/explore/ask")
    A.get_by_label("Your question").fill("Any badminton courts open late in Garland?")
    A.get_by_label("Details").fill("Looking for somewhere to play after 9 PM on weekdays.")
    A.get_by_role("group", name=re.compile("^Topic")).get_by_role("button", name="Friends, sports & weekends").click()
    A.get_by_role("button", name="Post question").click()
    expect(A.get_by_text("You have asked 5 questions today. Try again tomorrow.")).to_be_visible()

    # ── Report a question, then moderate it in Admin ──
    A.goto(B + "/explore")
    jalebi = A.locator("article:visible").filter(has_text="fresh jalebi")
    jalebi.get_by_role("button", name="More options for this question").click(); A.get_by_role("button", name="Report question").click()
    A.get_by_role("button", name="Selling or advertising").click(); expect(A.get_by_text("Our team will review this.")).to_be_visible()
    # Non-admins can't open Admin
    Bp.goto(B + "/admin"); expect(Bp.get_by_role("heading", name="We couldn't find that")).to_be_visible()
    psql(f"insert into admins values ('{me}')")
    A.goto(B + "/people")
    A.get_by_role("link", name="You", exact=True).click(); A.get_by_role("link", name="Admin").click()
    expect(A).to_have_url(re.compile(r"/admin$"))
    rep = A.locator("article:visible").filter(has_text="fresh jalebi")
    expect(rep).to_contain_text("Selling or advertising")
    expect(A.locator("article:visible").filter(has_text="Arjun")).to_contain_text("Fake profile")
    shot(A, "s14_admin_reports")
    rep.get_by_role("button", name="Hide question").click(); expect(A.get_by_text("Hidden from everyone")).to_be_visible()
    A.on("dialog", lambda d: d.accept())
    A.locator("article:visible").filter(has_text="Arjun").get_by_role("button", name="Pause account").click()
    expect(A.get_by_text("Arjun Mehta paused")).to_be_visible()
    A.get_by_role("button", name=re.compile(r"^Paused · 1")).click()
    expect(A.locator("main:visible")).to_contain_text("Arjun Mehta")
    A.get_by_role("button", name=re.compile(r"^Messages")).click()
    expect(A.locator("main:visible")).to_contain_text("Diwali mela at Frisco Commons")
    A.get_by_role("button", name="Mark done").first.click(); expect(A.get_by_text("Marked done")).to_be_visible()
    A.get_by_role("button", name=re.compile(r"^Events")).click()
    A.get_by_label("Title").fill("Garba night at Plano Event Center")
    A.get_by_label("Starts").fill((__import__("datetime").date.today() + __import__("datetime").timedelta(days=7)).isoformat() + "T19:00")   # always a week ahead
    A.get_by_label("Place").fill("Plano Event Center")
    A.get_by_label("City").fill("Plano"); A.get_by_role("option", name=re.compile(r"^Plano, TX")).click()
    A.get_by_label("Category").select_option("Dance & culture"); A.get_by_label("Price").fill("$20")
    A.get_by_label("Organiser").fill("DFW Garba Collective"); A.get_by_label("Link to details").fill("https://example.com/garba")
    shot(A, "s15_admin_event")
    A.get_by_role("button", name="Add event").click(); expect(A.get_by_text("Event added")).to_be_visible()
    # Effects for everyone else
    Bp.goto(B + "/explore")
    expect(Bp.locator("main:visible")).not_to_contain_text("fresh jalebi")
    Bp.goto(B + "/explore?tab=events"); expect(Bp.locator("main:visible")).to_contain_text("Garba night at Plano Event Center")
    Bp.goto(B + "/people"); expect(Bp.locator("main:visible")).not_to_contain_text("Arjun")
    Bp.goto(B + "/explore")
    expect(Bp.locator("main:visible")).not_to_contain_text("Count me in! What time do you start?")   # paused person's answer gone

    # ── Seed content (PRD Phase 0): mark 3 real team accounts, import 30 questions (drip) and 45 events ──
    for n, pid in enumerate(["d0000000-0000-0000-0000-000000000001", "d0000000-0000-0000-0000-000000000004", "d0000000-0000-0000-0000-000000000011"]):
        psql(f"update auth.users set email = 'team{n}@example.com' where id = '{pid}'")
    A.goto(B + "/admin"); A.get_by_role("button", name=re.compile(r"^Seed content")).click()
    expect(A.get_by_role("button", name="Import seeded questions")).to_be_disabled()     # needs 3 team accounts
    for n in range(3):
        A.get_by_label("Team member's email").fill(f"team{n}@example.com"); A.get_by_role("button", name="Add", exact=True).click()
        expect(A.get_by_text(f"team{n}@example.com")).to_be_visible()
    A.get_by_role("button", name="Import seeded questions").click()
    expect(A.get_by_text(re.compile(r"Imported 30 questions"))).to_be_visible(timeout=60000)
    assert psql("select count(*) from questions where seed_key is not null") == "30"
    live = int(psql("select count(*) from questions where seed_key is not null and created_at <= now()"))
    assert 1 <= live < 150, live                                                         # a drip, not a dump
    assert psql("select count(*) from questions where seed_key is not null and created_at < now() - interval '1 minute'") == "0"   # never backdated
    assert psql("select max(cnt) - min(cnt) <= 1 from (select count(*) cnt from questions where seed_key is not null group by author_id) x") == "t"  # turns
    assert psql("select count(*) from answers a join questions q on q.id = a.question_id where a.seed_key is not null and a.author_id = q.author_id") == "0"
    assert psql("select count(*) from notifications n join questions q on q.id = n.ref_id where q.seed_key is not null") == "0"   # no alerts
    A.reload(); A.get_by_role("button", name="Seed content").click()
    expect(A.get_by_text(re.compile(r"30 imported"))).to_be_visible(); expect(A.get_by_text("Not imported yet.")).to_have_count(0)   # admins see the real count
    A.get_by_role("button", name="Import any missing").click()
    expect(A.get_by_text(re.compile(r"Imported 0 questions \(30 already there\)"))).to_be_visible(timeout=60000)
    # Two more join the team after the import: the questions not live yet are shared so everyone posts
    before = psql("select string_agg(id::text || author_id::text, ',' order by id) from questions where seed_key is not null and created_at <= now()")
    for n, pid in [(3, "d0000000-0000-0000-0000-000000000012"), (4, "d0000000-0000-0000-0000-000000000013")]:
        psql(f"update auth.users set email = 'team{n}@example.com' where id = '{pid}'")
        A.get_by_label("Team member's email").fill(f"team{n}@example.com"); A.get_by_role("button", name="Add", exact=True).click()
        expect(A.get_by_text(f"team{n}@example.com")).to_be_visible()
    A.reload(); A.get_by_role("button", name=re.compile(r"^Seed content")).click()
    A.get_by_role("button", name="Share upcoming questions with the whole team").click()
    expect(A.get_by_text("Upcoming questions shared with the whole team")).to_be_visible(timeout=30000)
    assert psql("select string_agg(id::text || author_id::text, ',' order by id) from questions where seed_key is not null and created_at <= now()") == before   # live posts keep their author
    assert psql("select max(c) - min(c) <= 1 from (select count(*) c from questions q join profiles p on p.id = q.author_id and p.is_team where q.seed_key is not null group by q.author_id) x") == "t", "uneven"
    assert psql("select count(distinct author_id) from questions where seed_key is not null") == "5"
    assert psql("select count(*) from answers a join questions q on q.id = a.question_id where a.seed_key is not null and a.author_id = q.author_id") == "0"   # never answer your own
    assert psql("select count(*) from (select question_id, author_id from answers where seed_key is not null group by 1, 2 having count(*) > 1) x") == "0"   # one answer each
    A.get_by_role("button", name="Import seeded events").click()
    expect(A.get_by_text(re.compile(r"Imported 45 events"))).to_be_visible(timeout=30000)
    waiting = A.locator("article").filter(has_text="Link is a guide; swap for official page").first
    waiting.get_by_label("Organizer's page").fill("https://www.example.org/official"); waiting.get_by_role("button", name="Checked, publish").click()
    expect(A.get_by_text(re.compile(r"is live$"))).to_be_visible()
    # Members see the seeded events with Nayboro's icons; never the team's notes
    Bp.goto(B + "/explore?tab=events"); ev = Bp.locator("main:visible")
    # (seeded events have real dates: check ones that run into January so the test doesn't age out)
    expect(ev).to_contain_text("ICE! at Gaylord Texan"); expect(ev.locator("img[src^='/event-icons/nayboro-event-']").first).to_be_visible()
    expect(ev).not_to_contain_text("swap for official page"); expect(ev).not_to_contain_text("Kartika Maasa")     # waiting for a check
    # Links say where they go; a date-only event never shows a made-up midnight-to-midnight time
    expect(ev).not_to_contain_text("12:00 AM"); expect(ev).not_to_contain_text("12 AM to 11:59 PM")
    bowl = ev.locator("article").filter(has_text="Goodyear Cotton Bowl Classic").first
    expect(bowl).not_to_contain_text("Time to be announced")               # the list just shows the date…
    bowl.click(position={"x": 120, "y": 30}); expect(Bp.get_by_text("Time to be announced")).to_be_visible()   # …the page says so
    Bp.goto(B + "/explore?tab=events"); ev = Bp.locator("main:visible")
    ev.locator("article").filter(has_text="ICE! at Gaylord Texan").first.click(position={"x": 120, "y": 30})
    expect(Bp.get_by_role("link", name=re.compile(r"^Tickets"))).to_have_attribute("href", re.compile("gaylordtexan"))   # links say where they go
    # A team member's profile shows the badge; their feed cards do not (Dec 21)
    Bp.goto(B + "/p/d0000000-0000-0000-0000-000000000004")
    expect(Bp.get_by_text("Nayboro Team")).to_be_visible(); expect(Bp.get_by_text("Part of the team that runs Nayboro.")).to_be_visible()
    # Team profile layout (design, Dec 9): no Joined / New here / in-common / interests; a plain "Say hi"
    expect(Bp.get_by_text(re.compile(r"^Joined "))).to_have_count(0); expect(Bp.get_by_text("New here")).to_have_count(0)
    expect(Bp.get_by_label("What you have in common")).to_have_count(0); expect(Bp.get_by_text("INTO", exact=True)).to_have_count(0)
    expect(Bp.get_by_role("button", name="Say hi", exact=True)).to_be_visible()
    expect(Bp.get_by_role("button", name="More options", exact=False)).to_be_visible()   # block and report stay one tap away
    shot(Bp, "s20_team_profile")
    Bp.goto(B + "/explore"); expect(Bp.locator("main:visible").get_by_text("Nayboro Team")).to_have_count(0)   # no badge on feed cards; profile only (Dec 21)

    # ── "Someone from your state just joined near you" (Dec 19): one email; never for a hidden hometown ──
    psql("update notifications set sent_at = now() where sent_at is null")
    nisha = "d0000000-0000-0000-0000-000000000007"
    psql(f"update profiles set onboarded_at = null where id = '{nisha}'"); psql(f"update profiles set onboarded_at = now() where id = '{nisha}'")
    status, res = dispatch(); assert status == 200, res
    got = [m for m in emails() if m["subject"] == "Nisha T. from Rajasthan just joined near Allen on Nayboro"]
    assert got, [m["subject"] for m in emails()[-5:]]                                  # members from Rajasthan around DFW
    mail = got[-1]
    # one a day at most: whoever already heard about someone today is not emailed again
    assert psql("select count(*) from (select recipient_id from notifications where kind = 'neighbor' and created_at > now() - interval '20 hours' group by 1 having count(*) > 1) x") == "0"
    assert f"/p/{nisha}" in mail["html"] and "Say hi" in mail["html"]
    priya = psql("select id from profiles where id::text like 'd0000000%' and first_name = 'Priya'")
    psql(f"update profiles set root_level = 'hidden', onboarded_at = null where id = '{priya}'"); psql(f"update profiles set onboarded_at = now() where id = '{priya}'")
    assert psql(f"select count(*) from notifications where kind = 'neighbor' and actor_id = '{priya}'") == "0"
    psql(f"update profiles set root_level = 'city' where id = '{priya}'")

    # ── Nationwide: someone in Fremont, CA uses "Find my city" ──
    c_ctx = browser.new_context(viewport={"width": 400, "height": 860}, geolocation={"latitude": 37.5485, "longitude": -121.9886}, permissions=["geolocation"])
    C = c_ctx.new_page()
    C.goto(B + "/login?next=/setup")
    password_sign_in(C, "maya@example.com"); expect(C).to_have_url(re.compile(r"/setup$"))
    C.get_by_label("First name").fill("Maya"); C.get_by_role("checkbox").check(); C.get_by_role("button", name="Continue").click()
    C.get_by_role("button", name="Allow location").click()
    expect(C.get_by_text("You're in Fremont, CA")).to_be_visible()
    expect(C.get_by_text("Part of San Francisco Bay Area")).to_be_visible()
    shot(C, "s17_fremont_found")
    # Typing works for any US city or ZIP too
    C.get_by_role("button", name="Not right? Enter my city").click()
    C.get_by_label("Your city or ZIP").fill("San Jo")
    expect(C.get_by_role("button", name=re.compile(r"San Jose, CA"))).to_contain_text("San Francisco Bay Area")
    C.get_by_label("Your city or ZIP").fill("02139")
    expect(C.get_by_role("button", name=re.compile(r"Cambridge, MA 02139"))).to_contain_text("Boston area")
    shot(C, "s18_search_any_city")
    C.get_by_role("button", name=re.compile(r"San Jose, CA")).click() if C.get_by_role("button", name=re.compile(r"San Jose, CA")).count() else None
    C.get_by_label("Your city or ZIP").fill("Fremont"); C.get_by_role("button", name=re.compile(r"^Fremont, CA")).click()
    C.get_by_role("button", name="Continue").click()
    C.get_by_label("Hometown").fill("Pun"); C.get_by_role("button", name=re.compile("^Pune")).first.click(); C.get_by_role("button", name="Continue").click()
    for i in ["Running", "Cooking", "Book club"]: C.get_by_role("button", name=i, exact=True).click()
    C.get_by_role("button", name="Finish").click()
    expect(C.get_by_role("heading", name="You're in, Maya!")).to_be_visible()
    expect(C.get_by_text("You're one of the first here.", exact=False)).to_be_visible()     # nobody from Maharashtra in the Bay Area yet
    C.get_by_role("button", name="See everyone near you").click(); expect(C).to_have_url(re.compile(r"/people$"))
    C.goto(B + "/explore")
    expect(C.locator("main:visible")).not_to_contain_text("methi and curry leaves")   # DFW questions stay in DFW
    C.goto(B + "/people"); expect(C.locator("main:visible")).not_to_contain_text("Kavya")   # DFW people are a different community
    C.goto(B + "/explore/ask"); expect(C.get_by_text("Visible to people around Fremont")).to_be_visible()
    shot(C, "s19_bay_area_ask")
    # Sana (Plano) can't see Maya on People either
    Bp.goto(B + "/people"); expect(Bp.locator("main:visible")).not_to_contain_text("Maya")

    # ── Laptop width: the phone app framed in the middle (design, Dec 9): bottom tabs and bell, no sidebar ──
    A.set_viewport_size({"width": 1440, "height": 900})
    for path, name in [("/explore", "d1_explore"), ("/chats", "d2_chats"), ("/people", "d3_people")]:
        A.goto(B + path)
        frame = A.locator(".app-frame:visible").first.bounding_box()
        assert 390 <= frame["width"] <= 400 and abs(frame["x"] + frame["width"] / 2 - 720) < 2, frame   # 440 px at 90% (design, Dec 10), centred
        assert frame["y"] + frame["height"] <= 900 - 20, frame   # still fits the window
        expect(A.locator("aside")).to_have_count(0)
        expect(A.get_by_role("navigation", name="Main").filter(visible=True)).to_be_visible()
        expect(A.get_by_role("link", name=re.compile(r"^Activity")).filter(visible=True)).to_have_count(1)    # the bell
        shot(A, name)
    A.goto(B + "/explore?tab=events"); shot(A, "d5_events")
    A.set_viewport_size({"width": 390, "height": 844})

    print("SCREENS: ALL STEPS PASSED")
    print("page errors:", (a_errs + b_errs) or "none")
    print("screens:", ", ".join(shots))
    browser.close()
