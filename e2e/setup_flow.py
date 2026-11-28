"""End-to-end test: sign in with an email code, complete setup, edit profile, log out.
Run from the repo root with e2e/run.sh."""
import json, re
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
    pg.goto(B+'/'); pg.get_by_role('link', name='Get started').click()
    expect(pg).to_have_url(re.compile(r'login\?next=%2Fsetup$')); shot(pg,'01_login')
    pg.get_by_label('Email').fill('neeraj@example.com'); pg.get_by_role('button', name='Send me a code').click()
    expect(pg.get_by_text('Check your email')).to_be_visible()
    pg.get_by_label('6-digit code').fill('111111'); expect(pg.get_by_text("That code didn't work")).to_be_visible(); shot(pg,'02_code_wrong')
    pg.get_by_label('6-digit code').fill('123456'); expect(pg).to_have_url(re.compile(r'setup$'))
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
    expect(pg.get_by_text("You're in, Neeraj!")).to_be_visible(); shot(pg,'09_done')
    pg.get_by_role('button', name='Start exploring').click(); expect(pg).to_have_url(re.compile(r'explore$'))
    # You tab: card, then Edit (pre-filled), with an About line this time
    pg.get_by_role('link', name='You', exact=True).click()
    expect(pg.get_by_text('From Jaipur · Lives near Dallas–Fort Worth')).to_be_visible(); shot(pg,'11_you')
    expect(pg.get_by_text(re.compile(r'Profile \d+% complete'))).to_be_visible()
    pg.get_by_role('link', name='Edit', exact=True).click(); expect(pg).to_have_url(re.compile(r'/setup$'))
    expect(pg.get_by_label('First name')).to_have_value('Neeraj')
    pg.get_by_label('About you').fill('Moved here from Jaipur. Weekend tennis, always up for chai.')
    pg.get_by_role('button', name='Continue').click(); pg.get_by_role('button', name='Continue').click()
    expect(pg.get_by_role('button', name='Remove Jaipur')).to_be_visible()
    pg.get_by_role('button', name='Rajasthan, Hides your city').click(); pg.get_by_role('button', name='Continue').click()
    pg.get_by_role('button', name='Save').click(); expect(pg.get_by_role('heading', name='Profile saved')).to_be_visible()
    pg.get_by_role('button', name='Back to Nayboro').click(); expect(pg).to_have_url(re.compile(r'/explore$'))
    pg.get_by_role('link', name='You', exact=True).click(); expect(pg.get_by_text('From Rajasthan · Lives near Dallas–Fort Worth')).to_be_visible()
    expect(pg.get_by_text(re.compile(r'Profile \d+% complete'))).to_have_count(0)        # photo + about: complete
    # Re-entering Setup after saving: fully editable every time, and Close always exits (P0-3)
    for attempt in range(3):
        pg.goto(B + '/you'); pg.get_by_role('link', name='Edit', exact=True).click(); expect(pg).to_have_url(re.compile(r'/setup$'))
        pg.get_by_role('button', name='Continue').click(); expect(pg.get_by_role('button', name='Back')).to_be_visible()
        pg.get_by_role('button', name='Continue').click()
        pg.get_by_role('button', name='Jaipur, Shows your city' if attempt % 2 == 0 else 'Rajasthan, Hides your city').click()
        pg.get_by_role('button', name='Continue').click()
        pg.get_by_role('button', name='Save').click(); expect(pg.get_by_role('heading', name='Profile saved')).to_be_visible()
        pg.get_by_role('button', name='Back to Nayboro').click(); expect(pg).to_have_url(re.compile(r'/explore$'))
    pg.goto(B + '/setup'); pg.get_by_role('button', name='Close').click(); expect(pg).to_have_url(re.compile(r'/you$'))   # opened by URL: Close still exits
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
    pg.get_by_role('link', name=re.compile('^My area')).click(); expect(pg.get_by_role('heading', name="See who's around you")).to_be_visible()
    pg.get_by_role('button', name='Close').click(); expect(pg).to_have_url(re.compile(r'/you/settings$'))
    # Log out
    pg.goto(B + '/you'); pg.get_by_role('button', name='Log out').click(); expect(pg).to_have_url(B+'/')
    pg.goto(B+'/people'); expect(pg).to_have_url(re.compile(r'login\?next=%2Fpeople$'))
    # Agreement was recorded with the Terms version
    assert subprocess.run(['psql','-d','e2e','-tAc',"select terms_version is not null and terms_agreed_at is not null from profiles p join auth.users u on u.id=p.id where u.email='neeraj@example.com'"],capture_output=True,text=True).stdout.strip()=='t'
    # Delete my account: everything goes, and it says so
    subprocess.run(['psql','-d','e2e','-qc',"insert into waitlist (email) values ('neeraj@example.com') on conflict do nothing"],check=True)
    pg.get_by_label('Email').fill('neeraj@example.com'); pg.get_by_role('button', name='Send me a code').click()
    pg.get_by_label('6-digit code').fill('123456'); expect(pg).to_have_url(re.compile(r'/people$'))
    pg.goto(B + '/you/settings'); pg.get_by_role('button', name='Delete account').click()
    expect(pg.get_by_role('heading', name='Delete your account?')).to_be_visible(); shot(pg,'12_delete_confirm')
    pg.get_by_role('button', name='Keep my account').click(); expect(pg.get_by_role('button', name='Delete account')).to_be_visible()   # back out safely
    pg.get_by_role('button', name='Delete account').click(); pg.get_by_role('button', name='Delete my account forever').click()
    expect(pg.get_by_role('status').filter(has_text='has been deleted')).to_be_visible(); shot(pg,'13_deleted')
    left = subprocess.run(['psql','-d','e2e','-tAc',"select (select count(*) from auth.users where email='neeraj@example.com') + (select count(*) from waitlist where email='neeraj@example.com')"],capture_output=True,text=True).stdout.strip()
    assert left == '0', f'left behind: {left}'
    pg.goto(B+'/people'); expect(pg).to_have_url(re.compile(r'login\?next=%2Fpeople$'))   # signed out
    print('ALL STEPS PASSED'); print('browser errors:', errs or 'none')
    b.close()
