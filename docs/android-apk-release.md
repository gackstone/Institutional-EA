# Android APK release workflow

This workflow prepares Android version metadata before compilation, builds a signed installable APK, verifies the compiled artifact, and publishes the APK with its SHA-256 sidecar in the same GitHub release as the Windows assets.

## Release version convention

`release-version.json` is canonical. Keep the root/workspace package versions, `apps/mobile/app.json`, `apps/mobile/src/version.ts`, the generated Android Gradle metadata, and the root lockfile synchronized. Android `versionCode` keeps the established convention:

`major * 1,000,000 + minor * 1,000 + patch`

For example, `1.3.9` maps to `1003009`. The Android download on the landing page stays disabled until the release is public and its verified SHA-256 has been entered in `apps/web/src/pages/LandingPage.tsx`.

## Prepare before building

Install the repository's Node dependencies and ensure Python 3, Node 22, the Android SDK, and JDK 17 are available. From the repository root:

```powershell
npm install --legacy-peer-deps
python scripts/prepare_android_release.py --version 1.3.9
python scripts/sync_release_version.py --check
npm run test:android-release
npm run test:all
npm run typecheck --workspace=@institutional-ea/mobile
npm run lint:no-hardcoded --workspace=@institutional-ea/mobile
npm run typecheck --workspace=@institutional-ea/web
npm run build --workspace=companion
npm run build --workspace=@institutional-ea/web
```

Preparation updates the canonical release version and workspace lockfile, then regenerates/synchronizes the Android native project from Expo config. The Android config plugin persists the version and cleartext policy when EAS regenerates the ignored native project on its builders. Preparation confirms generated Gradle `versionName`/`versionCode` and that the production manifest does not allow cleartext HTTP. Review and commit all prepared source changes before starting EAS; the release script refuses to edit version metadata after it receives a compiled APK.

## Signing and building

The `production-apk` EAS profile creates a release-mode APK for internal distribution and uses EAS remote Android credentials. Configure/manage the Android keystore through EAS without putting credentials in the repository:

```powershell
cd apps/mobile
npx eas-cli credentials --platform android
npx eas-cli build --platform android --profile production-apk
```

If using `.github/workflows/release.yml` to build the APK, configure its `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` repository secrets with the same release keystore identity used by EAS. The workflow fails closed if those secrets are missing and never falls back to a debug signature.

Download the completed APK from the EAS build page or CLI to a local path. The build profile has `developmentClient: false`, `distribution: internal`, `android.buildType: apk`, `credentialsSource: remote`, and no automatic version increment. Expo documents this APK profile combination and remote credential source in its [APK build guide](https://docs.expo.dev/build-reference/apk/) and [EAS configuration reference](https://docs.expo.dev/eas/json/).

## Test and verify the APK

Before accepting an APK, install it on an Android 7.0/API 24 or newer device or emulator and verify Cloud QR and six-digit pairing. Production Cloud pairing continues to use HTTPS. Local Wi-Fi pairing uses HTTP, so its controls and LAN QR path are disabled in production; LAN pairing remains available in development builds. Android's production cleartext policy remains disabled.

Use the Android SDK build-tools `aapt` and `apksigner` to validate identity, embedded version metadata, and the production signature. On CI the same validation is automated:

```powershell
python scripts/verify_android_apk.py C:\path\to\InstitutionalEA.apk --version 1.3.9 --sdk $env:ANDROID_HOME
```

The validator rejects a wrong application ID, a versionName/versionCode mismatch, an invalid signature, or the Android debug certificate. It outputs the SHA-256 digest only after validation.

## Publish alongside Windows assets

The GitHub release workflow assembles all successful platform assets into one release. For the manual PowerShell release path, run from the prepared, committed `main` checkout after downloading the verified APK:

```powershell
./scripts/release.ps1 -Version 1.3.9 -Android -AndroidApkPath C:\path\to\InstitutionalEA.apk -DryRun
./scripts/release.ps1 -Version 1.3.9 -Android -AndroidApkPath C:\path\to\InstitutionalEA.apk
```

The script validates the APK before accepting it, calculates `InstitutionalEA-Monitor.apk.sha256`, and includes both files in the same GitHub release as the Windows installer, updater metadata, and checksum. It prompts before pushing/publishing. The Windows-only command remains compatible:

```powershell
./scripts/release.ps1 -Version 1.3.10
```

## Rollback and subsequent updates

Do not reuse a published Android `versionCode`. To roll back, prepare a new higher version that restores the previous known-good app source, then build and publish it through the same signed workflow. For each later release, choose the next semantic version, run the preparation and checks above, commit the prepared metadata before compilation, build and verify the signed APK, then publish the APK and matching checksum sidecar together. Only after the public release is available should the landing page's APK availability flag and SHA-256 be enabled/updated.

## Windows compatibility

The existing Windows companion build, lint/tests, installer verification, updater metadata, and release assets remain in the release path. Android preparation only updates shared release version metadata before compilation; Android APK inspection and validation run as an additional gate.
