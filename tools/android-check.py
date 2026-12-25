"""Installs the test APK in a running Android emulator and uses it like a player: menus, a level, killing the app, no network, turning, large text.
Usage: python3 tools/android-check.py ekul-okul-test.apk out/ [apk-of-an-earlier-build]      (needs adb and one device)
An emulator says nothing about speed, touch feel, vibration or heat on a real phone."""
import re, subprocess, sys, time
from pathlib import Path

APK, OUT = sys.argv[1], Path(sys.argv[2])
OTHER = sys.argv[3] if len(sys.argv) > 3 else APK
PKG = 'io.github.ariful1slamarif.ekulokul'
OUT.mkdir(parents=True, exist_ok=True)
failed = []

def adb(*a, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=90)
    return r.stdout if raw else (r.stdout + r.stderr).decode('utf8', 'replace').strip()

def sh(cmd): return adb('shell', cmd)

def nodes():
    sh('rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml')
    out = []
    for tag in re.findall(r'<node [^>]*>', sh('cat /sdcard/ui.xml 2>/dev/null')):
        at = dict(re.findall(r'([\w-]+)="([^"]*)"', tag))
        x0, y0, x1, y1 = map(int, re.findall(r'-?\d+', at['bounds']))
        out.append((at.get('text') or at.get('content-desc') or '', (x0 + x1) // 2, (y0 + y1) // 2, at))
    return out

def find(text, wait=25):
    end = time.time() + wait
    while True:
        seen = nodes()
        for n in seen:  # the button itself before a sentence that contains its words
            if text.lower() == n[0].lower(): return n
        for n in seen:
            if text.lower() in n[0].lower(): return n
        if time.time() > end: return None
        time.sleep(1)

def tap(text):
    n = find(text)
    if n: sh(f'input tap {n[1]} {n[2]}'); time.sleep(1)
    return bool(n)

def key(*names):
    for k in names: sh(f'input keyevent {k}'); time.sleep(0.4)

def shot(name): (OUT / f'{name}.png').write_bytes(adb('exec-out', 'screencap', '-p', raw=True))

def check(name, ok, note=''):
    print(('PASS ' if ok else 'FAIL ') + name + (f'  ({note})' if note else ''), flush=True)
    if not ok:
        failed.append(name); shot('fail-' + re.sub(r'\W+', '-', name)); print('     on screen:', [n[0] for n in nodes() if n[0]][:25], flush=True)

def start():
    out = sh(f'am start -W -n {PKG}/.MainActivity')
    m = re.search(r'TotalTime: (\d+)', out)
    return m.group(1) + ' ms' if m else out

webview = (re.findall(r'versionName=(\S+)', sh('dumpsys package com.google.android.webview')) or ['?'])[0]
print('Android', sh('getprop ro.build.version.release'), 'API', sh('getprop ro.build.version.sdk'), '| WebView', webview, '|', sh('wm size'), flush=True)
sh('settings put secure show_ime_with_hard_keyboard 0')
adb('uninstall', PKG)
check('installs', 'Success' in adb('install', '-r', APK))
adb('logcat', '-c')
t = start()
if webview.split('.')[0].isdigit() and int(webview.split('.')[0]) < 99:
    check('old WebView: a message in both languages instead of a blank screen', bool(find('could not start', 40)) and bool(find('খেলাটি চালু', 5))); shot('old-webview')
    print('RESULT:', 'all passed' if not failed else failed); sys.exit(1 if failed else 0)
check('first start shows the menu', bool(find('Start', 60)), t); shot('1-menu')

PAGES = {'Rivers': 'Teesta', 'Endless': 'Start a new river', 'Daily river': 'Play today', 'Awards': 'First monsoon', 'Numbers': 'Levels won', 'How to play': 'Straight water hits', 'Settings': 'Erase all progress'}
for page, inside in PAGES.items():
    ok = tap(page) and bool(find(inside, 10)); time.sleep(0.5); shot('page-' + page.split()[0].lower())
    key('KEYCODE_BACK')
    time.sleep(1)
    check(f'{page} opens, and Back returns to the menu', ok and find(inside, 0) is None and bool(find('Start', 8)))

tap('Start'); check('first level opens', bool(find('Let the flood come'))); shot('2-level')
# places on a 1080 by 2400 screen: the arrow beside the lesson, then the house in danger and a safe plot
sh('input tap 967 1804'); time.sleep(1); sh('input swipe 549 1122 549 1408 900'); time.sleep(1)
check('house dragged to safety with a finger', bool(find('Safe.', 8))); shot('3-moved')
tap('Let the flood come')
check('first flood passes, year 2 begins', bool(find('One bank broke', 30)))
tap('Let the flood come')
check('level 1-1 is won', bool(find('Next level', 30))); shot('4-win')
tap('Next level'); check('level 1-2 opens', bool(find('Save the school')))
key('KEYCODE_BACK'); time.sleep(1); shot('5-back-in-level')
check('Back inside a level does not close the app', PKG in sh('dumpsys activity activities | grep -E "ResumedActivity|topResumed"'))

key('KEYCODE_HOME'); time.sleep(3); start(); time.sleep(2)
check('home and back again: still in the level', bool(find('Save the school', 10)))
sh(f'am force-stop {PKG}'); t = start()
check('killed and reopened: progress is there', bool(find('1-2', 40)) and bool(find('Continue', 5)), t); shot('6-after-kill')

sh('cmd connectivity airplane-mode enable'); sh(f'am force-stop {PKG}'); time.sleep(2); start()
check('airplane mode: starts and keeps progress', bool(find('Continue', 40)))
check('airplane mode: a level opens', tap('Continue') and bool(find('Let the flood come')))
sh('cmd connectivity airplane-mode disable')

sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 1'); time.sleep(4)
check('turned sideways: still in the level', bool(find('Let the flood come', 10))); shot('7-landscape')
sh('settings put system user_rotation 0'); time.sleep(3)

sh('settings put system font_scale 2.0'); time.sleep(5)
if not find('Let the flood come', 5): start(); tap('Continue')
check('largest system text: level usable', bool(find('Let the flood come', 15))); shot('8-large-text')
sh(f'am force-stop {PKG}'); start(); find('Continue', 40); shot('9-large-text-menu')
sh('settings put system font_scale 1.0')

version = lambda: (re.findall(r'versionCode=(\d+)', sh(f'dumpsys package {PKG}')) or ['?'])[0]
adb('uninstall', PKG)
check('an earlier build installs', 'Success' in adb('install', OTHER)); before = version(); start()
tap('Start'); find('Let the flood come'); sh('input tap 967 1804'); time.sleep(1); sh('input swipe 549 1122 549 1408 900')
find('No hands left', 10); key('KEYCODE_HOME'); time.sleep(2)
done = adb('install', '-r', APK); start(); note = f'version {before} to {version()}'
check('updated to this build: progress is there', 'Success' in done and tap('Continue') and bool(find('No hands left', 15)), note if 'Success' in done else done[-160:])
sh(f'am force-stop {PKG}'); start(); find('Continue'); key('KEYCODE_BACK'); time.sleep(2)
check('Back on the menu leaves the app', PKG not in sh('dumpsys activity activities | grep -E "topResumed"'))
log = adb('logcat', '-d'); (OUT / 'logcat.txt').write_text(log, encoding='utf8')
crash = [l for l in log.splitlines() if 'FATAL EXCEPTION' in l or f'ANR in {PKG}' in l]
js = [l for l in log.splitlines() if 'Capacitor/Console' in l and re.search(r'\sE\s', l)]
check('no crash and no script error in the log', not crash and not js, '; '.join((crash + js)[:4]))
print('RESULT:', 'all passed' if not failed else f'{len(failed)} failed: {failed}')
sys.exit(1 if failed else 0)
