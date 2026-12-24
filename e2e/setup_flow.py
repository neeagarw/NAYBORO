"""End-to-end test: sign in with an email code, complete setup, edit profile, log out.
Run from the repo root with e2e/run.sh."""
import json, re
from auth_helper import password_sign_in
from playwright.sync_api import sync_playwright, expect
B='http://localhost:3123'; shots=[]
import subprocess, os
os.makedirs('e2e/out', exist_ok=True)
subprocess.run(['psql','-d','e2e','-qc',"delete from profiles where id::text not like 'd0000000%'; delete from auth.users where id::text not like 'd0000000%';"],check=True)
def shot(pg,name): pg.wait_for_timeout(350); pg.screenshot(path=f'e2e/out/{name}.png'); shots.append(name)
with sync_playwright() as p:
    import os
    b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    ctx=b.new_context(viewport={'width':400,'height':860}, geolocation={'latitude':32.915,'longitude':-96.64}, permissions=['geolocation'])
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type=='error' and errs.append(m.text)); pg.on('response', lambda r: r.status>=400 and errs.append(f'{r.status} {r.url}'))
    # Dec 19: a shared link to an app page lands signed-out people on the home page (the pitch + passwordless join),
    # never on a bare "Welcome back" login
    pg.goto(B+'/explore'); expect(pg).to_have_url(re.compile(r'/\?next=%2Fexplore$'))
    expect(pg.get_by_role('heading', name=re.compile('Meet people from your hometown'))).to_be_visible()
    expect(pg.get_by_role('link', name='Get started')).to_be_visible(); shot(pg,'00_landing')
    expect(pg.get_by_text('Free · 18+ · Your exact location is never shared')).to_be_visible()
    # A friend's personal invite link (/r/CODE) lands on the same page; the code is credited after setup
    subprocess.run(['psql','-d','e2e','-qc',"update profiles set invite_code = 'TESTREF1' where id = 'd0000000-0000-0000-0000-000000000007'"],check=True)
    pg.goto(B+'/r/TESTREF1'); expect(pg).to_have_url(re.compile(r'/\?ref=TESTREF1$'))
    expect(pg.get_by_role('link', name='Get started')).to_be_visible()
    # Returning members still have Log in; password accounts are tested there
    pg.goto(B+'/login?next=%2Fsetup'); shot(pg,'01_login')
    # Email + password (Dec 13): log in by default; new people switch to "Create account"
    # "Get started" opens on Create account; the tabs switch between the two
    expect(pg.get_by_role('tab', name='Create account', exact=True)).to_have_attribute('aria-selected', 'true')
    expect(pg.get_by_role('heading', name='Create your account')).to_be_visible()
    # Launched: the page as first sent never says "Beta tester sign in" (it used to flash that before switching)
    assert 'Beta tester sign in' not in pg.request.get(B + '/login?next=%2Fsetup').text()
    pg.get_by_role('tab', name='Log in', exact=True).click()
    expect(pg.get_by_role('tab', name='Log in', exact=True)).to_have_attribute('aria-selected', 'true')
    expect(pg.get_by_role('button', name='Email me a code instead')).to_be_visible()   # codes are an option again (Dec 13)
    pg.get_by_label('Email', exact=True).fill('neeraj@example.com'); pg.get_by_label('Password', exact=True).fill('whatever-123')
    pg.get_by_role('button', name='Log in', exact=True).click()
    expect(pg.get_by_text(re.compile("email and password don.t match"))).to_be_visible()   # no account yet
    pg.get_by_role('tab', name='Create account', exact=True).click()
    expect(pg.get_by_text(re.compile('At least 8 characters\\.'))).to_be_visible()   # the rule shows before typing
    pg.get_by_label('Password', exact=True).fill('short')
    expect(pg.get_by_role('button', name='Create account', exact=True)).to_be_disabled()
    expect(pg.get_by_text("Confirm you're 18 or older to continue.")).to_be_visible()
    pg.get_by_role('checkbox', name="I confirm I'm 18 or older").check(); shot(pg,'02_code_wrong')
    expect(pg.get_by_text(re.compile('Add 3 more characters'))).to_be_visible()       # inline length feedback once the field is left
    pg.get_by_role('button', name='Create account', exact=True).click()
    expect(pg.get_by_text(re.compile('at least 8 characters')).first).to_be_visible()  # short password refused under the field
    show = pg.get_by_role('button', name='Show password'); show.click()
    expect(pg.get_by_label('Password', exact=True)).to_have_attribute('type', 'text'); pg.get_by_role('button', name='Hide password').click()
    pg.get_by_label('Password', exact=True).fill('Nayboro-test-1'); pg.get_by_role('button', name='Create account', exact=True).click()
    # "Confirm email" is on: the account waits for the emailed code; a wrong one is refused, a new one can be sent
    expect(pg.get_by_role('heading', name='Confirm your email')).to_be_visible(); shot(pg,'02b_confirm_email')
    expect(pg.get_by_text('neeraj@example.com', exact=True)).to_be_visible()
    pg.get_by_label('6-digit code').fill('000000'); expect(pg.get_by_text("That code didn't work")).to_be_visible()
    expect(pg.get_by_role('button', name=re.compile('Send again in'))).to_be_disabled()
    pg.get_by_label('6-digit code').fill('123456')
    expect(pg).to_have_url(re.compile(r'setup$'))
    # 1 of 3: you. Continue waits for a name and the 18+ box.
    expect(pg.get_by_role('button', name='Continue')).to_be_disabled()
    pg.set_input_files('#photoInput','e2e/face.jpg')
    pg.get_by_label('First name').fill('Neeraj'); pg.get_by_label('Last name').fill('Agarwala')
    expect(pg.get_by_text('Only your last initial shows: “Neeraj A.”')).to_be_visible()
    expect(pg.get_by_role('button', name='Continue')).to_be_disabled()
    pg.get_by_role('checkbox', name="I'm 18 or older").check(); shot(pg,'03_you')
    pg.get_by_role('button', name='Continue').click()
    # 1 of 3: location, explained before the phone asks
    expect(pg.get_by_role('heading', name="See who's around you")).to_be_visible(); shot(pg,'04_location')
    pg.get_by_role('button', name='Allow location').click()
    expect(pg.get_by_text("You're in Garland, TX")).to_be_visible(); expect(pg.get_by_text("Part of Dallas–Fort Worth")).to_be_visible()
    pg.get_by_role('button', name='Continue').click()
    # 2 of 3: hometown. Worldwide places, older names, neighbourhoods and PIN codes; then Jaipur
    pg.get_by_label('Hometown').fill('Chicago'); expect(pg.get_by_role('button', name='Chicago Illinois, United States')).to_be_visible()
    pg.get_by_label('Hometown').fill('Calcutta'); expect(pg.get_by_role('button', name='Kolkata West Bengal, India')).to_be_visible()
    pg.get_by_label('Hometown').fill('Koramangala'); expect(pg.get_by_role('button', name='Koramangala Bengaluru, Karnataka, India')).to_be_visible()
    pg.get_by_label('Hometown').fill('560034'); expect(pg.get_by_role('button', name='560034 Bengaluru, Karnataka, India')).to_be_visible()
    pg.get_by_label('Hometown').fill('Jai'); expect(pg.get_by_role('button', name='Jaipur Rajasthan, India')).to_be_visible(); shot(pg,'05_hometown_search')
    pg.get_by_role('button', name='Jaipur Rajasthan, India').click()
    # "Show on my profile as": State by default; the preview follows the choice; Don't show explains itself
    expect(pg.get_by_role('button', name='Rajasthan, Hides your city')).to_have_attribute('aria-pressed', 'true')
    expect(pg.get_by_text('Neeraj A. · From Rajasthan · Lives near Dallas–Fort Worth')).to_be_visible()
    pg.get_by_role('button', name="Don't show, No hometown on your profile").click()
    expect(pg.get_by_text('We still use it quietly to suggest people from home')).to_be_visible()
    expect(pg.get_by_text('Neeraj A. · Lives near Dallas–Fort Worth')).to_be_visible()
    pg.get_by_role('button', name='Jaipur, Shows your city').click(); shot(pg,'06_hometown_picked')
    # Adding another: a search that only finds a hometown already picked says so (not "No match")
    pg.get_by_role('button', name='Add another place').click()
    pg.get_by_label('Another place you call home').fill('Jaipur, Rajasthan')
    expect(pg.get_by_text("That's Jaipur, which is already on your list.")).to_be_visible()
    pg.get_by_label('Another place you call home').fill('')
    pg.get_by_role('button', name='Continue').click()
    # 3 of 3: interests
    expect(pg.get_by_role('button', name='Finish')).to_be_disabled()
    for n in ['Tennis','Cricket','Chai meetups']: pg.get_by_role('button', name=n, exact=True).click()
    shot(pg,'07_interests')
    pg.get_by_role('button', name='Finish').click()
    expect(pg.get_by_text("You're in, Neeraj!")).to_be_visible()
    # One promise, then one first action: say hi to someone from home, answer a question, or invite a friend
    expect(pg.get_by_text("We'll email you when someone from Rajasthan joins near Garland, or when your question gets an answer.")).to_be_visible()
    hi = pg.get_by_role('region', name='Say hi to someone from home')
    expect(hi.get_by_role('link').first).to_contain_text('Both from')
    expect(pg.get_by_role('region', name='Answer a question').get_by_role('link', name='Answer it')).to_be_visible()
    inv = pg.get_by_role('region', name='Invite a friend from Rajasthan')
    expect(inv).to_contain_text(re.compile(r'/r/[A-Z0-9]{8}')); shot(pg,'09_done')
    me_id = subprocess.run(['psql','-d','e2e','-tAc',"select id from auth.users where email='neeraj@example.com'"],capture_output=True,text=True).stdout.strip()
    assert subprocess.run(['psql','-d','e2e','-tAc',f"select referred_by from profiles where id='{me_id}'"],capture_output=True,text=True).stdout.strip() == 'd0000000-0000-0000-0000-000000000007'   # the invite was credited
    # Joining told Rajasthan people around DFW (they get one email)
    assert int(subprocess.run(['psql','-d','e2e','-tAc',f"select count(*) from notifications where kind='neighbor' and actor_id='{me_id}'"],capture_output=True,text=True).stdout.strip()) > 0
    pg.get_by_role('button', name='See everyone near you').click(); expect(pg).to_have_url(re.compile(r'/people$'))
    # You tab: card, then Edit (pre-filled), with an About line this time
    pg.get_by_role('link', name='You', exact=True).click()
    expect(pg.get_by_text('From Jaipur · Lives near Dallas–Fort Worth')).to_be_visible(); shot(pg,'11_you')
    expect(pg.get_by_text(re.compile(r'Profile \d+% complete'))).to_be_visible()
    # Edit is one plain screen (/you/edit): everything pre-filled, Save goes straight back to You
    pg.get_by_role('link', name='Edit', exact=True).click(); expect(pg).to_have_url(re.compile(r'/you/edit$'))
    expect(pg.get_by_label('First name')).to_have_value('Neeraj')
    pg.get_by_label('About you').fill('Moved here from Jaipur. Weekend tennis, always up for chai.')
    expect(pg.get_by_role('button', name='Remove Jaipur')).to_be_visible()
    pg.get_by_role('button', name='Rajasthan, Hides your city').click()
    pg.get_by_role('button', name='Save').click(); expect(pg).to_have_url(re.compile(r'/you$'))
    expect(pg.get_by_text('From Rajasthan · Lives near Dallas–Fort Worth')).to_be_visible()
    expect(pg.get_by_text(re.compile(r'Profile \d+% complete'))).to_have_count(0)        # photo + about: complete
    # Re-entering Edit after saving: fresh values every time; Cancel always exits without saving
    for attempt in range(3):
        pg.goto(B + '/you'); pg.get_by_role('link', name='Edit', exact=True).click(); expect(pg).to_have_url(re.compile(r'/you/edit$'))
        pg.get_by_role('button', name='Jaipur, Shows your city' if attempt % 2 == 0 else 'Rajasthan, Hides your city').click()
        pg.get_by_role('button', name='Save').click(); expect(pg).to_have_url(re.compile(r'/you$'))
    pg.get_by_role('link', name='Edit', exact=True).click(); pg.get_by_label('First name').fill('Changed')
    pg.get_by_role('button', name='Cancel', exact=True).click(); expect(pg).to_have_url(re.compile(r'/you$'))
    assert subprocess.run(['psql','-d','e2e','-tAc',"select first_name from profiles p join auth.users u on u.id=p.id where u.email='neeraj@example.com'"],capture_output=True,text=True).stdout.strip()=='Neeraj'
    pg.goto(B + '/setup'); expect(pg).to_have_url(re.compile(r'/explore$'))   # a finished account never sees the sign-up wizard again
    pg.goto(B + '/setup?step=area'); expect(pg).to_have_url(re.compile(r'/you/area$'))
    # Settings: "Hometown shown as" saves right away (Don't show too); a switch stays after a reload; My area opens the location step
    pg.goto(B + '/you'); pg.get_by_role('link', name='Settings and privacy').click(); expect(pg).to_have_url(re.compile(r'/you/settings$'))
    pg.get_by_role('button', name='Hometown shown as Jaipur').click()
    pg.get_by_role('button', name='Rajasthan Hides your city').click(); expect(pg.get_by_text('Others now see Rajasthan')).to_be_visible()
    expect(pg.get_by_role('button', name='Hometown shown as Rajasthan')).to_be_visible()
    pg.get_by_role('button', name='Hometown shown as Rajasthan').click(); pg.get_by_role('button', name=re.compile("^Don't show")).click()
    expect(pg.get_by_role('button', name="Hometown shown as Don't show")).to_be_visible()
    assert subprocess.run(['psql','-d','e2e','-tAc',"select root_level from profiles p join auth.users u on u.id=p.id where u.email='neeraj@example.com'"],capture_output=True,text=True).stdout.strip()=='hidden'
    pg.get_by_role('button', name="Hometown shown as Don't show").click(); pg.get_by_role('button', name='Rajasthan Hides your city').click()
    ev = pg.get_by_role('switch', name=re.compile('^Events near me'))
    expect(ev).to_have_attribute('aria-checked', 'false'); ev.click(); expect(ev).to_have_attribute('aria-checked', 'true')
    vis = pg.get_by_role('switch', name=re.compile('^Show me on People'))
    expect(vis).to_have_attribute('aria-checked', 'true'); vis.click(); expect(pg.get_by_text("You're hidden.")).to_be_visible()
    pg.reload(); expect(pg.get_by_role('switch', name=re.compile('^Events near me'))).to_have_attribute('aria-checked', 'true')
    expect(pg.get_by_role('switch', name=re.compile('^Show me on People'))).to_have_attribute('aria-checked', 'false'); shot(pg,'11b_settings')
    assert subprocess.run(['psql','-d','e2e','-tAc',"select alert_events and not show_on_people from profiles p join auth.users u on u.id=p.id where u.email='neeraj@example.com'"],capture_output=True,text=True).stdout.strip()=='t'
    pg.get_by_role('switch', name=re.compile('^Show me on People')).click()
    pg.get_by_role('link', name=re.compile('^My area')).click(); expect(pg.get_by_role('heading', name='My area')).to_be_visible()
    expect(pg.get_by_text("You're in Garland, TX")).to_be_visible()
    pg.get_by_role('button', name='Cancel', exact=True).click(); expect(pg).to_have_url(re.compile(r'/you/settings$'))
    # Log out
    pg.goto(B + '/you'); pg.get_by_role('button', name='Log out').click(); expect(pg).to_have_url(B+'/')
    pg.goto(B+'/people'); expect(pg).to_have_url(re.compile(r'/\?next=%2Fpeople$'))
    # Agreement was recorded with the Terms version
    assert subprocess.run(['psql','-d','e2e','-tAc',"select terms_version is not null and terms_agreed_at is not null from profiles p join auth.users u on u.id=p.id where u.email='neeraj@example.com'"],capture_output=True,text=True).stdout.strip()=='t'
    # Delete my account: everything goes, and it says so
    subprocess.run(['psql','-d','e2e','-qc',"insert into waitlist (email) values ('neeraj@example.com') on conflict do nothing"],check=True)
    # Logging back in (Log in, top of the home page): a wrong password is refused; the right one works
    pg.get_by_role('link', name='Log in').click(); expect(pg).to_have_url(re.compile(r'/login$'))
    pg.locator('#email').fill('neeraj@example.com'); pg.get_by_label('Password', exact=True).fill('Wrong-pass-99')
    pg.get_by_role('button', name='Log in', exact=True).click(); expect(pg.get_by_text(re.compile("email and password don.t match"))).to_be_visible()
    pg.get_by_label('Password', exact=True).fill('Nayboro-test-1'); pg.get_by_role('button', name='Log in', exact=True).click()
    expect(pg).to_have_url(re.compile(r'/people$'))
    # Forgot your password? A code by email, then a new password; the old one stops working
    pg.goto(B + '/you'); pg.get_by_role('button', name='Log out').click(); expect(pg).to_have_url(B+'/')
    pg.goto(B + '/login?next=%2Fpeople')
    pg.get_by_role('button', name='Forgot your password?').click(); expect(pg.get_by_text('Enter your email above, then tap Forgot your password?')).to_be_visible()
    pg.locator('#email').fill('neeraj@example.com'); pg.get_by_role('button', name='Forgot your password?').click()
    expect(pg.get_by_role('heading', name='Reset your password')).to_be_visible(); shot(pg,'12a_reset_code')
    pg.get_by_label('6-digit code').fill('123456')
    expect(pg.get_by_role('heading', name='Choose a new password')).to_be_visible()
    pg.get_by_label('New password').fill('short'); pg.get_by_role('button', name='Save password').click()
    expect(pg.get_by_text('Your password needs at least 8 characters.')).to_be_visible()
    pg.get_by_label('New password').fill('Nayboro-new-22'); shot(pg,'12b_new_password'); pg.get_by_role('button', name='Save password').click()
    expect(pg).to_have_url(re.compile(r'/people$'))
    pg.goto(B + '/you'); pg.get_by_role('button', name='Log out').click(); expect(pg).to_have_url(B+'/')
    pg.goto(B + '/login?next=%2Fpeople')
    pg.locator('#email').fill('neeraj@example.com'); pg.get_by_label('Password', exact=True).fill('Nayboro-test-1')
    pg.get_by_role('button', name='Log in', exact=True).click(); expect(pg.get_by_text(re.compile("email and password don.t match"))).to_be_visible()
    pg.get_by_label('Password', exact=True).fill('Nayboro-new-22'); pg.get_by_role('button', name='Log in', exact=True).click()
    expect(pg).to_have_url(re.compile(r'/people$'))
    pg.goto(B + '/you/settings'); pg.get_by_role('button', name='Delete account').click()
    expect(pg.get_by_role('heading', name='Delete your account?')).to_be_visible(); shot(pg,'12_delete_confirm')
    pg.get_by_role('button', name='Keep my account').click(); expect(pg.get_by_role('button', name='Delete account')).to_be_visible()   # back out safely
    pg.get_by_role('button', name='Delete account').click(); pg.get_by_role('button', name='Delete my account forever').click()
    expect(pg.get_by_role('status').filter(has_text='has been deleted')).to_be_visible(); shot(pg,'13_deleted')
    left = subprocess.run(['psql','-d','e2e','-tAc',"select (select count(*) from auth.users where email='neeraj@example.com') + (select count(*) from waitlist where email='neeraj@example.com')"],capture_output=True,text=True).stdout.strip()
    assert left == '0', f'left behind: {left}'
    pg.goto(B+'/people'); expect(pg).to_have_url(re.compile(r'/\?next=%2Fpeople$'))   # signed out
    # Join from the landing page: a shared /explore link, Get started, email code, then setup
    pg.goto(B+'/explore'); pg.get_by_role('link', name='Get started').click()
    expect(pg).to_have_url(re.compile(r'/login\?next=%2Fsetup$'))
    pg.get_by_role('button', name='Email me a code instead').click()
    pg.locator('#email').fill('landing@example.com')
    pg.get_by_role('checkbox', name="I confirm I'm 18 or older").check()
    pg.get_by_role('button', name='Send me a code').click()
    expect(pg.get_by_role('heading', name='Check your email')).to_be_visible()
    pg.get_by_label('6-digit code').fill('123456'); expect(pg).to_have_url(re.compile(r'/setup$'))
    pg.goto(B+'/you'); expect(pg).to_have_url(re.compile(r'/setup$'))   # not set up yet: back to setup
    pg.context.clear_cookies(); pg.goto(B+'/login')
    # "Email me a code instead": no password; the same code makes a new account
    pg.get_by_role('button', name='Email me a code instead').click()
    expect(pg.get_by_label('Password', exact=True)).to_have_count(0)
    pg.locator('#email').fill('codeperson@example.com')
    pg.get_by_role('checkbox', name="I confirm I'm 18 or older").check()   # a code can create an account, so 18+ applies here too
    pg.get_by_role('button', name='Send me a code').click()
    expect(pg.get_by_role('heading', name='Check your email')).to_be_visible()
    pg.get_by_label('6-digit code').fill('123456'); expect(pg).to_have_url(re.compile(r'/setup$'))
    print('ALL STEPS PASSED'); print('browser errors:', errs or 'none')
    b.close()
