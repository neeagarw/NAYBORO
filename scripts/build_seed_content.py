#!/usr/bin/env python3
"""Builds the seed-content import files from the team's spreadsheets (PRD "Phase 0: Design, Feed and Events Data").

  data/seed/Nayboro DFW Seed Questions.xlsx  -> src/data/seed/questions.json
  data/seed/Nayboro Seed Events.xlsx         -> src/data/seed/events.json

The .xlsx files stay out of git (the repo is public; organizer image links are reference only).
Admin › Seed content imports these (admin_seed_questions / admin_seed_events). Never hand-edit the JSON: change the
Sheet, download it as .xlsx into data/seed/, and run  python3 scripts/build_seed_content.py

Dec 19: questions.json now holds the Team's 30 starter questions (the "Nayboro top 30 questions with answers" Sheet,
up to three answers each: a1, a2, a3), posted by migration 20261219000000_top30_feed.sql. Running the questions step
of this script would replace them with the old 500, so only do that on purpose.
"""
import datetime, json, re, sys
from collections import OrderedDict, defaultdict
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src/data/seed"

# The Sheet's 31 topics → the feed's 10 chips (decided Nov 29).
TOPIC = {
    "Moving": "Neighborhoods & moving", "City guide": "Neighborhoods & moving", "Local": "Neighborhoods & moving", "Weather": "Neighborhoods & moving",
    "Getting around": "Cars & getting around", "Transport": "Cars & getting around",
    "Housing": "Housing & home", "Home": "Housing & home", "Help at home": "Housing & home", "Pets": "Housing & home",
    "Kids": "Kids & schools", "Schools": "Kids & schools",
    "Food": "Food & groceries", "Shopping": "Food & groceries",
    "Health": "Health & doctors", "Healthcare": "Health & doctors",
    "Finance": "Money, jobs & taxes", "Money": "Money, jobs & taxes", "Jobs": "Money, jobs & taxes", "Career": "Money, jobs & taxes", "Legal": "Money, jobs & taxes",
    "India": "India & family", "India from US": "India & family", "Parents": "India & family", "Travel": "India & family",
    "Religion": "Festivals & faith", "Festivals": "Festivals & faith", "Events": "Festivals & faith",
    "Outings": "Friends, sports & weekends", "Social": "Friends, sports & weekends", "Sports": "Friends, sports & weekends",
}

def questions():
    wb = openpyxl.load_workbook(ROOT / "data/seed/Nayboro DFW Seed Questions.xlsx", read_only=True)
    rows = []
    for ws in wb.worksheets:
        it = ws.iter_rows(values_only=True)
        head = next(it)
        for r in it:
            d = dict(zip(head, r))
            if not d.get("Title"):
                continue
            status = (d.get("Status") or "Answered").strip()
            open_ = status.lower() != "answered"
            t = str(d["Topic"]).strip()
            if t not in TOPIC:
                sys.exit(f"Unknown topic {t!r} on row #{d['#']}: add it to TOPIC")
            title, detail = str(d["Title"]).strip(), str(d.get("Detail") or "").strip()
            if not (10 <= len(title) <= 300) or not detail:
                sys.exit(f"Row #{d['#']}: every question needs a title (10-300 characters) and a detail")
            a1 = "" if open_ else str(d.get("Answer 1") or "").strip()
            a2 = "" if open_ else str(d.get("Answer 2") or "").strip()
            if not open_ and not a1:
                sys.exit(f"Row #{d['#']} is Answered but has no Answer 1")
            rows.append(OrderedDict(key=f"dfw-q-{int(d['#'])}", topic=TOPIC[t], area=str(d.get("Area") or "DFW").strip(),
                                    title=title, detail=detail[:800], a1=a1[:600], a2=a2[:600]))
    # Go-live order: take turns across the 10 topics (in Sheet order within each), so every day has a mix.
    by = defaultdict(list)
    for r in rows:
        by[r["topic"]].append(r)
    order, queues = [], [by[k] for k in sorted(by, key=lambda k: -len(by[k]))]
    while any(queues):
        for q in queues:
            if q:
                order.append(q.pop(0))
    return order

# Event categories → the card's tag and the filter chip.
KIND = [("Temple", "Temple"), ("Community / Dance", "Dance & culture"), ("Community / Arts", "Dance & culture"),
        ("Community", "Community"), ("New Year", "New Year's Eve"), ("Christmas", "Christmas"), ("Concert", "Concert"),
        ("Comedy", "Comedy"), ("Sports", "Sports")]
# Where a link goes, named honestly on the card: the organizer's own site, a ticket seller, or a local guide.
TICKET_SITES = ("ticketmaster.com", "eventbrite.com", "axs.com", "seatgeek.com", "livenation.com", "tickets.")
GUIDE_SITES = ("thescoutguide.com", "mommypoppins.com", "onestowatch.com", "vonbk.com", "bucketlisters.com",
               "visitdallas.com", "visitfrisco.com", "events.sulekha.com", "culturemap.com", "dfwchild.com")

def link_kind(url, note):
    host = re.sub(r"^https?://", "", url).split("/")[0].lower()
    if any(host == g or host.endswith("." + g) or (g.endswith(".") and host.startswith(g)) for g in TICKET_SITES):
        return "tickets"
    if any(host == g or host.endswith("." + g) for g in GUIDE_SITES) or re.search(r"\bguide\b|swap", note, re.I):
        return "guide"
    return "organizer"

# Corrections the team verified after the Sheet was made (keep them here until the Sheet has them).
FIXES = {
    # Live Nation / Ticketmaster: Sat Dec 5, 2026, 8:00 PM, Music Hall at Fair Park.
    "dfw-e-ali-wong-live-20261205": {"time": "8:00 PM",
        "url": "https://www.ticketmaster.com/ali-wong-live-dallas-texas-12-05-2026/event/0C00650BA25B587B"},
}

HOLD = re.compile(r"swap|confirm|add official|needs time|check registration|omits year", re.I)

def kind_of(cat):
    for prefix, k in KIND:
        if cat.startswith(prefix):
            return k
    sys.exit(f"Unknown event category {cat!r}: add it to KIND")

def price_of(cost, free):
    """A short price tag: "Free", "$125", "From $19", "Tickets"; empty when the Sheet doesn't say (no tag shown)."""
    c = (cost or "").strip()
    if free == "Yes":
        return "Free"
    amounts = re.findall(r"\$[\d,]+(?:\.\d\d)?", c)
    if amounts:
        one = len(amounts) == 1 and not re.search(r"\bfrom\b", c, re.I)
        return amounts[0] if one else f"From {amounts[0]}"
    if "ticket" in c.lower():
        return "Tickets"
    return ""

def time_of(t):
    if isinstance(t, datetime.time):
        return t.strftime("%I:%M %p").lstrip("0")
    t = str(t or "").strip()
    return "" if t.lower() in ("", "not listed", "none") else t

def events():
    wb = openpyxl.load_workbook(ROOT / "data/seed/Nayboro Seed Events.xlsx", read_only=True, data_only=True)
    it = wb["Events"].iter_rows(values_only=True)
    head = next(it)
    out = []
    for r in it:
        d = dict(zip(head, r))
        if not d.get("Title"):
            continue
        note = str(d.get("Verify note") or "").strip()
        if note.lower() == "none":
            note = ""
        free = str(d.get("Free?") or "Check").strip()
        url = str(d.get("Event link") or "").strip()
        if url and not url.startswith("https://"):
            sys.exit(f"{d['Title']}: the link must start with https://")
        slug = re.sub(r"[^a-z0-9]+", "-", d["Title"].lower()).strip("-")[:50]
        out.append(OrderedDict(
            key=f"dfw-e-{slug}-{d['Start date']:%Y%m%d}", title=d["Title"].strip(), kind=kind_of(str(d["Category"])),
            start=f"{d['Start date']:%Y-%m-%d}", end=f"{(d.get('End date') or d['Start date']):%Y-%m-%d}",
            time=time_of(d.get("Time")), venue=str(d["Venue"]).strip(), address=str(d.get("Address") or "").strip(),
            city=str(d["City"]).strip(), price=price_of(d.get("Cost"), free), free=free.lower(),
            host=str(d["Organizer"]).strip(), url=url, icon=str(d["Image (Nayboro category)"]).replace(".png", "").strip(),
            description=str(d.get("Description") or "").strip(), note=note,
            # Spec: check rows marked "Check" or with a note to swap a link or confirm details before publishing.
            publish=bool(url) and free != "Check" and not HOLD.search(note)))
        e = out[-1]
        e.update(FIXES.get(e["key"], {}))
        # Only a date in the source: say so plainly (never a made-up 12:00 AM to 11:59 PM).
        e["time"] = e["time"] or "Time to be announced"
        e["link"] = link_kind(e["url"], note) if e["url"] else "organizer"
    # The organizer's image column is reference only (needs permission): it is never copied.
    return out

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    q, e = questions(), events()
    (OUT / "questions.json").write_text(json.dumps(q, ensure_ascii=False, indent=0))
    (OUT / "events.json").write_text(json.dumps(e, ensure_ascii=False, indent=0))
    icons = {p.stem for p in (ROOT / "public/event-icons").glob("*.png")}
    missing = {x["icon"] for x in e} - icons
    if missing:
        sys.exit(f"Missing icons: {missing}")
    print(f"{len(q)} questions ({sum(1 for x in q if not x['a1'])} open), {len(e)} events "
          f"({sum(1 for x in e if x['publish'])} ready, {sum(1 for x in e if not x['publish'])} waiting for a check)")
