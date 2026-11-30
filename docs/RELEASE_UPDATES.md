# Signed companion updates and event log exports

## Versioning

`release-version.json` is the canonical stable release version. For a new release, run:

```sh
python scripts/sync_release_version.py 1.3.9
```

Then add a `## [1.3.9] - YYYY-MM-DD` section to `CHANGELOG.md` before building. CI runs `python scripts/sync_release_version.py --check` and fails a release when its tag, canonical version, and changelog heading do not agree. The synchronization script propagates the version to Windows, service, Android, web, and Tauri package metadata.

## Signing keys

Generate an Ed25519 keypair outside the repository. Keep the private key in a protected GitHub Actions secret named `UPDATE_SIGNING_PRIVATE_KEY` as PEM text. Store the public key as a base64 encoded raw 32-byte Ed25519 public key in `UPDATE_SIGNING_PUBLIC_KEY`. Never add either key to the repository. The public value is embedded in the Windows service build. The Windows service verifies the signature before it puts `manifest_verified: true` in the optional status payload; Android consumes that verified status through its existing authenticated, read-only sync channel.

Example generation (write files only to a secure location outside the checkout):

```sh
openssl genpkey -algorithm ED25519 -out update-private.pem
openssl pkey -in update-private.pem -pubout -out update-public.pem
openssl pkey -pubin -in update-public.pem -outform DER | tail -c 32 | base64 -w 0
```

Configure both secrets before invoking the release workflow. CI fails closed when either is missing. `scripts/create_update_manifest.mjs` signs `latest.json` from the actual release artifacts and the matching changelog entry. The release asset URLs use the project's GitHub Releases host. The release page remains the source of the download, and the manifest contains the exact SHA-256 and byte size for each generated file.

## Publishing and verification

Push a tag matching the canonical version, such as `v1.3.8`, or dispatch the release workflow with that tag. The workflow builds platform artifacts, creates `latest.json`, includes it in the GitHub Release, and writes `SHA256SUMS.txt`. To update the arcadefx.live download page, publish the release's Windows installer and Android APK links with the SHA-256 values from that release's manifest or checksum file. This project does not currently contain a deployment integration for editing arcadefx.live, so that page update remains a separate website publishing action.

The app only opens an allowlisted HTTPS URL after the user presses **Download**; it never downloads or installs in the background. The Windows app offers a native save dialog for event log exports. Both copy and download use the current filtered, visible entries, include app/service version and export time, and redact account identifiers, tokens, authorization values, passwords, and key-like fields first.

## Compatibility and limitations

Update status, service version, and minimum supported client version are optional payload fields. Old clients ignore them, and new clients retain normal operation when the status is absent or the service is offline. The service keeps the last verified manifest in its state directory and re-verifies it on startup; only stable manifests are shown by default. The mobile layer trusts the authenticated companion's `manifest_verified` result instead of performing Ed25519 verification in the React Native runtime, whose supported crypto implementation varies by Android runtime. This remains a platform-specific trust boundary and a follow-up if independent Android verification is required. Windows installer code signing is not configured; Windows SmartScreen may therefore continue to warn users.
