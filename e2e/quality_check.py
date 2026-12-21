"""Quality gate: accessibility (axe, WCAG 2.2 AA) on every screen, and layout at four screen sizes.
Run after screens_flow.py (reuses its users and data) via e2e/run.sh."""
import json, os, re, subprocess
from auth_helper import refresh_site_mode
from auth_helper import password_sign_in
from playwright.sync_api import sync_playwright, expect

B = "http://localhost:3123"
OUT = "e2e/out/quality"
os.makedirs(OUT, exist_ok=True)
AXE = open("node_modules/axe-core/axe.min.js").read()
psql = lambda sql: subprocess.run(["psql", "-d", "e2e", "-qtAc", sql], check=True, capture_output=True, text=True).stdout.strip()

rohit = "d0000000-0000-0000-0000-000000000001"
aman_conv = psql("select conversation_id from conversation_members where profile_id='d0000000-0000-0000-0000-000000000003' limit 1")
popup_event = psql("select id from events where title='Rajasthani food pop-up' limit 1")
SIGNED_IN = [("event", f"/explore/e/{popup_event}"), ("people", "/people"), ("profile", f"/p/{rohit}"), ("chats", "/chats"), ("chat", f"/chats/{aman_conv}"),
             ("explore", "/explore"), ("events", "/explore?tab=events"), ("ask", "/explore/ask"), ("help", "/help"),
             ("admin", "/admin"), ("setup", "/setup"), ("activity", "/activity"), ("you", "/you"), ("blocked", "/you/blocked"), ("search", "/explore/search"), ("settings", "/you/settings"), ("my-questions", "/you/questions"), ("edit-profile", "/you/edit"), ("my-area", "/you/area"), ("not_found", "/p/00000000-0000-0000-0000-000000000000")]
SIGNED_OUT = [("welcome", "/"), ("login", "/login"), ("unsubscribed", "/unsubscribed")]
SIZES = [("small_phone", 320, 640), ("short_window", 490, 650), ("phone", 390, 844), ("large_phone", 430, 932), ("half_window", 640, 900), ("tablet", 820, 1100), ("desktop", 1280, 900)]

def axe(pg):
    pg.add_script_tag(content=AXE)
    res = pg.evaluate("""async () => {
      const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] } });
      return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0,3).map(n => n.target.join(' ')) }));
    }""")
    return res

def overflow(pg):
    return pg.evaluate("""() => {
      const de = document.documentElement, app = document.querySelector('.app-frame');
      const bad = [];
      if (de.scrollWidth > window.innerWidth + 1) bad.push('page scrolls sideways (' + de.scrollWidth + 'px)');
      if (app && app.scrollWidth > app.clientWidth + 1) bad.push('app frame overflows (' + app.scrollWidth + ' > ' + app.clientWidth + ')');
      // Nothing tappable may sit under a sticky bar or below the end of its scroll area (scrolled fully down).
      for (const col of document.querySelectorAll('.overflow-y-auto')) {
        if (!col.offsetParent || col.scrollHeight <= col.clientHeight + 1) continue;
        col.scrollTop = col.scrollHeight;
        const box = col.getBoundingClientRect();
        for (const el of col.querySelectorAll('a, button, input, textarea, select, [role=checkbox]')) {
          const r = el.getBoundingClientRect();
          if (!el.offsetParent || r.height === 0 || r.top >= box.bottom || r.bottom <= box.top) continue;   // scrolled past / hidden
          if (r.bottom > box.bottom + 1 && r.top > box.top) { bad.push('cut off at bottom: ' + (el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30))); continue; }
          const x = r.left + r.width / 2, y = Math.min(r.bottom - 2, Math.max(r.top + 2, r.top + r.height / 2));
          if (y > box.bottom || y < box.top || x < 0 || x > window.innerWidth) continue;
          const hit = document.elementFromPoint(x, y);
          if (hit && hit !== el && !el.contains(hit) && !hit.contains(el) && !col.contains(hit))
            bad.push('covered: ' + (el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30)) + ' under ' + (hit.getAttribute('aria-label') || hit.tagName.toLowerCase() + '.' + String(hit.className).slice(0, 25)));
        }
        col.scrollTop = 0;
      }
      // A card squashed inside a scrolling column hides its content (it should scroll instead).
      for (const col of document.querySelectorAll('.overflow-y-auto')) {
        if (getComputedStyle(col).flexDirection !== 'column') continue;
        for (const c of col.children) {
          if (c.scrollHeight > c.clientHeight + 2 && getComputedStyle(c).flexShrink !== '0' && getComputedStyle(c).overflowY !== 'visible' && !c.classList.contains('overflow-y-auto'))
            bad.push('squashed: ' + (c.getAttribute('aria-label') || c.className.slice(0, 40)) + ' (' + c.clientHeight + ' < ' + c.scrollHeight + ')');
        }
      }
      return bad;
    }""")

def sign_in(ctx):
    pg = ctx.new_page()
    pg.goto(B + "/login"); password_sign_in(pg, "neeraj@example.com"); expect(pg).to_have_url(re.compile(r"/people$"))
    return pg

report = {"axe": {}, "layout": {}}
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    for size, w, h in SIZES:
        a = browser.new_context(viewport={"width": w, "height": h})
        o = browser.new_context(viewport={"width": w, "height": h})
        pa = sign_in(a); po = o.new_page()
        for pages, pg in ((SIGNED_IN, pa), (SIGNED_OUT, po)):
            for name, path in pages:
                pg.goto(B + path); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(250)
                problems = overflow(pg)
                if problems: report["layout"].setdefault(f"{name}@{size}", problems)
                if size == "phone": report["axe"][name] = axe(pg)
                if size in ("small_phone", "half_window", "desktop"): pg.screenshot(path=f"{OUT}/{name}_{size}.png")
        a.close(); o.close()

    # Pre-launch: the "Join the community" page, and Admin → Waitlist
    psql("update app_settings set value='\"waitlist\"' where key='site_mode'")
    refresh_site_mode(B)
    try:
        for size, w, h in SIZES:
            pg = browser.new_context(viewport={"width": w, "height": h}).new_page()
            pg.goto(B + "/"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(250)
            problems = overflow(pg)
            if problems: report["layout"].setdefault(f"coming_soon@{size}", problems)
            if size == "phone": report["axe"]["coming_soon"] = axe(pg)
            if size in ("small_phone", "desktop"): pg.screenshot(path=f"{OUT}/coming_soon_{size}.png", full_page=True)
        ctx = browser.new_context(viewport={"width": 390, "height": 844}); pa = sign_in(ctx)
        pa.goto(B + "/admin"); pa.get_by_role("button", name=re.compile("^Waitlist")).click(); pa.wait_for_timeout(250)
        report["axe"]["admin_waitlist"] = axe(pg=pa)
        problems = overflow(pa)
        if problems: report["layout"]["admin_waitlist@phone"] = problems
    finally:
        psql("update app_settings set value='\"open\"' where key='site_mode'")
        refresh_site_mode(B)
    browser.close()

json.dump(report, open(f"{OUT}/report.json", "w"), indent=2)
issues = sum(len(v) for v in report["axe"].values())
print(f"QUALITY: {len(report['axe'])} screens scanned, {issues} accessibility rule failures, {len(report['layout'])} layout problems")
for screen, vs in report["axe"].items():
    for v in vs: print(f"  axe {screen}: [{v['impact']}] {v['id']} - {v['help']} -> {v['nodes']}")
for k, v in report["layout"].items(): print(f"  layout {k}: {v}")
if issues or report["layout"]: raise SystemExit("QUALITY GATE FAILED")
