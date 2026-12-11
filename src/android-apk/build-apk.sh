#!/usr/bin/env bash
set -euo pipefail

# 1. Build latest production Nutral Ai web bundle into dist/
npm run build

# 2. Initialize Capacitor Android platform if missing
cp -f src/android-apk/capacitor.config.ts capacitor.config.ts
if [ ! -d "android" ]; then
  npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
  npx cap add android
fi

# 3. Sync built dist/ assets & config into Android project
npx cap sync android

# 4. Apply upgraded Nutral Ai native overrides (black bars, media/file upload permissions, icons)
cp -f src/android-apk/android-template/AndroidManifest.xml android/app/src/main/AndroidManifest.xml
mkdir -p android/app/src/main/java/com/nutral/ai
cp -f src/android-apk/android-template/MainActivity.kt android/app/src/main/java/com/nutral/ai/MainActivity.kt
mkdir -p android/app/src/main/res/values
cp -f src/android-apk/android-template/res/values/colors.xml android/app/src/main/res/values/colors.xml
cp -f src/android-apk/android-template/res/values/strings.xml android/app/src/main/res/values/strings.xml
cp -f src/android-apk/android-template/res/values/styles.xml android/app/src/main/res/values/styles.xml

for density in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  mkdir -p "android/app/src/main/res/mipmap-${density}"
  cp -f public/pwa-512x512.png "android/app/src/main/res/mipmap-${density}/ic_launcher.png"
  cp -f public/pwa-maskable-512x512.png "android/app/src/main/res/mipmap-${density}/ic_launcher_round.png"
done

# 5. Compile debug APK cleanly
cd android
./gradlew assembleDebug

mkdir -p ../src/android-apk/output
cp -f app/build/outputs/apk/debug/app-debug.apk ../src/android-apk/output/Nutral-Ai.apk
echo "Upgraded APK built at: src/android-apk/output/Nutral-Ai.apk"
