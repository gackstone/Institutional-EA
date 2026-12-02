export type CloudSyncReasonCode =
  | "PUBLISHED"
  | "SKIPPED_NOT_AUTHENTICATED"
  | "SKIPPED_SESSION_EXPIRED"
  | "SKIPPED_BUNDLE_UNAVAILABLE"
  | "SKIPPED_BUNDLE_INCOMPLETE"
  | "UPLOAD_FAILED";

export interface CloudSnapshotBundle {
  status?: unknown;
  account?: unknown;
  meta?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface CloudUploadResult {
  ok: boolean;
  error?: string;
  status?: number;
  errorCode?: string;
  updatedAt?: string;
}

export interface CloudPublishResult {
  reasonCode: CloudSyncReasonCode;
  attemptedAt: string;
  successfulAt: string | null;
  message: string | null;
  missingParts?: string[];
  httpStatus?: number;
  errorCode?: string;
}

function errorDetails(error: unknown): { message: string; status?: number; code?: string } {
  const value = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
  const message = error instanceof Error ? error.message : String(error || "Unknown error");
  const status = Number(value.status);
  const code = String(value.errorCode || value.code || "").trim();
  return {
    message,
    ...(Number.isFinite(status) && status > 0 ? { status } : {}),
    ...(code ? { code } : {}),
  };
}

function sessionExpired(status?: number, code?: string, message = ""): boolean {
  return status === 401 || /invalid[_ -]?grant|session expired|not signed in|refresh token/i.test(`${code || ""} ${message}`);
}

export async function runCloudSnapshotPublishCycle(params: {
  authenticated: boolean;
  getBundle: () => Promise<CloudSnapshotBundle | null | undefined>;
  upload: (bundle: CloudSnapshotBundle) => Promise<CloudUploadResult>;
  now?: () => Date;
}): Promise<CloudPublishResult> {
  const attemptedAt = (params.now?.() ?? new Date()).toISOString();
  const result = (
    reasonCode: CloudSyncReasonCode,
    message: string | null = null,
    details: Partial<CloudPublishResult> = {}
  ): CloudPublishResult => ({
    reasonCode,
    attemptedAt,
    successfulAt: reasonCode === "PUBLISHED" ? attemptedAt : null,
    message,
    ...details,
  });

  if (!params.authenticated) return result("SKIPPED_NOT_AUTHENTICATED", "Companion cloud sign-in is required.");

  let bundle: CloudSnapshotBundle | null | undefined;
  try {
    bundle = await params.getBundle();
  } catch (error) {
    const details = errorDetails(error);
    return result("SKIPPED_BUNDLE_UNAVAILABLE", details.message, {
      httpStatus: details.status,
      errorCode: details.code,
    });
  }
  if (!bundle || typeof bundle !== "object") {
    return result("SKIPPED_BUNDLE_UNAVAILABLE", "Control Service returned no cloud snapshot bundle.");
  }

  const missingParts = ["status", "account"].filter((key) => {
    const value = bundle?.[key];
    return !value || typeof value !== "object";
  });
  if (missingParts.length) {
    return result("SKIPPED_BUNDLE_INCOMPLETE", `Missing required bundle part: ${missingParts.join(", ")}.`, {
      missingParts,
    });
  }

  try {
    const upload = await params.upload(bundle);
    if (!upload?.ok) {
      const reasonCode = sessionExpired(upload?.status, upload?.errorCode, upload?.error)
        ? "SKIPPED_SESSION_EXPIRED"
        : "UPLOAD_FAILED";
      return result(reasonCode, upload?.error || "Cloud upload returned an unsuccessful result.", {
        httpStatus: upload?.status,
        errorCode: upload?.errorCode,
      });
    }
    return result("PUBLISHED", null, { successfulAt: upload.updatedAt || attemptedAt });
  } catch (error) {
    const details = errorDetails(error);
    const reasonCode = sessionExpired(details.status, details.code, details.message)
      ? "SKIPPED_SESSION_EXPIRED"
      : "UPLOAD_FAILED";
    return result(reasonCode, details.message, {
      httpStatus: details.status,
      errorCode: details.code,
    });
  }
}

const FAILURE_LOG_INTERVAL_MS = 5 * 60 * 1000;
const lastFailureLogAt = new Map<string, number>();

export function shouldLogCloudSyncResult(
  result: CloudPublishResult,
  nowMs = Date.now(),
  intervalMs = FAILURE_LOG_INTERVAL_MS
): boolean {
  if (result.reasonCode === "PUBLISHED") return true;
  const key = `${result.reasonCode}:${result.message || ""}:${result.httpStatus || ""}:${result.errorCode || ""}`;
  const previous = lastFailureLogAt.get(key);
  if (previous !== undefined && nowMs - previous < intervalMs) return false;
  if (lastFailureLogAt.size >= 100 && previous === undefined) {
    const oldestKey = lastFailureLogAt.keys().next().value;
    if (oldestKey) lastFailureLogAt.delete(oldestKey);
  }
  lastFailureLogAt.set(key, nowMs);
  return true;
}

export function resetCloudSyncLogThrottleForTests(): void {
  lastFailureLogAt.clear();
}
