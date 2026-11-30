import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { canonicalizeUpdateManifest } from "@institutional-ea/update-contract";
import { verifyMobileUpdateStatus } from "../utils/verifyReleaseManifest.ts";

const keys = generateKeyPairSync("ed25519");
const publicKeyBase64 = keys.publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("base64");
const manifest = {
  version: "1.4.0",
  min_supported_version: "1.3.0",
  released_at: "2026-11-30T00:00:00Z",
  channel: "stable",
  release_notes: "Signed Android update",
  critical: false,
  platforms: { android: { download_url: "https://github.com/gackstone/Institutional-EA/releases/download/v1.4.0/App.apk", sha256: "a".repeat(64), size_bytes: 123 } },
  signature_algorithm: "Ed25519",
};
const signedManifest = {
  ...manifest,
  signature: sign(null, Buffer.from(canonicalizeUpdateManifest(manifest)), keys.privateKey).toString("base64"),
};
const status = {
  current_version: "1.3.8", latest_version: "1.4.0", update_available: true,
  manifest_verified: true, platform: "android", ...manifest.platforms.android, manifest: signedManifest,
};

test("Android verifies signed update status before returning a download notice", () => {
  const notice = verifyMobileUpdateStatus(status, publicKeyBase64);
  assert.equal(notice?.version, "1.4.0");
  assert.equal(notice?.download_url, manifest.platforms.android.download_url);
});

test("Android rejects missing keys, tampered metadata, and mismatched download details", () => {
  assert.equal(verifyMobileUpdateStatus(status, ""), null);
  assert.equal(verifyMobileUpdateStatus({ ...status, manifest: { ...signedManifest, release_notes: "Tampered" } }, publicKeyBase64), null);
  assert.equal(verifyMobileUpdateStatus({ ...status, sha256: "b".repeat(64) }, publicKeyBase64), null);
});
