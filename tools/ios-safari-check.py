"""Plays the game in real iPhone Safari, inside Apple's simulator. Needs a Mac with Xcode and `sudo safaridriver --enable`.

Usage: python3 tools/ios-safari-check.py <simulator-udid> <game-url> <output-folder>
The game must be the test build (npm run build:test): the script reads the game state through its test hook.
Taps and drags come from Safari's own driver where it works; the output says so where it does not.
"""
import base64, json, pathlib, subprocess, sys, time, urllib.error, urllib.request

udid, url, out = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)
driver = subprocess.Popen(['safaridriver', '-p', '5555'])
results = []


def call(method, path, body=None, timeout=240):
    req = urllib.request.Request('http://127.0.0.1:5555' + path, method=method,
                                 data=None if body is None else json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    try:
        return json.load(urllib.request.urlopen(req, timeout=timeout))['value']
    except urllib.error.HTTPError as e:
        raise RuntimeError(f'{method} {path}: {e.read().decode()[:600]}') from None


def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name, detail, flush=True)


for _ in range(90):  # a busy Mac takes a while to start the driver
    try:
        call('GET', '/status', timeout=5)
        break
    except OSError:
        time.sleep(1)
session = call('POST', '/session', {'capabilities': {'alwaysMatch': {
    'browserName': 'safari', 'platformName': 'iOS', 'safari:useSimulator': True, 'safari:deviceUDID': udid}}})
S = '/session/' + session['sessionId']
print('browser:', {k: v for k, v in session['capabilities'].items() if 'ersion' in k or k in ('browserName', 'platformName')}, flush=True)


def js(code, *args):
    return call('POST', S + '/execute/sync', {'script': code, 'args': list(args)})


def until(code, seconds=20):
    end = time.time() + seconds
    while time.time() < end:
        if js('return !!(' + code + ')'):
            return True
        time.sleep(0.25)
    return False


def shot(name):
    (out / (name + '.png')).write_bytes(base64.b64decode(call('GET', S + '/screenshot')))


way = 'release'  # how a finger is sent to Safari; the first check finds a way that also lifts it
# Safari's driver often presses the finger and never lifts it. The last way is not a real finger:
# the page itself sends the touch events, which still tests the game in iPhone Safari, but not sound.
SCRIPT = '''
const pts = arguments[0], el = document.elementFromPoint(pts[0][0], pts[0][1]);
Element.prototype.setPointerCapture = () => {};
const send = (t, p, b) => el.dispatchEvent(new PointerEvent(t, {bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: p[0], clientY: p[1], buttons: b}));
send('pointerdown', pts[0], 1); for (const p of pts.slice(1)) send('pointermove', p, 1); send('pointerup', pts.at(-1), 0);
if (pts.length === 1) el.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, clientX: pts[0][0], clientY: pts[0][1]}));'''


def touch(points):
    if way == 'script':
        js(SCRIPT, points)
    else:
        at = [{'x': round(x), 'y': round(y), 'origin': 'viewport'} for x, y in points]
        steps = [{'type': 'pointerMove', 'duration': 0, **at[0]}, {'type': 'pointerDown', 'button': 0}]
        steps += [{'type': 'pointerMove', 'duration': 120, **q} for q in at[1:]] + [{'type': 'pointerUp', 'button': 0}]
        call('POST', S + '/actions', {'actions': [{'type': 'pointer', 'id': 'finger', 'parameters': {'pointerType': 'touch'}, 'actions': steps}]})
        if way == 'release':
            call('DELETE', S + '/actions')
    time.sleep(0.4)


def tap(find):
    """Taps the middle of the element that the JavaScript expression finds."""
    if not until(find, 10):
        raise RuntimeError('not on the screen: ' + find)
    js('(' + find + ').scrollIntoView({block: "nearest"})')
    time.sleep(0.3)
    touch([js('const r = (' + find + ').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]')])


def button(text):
    return f"[...document.querySelectorAll('button')].find(b => b.textContent.includes({json.dumps(text)}) && b.getClientRects().length)"


def plot(x, y):
    p = js('return window.__app.playing.view.toClient(arguments[0], arguments[1])', x, y)
    return [p['x'], p['y']]


def perform(a):
    if a['t'] == 'move':
        x, y = js('const h = window.__app.playing.state.houses.find(h => h.id === arguments[0]); return [h.x, h.y]', a['id'])
        p, q = plot(x, y), plot(a['x'], a['y'])
        touch([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], q])
        now = js('const h = window.__app.playing.state.houses.find(h => h.id === arguments[0]); return [h.x, h.y]', a['id'])
        if now != [a['x'], a['y']] and way != 'script':
            print('the driver did not finish the drag, the page sends it instead', flush=True)
            way_before, globals()['way'] = way, 'script'
            touch([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], q])
            globals()['way'] = way_before
    elif a['t'] == 'bamboo':
        p = js('''const v = window.__app.playing.view, h = v.hits.find(q => q.x === arguments[0] && q.y === arguments[1] && !q.edge);
                  return v.toClient(arguments[0] - h.dx * 0.62, arguments[1] - h.dy * 0.62)''', a['x'], a['y'])
        touch([[p['x'], p['y']]])
    else:
        find = f"document.querySelector('[data-tool={a['t']}]')"
        if js(f"return {find}.getAttribute('aria-pressed')") != 'true':
            tap(find)
        touch([plot(a['x'], a['y'])])


def play(level):
    for turn in json.load(open('tests/solutions.json', encoding='utf8'))[level]:
        for a in turn:
            perform(a)
        tap("document.querySelector('.flood')")
        until('!window.__app.playing || !window.__app.playing.flooding', 30)
    until("document.querySelector('[role=dialog]')", 15)
    return js('return (window.__app.save.data.levels[arguments[0]] || {}).stars', level)


try:
    call('POST', S + '/url', {'url': url})
    check('the menu opens', until("document.querySelector('.menu') && window.__app", 60))
    js("window.__errs = []; addEventListener('error', e => __errs.push(e.message)); addEventListener('unhandledrejection', e => __errs.push(String(e.reason)))")
    print('page:', js("return [navigator.userAgent, innerWidth, innerHeight, devicePixelRatio, 'vibrate' in navigator]"), flush=True)
    shot('safari-menu')

    # which finger event may start sound? A fresh sound context is made in each kind of event
    js('''window.__seen = []; window.__probe = {};
          for (const e of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'click']) addEventListener(e, v => {
            const p = v.changedTouches ? v.changedTouches[0] : v;
            __seen.push([e, v.pointerType || '', Math.round(p.clientX), Math.round(p.clientY)]);
            if (!__probe[e]) { __probe[e] = new AudioContext(); __probe[e].resume().catch(() => 0); } }, true)''')
    finger = False
    for way in ['release', 'plain']:
        js('__seen.length = 0')
        touch([[200, 200]])
        finger = until("__seen.some(e => e[0] === 'click')", 8)
        print(f'finger sent as "{way}" at 200,200 arrives as', js('return __seen'), flush=True)
        if finger:
            break
        call('DELETE', S + '/actions')
        time.sleep(1)
    if not finger:
        way = 'script'
    print('taps and drags are sent as:', way, flush=True)
    print('sound made in each event:', js('return Object.fromEntries(Object.entries(__probe).map(([k, c]) => [k, c.state]))'), flush=True)
    js('for (const c of Object.values(__probe)) c.close()')

    tap(button('Awards'))
    time.sleep(1)
    sound = js('return (window.__app.sounds.ctx || {}).state')
    check('a tap opens Awards', js("return !!document.querySelector('.awards')"))
    if finger:
        check('sound runs after the first taps', sound == 'running', sound)
    else:
        print('NOT CHECKED: sound needs a real finger. State:', sound, flush=True)
    js("window.__app.back()")
    until("document.querySelector('.menu')")

    tap("document.querySelector('.btn.main')")
    check('the first level opens', until("document.querySelector('.play')"))
    tap("document.querySelector('.saynext')")
    shot('safari-level')
    sound = js('return (window.__app.sounds.ctx || {}).state')
    if finger:
        check('sound runs in the level', sound == 'running', sound)
    stars = play('1-1')
    check('level 1-1 played by finger: three stars', stars == [True] * 3, stars)
    shot('safari-win')

    js('''const a = window.__app; for (const i of [1, 2]) for (let j = 1; j <= 6; j++) if (i < 2 || j < 4)
          a.save.data.levels[i + '-' + j] = a.save.data.levels[i + '-' + j] || {stars: [true, false, false], rice: 1, wins: 1, plays: 1}; a.showMap(2)''')
    time.sleep(0.5)
    tap("document.querySelectorAll('#river-2 .node')[3]")
    tap("document.querySelector('.box .btn.main')")
    until("document.querySelector('.play')")
    stars = play('2-4')
    check('level 2-4 with its tools: three stars', stars == [True] * 3, stars)
    shot('safari-level-2-4')

    check('no page scroll or zoom', js('return scrollX === 0 && scrollY === 0 && visualViewport.scale === 1'))
    check('no script errors', js('return __errs') == [], js('return __errs'))
    call('POST', S + '/refresh', {})
    until("document.querySelector('.menu') && window.__app", 30)
    check('progress is there after a reload', js("return !!(window.__app.save.data.levels['2-4'] || {}).wins"))
    check('offline copy is ready', until('navigator.serviceWorker && navigator.serviceWorker.controller', 20))
except Exception as e:  # keep a picture of the moment it went wrong
    check('the script finished', False, repr(e))
    try:
        shot('safari-problem')
    except Exception:
        pass
finally:
    try:
        call('DELETE', S, timeout=30)
    except Exception:
        pass
    driver.terminate()

print(f'{sum(ok for _, ok in results)} of {len(results)} passed')
sys.exit(0 if all(ok for _, ok in results) else 1)
