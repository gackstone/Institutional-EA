import assert from "node:assert/strict";
import test from "node:test";
import {
  resetCloudSyncLogThrottleForTests,
  runCloudSnapshotPublishCycle,
  shouldLogCloudSyncResult,
} from "../cloudSnapshotPublisher.ts";

const bundle = { status: {}, account: {} };
const fixedNow = () => new Date("2026-12-02T10:00:00.000Z");

test("cloud publisher reports unauthenticated cycles without requesting the bundle", async () => {
  let requested = false;
  const result = await runCloudSnapshotPublishCycle({
    authenticated: false,
    getBundle: async () => { requested = true; return bundle; },
    upload: async () => ({ ok: true }),
    now: fixedNow,
  });
  assert.equal(result.reasonCode, "SKIPPED_NOT_AUTHENTICATED");
  assert.equal(requested, false);
});

test("cloud publisher distinguishes unavailable and incomplete bundles", async () => {
  const unavailable = await runCloudSnapshotPublishCycle({
    authenticated: true,
    getBundle: async () => null,
    upload: async () => ({ ok: true }),
    now: fixedNow,
  });
  const incomplete = await runCloudSnapshotPublishCycle({
    authenticated: true,
    getBundle: async () => ({ status: {} }),
    upload: async () => ({ ok: true }),
    now: fixedNow,
  });
  assert.equal(unavailable.reasonCode, "SKIPPED_BUNDLE_UNAVAILABLE");
  assert.equal(incomplete.reasonCode, "SKIPPED_BUNDLE_INCOMPLETE");
  assert.deepEqual(incomplete.missingParts, ["account"]);
});

test("cloud publisher reports bundle request errors instead of swallowing them", async () => {
  const result = await runCloudSnapshotPublishCycle({
    authenticated: true,
    getBundle: async () => { throw new Error("Control Service offline"); },
    upload: async () => ({ ok: true }),
    now: fixedNow,
  });
  assert.equal(result.reasonCode, "SKIPPED_BUNDLE_UNAVAILABLE");
  assert.match(result.message || "", /Control Service offline/);
});

test("cloud publisher classifies expired sessions and reports failed upload details", async () => {
  const expired = await runCloudSnapshotPublishCycle({
    authenticated: true,
    getBundle: async () => bundle,
    upload: async () => ({ ok: false, status: 401, errorCode: "UNAUTHORIZED", error: "Unauthorized" }),
    now: fixedNow,
  });
  const failed = await runCloudSnapshotPublishCycle({
    authenticated: true,
    getBundle: async () => bundle,
    upload: async () => ({ ok: false, status: 500, errorCode: "EDGE_ERROR", error: "Upload failed" }),
    now: fixedNow,
  });
  assert.equal(expired.reasonCode, "SKIPPED_SESSION_EXPIRED");
  assert.equal(failed.reasonCode, "UPLOAD_FAILED");
  assert.equal(failed.httpStatus, 500);
  assert.equal(failed.errorCode, "EDGE_ERROR");
  assert.equal(failed.message, "Upload failed");
});

test("cloud publisher reports success and retries successfully after a failure", async () => {
  let uploadOk = false;
  const publish = () => runCloudSnapshotPublishCycle({
    authenticated: true,
    getBundle: async () => bundle,
    upload: async () => uploadOk
      ? { ok: true, updatedAt: "2026-12-02T10:00:02.000Z" }
      : { ok: false, status: 503, error: "Temporarily unavailable" },
    now: fixedNow,
  });

  const failed = await publish();
  uploadOk = true;
  const recovered = await publish();
  assert.equal(failed.reasonCode, "UPLOAD_FAILED");
  assert.equal(recovered.reasonCode, "PUBLISHED");
  assert.equal(recovered.successfulAt, "2026-12-02T10:00:02.000Z");
});

test("cloud publisher throttles repeated identical failures but logs recovery", () => {
  resetCloudSyncLogThrottleForTests();
  const failure = {
    reasonCode: "UPLOAD_FAILED" as const,
    attemptedAt: "2026-12-02T10:00:00.000Z",
    successfulAt: null,
    message: "HTTP 503",
  };
  assert.equal(shouldLogCloudSyncResult(failure, 1_000), true);
  assert.equal(shouldLogCloudSyncResult(failure, 2_000), false);
  assert.equal(shouldLogCloudSyncResult(failure, 302_000), true);
  assert.equal(shouldLogCloudSyncResult({ ...failure, reasonCode: "PUBLISHED" }, 303_000), true);
});
