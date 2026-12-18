# ChapterAtoZ — Android & iOS Mobile Build, Signing & Store Deployment Guide

This guide documents how **ChapterAtoZ** (`in.chapteratoz.app`) is built, signed, verified, and shipped to **Google Play Store** and **Apple App Store / TestFlight** directly from a Windows PC + remote macOS GitHub Actions.

---

## 1. Architecture Overview (Next.js + Capacitor)

- **Web/Backend Runtime:** Next.js (`15.5.29` App Router SSR + API Routes), PostgreSQL with Row Level Security (RLS), Drizzle ORM, Email OTP (Resend), and Razorpay Standard Web Checkout hosted on `https://libraryos-india.vercel.app`.
- **Native Shell (`capacitor.config.ts`):**
  - `appId`: `in.chapteratoz.app`
  - `appName`: `ChapterAtoZ`
  - `server.url`: `https://libraryos-india.vercel.app` (configurable via `CAPACITOR_SERVER_URL`)
  - `server.errorPath`: `index.html` inside `mobile-shell/` (branded Pearl White `#F7F7F5` offline/retry fallback screen)
  - `server.allowNavigation`: `libraryos-india.vercel.app`, `*.razorpay.com`, `checkout.razorpay.com`, `api.razorpay.com`, `*.cashfree.com`
  - Why SSR remote URL instead of `output: 'export'`: Preserves PostgreSQL RLS API routes, `HttpOnly` session cookies, dynamic student/library slugs, Email OTP, and Razorpay server-side signature verification.

---

## 2. Windows PC Prerequisites

1. **Node.js 24+** (`@capacitor/cli@9.2.0` requires Node.js `>=24.0.0`).
2. **Java 21 (Eclipse Temurin / OpenJDK 21)** with `keytool` in `PATH`.
3. **Android SDK** (`%LOCALAPPDATA%\Android\Sdk` with Android Platform 37 / Build-Tools 36.0.0 — already detected; npm scripts in `package.json` auto-detect `%LOCALAPPDATA%\Android\Sdk` even if `ANDROID_HOME` is not globally set).

---

## 3. Building Android Locally on Windows (PowerShell)

### Debug APK (For Phone Testing)
```powershell
npm run cap:sync
npm run android:apk:debug
# Output: android\app\build\outputs\apk\debug\app-debug.apk
```

### Generate Upload Keystore (First Time Only — Keep Private!)
Do **not** commit `.jks` or `keystore.properties` to Git (both are gitignored in `.gitignore` and `android/.gitignore`).
```powershell
keytool -genkey -v -keystore "$env:USERPROFILE\chapteratoz-upload.jks" -alias chapteratoz-upload -keyalg RSA -keysize 2048 -validity 10000
```

### Signed Release APK & Play Store AAB
Set signing environment variables in PowerShell before building (or create a local gitignored `android\keystore.properties`):
```powershell
$env:ANDROID_KEYSTORE_PATH = "$env:USERPROFILE\chapteratoz-upload.jks"
$env:ANDROID_KEYSTORE_PASSWORD = "<your-keystore-password>"
$env:ANDROID_KEY_ALIAS = "chapteratoz-upload"
$env:ANDROID_KEY_PASSWORD = "<your-key-password>"
$env:ANDROID_VERSION_NAME = "1.0.0"
$env:ANDROID_VERSION_CODE = "1"

npm run cap:sync
npm run android:apk:release
npm run android:aab:release
```
- **Release APK:** `android\app\build\outputs\apk\release\app-release.apk`
- **Play Store Bundle (`.aab`):** `android\app\build\outputs\bundle\release\app-release.aab`

*(If signing variables are omitted, Gradle produces `app-release-unsigned.apk` and `app-release.aab` for compilation verification only — unsigned builds cannot be installed directly or uploaded to Google Play.)*

---

## 4. Building iOS Remotely from Windows (macOS CI / TestFlight)

iOS apps require Xcode on macOS, so **local Windows builds cannot compile `.ipa` files**. Use `.github/workflows/ios-build.yml` running on `macos-latest`:

### Step 1: Apple Developer & App Store Connect Setup
1. Enroll in the **Apple Developer Program** (paid annual membership required before TestFlight/App Store distribution).
2. In **Certificates, Identifiers & Profiles**:
   - Register App ID: **`in.chapteratoz.app`** (explicit Bundle ID). Enable **Associated Domains** if using Universal Links.
   - Create an **Apple Distribution** certificate and export it from a Mac Keychain (or Apple certificate workflow) as a password-protected `.p12` file.
   - Create an **App Store Connect** Provisioning Profile for `in.chapteratoz.app` tied to your distribution certificate and download `.mobileprovision`.
3. In **App Store Connect**:
   - Create the iOS App with Bundle ID `in.chapteratoz.app`.
   - Go to **Users and Access → Integrations → App Store Connect API**, generate a key (Admin/App Manager role), note the **Issuer ID**, **Key ID**, and download the `AuthKey_<KEY_ID>.p8` private key.

### Step 2: Configure GitHub Repository Secrets
Open **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**:

#### Android Signing Secrets (`.github/workflows/android-build.yml`)
| Secret Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded contents of `chapteratoz-upload.jks` (`[Convert]::ToBase64String([IO.File]::ReadAllBytes("...jks"))`) |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias (e.g. `chapteratoz-upload`) |
| `ANDROID_KEY_PASSWORD` | Key password |

#### iOS Signing & TestFlight Secrets (`.github/workflows/ios-build.yml`)
| Secret Name | Value |
| --- | --- |
| `APPLE_TEAM_ID` | 10-character Apple Developer Team ID |
| `IOS_P12_CERTIFICATE_BASE64` | Base64-encoded Apple Distribution `.p12` file |
| `IOS_P12_PASSWORD` | Password protecting the `.p12` file |
| `IOS_PROVISIONING_PROFILE_BASE64` | Base64-encoded App Store `.mobileprovision` file |
| `APPSTORE_ISSUER_ID` | App Store Connect API Issuer UUID (for TestFlight upload) |
| `APPSTORE_API_KEY_ID` | App Store Connect API Key ID (for TestFlight upload) |
| `APPSTORE_API_PRIVATE_KEY` | Full contents of `AuthKey_<KEY_ID>.p8` (for TestFlight upload) |

#### Optional Staging/Deep-Link Variables
| Variable Name | Purpose |
| --- | --- |
| GitHub Repo Var `STAGING_APP_URL` | Target URL when triggering CI with `environment=development` |
| Vercel Env `IOS_APPLE_TEAM_ID` | Populates `/.well-known/apple-app-site-association` for Universal Links |
| Vercel Env `ANDROID_APP_SHA256_CERT_FINGERPRINTS` | Comma-separated SHA-256 cert fingerprints for `/.well-known/assetlinks.json` |

---

## 5. Running GitHub Actions Builds & TestFlight Upload

1. Open **GitHub → Actions**:
   - **Android Build (APK & Play Store AAB):** Run **workflow_dispatch** → choose `production`, set `version_name` & `version_code` → download `chapteratoz-android-debug-apk`, `chapteratoz-android-release-apk`, or `chapteratoz-android-release-aab`.
   - **iOS Build & TestFlight (macOS Runner):** Run **workflow_dispatch** → choose `production`, set `marketing_version` & `build_number`, check **Upload signed IPA to Apple App Store Connect / TestFlight** (`upload_testflight: true`) once Apple secrets are configured → download `chapteratoz-ios-release-ipa` or install via TestFlight.
   - *(If Apple secrets are not yet configured, `ios-build.yml` runs an unsigned Release Simulator `xcodebuild` verification build cleanly without failing.)*

---

## 6. App Store & Play Store Readiness Checklist

- **Android (`android/app/src/main/AndroidManifest.xml`):**
  - `usesCleartextTraffic="false"`, Camera (`required="false"`), Coarse/Fine Location, Network State, custom scheme `in.chapteratoz.app://`, Android 11+ `<queries>` for UPI (`upi`, `tez`, `phonepe`, `paytmmp`), WhatsApp, and `tel:`.
- **iOS (`ios/App/App/Info.plist` & `ios/App/App/PrivacyInfo.xcprivacy`):**
  - `ITSAppUsesNonExemptEncryption = false` (HTTPS TLS only).
  - `PrivacyInfo.xcprivacy` included in Xcode `Resources` (`NSPrivacyTracking = false`, `NSPrivacyAccessedAPICategoryUserDefaults` reason `CA92.1`).
  - Usage descriptions configured for Camera, Photo Library, and Location (`NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSLocationWhenInUseUsageDescription`), plus `LSApplicationQueriesSchemes` (`whatsapp`, `upi`, `tez`, `gpay`, `phonepe`, `paytmmp`, `bhim`, `tel`, `mailto`).
- **Store Metadata Reminders:**
  - Google Play Data Safety & Apple App Privacy labels must match account email, mobile number, student profile/KYC photos (private access only), and payment transaction records handled by ChapterAtoZ (`https://libraryos-india.vercel.app/privacy` & `/terms`).

---

## 7. Troubleshooting & Release Process

- **`npx cap sync ios` shows `EPERM: operation not permitted, symlink` on Windows:** Normal Windows non-Developer-Mode restriction on Capacitor SPM symlinks. The macOS CI runner (`macos-latest`) in `.github/workflows/ios-build.yml` runs `npx cap sync ios` cleanly with full symlink support.
- **`ANDROID_HOME` not set in PowerShell:** `npm run android:apk:debug`, `android:apk:release`, and `android:aab:release` automatically fall back to `%LOCALAPPDATA%\Android\Sdk`.
- **Future Release Steps:**
  1. Deploy web/backend changes to Vercel (`vercel deploy --prod --yes`) — most UI/API updates appear in the mobile app immediately.
  2. Increment `versionName`/`versionCode` (Android) and `marketing_version`/`build_number` (iOS) only when updating native binaries, permissions, icons, or Capacitor plugins, then trigger **Android Build** and **iOS Build & TestFlight** in GitHub Actions.
