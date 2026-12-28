#!/usr/bin/env bash
# Installs the APK on the CI emulator, walks through first launch (example project, skip tour)
# and saves screenshots plus the app's console log, so a broken build shows up before release.
set -u
APK=$1; OUT=$2; PKG=io.github.malek2022hamed.lifeos
mkdir -p "$OUT"
shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
# Taps the on-screen element whose text contains $1, scrolling down until it is visible.
tap_text() {
  for i in 1 2 3 4 5 6; do
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
    adb pull /sdcard/ui.xml "$OUT/ui.xml" > /dev/null 2>&1
    xy=$(python3 - "$1" "$OUT/ui.xml" <<'PY'
import re, sys, xml.etree.ElementTree as ET
want, path = sys.argv[1], sys.argv[2]
H = 2400
found = []
for n in ET.parse(path).iter('node'):
    label = ((n.get('text') or '') + ' ' + (n.get('content-desc') or '')).strip()
    if want in label:
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
        if y2 > y1 and 80 < (y1 + y2) // 2 < H - 60:
            found.append((label != want, len(found), (x1 + x2) // 2, (y1 + y2) // 2))
# the one that says exactly this comes first ("Allow", not "Allow NOUS to send you notifications?")
if found:
    print(*min(found)[2:])
PY
)
    if [ -n "$xy" ]; then adb shell input tap $xy; echo "tapped '$1' at $xy"; return 0; fi
    adb shell input swipe 540 1700 540 700 300; sleep 1
  done
  echo "could not find '$1'"; return 1
}
adb install -r "$APK"
adb logcat -c
adb shell am start -n $PKG/.MainActivity
# wait (up to 2 minutes) until the welcome screen is on screen: a cold WebView can be slow on CI
for i in $(seq 1 24); do
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/ui.xml" > /dev/null 2>&1
  grep -q 'English' "$OUT/ui.xml" && break
  # a slow CI emulator sometimes shows "... isn't responding": choose Wait, then bring the app back
  if grep -q "isn't responding" "$OUT/ui.xml"; then tap_text 'Wait' || true; fi
  grep -q "package=\"$PKG\"" "$OUT/ui.xml" || adb shell am start -n $PKG/.MainActivity > /dev/null
  sleep 5
done
sleep 2; shot 1-welcome
tap_text 'أبدأ بمشروع تجريبي' || tap_text 'Start with an example project'
tap_text 'يلا نبدأ' || tap_text "Let's go"
sleep 6; shot 2-after-start
tap_text 'تخطّي' || tap_text 'Skip' || true
sleep 4; shot 3-app
# Google sign-in: the button must open Google's own account sheet (no Google account on the emulator)
tap_text 'الإعدادات' || tap_text 'Settings' || true
sleep 3; shot 4a-settings
# Reminders: turn them on (Android's own question), try one, then leave the app and stop its process:
# the reminder must still arrive on time, from the system.
tap_text 'شغّل التنبيهات' || tap_text 'Turn on notifications' || true
sleep 2; shot 4g-notify-question
tap_text 'Allow' || true
sleep 3; shot 4h-notify-exact
tap_text 'افتح الإعدادات واسمح' || tap_text 'Open settings and allow' || true
sleep 3; shot 4i-notify-exact-settings
adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow
adb shell input keyevent KEYCODE_BACK; sleep 3; shot 4j-notify-on
tap_text 'جرّب التنبيه' || tap_text 'Try a notification' || true
adb shell input keyevent KEYCODE_HOME; sleep 1
adb shell dumpsys alarm | grep -A3 "$PKG" | head -20 > "$OUT/notify.txt"
adb shell am kill $PKG
echo "process after kill: '$(adb shell pidof $PKG)'" | tee -a "$OUT/notify.txt"
sleep 9
adb shell cmd statusbar expand-notifications; sleep 2; shot 4k-notify-arrived
adb shell dumpsys notification --noredact | grep -E "$PKG|android.title|android.text" | head -20 >> "$OUT/notify.txt"
if grep -q 'التنبيهات شغالة\|Notifications work' "$OUT/notify.txt"; then echo "REMINDER arrived"; else echo "REMINDER did NOT arrive"; fi | tee -a "$OUT/notify.txt"
tap_text 'التنبيهات شغالة' || tap_text 'Notifications work' || true # opens the app on Settings
sleep 6; shot 4l-notify-opened
adb shell cmd statusbar collapse
adb shell am start -n $PKG/.MainActivity; sleep 4
# App icon: pick logo 8 (Ringed) in Settings; leaving the app switches the launcher entry to it
launcher() { adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER $PKG | tail -1; }
echo "ICON before: $(launcher)" | tee "$OUT/icon.txt"
tap_text 'اللوجو 8' || tap_text 'Logo 8' || true
sleep 2; shot 4d-logo-picked
adb shell input keyevent KEYCODE_HOME; sleep 4
echo "ICON after: $(launcher)" | tee -a "$OUT/icon.txt"
adb shell input swipe 540 2000 540 600 300; sleep 3; shot 4e-app-drawer
adb shell input keyevent KEYCODE_HOME; sleep 1
adb shell am start -n $PKG/.MainActivity; sleep 6; shot 4f-back-in-app
# the Google account card sits further down Settings: scroll until its button is on screen
for i in 1 2 3 4 5 6; do adb shell input swipe 540 1700 540 900 300; sleep 1; done
tap_text 'ادخل بحساب Google' || tap_text 'Sign in with Google' || true
sleep 8; shot 4b-google-signin
adb logcat -d | grep -iE "GoogleProvider|CapgoSocialLogin|SocialLogin|credential" | tail -30 > "$OUT/google.txt" || true
adb shell input keyevent KEYCODE_BACK; sleep 2
adb shell input keyevent KEYCODE_BACK; sleep 3; shot 4c-after-back
adb shell am force-stop $PKG; sleep 2
adb shell am start -n $PKG/.MainActivity; sleep 15; shot 5-relaunch
adb logcat -d | grep -iE "Capacitor|chromium|Console|lifeos" > "$OUT/logcat.txt" || true
adb logcat -d -b crash > "$OUT/crash.txt" 2>&1 || true
adb logcat -d "*:E" > "$OUT/errors.txt" 2>&1 || true
head -60 "$OUT/crash.txt"
grep -iE "error|uncaught|exception" "$OUT/logcat.txt" | head -40 || true
