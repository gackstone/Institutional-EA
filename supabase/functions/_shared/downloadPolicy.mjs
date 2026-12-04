/** @typedef {{status: string | null, expires_at: string | null}} DownloadSubscription */

/** @param {DownloadSubscription | null | undefined} subscription @param {number} [nowMs] */
export function isEligibleDownloadSubscription(subscription, nowMs = Date.now()) {
  if (!subscription || subscription.status !== "active" || !subscription.expires_at) return false;
  const expiresAt = Date.parse(subscription.expires_at);
  return Number.isFinite(expiresAt) && expiresAt > nowMs;
}

/** @param {string | null | undefined} value */
export function isSafePrivateObjectPath(value) {
  return Boolean(value) && !value.startsWith("/") && !value.split("/").includes("..") && !value.includes("\\");
}
