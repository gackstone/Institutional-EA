export type UpdatePlatform = "windows" | "android" | "macos" | "web";
export interface PlatformRelease { download_url: string; sha256: string; size_bytes: number }
export interface UpdateManifest {
  version: string;
  min_supported_version: string;
  released_at: string;
  channel: "stable" | "prerelease";
  release_notes: string;
  critical: boolean;
  platforms: Partial<Record<UpdatePlatform, PlatformRelease>>;
  signature_algorithm: "Ed25519";
  signature: string;
}
export interface UpdateNotice extends PlatformRelease {
  version: string; current_version: string; min_supported_version: string;
  critical: boolean; mandatory: boolean; release_notes: string; released_at: string;
  channel: string; platform: UpdatePlatform;
}

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
export function compareSemver(left: string, right: string): number {
  const a = SEMVER.exec(left), b = SEMVER.exec(right);
  if (!a || !b) throw new Error("Invalid semantic version");
  for (let i = 1; i <= 3; i++) if (Number(a[i]) !== Number(b[i])) return Number(a[i]) > Number(b[i]) ? 1 : -1;
  if (a[4] === b[4]) return 0;
  if (a[4] === undefined) return 1;
  if (b[4] === undefined) return -1;
  const ap = a[4].split("."), bp = b[4].split(".");
  for (let i = 0; i < Math.max(ap.length, bp.length); i++) {
    if (ap[i] === undefined) return -1;
    if (bp[i] === undefined) return 1;
    if (ap[i] === bp[i]) continue;
    const an = /^\d+$/.test(ap[i]), bn = /^\d+$/.test(bp[i]);
    if (an && bn) return Number(ap[i]) > Number(bp[i]) ? 1 : -1;
    if (an !== bn) return an ? -1 : 1;
    return ap[i] > bp[i] ? 1 : -1;
  }
  return 0;
}
export function isAllowedUpdateUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && ["github.com", "arcadefx.live"].includes(url.hostname) &&
      !url.username && !url.password;
  } catch { return false; }
}
function stable(value: any): string {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((key) =>
      JSON.stringify(key) + ":" + stable(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}
export function canonicalizeUpdateManifest(value: Record<string, unknown>): string {
  const { signature: _signature, ...unsigned } = value;
  return stable(unsigned);
}
function decodeBase64(value: string): Uint8Array {
  if (typeof globalThis.atob !== "function") throw new Error("Base64 decoder unavailable");
  const decoded = globalThis.atob(value);
  return Uint8Array.from(decoded, (char) => char.charCodeAt(0));
}
export async function verifyUpdateManifest(
  raw: unknown, publicKeyBase64: string, subtle: SubtleCrypto | undefined = globalThis.crypto?.subtle
): Promise<UpdateManifest> {
  if (!raw || typeof raw !== "object" || !subtle || !publicKeyBase64) throw new Error("Manifest verification unavailable");
  const manifest = raw as Record<string, any>;
  if (manifest.signature_algorithm !== "Ed25519" || typeof manifest.signature !== "string") throw new Error("Unsigned update manifest");
  for (const key of ["version", "min_supported_version"])
    if (typeof manifest[key] !== "string" || !SEMVER.test(manifest[key])) throw new Error("Invalid " + key);
  if (!Number.isFinite(Date.parse(manifest.released_at)) || typeof manifest.release_notes !== "string" ||
      typeof manifest.critical !== "boolean" || !["stable", "prerelease"].includes(manifest.channel) ||
      !manifest.platforms || typeof manifest.platforms !== "object") throw new Error("Malformed update manifest");
  for (const release of Object.values(manifest.platforms) as any[]) {
    if (!release || !isAllowedUpdateUrl(release.download_url) || !/^[a-f0-9]{64}$/i.test(release.sha256) ||
        !Number.isSafeInteger(release.size_bytes) || release.size_bytes <= 0) throw new Error("Invalid platform release");
  }
  const key = await subtle.importKey("raw", decodeBase64(publicKeyBase64), { name: "Ed25519" }, false, ["verify"]);
  const valid = await subtle.verify({ name: "Ed25519" }, key, decodeBase64(manifest.signature), new TextEncoder().encode(canonicalizeUpdateManifest(manifest)));
  if (!valid) throw new Error("Invalid update manifest signature");
  return manifest as UpdateManifest;
}
export function getUpdateNotice(
  manifest: UpdateManifest, currentVersion: string, platform: UpdatePlatform, includePrerelease = false
): UpdateNotice | null {
  if (manifest.channel === "prerelease" && !includePrerelease) return null;
  if (compareSemver(manifest.version, currentVersion) <= 0) return null;
  const release = manifest.platforms[platform];
  if (!release || !isAllowedUpdateUrl(release.download_url)) return null;
  return {
    version: manifest.version, current_version: currentVersion,
    min_supported_version: manifest.min_supported_version, critical: manifest.critical,
    mandatory: compareSemver(currentVersion, manifest.min_supported_version) < 0,
    release_notes: manifest.release_notes, released_at: manifest.released_at,
    channel: manifest.channel, platform, ...release,
  };
}
export interface UpdateStorage { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> }
const SNOOZE_KEY = "iea_update_snooze_v1";
export async function isUpdateSnoozed(storage: UpdateStorage, notice: UpdateNotice, now = Date.now()): Promise<boolean> {
  if (notice.critical || notice.mandatory) return false;
  try {
    const raw = await storage.getItem(SNOOZE_KEY);
    if (!raw) return false;
    const item = JSON.parse(raw);
    return item.version === notice.version && Number(item.until) > now;
  } catch { return false; }
}
export async function snoozeUpdate(
  storage: UpdateStorage, notice: UpdateNotice, now = Date.now(), durationMs = 86400000
): Promise<void> {
  if (!notice.critical && !notice.mandatory)
    await storage.setItem(SNOOZE_KEY, JSON.stringify({ version: notice.version, until: now + durationMs }));
}
export async function fetchVerifiedUpdateManifest(options: {
  manifestUrl: string; publicKeyBase64: string; fetchImpl?: typeof fetch; timeoutMs?: number;
}): Promise<UpdateManifest> {
  if (!isAllowedUpdateUrl(options.manifestUrl)) throw new Error("Manifest URL is not allowlisted");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
  try {
    const response = await (options.fetchImpl || fetch)(options.manifestUrl, {
      method: "GET", headers: { Accept: "application/json" }, signal: controller.signal,
    });
    if (!response.ok) throw new Error("Update server returned " + response.status);
    if (response.url && !isAllowedUpdateUrl(response.url)) throw new Error("Update server redirected outside the HTTPS allowlist");
    return await verifyUpdateManifest(await response.json(), options.publicKeyBase64);
  } finally { clearTimeout(timer); }
}

const MANIFEST_CACHE_KEY = "iea_verified_update_manifest_v1";
export class UpdateChecker {
  private readonly options: {
    currentVersion: string;
    platform: UpdatePlatform;
    publicKeyBase64: string;
    storage: UpdateStorage;
    manifestUrl?: string;
    fetchImpl?: typeof fetch;
    includePrerelease?: boolean;
    warn?: (message: string) => void;
  };

  constructor(options: UpdateChecker["options"]) { this.options = options; }

  async check(): Promise<UpdateNotice | null> {
    if (!this.options.publicKeyBase64) {
      this.options.warn?.("Automatic update checks are disabled until the release verification key is configured.");
      return null;
    }
    let manifest: UpdateManifest | null = null;
    const url = this.options.manifestUrl ||
      "https://github.com/gackstone/Institutional-EA/releases/latest/download/latest.json";
    let delay = 500;
    for (let attempt = 0; attempt < 3 && !manifest; attempt += 1) {
      try {
        manifest = await fetchVerifiedUpdateManifest({
          manifestUrl: url,
          publicKeyBase64: this.options.publicKeyBase64,
          fetchImpl: this.options.fetchImpl,
        });
        await this.options.storage.setItem(MANIFEST_CACHE_KEY, JSON.stringify(manifest));
      } catch (error) {
        if (attempt === 2) this.options.warn?.("Update check failed; using last verified release metadata if available.");
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, delay));
        delay *= 2;
      }
    }
    if (!manifest) {
      try {
        const cached = await this.options.storage.getItem(MANIFEST_CACHE_KEY);
        if (cached) manifest = await verifyUpdateManifest(JSON.parse(cached), this.options.publicKeyBase64);
      } catch {
        this.options.warn?.("Cached update metadata could not be verified.");
      }
    }
    if (!manifest) return null;
    const notice = getUpdateNotice(
      manifest, this.options.currentVersion, this.options.platform, this.options.includePrerelease
    );
    return notice && !(await isUpdateSnoozed(this.options.storage, notice)) ? notice : null;
  }

  async remindLater(notice: UpdateNotice): Promise<void> {
    await snoozeUpdate(this.options.storage, notice);
  }
}
