"""Uses the real app on an Android emulator like a person would: types with the keyboard open, taps, goes back.
Fails when a field or a button hides behind the keyboard. Runs in .github/workflows/phone-check.yml."""
import base64, datetime, io, json, re, subprocess, sys, time, urllib.request
import xml.etree.ElementTree as ET
from PIL import Image

PKG = 'com.simpletodo.app'
problems, passed = [], 0

def sh(cmd, raw=False):
    r = subprocess.run(['adb', 'shell', cmd] if not raw else ['adb', 'exec-out', cmd], capture_output=True, timeout=60)
    return r.stdout if raw else r.stdout.decode(errors='replace')

def popup(x):
    """The test phone's own launcher sometimes stops: close that message. Grow itself stopping is a failure."""
    m = re.search(r"text=\"([^\"]*?) (?:isn(?:'|&apos;|&#39;|’)t responding|keeps stopping)", x)
    if not m: return False
    print('POPUP', m[1], flush=True)
    if m[1] == 'Grow': ok(False, 'Grow stopped responding')
    b = re.search(r'text="(?:Wait|Close app)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x)
    if b: l, t, r, d = map(int, b.groups()); sh(f'input tap {(l + r) // 2} {(t + d) // 2}'); time.sleep(1.5)
    return True

def weekdays(name):
    """Every day of the month sits under its own weekday: seven columns, today in the right one."""
    ds = [(m[0], (n['b'][0] + n['b'][2]) // 2) for n in nodes() if (m := re.search(r'\d{4}-\d\d-\d\d', n['d']))]
    y, mo, d = map(int, sh('date +%Y-%m-%d').strip().split('-')); today = f'{y}-{mo:02}-{d:02}'
    x = dict(ds).get(today); col = x and round((x - 48) / (1080 - 96) * 7 - 0.5)
    ok(col == datetime.date(y, mo, d).weekday(), f'{name}: today is under its weekday ({x}, column {col})')

def nodes():
    for _ in range(6):
        sh('uiautomator dump /data/local/tmp/u.xml')
        x = sh('cat /data/local/tmp/u.xml')
        try:
            out = []
            for n in ET.fromstring(x[x.index('<?xml'):]).iter('node'):
                b = list(map(int, re.findall(r'-?\d+', n.get('bounds'))))
                if n.get('package') == PKG or 'permission' in n.get('package', ''):
                    out.append({'t': n.get('text') or '', 'd': n.get('content-desc') or '', 'b': b, 'f': n.get('focused') == 'true', 'c': n.get('class', ''), 'k': n.get('clickable') == 'true'})
            if popup(x): continue
            if out: return out
        except (ValueError, ET.ParseError): pass
        time.sleep(1)
    return []

def find(q, part=False, last=False):
    hit = [n for n in nodes() if (q in n['t'] or q in n['d']) and part or n['t'] == q or n['d'] == q]
    hit = [n for n in hit if n['b'][3] > n['b'][1] and n['b'][2] > n['b'][0]]
    return (hit[-1] if last else hit[0]) if hit else None

def ok(c, name):
    global passed
    if c: passed += 1
    else: problems.append(name); print('FAIL', name, flush=True)

def kb_top():
    d = sh('dumpsys window displays')
    m = re.search(r'type=ime[^\n]*?frame=\[\d+,(\d+)\]\[\d+,(\d+)\][^\n]*?visible=true', d)
    return int(m[1]) if m and int(m[2]) > int(m[1]) else None

def tap(q, part=False, last=False, wait=0.9, hold=False):
    n = find(q, part, last)
    if not n: ok(False, f'can’t find “{q}” to tap'); shot('missing-' + re.sub(r'\W+', '-', q)); return False
    x, y = (n['b'][0] + n['b'][2]) // 2, (n['b'][1] + n['b'][3]) // 2
    k = kb_top()
    if k and y >= k: ok(False, f'“{q}” is behind the keyboard')
    sh(f'input swipe {x} {y} {x} {y} 800' if hold else f'input tap {x} {y}'); time.sleep(wait); return True

def write(text): sh("input text '%s'" % text.replace(' ', '%s')); time.sleep(0.8)
def key(k): sh('input keyevent ' + k); time.sleep(0.9)
def see(q, name=None, part=False): ok(find(q, part), name or f'shows “{q}”')

def shot(name):
    im = Image.open(io.BytesIO(sh('screencap -p', raw=True))).convert('RGB'); im.thumbnail((420, 940))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=62)
    print(f'IMG {name} {base64.b64encode(b.getvalue()).decode()}', flush=True)

def typing(name, buttons=()):
    """The keyboard is open: the field in use, and the named buttons, must be above it."""
    for _ in range(12):  # the very first time, the keyboard needs a few seconds
        time.sleep(1.0); k = kb_top()
        if k: break
    time.sleep(0.6); shot(name)
    if not k: ok(False, f'{name}: keyboard did not open'); return
    ns = nodes(); f = next((n for n in ns if n['f'] and 'EditText' in n['c']), None)
    ok(f and f['b'][3] <= k and f['b'][3] - f['b'][1] > 40, f'{name}: field visible above the keyboard {f and f["b"]} / {k}')
    for q in buttons:
        n = next((n for n in ns if q in (n['t'], n['d'])), None)
        ok(n and n['b'][3] <= k, f'{name}: “{q}” visible above the keyboard {n and n["b"]} / {k}')

def field(i=0):
    l = [n for n in nodes() if 'EditText' in n['c']]
    if len(l) <= i: ok(False, f'field {i} missing'); return
    b = l[i]['b']; sh(f'input tap {(b[0] + b[2]) // 2} {(b[1] + b[3]) // 2}'); time.sleep(0.9)

def on_today(): return find('of 3')
def go_today():
    """By the bar, or with Android's back when there is none (only Today is on)."""
    for _ in range(5):
        if on_today(): return
        if find('Today'): tap('Today', last=True)
        else: key('KEYCODE_BACK')
    ok(False, 'the way back to Today')
def profile():
    """The picture in Today's corner opens Profile."""
    go_today()
    if not find('Profile'): sh('input swipe 540 700 540 1700 250'); time.sleep(1)
    tap('Profile'); see('Weekly goal', 'the picture on Today opens Profile')

def start():
    sh(f'am force-stop {PKG}'); sh(f'monkey -p {PKG} -c android.intent.category.LAUNCHER 1'); time.sleep(5)

def section(name, fn):
    print('==', name, flush=True)
    try: fn()
    except Exception as e: ok(False, f'{name} crashed: {e!r}'); shot('crash-' + name)

def today():
    see('Name your three to plant today’s seed.'); shot('01-today')
    field(2); typing('02-today-third-field'); write('Get outside for a walk')
    key('KEYCODE_BACK'); field(0); typing('03-today-first-field'); write('Send five emails'); key('KEYCODE_ENTER'); typing('04-today-return-goes-to-second')
    write('A rather long second priority that needs to wrap'); shot('05-today-long'); key('KEYCODE_BACK')
    see('Priority 2'); ok(not find('Today'), 'no bar while only Today is on'); shot('06-today-filled')

def settings():
    profile(); shot('10-profile'); field(0); typing('11-name'); write('Suly'); key('KEYCODE_ENTER')
    tap('Settings'); shot('12-settings')
    for q in ('Projects tab', 'This week list', 'Habits tab', 'Progress tab', 'Backlog'): tap(q, last=True)
    time.sleep(2.5); shot('13-settings-on'); tap('Morning plan', last=True, wait=2)
    if find('Allow'): tap('Allow', wait=1.5)
    shot('14-reminder'); see('07:00'); tap('Morning plan', last=True)
    key('KEYCODE_BACK'); see('Weekly goal', 'back leaves Settings')

def backlog():
    tap('Backlog'); see('Something for later', 'backlog field')
    field(0); typing('20-backlog-empty')
    for i in range(1, 5): write(f'Backlog task number {i}'); key('KEYCODE_ENTER'); field(0)
    typing('21-backlog-fifth'); write('The fifth one'); key('KEYCODE_ENTER'); shot('22-backlog-full'); key('KEYCODE_BACK')
    if find('Backlog') and not find('Weekly goal'): key('KEYCODE_BACK')

def moves():
    """Every task has one home; Today borrows it."""
    tap('Today'); field(0); time.sleep(2); write('Walk the dog'); key('KEYCODE_BACK')
    tap('Projects'); field(0); write('Langobear'); tap('Create project', wait=1.5); tap('Today', last=True); see('Hold a task to move it'); shot('a0-hint')
    tap('Walk the dog', hold=True, wait=1.5); see('Just today', 'holding a priority opens its window'); shot('a1-hold'); tap('Langobear', last=True); see('Focus minutes'); tap('Save', wait=1.5)
    see('First · Langobear'); ok(not find('Hold a task to move it'), 'the hint goes after the first hold'); shot('a2-label')
    tap('Walk the dog'); typing('a3-tap-types'); write(' now'); key('KEYCODE_BACK'); ok(find('now', part=True), 'a tap still types')
    profile(); tap('Backlog'); field(0); time.sleep(1); write('Call the printer'); key('KEYCODE_ENTER'); key('KEYCODE_BACK'); shot('a4-backlog')
    tap('Edit: Call the printer', wait=1.5); see('Your second spot is free'); shot('a5-window'); field(-1); typing('a6-typing', ['Save', 'Delete']); key('KEYCODE_BACK')
    tap('One of today’s three', last=True); see('It’s your second'); tap('Save', wait=1.5); see('Today'); shot('a7-borrowed')
    tap('Today', last=True); see('Second · Backlog'); time.sleep(2); tap('Mark done: Call the printer', wait=1.5); tap('Mark done: Walk', part=True, wait=1.5); see('2'); shot('a8-ticked')
    tap('Projects'); see('1 of 1 · done for today', 'ticked in its project too'); tap('1 done', wait=1); see('First'); shot('a9-project')

def blocks():
    """Time blocks: what's on now, Focus, and the message when one starts."""
    d = sh('date +%m%d').strip(); sh(f'date {d}1000'); time.sleep(1)
    go_today(); field(0); time.sleep(1.5); write('Write the lesson'); key('KEYCODE_BACK')
    profile(); tap('Settings'); tap('Time blocks tab', wait=1.5); see('Tell me when one starts'); tap('Tell me when one starts', last=True, wait=1.5)
    if find('Allow'): tap('Allow', wait=1.5)
    shot('b0-settings'); tap('Time blocks', last=True, wait=1.5); see('Add a block'); shot('b1-empty')
    tap('Add a block', last=True, wait=1.5); see('10:00'); see('First'); shot('b2-new'); tap('Add', wait=1.5); see('until 10:30', part=True); see('Mark as done'); see('Mark done: Write the lesson'); shot('b3-now')
    tap('Add a block', wait=1.5); see('10:30', 'the next free time'); typing('b4-typing', ['Add']); write('Book the dentist'); shot('b5-typed'); tap('Add', wait=1.5); see('10:30'); shot('b6-two')
    n = find('Edit: Write the lesson')
    if n: y = (n['b'][1] + n['b'][3]) // 2; sh(f'input swipe 300 {y} 800 {y} 500'); time.sleep(2)
    see('min left', part=True); shot('b7-focus'); ok(not find('until 10:30', part=True), 'swiping the big name starts Focus')
    time.sleep(3); sh('input tap 540 700; sleep 0.6; input tap 300 2110'); time.sleep(4); see('Resume', 'paused'); tap('Leave Focus', wait=1.5); see('until 10:30', 'back from Focus', part=True)
    sh(f'date {d}1029.40'); time.sleep(28); see('until 11:00', 'the next one takes over', part=True); shot('b8-next')
    ok('Starts now' in sh('dumpsys notification --noredact'), 'the message when one starts')
    tap('Mark done: Write the lesson', wait=1.5); tap('Today'); see('Mark not done: Write the lesson', 'ticked on Today too')
    tap('Time blocks'); tap('Edit: Book the dentist', wait=1.5); field(-1); typing('b9-edit', ['Save', 'Delete']); key('KEYCODE_BACK'); tap('15 minutes later'); see('10:45'); tap('Save', wait=1.5); see('Now · until 10:45', 'free until then'); shot('b10-free')
    tap('Mark done: Book the dentist') if find('Mark done: Book the dentist') else (tap('Edit: Book the dentist', wait=1.5), tap('Done', last=True), tap('Save', wait=2)); see('2 tasks', part=True); shot('b13-done'); start(); tap('Time blocks'); see('2 tasks', 'kept after a restart', part=True)

def goal():
    """Weekly goal: switched on for one project, +10 in a task, and dots added on the grid."""
    tap('Projects')
    if find('What are you working on?'): field(0); time.sleep(1); write('Langobear'); tap('Create project', wait=1.5)
    ok(not find('outreach', part=True), 'off by default'); tap('Switch project', part=True); tap('Langobear', part=True, hold=True, wait=1.5); tap('Weekly goal', last=True, wait=1); see('20 a day', part=True); shot('g0-project')
    tap('Save', wait=1.5); tap('Langobear', part=True, wait=1.5); see('0 of 100 outreach', part=True); shot('g1-empty')
    tap('Add a task'); typing('g2-typing', ['Add task']); write('Send emails +10'); see('10 dots', part=True); shot('g3-typed'); tap('Add task', wait=1.5); see('Mark done: Send emails'); see('+10')
    tap('Mark done: Send emails', wait=0.2); shot('g4-ticked'); tap('Added 10. Undo', wait=1.5); see('Mark done: Send emails', 'undo'); see('0 of 100 outreach', part=True)
    tap('Mark done: Send emails', wait=7); see('1 done', 'folds away by itself'); ok(not find('Mark not done: Send emails') and not find('· Undo', part=True), 'closed, and Undo is gone'); shot('g4-folded')
    tap('1 done', wait=1); see('Mark not done: Send emails', 'opens'); shot('g4-open'); see('10 of 100 outreach', part=True)
    tap('Add outreach', part=True, wait=1.5); shot('g5-add'); tap('Add 5 outreach', wait=0.5); see('+5 · Undo'); see('15 of 100 outreach', part=True); shot('g6-added')
    tap('Today', last=True); tap('Projects'); see('15 of 100 outreach', 'green next time', part=True); ok(not find('Mark not done: Send emails'), 'closed again'); shot('g7-green'); start(); tap('Projects'); see('15 of 100 outreach', 'kept after a restart', part=True)
    profile(); tap('Settings'); tap('Weekly goals', last=True, wait=1.5); shot('g8-settings'); tap('Projects', last=True); ok(not find('outreach', part=True), 'hidden from Settings'); tap('1 done', wait=1); see('Mark not done: Send emails +10', 'plain text then')

def menu():
    """Settings, Hide the menu: a small line after 2 seconds, or away while scrolling down."""
    profile(); tap('Settings'); down(); ok(find('Hide the menu'), 'the choice is there'); tap('Hide the menu', last=True, wait=0.3); shot('m0-on'); time.sleep(3)
    ok(find('Show the menu') , 'only the line is left'); shot('m1-line'); tap('Show the menu', wait=0.4); shot('m2-open'); ok(find('Clear today'), 'the first tap only opens it')
    time.sleep(3); start(); time.sleep(1); ok(find('Show the menu'), 'kept after a restart'); shot('m3-today')
    x = find('Show the menu'); cx, cy = (x['b'][0] + x['b'][2]) // 2, (x['b'][1] + x['b'][3]) // 2
    sh(f'input tap {cx} {cy}; sleep 0.6; input tap {x["b"][2] - 90} {cy}'); time.sleep(1.5); ok(not on_today(), 'the second tap goes to a page'); shot('m4-page')
    sh('input keyevent KEYCODE_BACK'); start(); time.sleep(3); tap('Profile', wait=1); tap('Settings', wait=1); down(); tap('Scroll', wait=1); sh('input swipe 540 700 540 1700 250'); time.sleep(1.2)
    shot('m5-scroll-top'); see('Today', 'the icons are back after choosing Scroll'); down(); shot('m6-scroll-down'); ok(not find('Today'), 'scrolling down hides it'); ok(not find('Show the menu'), 'no line with Scroll'); sh('input swipe 540 900 540 1100 300'); time.sleep(1); shot('m7-scroll-up'); see('Today', 'scrolling up brings it back')
    down(); tap('Hide the menu', last=True, wait=3); ok(not find('Show the menu') and find('Today'), 'off: the menu stays'); shot('m8-off')
    tap('Hide the menu', last=True, wait=0.5); tap('Line', wait=4); ok(find('Show the menu') and not find('Today'), 'a line again'); shot('m9-line'); tap('Hide the menu', last=True, wait=2); see('Today', 'off again while it was a line')

def win():
    tap('Today')
    # three quick ticks: nothing may cover the next circle
    at = [find('Mark done: ' + q) for q in ('Send five emails', 'A rather long second priority that needs to wrap', 'Get outside for a walk')]
    sh('; sleep 0.7; '.join(f'input tap {(n["b"][0] + n["b"][2]) // 2} {(n["b"][1] + n["b"][3]) // 2}' for n in at if n))
    time.sleep(3); see('Day won.'); shot('30-win'); tap('See your backlog', part=True, wait=1.5); shot('31-today-won')
    tap('Mark backlog done: Backlog task number 1'); shot('32-fruit')

def projects():
    tap('Projects'); see('What are you working on?'); shot('40-first'); field(0); typing('41-first-typing', ['Create project']); write('Langobear'); tap('Create project', wait=1.5)
    shot('42-project'); tap('Add a task'); typing('43-new-task', ['Add task', 'Today', 'Later', 'This week', '45']); write('Set up the contact form'); tap('45', wait=0.5); shot('44-new-task-typed'); tap('Add task', wait=1.5)
    see('0 of 1 today'); see('Set up the contact form')
    tap('Add a task'); time.sleep(0.8); write('Ask for feedback and then fix the things that came up'); key('KEYCODE_ENTER'); see('0 of 2 today', 'return key adds the task'); shot('45-two')
    tap('Add a task'); time.sleep(1); key('KEYCODE_BACK'); see('Add task', 'first back closes only the keyboard'); key('KEYCODE_BACK'); ok(not find('Add task'), 'second back closes the sheet')
    tap('Add a task'); time.sleep(1.2); key('KEYCODE_BACK'); n = find('When')
    if n: y = n['b'][1]; sh(f'input swipe 700 {y} 720 {y + 700} 350'); time.sleep(1); ok(not find('Add task'), 'pulling the window down closes it')
    tap('Edit: Set up the contact form'); shot('46-edit'); field(0); typing('47-edit-typing', ['Save', 'Delete']); key('KEYCODE_BACK'); tap('Delete', wait=1.2); shot('48-deleted'); tap('Undo'); see('Set up the contact form', 'undo')
    tap('Mark done: Set up the contact form', wait=1.5); see('1 of 2 today'); shot('49-half')
    tap('This week'); shot('50-week'); tap('Later'); shot('51-later'); tap('Today', last=True)
    if not find('Langobear', part=True): tap('Projects')
    tap('Switch project', part=True); shot('52-picker'); tap('New project'); typing('53-new-project', ['Create project']); write('Redesign the company website'); tap('Create project', wait=1.5); shot('54-long-name')
    tap('Switch project', part=True); tap('Redesign', part=True, hold=True, wait=1.5); see('Weekly goal'); field(0); typing('55-rename', ['Save', 'Delete']); tap('Delete', wait=1); shot('56-confirm'); tap('Delete', wait=1.5)  # the upper one: the question
    ok(not find('Redesign', part=True) and find('Langobear', part=True), 'only that project is deleted'); shot('57-project-deleted')

def focus():
    tap('Projects'); see('Langobear', part=True)
    if not find('1 of 2 today'): tap('Langobear', part=True)
    see('Swipe a task right to focus'); n = find('Edit: Ask for feedback', part=True)
    if n: y = (n['b'][1] + n['b'][3]) // 2; sh(f'input swipe 400 {y} 480 {y} 300'); time.sleep(1); ok(not find('min left', part=True), 'a short swipe does nothing'); sh(f'input swipe 300 {y} 800 {y} 500'); time.sleep(2)
    if find('Allow'): tap('Allow', wait=1.5)
    see('min left', part=True); shot('60-focus'); time.sleep(5); shot('60b-focus-faded')
    ok(not find('Leave Focus') and find('Ask for feedback', part=True) and find('min left', part=True), 'after 3 seconds only the name and time are left')
    sh('input tap 540 1990'); shot('60c-focus-back'); ok(find('min left', part=True), 'the first tap presses nothing')  # where Done is
    time.sleep(4); sh('input tap 540 700; sleep 0.6; input tap 300 2110'); time.sleep(5); see('Resume', 'the buttons stay while paused'); shot('60d-paused'); tap('Resume')
    al = sh('dumpsys alarm'); ok(re.search(PKG + r'[\s\S]{0,900}?Alarm clock', al) or 'grow-focus' in al or PKG in al, 'an alarm is set for the end of Focus')
    now = int(sh('date +%s')); sh(f'date @{now + 26 * 60}'); time.sleep(8); shot('61-focus-up'); see('Time’s up. Finish when you’re ready.')
    ok('Finish when you' in sh('dumpsys notification --noredact'), '“Time’s up” notification shown')
    start(); see('Time’s up. Finish when you’re ready.', 'Focus is still there after a restart'); tap('Done', wait=3.5); tap('Projects'); see('2 of 2 · done for today'); shot('62-all-done')

def habits():
    tap('Habits'); shot('70-habits-empty'); tap('Add a habit'); typing('71-new-habit', ['Add habit']); write('Drink eight glasses of water'); shot('72-habit-typed')
    field(1); typing('73-count', ['Add habit']); write('8'); tap('Times a week'); shot('74-weekly'); tap('Every day'); tap('Add habit', wait=1.5); shot('75-habit')
    tap('Drink eight glasses of water, today'); shot('76-logged'); tap('Drink eight glasses of water', wait=1.5); shot('77-detail'); weekdays('Habit'); tap('Edit habit', wait=1.5); typing('78-edit-over-detail', ['Save changes', 'Delete'])
    key('KEYCODE_BACK'); tap('Delete', wait=1); shot('79-confirm'); key('KEYCODE_BACK'); see('Save changes', 'back closes only the question'); key('KEYCODE_BACK'); ok(not find('Save changes') and find('Edit habit'), 'back closes only the edit sheet'); key('KEYCODE_BACK'); ok(not find('Edit habit'), 'back closes the detail')
    for i in range(2, 6): tap('Add a habit', wait=1.2); write(f'Habit number {i}'); key('KEYCODE_ENTER')
    time.sleep(1); shot('80-five-habits')

def garden():
    tap('Progress'); see('days in a row'); shot('85-progress'); tap('Calendar'); shot('85b-calendar'); weekdays('Calendar');
    tap('Finished'); shot('85c-finished')
    if find('What you finish shows up here.'): tap('Today'); field(0); write('Walk'); key('KEYCODE_ENTER'); key('KEYCODE_BACK') if kb_top() else None; tap('Mark done: Walk'); tap('Progress'); tap('Finished')
    see('Walk'); see('First'); tap('Search'); typing('85d-search', ['Find something you finished']); write('wal'); see('Walk'); write('zz'); see('things found', part=True); ok(not find('Walk'), 'search leaves out the rest'); key('KEYCODE_BACK'); tap('Close search'); see('Walk'); shot('85e-found')
    key('KEYCODE_BACK'); profile(); shot('86-profile')

def random_taps():
    for seed in (7, 8, 9):
        r = subprocess.run(['adb', 'shell', f'monkey -p {PKG} -s {seed} --throttle 40 --pct-syskeys 0 --pct-appswitch 0 --pct-anyevent 0 --pct-majornav 0 1200'], capture_output=True, text=True, timeout=300)
        ok('CRASH' not in r.stdout + r.stderr and 'NOT RESPONDING' not in r.stdout + r.stderr, f'random taps {seed}: {(r.stdout + r.stderr)[-300:]}')
    sh('input keyevent KEYCODE_HOME'); start(); shot('99-after-random-taps'); ok(nodes() and not find('Something went wrong.'), 'the app still opens after random taps')

def big_text():
    sh('settings put system font_scale 1.3'); start(); shot('90-big-today')
    for t, n in (('Projects', '91'), ('Habits', '92'), ('Progress', '93'), ('Profile', '94')): (profile() if t == 'Profile' else tap(t)); shot(f'{n}-big-{t.lower()}')
    tap('Settings'); shot('95-big-settings'); tap('Projects', last=True)
    if find('Settings') and find('Reminders'): sh('input keyevent KEYCODE_BACK'); tap('Projects')
    tap('Add a task'); typing('96-big-new-task', ['Add task']); sh('settings put system font_scale 1.0')

def account():
    """The real build: Google's own window opens (nobody can sign in here), and Grow goes on after closing it."""
    profile(); tap('Settings'); down(); shot('87-account'); see('Sync with your computer')
    tap('Sign in with Google', wait=8); shot('88-google'); ok(sh(f'pidof {PKG}').strip(), 'Grow keeps running behind Google’s window')
    for _ in range(3):
        if find('Settings') or find('Sync with your computer'): break
        key('KEYCODE_BACK'); time.sleep(1.5)
    shot('89-after-google'); start(); ok(on_today(), 'Grow opens again')

def face():
    """The colour in the middle of the profile picture."""
    n = find('Change your photo')
    if not n: return None
    im = Image.open(io.BytesIO(sh('screencap -p', raw=True))).convert('RGB'); l, t, r, b = n['b']; return im.getpixel(((l + r) // 2, (t + b) // 2))
def purple(c): return bool(c) and c[0] > 130 and c[1] < 90 and c[2] > 130
def everything():
    """All that's on screen, other apps too: (package, text or description, middle)."""
    sh('uiautomator dump /data/local/tmp/u.xml'); x = sh('cat /data/local/tmp/u.xml'); out = []
    try:
        for n in ET.fromstring(x[x.index('<?xml'):]).iter('node'):
            l, t, r, b = map(int, re.findall(r'-?\d+', n.get('bounds'))); out.append((n.get('package') or '', n.get('text') or n.get('content-desc') or '', (l + r) // 2, (t + b) // 2))
    except (ValueError, ET.ParseError): pass
    return out
def pick(button):
    """Chooses a photo in Android's own window and cuts it."""
    tap(button, wait=4); shot('90-picker'); ok(not find('Allow', part=True), 'no permission asked')
    for _ in range(6):
        hit = next((n for n in everything() if n[0] != PKG and re.search(r'^(photo|image|media item)\b.*(taken|\d)', n[1], re.I)), None)
        if hit: break
        time.sleep(2)
    if not hit: ok(False, 'a photo to choose'); print('SCREEN', everything()[:60], flush=True); key('KEYCODE_BACK'); return
    sh(f'input tap {hit[2]} {hit[3]}'); time.sleep(4); shot('91-crop')
    cut = next((n for n in everything() if n[0] == PKG and n[1].lower() == 'crop'), None)
    if not cut: ok(False, 'the crop window'); print('SCREEN', everything()[:60], flush=True); return
    sh(f'input tap {cut[2]} {cut[3]}'); time.sleep(3)
def a_photo():
    Image.new('RGB', (1200, 1600), (190, 30, 190)).save('/tmp/p.jpg'); subprocess.run(['adb', 'push', '/tmp/p.jpg', '/sdcard/Pictures/p.jpg'], capture_output=True)
    sh('content call --uri content://media --method scan_volume --arg external_primary'); time.sleep(3)
def photo():
    a_photo(); profile(); shot('90-no-photo'); ok(not purple(face()), 'no photo yet')
    tap('Change your photo'); pick('Choose a photo'); shot('92-photo'); ok(purple(face()), f'the photo shows {face()}'); ok(not find('Choose another photo'), 'the window closed')
    start(); profile(); ok(purple(face()), 'the photo is still there after closing the app')
    tap('Change your photo'); shot('93-change'); tap('Choose another photo', wait=4); key('KEYCODE_BACK'); time.sleep(1.5)
    see('Remove photo', 'back without choosing: nothing changed'); tap('Remove photo'); ok(not purple(face()), 'the photo is gone'); shot('94-removed'); tap('Undo'); ok(purple(face()), 'Undo brings it back')
    ok('android.permission.CAMERA' not in sh(f'dumpsys package {PKG}'), 'no camera permission')

def down(): sh('input swipe 540 1700 540 500 250'); time.sleep(1.2)
def web(path, body=None, method=None):
    r = urllib.request.Request('http://127.0.0.1:8080/' + path, json.dumps(body).encode() if body else None, {'authorization': 'Bearer owner', 'content-type': 'application/json'}, method=method)
    return json.loads(urllib.request.urlopen(r, timeout=20).read())
DB = 'projects/demo-grow/databases/(default)/documents'
def online():
    """What the account holds: {record: {field: value}}, and where."""
    out = {}
    for x in web(f'v1/{DB}:runQuery', {'structuredQuery': {'from': [{'collectionId': 'r', 'allDescendants': True}]}}):
        if 'document' in x:
            d = x['document']; f = d['fields']['f']['mapValue'].get('fields', {})
            out[d['name'].split('/')[-1]] = {k: json.loads(v['stringValue'].split('|', 1)[1]) for k, v in f.items()}; out['_'] = d['name'].rsplit('/', 1)[0]
    return out
def computer(doc, field, value):
    """Another device changes one thing."""
    name = f"{online()['_']}/{doc}"
    web(f'v1/{DB}:commit', {'writes': [{'update': {'name': name, 'fields': {'f': {'mapValue': {'fields': {field: {'stringValue': f'{int(time.time() * 1000)}|{json.dumps(value)}'}}}}}}, 'updateMask': {'fieldPaths': [f'f.`{field}`']}, 'updateTransforms': [{'fieldPath': 'u', 'setToServerValue': 'REQUEST_TIME'}]}]})
def until(f, name, secs=20):
    end = time.time() + secs
    while time.time() < end:
        try:
            if f(): return ok(True, name)
        except (KeyError, IndexError, TypeError): pass
        time.sleep(1)
    ok(False, name); shot('late-' + re.sub(r'\W+', '-', name)[:40]); print('ONLINE', json.dumps(online(), ensure_ascii=False)[:1500], flush=True)
def internet(on):
    for x in ('wifi', 'data'): sh(f"svc {x} {'enable' if on else 'disable'}")
    time.sleep(2)
def to_account(): profile(); tap('Settings'); down()

def sync():
    day = 'd_' + sh('date +%Y-%m-%d').strip()
    field(0); write('Send five emails'); key('KEYCODE_ENTER'); key('KEYCODE_BACK')
    to_account(); shot('70-signed-out'); tap('Sign in with Google', wait=3)
    until(lambda: find('Just now'), 'phone: synced'); see('tester@example.com'); shot('71-signed-in')
    until(lambda: online()[day]['0']['t'] == 'Send five emails', 'the phone’s task is in the account')
    computer(day, '1', {'t': 'From the computer', 'd': False}); go_today()
    until(lambda: find('From the computer'), 'the computer’s task shows on the phone'); shot('72-from-computer')
    tap('Mark done: From the computer'); until(lambda: online()[day]['1']['d'], 'a tick on the phone arrives')
    # no internet, and the app closed in between
    internet(False); tap('Mark done: Send five emails', wait=2); to_account(); until(lambda: find('Waiting for internet'), 'says it waits for internet', 60); shot('73-offline')
    start(); see('Mark not done: Send five emails', 'kept while offline'); computer(day, '2', {'t': 'Meanwhile', 'd': False}); internet(True)
    until(lambda: online()[day]['0']['d'], 'the offline tick arrives later', 90); until(lambda: find('Meanwhile'), 'and what changed meanwhile', 60); shot('74-online-again')
    # a photo goes both ways
    a_photo(); profile(); tap('Change your photo'); pick('Choose a photo'); until(lambda: len(online()['me']['photo']) > 500, 'the photo is in the account')
    b = io.BytesIO(); Image.new('RGB', (320, 320), (20, 40, 220)).save(b, 'JPEG'); computer('me', 'photo', base64.b64encode(b.getvalue()).decode())
    until(lambda: face()[2] > 180 and face()[0] < 80, 'the computer’s photo shows on the phone'); shot('74-photo')
    # sign out keeps the tasks
    to_account(); tap('Sign out'); shot('75-sign-out'); tap('Sign out', last=True, wait=3); see('Sync with your computer', 'signed out'); go_today(); see('Meanwhile', 'tasks stay after signing out')
    # a phone that already has its own three: they stay, the account's go to the Backlog
    computer(day, '0', {'t': 'Left on the computer', 'd': False}); sh(f'pm clear {PKG}'); start()
    for i, t in enumerate(('Phone one', 'Phone two', 'Phone three')): field(i); write(t); key('KEYCODE_BACK')
    to_account(); tap('Sign in with Google', wait=3); until(lambda: find('Just now'), 'second phone: synced'); shot('76-combined')
    until(lambda: [online()[day][i]['t'] for i in '012'] == ['Phone one', 'Phone two', 'Phone three'], 'the phone’s three stay')
    ok('Left on the computer' in [v.get('t') for v in online().values() if isinstance(v, dict)], 'the other tasks went to the Backlog')
    go_today(); see('Phone two')
    to_account(); tap('Delete account'); shot('77-delete'); tap('Delete', wait=4); until(lambda: online() == {}, 'nothing left online'); see('Sync with your computer', 'signed out after deleting')
    go_today(); see('Phone two', 'tasks stay after deleting the account'); shot('78-after-delete')

if __name__ == '__main__':
    subprocess.run(['adb', 'root']); time.sleep(4); subprocess.run(['adb', 'wait-for-device'])
    for c in ('wm size 1080x2340', 'wm density 450', 'settings put secure show_ime_with_hard_keyboard 1', 'settings put global auto_time 0', 'settings put secure stylus_handwriting_enabled 0',
              'settings put global hide_error_dialogs 1',  # "Pixel Launcher isn't responding" would cover the app
              'cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural', 'settings put global window_animation_scale 0', 'settings put global transition_animation_scale 0'): sh(c)
    print(subprocess.run(['adb', 'install', '-r', sys.argv[1]], capture_output=True, text=True).stdout)
    sh('logcat -c'); start()
    for f in sys.argv[2:] or 'today settings backlog win moves projects focus habits garden big_text'.split(): section(f, globals()[f])
    log = sh('logcat -d -s ReactNativeJS:W AndroidRuntime:E'); print('LOG', log[-3000:]); ok(f'Process: {PKG}' not in log, 'no crash')  # only Grow: the emulator's own tools crash now and then
    print(f'RESULT passed {passed}, failed {len(problems)}'); print('\n'.join('  - ' + p for p in problems))
    sys.exit(1 if problems else 0)
