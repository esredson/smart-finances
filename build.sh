#!/bin/sh
# Builds a signed SmartFinances.apk without Android Studio.
# Ubuntu/Debian: apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java
set -e
cd "$(dirname "$0")"
if [ ! -f signing.keystore ] || [ ! -f signing.password ]; then
  echo "Missing signing.keystore or signing.password. See README.md." >&2
  exit 1
fi
JAR=${ANDROID_JAR:-/usr/share/java/com.android.android-23.jar}
M=app/src/main; rm -rf build; mkdir -p build/gen build/classes
aapt package -f -m -J build/gen -M $M/AndroidManifest.xml -S $M/res -I "$JAR"
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d build/classes $(find $M/java build/gen -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/classes
aapt package -f -M $M/AndroidManifest.xml -S $M/res -A $M/assets -I "$JAR" -0 arsc -0 woff2 -F build/raw.apk
(cd build && aapt add raw.apk classes.dex >/dev/null)
zipalign -f -p 4 build/raw.apk build/aligned.apk
apksigner sign --ks signing.keystore --ks-pass file:signing.password --out SmartFinances.apk build/aligned.apk
rm -rf build SmartFinances.apk.idsig
echo "Built SmartFinances.apk"
