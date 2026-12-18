# ChapterAtoZ — Android & iOS Mobile App Build Guide

ChapterAtoZ wraps the live unified platform (`https://libraryos-india.vercel.app`) into native **Android (`in.chapteratoz.app`)** and **iOS (`in.chapteratoz.app`)** apps using **Capacitor**, giving students, staff, and library owners one combined app with native navigation, Splash Screen, Status Bar, UPI/WhatsApp/Phone intents, and Store-ready metadata.

## Project Structure

- `capacitor.config.ts` — App ID (`in.chapteratoz.app`), App Name (`ChapterAtoZ`), `server.url` (`https://libraryos-india.vercel.app`), Razorpay/Cashfree allowlist, StatusBar & SplashScreen config.
- `mobile-shell/index.html` — Offline / retry fallback screen if opened without internet.
- `android/` — Native Android Studio / Gradle project (Java 21 compatible, mipmap icons, splash screens, UPI/WhatsApp `<queries>`).
- `ios/` — Native Xcode project (AppIcon, Splash, Camera/Photo/Location usage descriptions, UPI/WhatsApp URL schemes).
- `.github/workflows/mobile-builds.yml` — Automated CI builds for Android APK (`ubuntu-latest`) and iOS Simulator verification (`macos-latest`).

## Building Android APK / Play Store AAB

### Option 1: GitHub Actions (No Local Android Studio Required)
1. Open your GitHub repository → **Actions** tab → **Mobile Builds (Android & iOS)**.
2. Run **workflow_dispatch** (or push changes under `android/`, `capacitor.config.ts`, or `mobile-shell/`).
3. Download the generated `chapteratoz-android-debug-apk` artifact to install directly on Android phones.

### Option 2: Locally via Android Studio (Windows)
1. Install **Android Studio** and Android SDK (Platform 35+ / Build-Tools) and set `ANDROID_HOME`.
2. Sync & open:
   ```bash
   npm run cap:sync
   npm run cap:open:android
   ```
3. In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)** (for testing) or **Generate Signed App Bundle (`.aab`)** for Google Play Console.

## Building iOS App / App Store TestFlight

Because iOS apps require macOS & Xcode:
1. Run `npm run cap:sync` on any Mac (or use `.github/workflows/mobile-builds.yml` on `macos-latest`).
2. Open Xcode:
   ```bash
   npm run cap:open:ios
   ```
3. Select your Apple Developer Signing Team under **Signing & Capabilities**, choose **Any iOS Device (arm64)**, and click **Product → Archive** to upload to App Store Connect / TestFlight.
