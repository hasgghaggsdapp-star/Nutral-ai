# Nutral.ai Android APK Package (`src/android-apk`)

This folder contains the complete, upgraded Android APK configuration and native overrides for **Nutral.ai** (`com.nutral.ai`).

## Instant Mobile Installation (No Build Required)
Open the live Nutral.ai web URL in Chrome on Android and tap **Install App** (or the in-app **Install App** button) to install Nutral.ai as a fullscreen standalone mobile app directly from the cloud.

## Building a Standalone `.apk` Binary Locally
Compiling a binary `.apk` requires **Java JDK 17+** and the **Android SDK / Android Studio** (which are not installed inside the cloud container):

1. Set your live online URL in `src/android-apk/capacitor.config.ts` (`server.url`) if you want the APK to load directly from your Cloud Run deployment.
2. Run from the project root:
   ```bash
   bash src/android-apk/build-apk.sh
   ```
3. The compiled APK will be exported to:
   - `src/android-apk/output/Nutral-Ai.apk`
