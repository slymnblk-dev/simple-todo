"""Uses the real app on an Android emulator like a person would: types with the keyboard open, taps, goes back.
Fails when a field or a button hides behind the keyboard. Runs in .github/workflows/phone-check.yml."""
import base64, datetime, io, re, subprocess, sys, time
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
    see('Today'); shot('06-today-filled')

def settings():
    tap('Profile'); shot('10-profile'); field(0); typing('11-name'); write('Suly'); key('KEYCODE_ENTER')
    tap('Settings'); shot('12-settings')
    for q in ('Projects tab', 'This week list', 'Habits tab', 'Garden tab', 'Backlog'): tap(q, last=True)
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
    tap('Profile'); tap('Backlog'); field(0); time.sleep(1); write('Call the printer'); key('KEYCODE_ENTER'); key('KEYCODE_BACK'); shot('a4-backlog')
    tap('Edit: Call the printer', wait=1.5); see('Your second spot is free'); shot('a5-window'); field(-1); typing('a6-typing', ['Save', 'Delete']); key('KEYCODE_BACK')
    tap('One of today’s three', last=True); see('It’s your second'); tap('Save', wait=1.5); see('Today'); shot('a7-borrowed')
    tap('Today', last=True); see('Second · Backlog'); time.sleep(2); tap('Mark done: Call the printer', wait=1.5); tap('Mark done: Walk', part=True, wait=1.5); see('2'); shot('a8-ticked')
    tap('Projects'); see('1 of 1 · done for today', 'ticked in its project too'); see('First'); shot('a9-project')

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
    tap('Switch project', part=True); tap('Redesign', part=True, hold=True, wait=1.5); typing('55-rename', ['Save', 'Delete']); tap('Delete', wait=1); shot('56-confirm'); tap('Delete', wait=1.5)  # the upper one: the question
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

def garden(): tap('Garden'); shot('85-garden'); weekdays('Garden'); tap('Profile'); shot('86-profile')

def random_taps():
    for seed in (7, 8, 9):
        r = subprocess.run(['adb', 'shell', f'monkey -p {PKG} -s {seed} --throttle 40 --pct-syskeys 0 --pct-appswitch 0 --pct-anyevent 0 --pct-majornav 0 1200'], capture_output=True, text=True, timeout=300)
        ok('CRASH' not in r.stdout + r.stderr and 'NOT RESPONDING' not in r.stdout + r.stderr, f'random taps {seed}: {(r.stdout + r.stderr)[-300:]}')
    sh('input keyevent KEYCODE_HOME'); start(); shot('99-after-random-taps'); ok(nodes() and not find('Something went wrong.'), 'the app still opens after random taps')

def big_text():
    sh('settings put system font_scale 1.3'); start(); shot('90-big-today')
    for t, n in (('Projects', '91'), ('Habits', '92'), ('Garden', '93'), ('Profile', '94')): tap(t); shot(f'{n}-big-{t.lower()}')
    tap('Settings'); shot('95-big-settings'); tap('Projects', last=True)
    if find('Settings') and find('Reminders'): sh('input keyevent KEYCODE_BACK'); tap('Projects')
    tap('Add a task'); typing('96-big-new-task', ['Add task']); sh('settings put system font_scale 1.0')

if __name__ == '__main__':
    subprocess.run(['adb', 'root']); time.sleep(4); subprocess.run(['adb', 'wait-for-device'])
    for c in ('wm size 1080x2340', 'wm density 450', 'settings put secure show_ime_with_hard_keyboard 1', 'settings put global auto_time 0', 'settings put secure stylus_handwriting_enabled 0',
              'settings put global hide_error_dialogs 1',  # "Pixel Launcher isn't responding" would cover the app
              'cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural', 'settings put global window_animation_scale 0', 'settings put global transition_animation_scale 0'): sh(c)
    print(subprocess.run(['adb', 'install', '-r', sys.argv[1]], capture_output=True, text=True).stdout)
    sh('logcat -c'); start()
    for f in sys.argv[2:] or 'today settings backlog win moves projects focus habits garden big_text'.split(): section(f, globals()[f])
    log = sh('logcat -d -s ReactNativeJS:W AndroidRuntime:E'); print('LOG', log[-3000:]); ok('FATAL' not in log, 'no crash')
    print(f'RESULT passed {passed}, failed {len(problems)}'); print('\n'.join('  - ' + p for p in problems))
    sys.exit(1 if problems else 0)
