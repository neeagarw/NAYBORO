"""Sign in on /login with email + password (Dec 13: password sign-in replaced email codes).
New email → "Create account"; an existing account → "Log in". The local auth stand-in keeps passwords in memory."""
import subprocess

PASSWORD = "Nayboro-test-1"

def exists(email):
    out = subprocess.run(["psql", "-d", "e2e", "-qtAc", f"select count(*) from auth.users where lower(email) = lower('{email}')"],
                         capture_output=True, text=True).stdout.strip()
    return out not in ("", "0")

def password_sign_in(pg, email, password=PASSWORD):
    """Fills the form on an open /login page and submits it."""
    pg.get_by_label("Email", exact=True).fill(email)
    new = not exists(email)
    pg.get_by_role("tab", name="Create account" if new else "Log in", exact=True).click()
    pg.get_by_label("Password", exact=True).fill(password)
    pg.get_by_role("button", name="Create account" if new else "Log in", exact=True).click()
    return new
