# Windows Companion Releases

Use `scripts/release.ps1` from a clean, up-to-date `main` checkout on Windows. The script checks GitHub CLI authentication without displaying its output, verifies the requested semantic version and tag, runs the companion tests and Windows package build, verifies the installer metadata and checksums, and stages only version files. It never stages files from `companion/release`.

`scripts/release-helpers.js` reads and updates the root workspace lockfile. It receives ordinary command-line arguments from PowerShell and replaces only the targeted version value, preserving the lockfile's formatting and line endings.

## Dry run

Run the full preflight, tests, Windows packaging, and release artifact verification without committing, tagging, pushing, or uploading:

```powershell
.\scripts\release.ps1 1.3.9 -DryRun
```

If the local PowerShell execution policy blocks repository scripts, invoke the reviewed script with a process-scoped policy override (it does not change the machine or user policy):

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\release.ps1 1.3.9 -DryRun
```

The dry run restores version files after a successful or failed build. It writes the generated installer and its metadata to the ignored `companion/release` output folder for inspection.

## Release the Windows companion

```powershell
.\scripts\release.ps1 1.3.9 -Notes "Windows companion release notes"
```

The script requires `gh` to be installed and authenticated, a clean `main` branch that exactly matches `origin/main`, a version higher than `companion/package.json`, and an unused `v<version>` tag. It runs any configured companion lint script, the companion tests, and `npm run package:win`.

After a successful build, it verifies these three stable asset names and refuses to continue if their metadata does not match the installer:

- `InstitutionalEA-Setup.exe`
- `InstitutionalEA-Setup.exe.sha256`
- `latest.yml`

The script commits only the companion version manifest and its workspace entry in the root lockfile, then creates an annotated `v<version>` tag. It prints the SHA-256 and the exact assets, then waits for `PUSH`. Only that confirmation pushes `main` and the tag and creates the GitHub release. Declining confirmation leaves the local version commit and tag in place for review; it performs no push or upload.

The landing page release metadata is in `apps/web/src/pages/LandingPage.tsx`. The script prints the current line for the `ReleaseInfo.sha256` field and the release metadata mapping where the checksum can be populated. The page currently displays a SHA-256 when that field is provided; update the value wiring there when publishing a checksum to the page.

## Include Android

Pass `-Android` only when the same release also includes a mobile version bump:

```powershell
.\scripts\release.ps1 1.3.9 -Android -Notes "Companion and Android release"
```

This also updates `apps/mobile/package.json`, `apps/mobile/app.json`, its Android `versionCode`, and the mobile workspace version in the root lockfile. The version code is calculated as `major * 1,000,000 + minor * 1,000 + patch` and must increase monotonically.

`-Notes` is optional. Without it, the GitHub release uses a short default note. `-DryRun` always skips commit, tag, push, and upload, even when `-Android` is supplied.
