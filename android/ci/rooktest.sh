#!/usr/bin/env bash
# Rooktest op de emulator in GitHub Actions: installeren, starten, lang indrukken op een tegel en op de
# kaart, terug, en nog eens terug op het beginscherm (de app moet dan open blijven). Schermafdrukken komen
# in shots/; de workflow zet die op de branch ci-schermafdrukken.
set -euo pipefail
APK="$1"
PKG=com.hrbons.kinderwoordjes

mkdir -p shots
shot() { adb exec-out screencap -p > "shots/$1.png"; }
# uiautomator dump faalt op Android 6 af en toe (geen "idle state", of alleen het systeemvenster): drie keer
# proberen en nooit de hele test laten ploffen op een mislukte dump.
ui() {
  local i
  for i in 1 2 3; do
    if adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; then
      adb shell cat /sdcard/ui.xml | grep -q "$PKG" && { adb shell cat /sdcard/ui.xml; return 0; }
    fi
    sleep 1.5
  done
  adb shell cat /sdcard/ui.xml 2>/dev/null || true
}
# midden van het element met deze content-desc of tekst
midden() {
  ui | perl -ne 'while (/<node [^>]*?(?:content-desc|text)="(?i:\Q'"$1"'\E)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g) { print int(($1+$3)/2), " ", int(($2+$4)/2), "\n"; exit }'
}
woord() { ui | perl -ne 'while (/<node [^>]*?text="([^"]+)"[^>]*?class="android.widget.TextView"/g) { print "$1\n"; exit }'; }
vooraan() { adb shell dumpsys activity activities | grep -E "topResumedActivity|mResumedActivity" | head -1; }
moetVooraan() { vooraan | grep -q "$PKG" || { echo "FOUT: app staat niet meer vooraan na $1"; vooraan; exit 1; }; }
houd() { adb shell input swipe "$1" "$2" "$1" "$2" 1500; sleep 1.5; }

adb install -r "$APK"
# De melding "Viewing full screen" die je op een toestel één keer wegtikt; op Android 6 ziet uiautomator hem
# niet eens (apart systeemvenster), dus vooraf als gezien markeren.
adb shell settings put secure immersive_mode_confirmations confirmed
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
sleep 4
shot 1-home
# Android meldt de eerste keer schermvullend "Viewing full screen"; op een echt toestel tik je dat één keer weg.
# Op Android 6 komt hij pas na een paar seconden, dus even blijven kijken.
for _ in 1 2 3 4 5 6; do
  if read -r X Y < <(midden "Got it"); then echo "melding schermvullend weggetikt"; adb shell input tap "$X" "$Y"; sleep 1.5; shot 1b-home; break; fi
  sleep 1
done
echo "--- schermindeling ---"; ui | sed 's/<node /\n<node /g' | grep -o '<node [^>]*' | sed -E 's/ (checkable|checked|clickable|enabled|focusable|focused|scrollable|long-clickable|password|selected|resource-id|index)="[^"]*"//g' | head -60 || true; echo "---"

# Op Android 6 ziet uiautomator soms alleen het systeemvenster van de melding (package="android"), ook als hij
# al weg lijkt: dus tot 30 s blijven proberen, en "Got it" onderweg wegtikken.
for _ in $(seq 1 15); do
  if read -r X Y < <(midden Dieren); then break; fi
  if read -r GX GY < <(midden "Got it"); then echo "melding schermvullend weggetikt"; adb shell input tap "$GX" "$GY"; fi
  sleep 2
done
[ -n "${X:-}" ] || { echo "FOUT: tegel Dieren niet gevonden"; vooraan; adb logcat -d | grep -iE "kinderwoordjes|FATAL|ANR|am_crash|am_proc_died|am_kill|am_finish|am_pause|am_resume" | tail -60; adb logcat -d | grep -E "FATAL EXCEPTION IN SYSTEM PROCESS|SIGABRT|Abort message" -A22 | cut -c1-220 | head -90; exit 1; }
echo "tegel Dieren op $X,$Y: 1,5 s ingedrukt"
houd "$X" "$Y"
shot 2-kaart
EERSTE=$(woord); echo "woord: $EERSTE"
[ -n "$EERSTE" ] || { echo "FOUT: geen kaart na lang indrukken"; exit 1; }

# Twee keer lang op de kaart: één keer voorlezen (als er een Nederlandse stem is) en één keer verder
houd 540 1500
houd 540 1500
TWEEDE=$(woord); echo "woord: $TWEEDE"
[ "$EERSTE" != "$TWEEDE" ] || { echo "FOUT: kaart ging niet verder na lang indrukken"; exit 1; }
shot 3-verder

adb shell input keyevent KEYCODE_BACK; sleep 1.5
moetVooraan "terug op de kaart"
midden Dieren >/dev/null && [ -n "$(midden Dieren)" ] || { echo "FOUT: terug op de kaart gaf geen beginscherm"; exit 1; }
adb shell input keyevent KEYCODE_BACK; sleep 1.5
moetVooraan "terug op het beginscherm"
adb shell input keyevent KEYCODE_BACK; sleep 1.5
moetVooraan "nog eens terug op het beginscherm"
shot 4-home-na-terug

# draaien: geen crash en nog steeds het beginscherm
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 2
shot 5-liggend
adb shell settings put system user_rotation 0; sleep 1
moetVooraan "draaien"

if adb logcat -d | grep -E "FATAL EXCEPTION|ANR in $PKG"; then echo "FOUT: crash"; adb logcat -d | grep -A30 "FATAL EXCEPTION" | head -60; exit 1; fi
echo "ROOKTEST GOED"
