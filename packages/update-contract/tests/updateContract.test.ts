import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import {
  canonicalizeUpdateManifest,
  compareSemver,
  getUpdateNotice,
  isAllowedUpdateUrl,
  isUpdateSnoozed,
  snoozeUpdate,
  UpdateChecker,
  verifyUpdateManifest,
} from "../src/index.ts";

const keys = generateKeyPairSync("ed25519");
const publicKeyBase64 = keys.publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("base64");
const unsigned = {
  version: "1.4.0",
  min_supported_version: "1.2.0",
  released_at: "2026-11-30T00:00:00Z",
  channel: "stable",
  release_notes: "Improved notifications.",
  critical: false,
  platforms: {
    windows: { download_url: "https://github.com/gackstone/Institutional-EA/releases/download/v1.4.0/Setup.exe", sha256: "a".repeat(64), size_bytes: 1234 },
    android: { download_url: "https://github.com/gackstone/Institutional-EA/releases/download/v1.4.0/App.apk", sha256: "b".repeat(64), size_bytes: 2345 },
  },
  signature_algorithm: "Ed25519",
};
function signManifest(data: Record<string, unknown>) {
  return { ...data, signature: sign(null, Buffer.from(canonicalizeUpdateManifest(data)), keys.privateKey).toString("base64") };
}

test("semver compares stable, prerelease, and numeric identifiers correctly", () => {
  assert.equal(compareSemver("1.3.7", "1.3.6"), 1);
  assert.equal(compareSemver("1.3.7", "1.3.7-rc.2"), 1);
  assert.equal(compareSemver("1.3.7-rc.10", "1.3.7-rc.2"), 1);
  assert.equal(compareSemver("1.3.7", "1.3.7+build.3"), 0);
  assert.throws(() => compareSemver("v1.0", "1.0.0"));
});

test("manifest signature accepts a valid signature and rejects unsigned or tampered data", async () => {
  const signed = signManifest(unsigned);
  assert.equal((await verifyUpdateManifest(signed, publicKeyBase64)).version, "1.4.0");
  await assert.rejects(() => verifyUpdateManifest(unsigned, publicKeyBase64), /unsigned/i);
  await assert.rejects(() => verifyUpdateManifest({ ...signed, release_notes: "tampered" }, publicKeyBase64), /signature/i);
});

test("manifest and download URL allowlist rejects insecure and foreign hosts", async () => {
  assert.equal(isAllowedUpdateUrl("https://github.com/gackstone/Institutional-EA/releases/latest"), true);
  assert.equal(isAllowedUpdateUrl("http://github.com/file.exe"), false);
  assert.equal(isAllowedUpdateUrl("https://evil.example/file.exe"), false);
  const signed = signManifest({ ...unsigned, platforms: { windows: { ...unsigned.platforms.windows, download_url: "https://evil.example/a.exe" } } });
  await assert.rejects(() => verifyUpdateManifest(signed, publicKeyBase64), /platform release/i);
});

test("update notice ignores downgrade and prerelease, and critical notice is mandatory", () => {
  const signed = signManifest(unsigned) as any;
  assert.equal(getUpdateNotice(signed, "1.4.0", "windows"), null);
  assert.equal(getUpdateNotice({ ...signed, channel: "prerelease" }, "1.3.7", "windows"), null);
  const critical = signManifest({ ...unsigned, critical: true, min_supported_version: "1.3.8" }) as any;
  const notice = getUpdateNotice(critical, "1.3.7", "windows");
  assert.equal(notice?.mandatory, true);
  assert.equal(notice?.critical, true);
});

test("normal updates snooze for 24 hours while critical updates cannot be snoozed", async () => {
  const values = new Map<string, string>();
  const storage = { getItem: async (key: string) => values.get(key) || null, setItem: async (key: string, value: string) => { values.set(key, value); } };
  const notice = getUpdateNotice(signManifest(unsigned) as any, "1.3.7", "windows")!;
  await snoozeUpdate(storage, notice, 1000);
  assert.equal(await isUpdateSnoozed(storage, notice, 1001), true);
  assert.equal(await isUpdateSnoozed(storage, notice, 86401001), false);
  const critical = getUpdateNotice(signManifest({ ...unsigned, critical: true }) as any, "1.3.7", "windows")!;
  await snoozeUpdate(storage, critical, 1000);
  assert.equal(await isUpdateSnoozed(storage, critical, 1001), false);
});

test("the same verified release drives Windows and Android banners and clears at the installed version", () => {
  const signed = signManifest(unsigned) as any;
  for (const platform of ["windows", "android"] as const) {
    assert.equal(getUpdateNotice(signed, "1.3.7", platform)?.version, "1.4.0");
    assert.equal(getUpdateNotice(signed, "1.4.0", platform), null);
  }
});

test("offline checks retain a previously verified manifest without inventing an update", async () => {
  const values = new Map<string, string>([["iea_verified_update_manifest_v1", JSON.stringify(signManifest(unsigned))]]);
  const warnings: string[] = [];
  const checker = new UpdateChecker({
    currentVersion: "1.3.7", platform: "windows", publicKeyBase64,
    storage: { getItem: async (key) => values.get(key) || null, setItem: async (key, value) => { values.set(key, value); } },
    fetchImpl: async () => { throw new Error("offline"); }, warn: (message) => warnings.push(message),
  });
  assert.equal((await checker.check())?.version, "1.4.0");
  assert.ok(warnings.length > 0);
});
