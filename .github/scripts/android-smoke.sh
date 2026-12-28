#!/usr/bin/env bash
# Installs the APK on the CI emulator, walks through first launch (example project, skip tour),
# the Home Screen icon, a backup, a reminder with the app closed and Google sign-in, and saves
# screenshots plus the console log.
# Fails when a step can't be done or the app crashes, so a broken build never reaches a release.
set -u
APK=$1; OUT=$2; PKG=io.github.malek2022hamed.lifeos
mkdir -p "$OUT"; : > "$OUT/failed.txt"
adb() { timeout 60 "$(type -P adb)" "$@"; }   # a dead emulator must not hang the job
fail() { echo "FAILED: $1" | tee -a "$OUT/failed.txt"; }
alive() { [ "$(adb get-state 2>/dev/null)" = device ] || { fail "the emulator itself died (before: $1)"; exit 1; }; }
shot() { alive "shot $1"; adb exec-out screencap -p > "$OUT/$1.png"; }
dump() { adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/ui.xml" > /dev/null 2>&1; }
# Taps the app's element whose text contains $1 (or $2, the English wording). A slow page gets
# time first; then the page is scrolled down until the element is visible.
# LOW is the lowest place to tap: inside pages it stays above the bottom bar, which covers buttons.
# With ANY=1 it looks at the whole screen, Android's own windows too.
# TRIES is how often it looks: more for something far down a long page.
LOW=2340; ANY=; TRIES=16
tap_text() {
  for i in $(seq 1 $TRIES); do
    alive "$1"; dump
    # the emulator's own "Pixel Launcher isn't responding" box covers the app: press its Wait button
    box=$(python3 - "$OUT/ui.xml" <<'PY'
import re, sys
t = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
m = "responding" in t and re.search(r'<node[^>]*text="Wait"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', t)
if m: a, b, c, d = map(int, m.groups()); print((a + c) // 2, (b + d) // 2)
PY
)
    if [ -n "$box" ]; then echo "slow emulator: pressed Wait"; adb shell input tap $box; sleep 4; continue; fi
    # something else is in front (the emulator's launcher is slow): bring the app back, don't tap there
    if [ -z "$ANY" ] && ! grep -q "package=\"$PKG\"" "$OUT/ui.xml"; then echo "not in the app: reopening it"; adb shell am start -n $PKG/.MainActivity > /dev/null; sleep 4; continue; fi
    xy=$(python3 - "$OUT/ui.xml" "${ANY:+*}${ANY:-$PKG}" "$LOW" "$@" <<'PY'
import re, sys, xml.etree.ElementTree as ET
path, pkg, low, wants = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4:]
try: nodes = list(ET.parse(path).iter('node'))
except Exception: nodes = []
found = []
for n in nodes:
    label = ((n.get('text') or '') + ' ' + (n.get('content-desc') or '')).strip()
    if (pkg[0] == '*' or n.get('package') == pkg) and any(w in label for w in wants):
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
        if y2 > y1 and 80 < (y1 + y2) // 2 < low:
            found.append((label not in wants, len(found), (x1 + x2) // 2, (y1 + y2) // 2))
# the one that says exactly this comes first ("Allow", not "Allow NOUS to send you notifications?")
if found: print(*min(found)[2:])
PY
)
    if [ -n "$xy" ]; then adb shell input tap $xy; echo "tapped '$1' at $xy"; return 0; fi
    if [ -z "$ANY" ] && [ "$i" -gt 3 ]; then adb shell input swipe 540 1600 540 1000 400; fi
    sleep 2
  done
  fail "could not find '$1'"; return 1
}
adb install -r "$APK"
adb logcat -c
adb logcat -G 8M
# the emulator's own "Pixel Launcher isn't responding" boxes would cover the app
adb shell settings put global hide_error_dialogs 1
adb shell am start -n $PKG/.MainActivity
# wait (up to 2 minutes) for the welcome screen: a cold WebView can be slow on CI
for i in $(seq 1 24); do alive launch; dump; grep -q 'English' "$OUT/ui.xml" && break; sleep 5; done
sleep 4; shot 1-welcome
tap_text 'أبدأ بمشروع تجريبي' 'Start with an example project'
tap_text 'يلا نبدأ' "Let's go"
sleep 6; shot 2-after-start
tap_text 'تخطّي' 'Skip'
sleep 6; shot 3-app
# also before the later steps: if Android closed the app meanwhile, it opened again on Today
settings() { local low=$LOW; LOW=2340; tap_text 'الإعدادات' 'Settings'; LOW=$low; sleep 3; }
settings; sleep 2; shot 4a-settings
# App icon: pick logo 8 (Ringed) in Settings; leaving the app switches the launcher entry to it
launcher() { adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER $PKG | tail -1; }
echo "ICON before: $(launcher)" | tee "$OUT/icon.txt"
LOW=1950
tap_text 'اللوجو 8' 'Logo 8'
sleep 3; shot 4d-logo-picked
adb shell input keyevent KEYCODE_HOME; sleep 5
echo "ICON after: $(launcher)" | tee -a "$OUT/icon.txt"
grep -q 'after: .*LogoRinged' "$OUT/icon.txt" || fail "the Home Screen icon did not change"
adb shell am start -n $PKG/.MainActivity; sleep 6; shot 4f-back-in-app
# a backup file must be written and Android's share sheet must open with it
settings; tap_text 'تصدير نسخة' 'Export a copy'
sleep 8; shot 6-export
adb shell dumpsys activity activities | grep -iE 'ResumedActivity' | head -3 | tee "$OUT/export.txt"
grep -qi 'chooser' "$OUT/export.txt" && adb shell input keyevent KEYCODE_BACK || fail "the share sheet did not open for the backup"
sleep 3
# Reminders: turn them on (Android's own question), try one, then leave the app and stop its process:
# the reminder must still arrive on time, from the system.
arrived() { adb shell dumpsys notification --noredact | grep -cE 'android.title=.*(التنبيهات شغالة|Notifications work)'; }
settings; tap_text 'شغّل التنبيهات' 'Turn on notifications'
sleep 3; shot 4g-notify-question
ANY=1; tap_text 'Allow'; ANY=
sleep 4; shot 4h-notify-exact
LOW=2340; tap_text 'افتح الإعدادات واسمح' 'Open settings and allow'; LOW=1950 # a sheet at the bottom, over the bar
sleep 4; shot 4i-notify-exact-settings
adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow
adb shell input keyevent KEYCODE_BACK; sleep 4; shot 4j-notify-on
settings; tap_text 'جرّب التنبيه' 'Try a notification'
adb shell input keyevent KEYCODE_HOME; sleep 1
adb shell su 0 kill -9 $(adb shell pidof $PKG) # like Android closing it to free memory (force-stop would drop its alarms)
{ echo "right after leaving: process '$(adb shell pidof $PKG)', reminders on screen $(arrived)"
  adb shell dumpsys alarm | grep -A3 "$PKG" | head -12; } | tee "$OUT/notify.txt"
sleep 9
adb shell cmd statusbar expand-notifications; sleep 3; shot 4k-notify-arrived
if [ "$(arrived)" -gt 0 ]; then echo "REMINDER arrived, process '$(adb shell pidof $PKG)'" | tee -a "$OUT/notify.txt"; else fail "the reminder did not arrive"; fi
ANY=1; tap_text 'التنبيهات شغالة' 'Notifications work'; ANY=
# the tap opens the closed app on the reminder's own page (Settings, for this one)
for i in $(seq 1 12); do sleep 2; dump; grep -qE 'الشكل|اللغة|جرّب التنبيه|Language|Try a notification' "$OUT/ui.xml" && break; done
shot 4l-notify-opened
if [ "$i" -lt 12 ]; then echo "the reminder opened its page (look $i)" | tee -a "$OUT/notify.txt"; else fail "the reminder did not open its page"; fi
adb shell cmd statusbar collapse
# Google sign-in: the button must reach Google's own sheet (there is no Google account on the emulator)
settings; TRIES=32; tap_text 'ادخل بحساب Google' 'Sign in with Google'; TRIES=16
sleep 8; shot 4b-google-signin
adb logcat -d | grep -iE "GoogleProvider|CapgoSocialLogin|SocialLogin|credential" | tail -60 > "$OUT/google.txt" || true
grep -qiE "CredManProvService|GetRequestSession|Auth.Api.Credentials" "$OUT/google.txt" || fail "Google sign-in was not asked for"
adb shell am force-stop $PKG; sleep 2
adb shell am start -n $PKG/.MainActivity; sleep 15; shot 5-relaunch
adb logcat -d | grep -iE "Capacitor|chromium|Console|lifeos|022hamed" > "$OUT/logcat.txt" || true
adb logcat -d -b crash > "$OUT/crash.txt" 2>&1 || true
adb logcat -d "*:E" > "$OUT/errors.txt" 2>&1 || true
grep -q "Process: $PKG" "$OUT/crash.txt" && fail "the app crashed"
grep -E "ClassNotFoundException|NoSuchMethodError|NoClassDefFoundError|NoSuchFieldError" "$OUT/logcat.txt" | grep -v 'Suppressed' | head -5
if [ -s "$OUT/failed.txt" ]; then echo "SMOKE: FAILED"; cat "$OUT/failed.txt"; exit 1; fi
echo "SMOKE: PASSED"
