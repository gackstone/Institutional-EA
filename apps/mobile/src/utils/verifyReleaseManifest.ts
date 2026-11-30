import nacl from "tweetnacl";
import {
  canonicalizeUpdateManifest,
  getUpdateNotice,
  type UpdateManifest,
  type UpdateNotice,
} from "@institutional-ea/update-contract";

function decodeBase64(value: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = value.replace(/\s/g, "").replace(/=+$/, "");
  const result: number[] = [];
  let accumulator = 0;
  let bits = 0;
  for (const char of clean) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new Error("Invalid base64");
    accumulator = (accumulator << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      result.push((accumulator >> bits) & 0xff);
    }
  }
  return Uint8Array.from(result);
}

/** Verify the signed release envelope on-device before the Android banner trusts it. */
export function verifyMobileUpdateStatus(status: unknown, publicKeyBase64: string): UpdateNotice | null {
  if (!status || typeof status !== "object" || !publicKeyBase64) return null;
  const value = status as Record<string, any>;
  const manifest = value.manifest as UpdateManifest | undefined;
  if (value.manifest_verified !== true || value.update_available !== true || !manifest ||
      manifest.signature_algorithm !== "Ed25519" || typeof manifest.signature !== "string" ||
      !manifest.platforms?.android || typeof value.current_version !== "string" ||
      manifest.version !== value.latest_version) return null;
  try {
    const signature = decodeBase64(manifest.signature);
    const publicKey = decodeBase64(publicKeyBase64);
    const message = new TextEncoder().encode(canonicalizeUpdateManifest(manifest as unknown as Record<string, unknown>));
    if (signature.length !== nacl.sign.signatureLength || publicKey.length !== nacl.sign.publicKeyLength ||
        !nacl.sign.detached.verify(message, signature, publicKey)) return null;
    const notice = getUpdateNotice(manifest, value.current_version, "android");
    if (!notice || notice.download_url !== value.download_url || notice.sha256 !== value.sha256 ||
        notice.version !== value.latest_version) return null;
    return notice;
  } catch {
    return null;
  }
}
