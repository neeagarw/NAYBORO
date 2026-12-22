"""The public /dfwguide brand page: signed-out, SEO meta, TOC anchors, no phone overflow, PDF + sitemap.
Run from the repo root via e2e/run.sh (after waitlist_flow, site open)."""
import os, re, urllib.request
from playwright.sync_api import sync_playwright, expect

B = "http://localhost:3123"
OUT = "e2e/out"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    pg = ctx.new_page()
    pg.goto(B + "/dfwguide")  # signed out: no login wall
    expect(pg).to_have_title("New in DFW: Your First 30 Days | Nayboro")
    expect(pg.get_by_role("heading", name=re.compile("New in DFW"))).to_be_visible()
    expect(pg.get_by_role("link", name="Download PDF")).to_be_visible()
    html = pg.content()
    assert 'property="og:title"' in html and "opengraph-image" in html, "OG meta missing"
    assert 'rel="canonical"' in html and "/dfwguide" in html, "canonical missing"
    for text in ["Where to live", "Patel Brothers", "Karya Siddhi Hanuman Temple",
                 "Scams to watch for", "Your 30-day checklist", "Disclaimer",
                 "Your people are closer than you think"]:
        assert text in html, f"guide content missing: {text}"
    # TOC anchor jumps to the section
    pg.get_by_role("link", name=re.compile("Scams to watch for")).first.click()
    pg.wait_for_timeout(400)
    assert pg.url.endswith("#scams"), pg.url
    expect(pg.locator("#scams-h")).to_be_in_viewport()
    # Checklist ticks and remembers
    pg.goto(B + "/dfwguide#checklist")
    box = pg.get_by_label("Phone number and bank account")
    box.check()
    pg.reload()
    expect(pg.get_by_label("Phone number and bank account")).to_be_checked()
    # No horizontal overflow on a phone
    pg.goto(B + "/dfwguide")
    overflow = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    assert overflow <= 1, f"horizontal overflow at 390px: {overflow}"
    pg.screenshot(path=f"{OUT}/dfwguide-phone.png")
    # Desktop renders the same page, centered
    wide = browser.new_context(viewport={"width": 1440, "height": 900}).new_page()
    wide.goto(B + "/dfwguide")
    expect(wide.get_by_role("heading", name=re.compile("New in DFW"))).to_be_visible()
    wide.screenshot(path=f"{OUT}/dfwguide-desktop.png")
    browser.close()

# PDF download + sitemap + robots include the guide
with urllib.request.urlopen(B + "/dfw-guide.pdf") as r:
    assert r.status == 200 and r.headers.get_content_type() == "application/pdf", r.headers
    assert r.read(4) == b"%PDF"
with urllib.request.urlopen(B + "/sitemap.xml") as r:
    assert "/dfwguide" in r.read().decode(), "sitemap missing /dfwguide"
with urllib.request.urlopen(B + "/robots.txt") as r:
    assert "/dfwguide" in r.read().decode(), "robots missing /dfwguide"
print("dfwguide flow: all checks passed")
