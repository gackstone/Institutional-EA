import crypto from 'crypto';
import { getDatabase } from '../../db/db';

export interface VapidKeys {
  publicKey: string;       // 87-character uncompressed base64url public key
  privateKey: string;      // 43-character base64url private key
  pemPrivate: string;      // PKCS#8 PEM private key for fast ES256 signing
  pemPublic: string;       // SPKI PEM public key
}

let cachedVapidKeys: VapidKeys | null = null;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:alerts@arcadefx.live';

/**
 * Derives an uncompressed 65-byte base64url string from an SPKI PEM public key
 */
function deriveRawPublicKeyBase64Url(pemPublic: string): string {
  const pubKeyObj = crypto.createPublicKey(pemPublic);
  const rawSpki = pubKeyObj.export({ type: 'spki', format: 'der' });
  // For prime256v1 / secp256r1, the uncompressed EC point (0x04 || X || Y) is the last 65 bytes
  const uncompressedPoint = rawSpki.subarray(rawSpki.length - 65);
  return uncompressedPoint.toString('base64url');
}

/**
 * Derives a 32-byte raw private key base64url string from a PKCS#8 PEM private key
 */
function deriveRawPrivateKeyBase64Url(pemPrivate: string): string {
  const privKeyObj = crypto.createPrivateKey(pemPrivate);
  const rawPkcs8 = privKeyObj.export({ type: 'pkcs8', format: 'der' });
  // In PKCS#8 SEC1 structure, the 32-byte scalar key is located near the end
  const keyScalar = rawPkcs8.subarray(rawPkcs8.length - 32);
  return keyScalar.toString('base64url');
}

export class VapidManager {
  /**
   * Retrieves or deterministically initializes persistent VAPID keys
   */
  static async getVapidKeys(): Promise<VapidKeys> {
    if (cachedVapidKeys) {
      return cachedVapidKeys;
    }

    // 1. If explicit environment variables are provided, use them
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      let pemPrivate = process.env.VAPID_PEM_PRIVATE || '';
      let pemPublic = process.env.VAPID_PEM_PUBLIC || '';

      if (!pemPrivate) {
        // Construct PKCS#8 or generate compatible wrapper
        try {
          const privKey = crypto.createPrivateKey({
            key: {
              kty: 'EC',
              crv: 'P-256',
              x: Buffer.from(process.env.VAPID_PUBLIC_KEY, 'base64url').subarray(1, 33).toString('base64url'),
              y: Buffer.from(process.env.VAPID_PUBLIC_KEY, 'base64url').subarray(33, 65).toString('base64url'),
              d: process.env.VAPID_PRIVATE_KEY
            },
            format: 'jwk'
          });
          pemPrivate = privKey.export({ type: 'pkcs8', format: 'pem' }) as string;
          pemPublic = crypto.createPublicKey(privKey).export({ type: 'spki', format: 'pem' }) as string;
        } catch {
          // Fallback below
        }
      }

      if (pemPrivate) {
        cachedVapidKeys = {
          publicKey: process.env.VAPID_PUBLIC_KEY,
          privateKey: process.env.VAPID_PRIVATE_KEY,
          pemPrivate,
          pemPublic
        };
        return cachedVapidKeys;
      }
    }

    // 2. Check database persistence table (system_config)
    try {
      const db = getDatabase();
      const pubRow = await db.get<{ value: string }>('SELECT value FROM system_config WHERE key = ?', ['vapid_public_key']);
      const privRow = await db.get<{ value: string }>('SELECT value FROM system_config WHERE key = ?', ['vapid_pem_private']);
      const pemPubRow = await db.get<{ value: string }>('SELECT value FROM system_config WHERE key = ?', ['vapid_pem_public']);

      if (pubRow && privRow && pemPubRow) {
        cachedVapidKeys = {
          publicKey: pubRow.value,
          privateKey: deriveRawPrivateKeyBase64Url(privRow.value),
          pemPrivate: privRow.value,
          pemPublic: pemPubRow.value
        };
        return cachedVapidKeys;
      }

      // 3. Generate a fresh prime256v1 VAPID keypair and persist in database
      const { publicKey: generatedPemPub, privateKey: generatedPemPriv } = crypto.generateKeyPairSync('ec', {
        namedCurve: 'prime256v1',
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });

      const rawPublicKey = deriveRawPublicKeyBase64Url(generatedPemPub);
      const rawPrivateKey = deriveRawPrivateKeyBase64Url(generatedPemPriv);

      await db.run(
        `INSERT INTO system_config (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
        ['vapid_public_key', rawPublicKey]
      );
      await db.run(
        `INSERT INTO system_config (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
        ['vapid_pem_private', generatedPemPriv]
      );
      await db.run(
        `INSERT INTO system_config (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
        ['vapid_pem_public', generatedPemPub]
      );

      cachedVapidKeys = {
        publicKey: rawPublicKey,
        privateKey: rawPrivateKey,
        pemPrivate: generatedPemPriv,
        pemPublic: generatedPemPub
      };

      console.log(`[VapidManager] Generated & securely persisted new VAPID keys (Public key: ${rawPublicKey.substring(0, 16)}...)`);
      return cachedVapidKeys;
    } catch (err: any) {
      console.warn(`[VapidManager] DB persistence error, generating in-memory ephemeral keypair:`, err.message);
      const { publicKey: generatedPemPub, privateKey: generatedPemPriv } = crypto.generateKeyPairSync('ec', {
        namedCurve: 'prime256v1',
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });
      cachedVapidKeys = {
        publicKey: deriveRawPublicKeyBase64Url(generatedPemPub),
        privateKey: deriveRawPrivateKeyBase64Url(generatedPemPriv),
        pemPrivate: generatedPemPriv,
        pemPublic: generatedPemPub
      };
      return cachedVapidKeys;
    }
  }

  static async getPublicKey(): Promise<string> {
    const keys = await this.getVapidKeys();
    return keys.publicKey;
  }

  static getSubject(): string {
    return VAPID_SUBJECT;
  }
}
