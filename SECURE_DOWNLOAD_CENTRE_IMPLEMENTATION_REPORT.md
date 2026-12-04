# Secure Download Centre Implementation Report

## Delivered

- Added a global blue Downloads button to the website header and responsive mobile menu. Existing navigation, account actions, sign-out, and theme controls remain in place.
- Added `/downloads`, which checks access through the server before showing the platform catalogue. Signed-out visitors are sent to sign-in with `/downloads` as the return path. Accounts without an active, unexpired subscription are sent to Pricing with an explanation and the destination preserved through account creation and payment review.
- Extended the existing `protected-installer-download` Edge Function. It validates the user session, checks the authoritative subscription table for an active subscription with a future expiry, and uses only server-configured private Storage object paths. It issues a 60-second signed URL for an available asset and sends private/no-store responses. Client-provided URLs and paths are never accepted.
- Disabled Supabase's gateway JWT pre-check only for this function so unauthenticated browser preflight `OPTIONS` requests can reach the handler. The handler still validates every non-preflight request with `requireAuthenticatedUser` before checking subscriptions or issuing links.
- Added a central server-side platform registry. The Windows object uses the existing `INSTALLER_OBJECT_PATH` setting. Optional Android/macOS objects require `ANDROID_INSTALLER_OBJECT_PATH` / `MACOS_INSTALLER_OBJECT_PATH`. Release version and notes can be supplied through the corresponding `DOWNLOAD_<PLATFORM>_VERSION` and `DOWNLOAD_<PLATFORM>_NOTES` Edge Function environment settings.
- Added request outcome logging without recording emails, tokens, or subscription/payment data.
- Added automated tests for active, expired, pending, and missing subscriptions, and for safe private object paths.

## Platform status

- **Windows:** Protected private Storage delivery is wired to the existing release workflow upload and endpoint. Availability and file size are checked live from the private bucket. Version and notes display when the Edge Function release settings are configured.
- **Android:** Coming Soon until a production-signed APK with a verified checksum is placed in private Storage and configured. The repository currently disables its public APK link pending production verification; the local release metadata also records a temporary signing fallback.
- **macOS:** Coming Soon until a verified installer is uploaded to private Storage and configured. The checked-in release manifest reports the previous macOS build as unavailable after a CI failure.
- **iOS:** Coming Soon. No signed TestFlight/App Store listing is configured.

The page does not invent version numbers, sizes, dates, public store links, or installers. It displays available metadata from the private Storage object and server release settings.

## Administration and release operations

There is no application release registry or release-management screen in the existing database/admin UI. To avoid adding an unnecessary database migration, platform object paths and version/release-note values are managed through the protected Edge Function environment and private Storage. A dedicated in-app release editor is not included.

## Verification

- `npm run test:download-policy`: 3 passed, 0 failed (subscription and path policy plus protected endpoint contract checks).
- `npm run build:web`: passed, including TypeScript checking.
- `npm run test:all`: passed, 105 tests total (desktop 54, shared packages 29, mobile 19, download policy 3).
- The Edge Function was not deployed to the live Supabase project or integration-tested against production Storage in this workspace. The `deno` CLI is unavailable here. A Supabase deployment is required before a hosting deployment serves the new catalogue contract.
- The live CORS error cannot be confirmed cleared until the updated function configuration is deployed to Supabase; this workspace has no Supabase deploy credential/tool and the project host was not reachable from the execution environment.
- No project lint script is configured.

## Deployment and remaining security work

- Pushing this change to `origin/main` publishes the source to GitHub and can trigger the repository's configured website workflow.
- Added a GitHub Actions workflow that deploys the protected Edge Function when its source/config changes or when manually dispatched. It requires the repository Actions secret `SUPABASE_ACCESS_TOKEN`; while that secret is absent, it skips deployment without failing unrelated CI.
- Deploy `supabase/functions/protected-installer-download` to the production Supabase project before relying on `/downloads`; confirm `INSTALLER_OBJECT_PATH` points to the private Windows installer. Set version/notes Edge Function settings if those values should appear. Do not configure Android/macOS object paths until their production installers and signatures are verified.
- Existing GitHub Releases may still expose historical public Windows/Android assets to anyone who knows their URLs. The new centre itself never links to those files and issues only private signed URLs, but removing/restructuring already-published public assets would require a separate release/update migration and was not performed here because the current updater also uses GitHub Releases.
- The registry has no in-app admin editor; administrators currently manage its release settings through Supabase's Edge Function environment and Storage.
