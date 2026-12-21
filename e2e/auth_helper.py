"""Sign in on /login with email + password (Dec 13: password sign-in replaced email codes).
New email → "Create account" + the confirm code; an existing account → "Log in". The local auth stand-in keeps passwords in memory."""
import subprocess

PASSWORD = "Nayboro-test-1"

def exists(email):
    out = subprocess.run(["psql", "-d", "e2e", "-qtAc", f"select count(*) from auth.users where lower(email) = lower('{email}')"],
                         capture_output=True, text=True).stdout.strip()
    return out not in ("", "0")

def password_sign_in(pg, email, password=PASSWORD):
    """Fills the form on an open /login page and submits it."""
    pg.locator("#email").fill(email)   # the login form's field (a kept-alive home page may hold another "Email")
    new = not exists(email)
    pg.get_by_role("tab", name="Create account" if new else "Log in", exact=True).click()
    pg.get_by_label("Password", exact=True).fill(password)
    if new: pg.get_by_role("checkbox", name="I confirm I'm 18 or older").check()
    pg.get_by_role("button", name="Create account" if new else "Log in", exact=True).click()
    if new:   # "Confirm email" is on: the new account confirms with the emailed code (123456 locally)
        pg.get_by_role("heading", name="Confirm your email").wait_for()
        pg.get_by_label("6-digit code").fill("123456")
    return new


def refresh_site_mode(base):
    """The home page caches site_mode (src/lib/landing.ts); after changing it with psql, clear that cache."""
    import urllib.request
    urllib.request.urlopen(urllib.request.Request(base + "/api/admin/site-mode", method="POST", headers={"Authorization": "Bearer cron_test"})).read()
