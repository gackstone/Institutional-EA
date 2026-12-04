import crypto from 'crypto';
import { VapidManager } from './vapidManager';

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface PushSubscriptionItem {
  endpoint: string;
  keys: PushSubscriptionKeys;
}

export interface PushNotificationPayload {
  id?: string;
  title: string;
  message: string;
  category?: 'TRADING' | 'MARKET' | 'SYSTEM' | 'RISK';
  priority?: 'CRITICAL' | 'HIGH' | 'NORMAL' | 'SILENT';
  sound?: 'SIGNAL' | 'EXECUTION' | 'TP_SL' | 'RISK' | 'MARKET' | 'SYSTEM';
  icon?: string;
  badge?: string;
  tag?: string;
  targetUrl?: string;
  timestamp?: number;
  data?: Record<string, any>;
}

export interface DispatchResult {
  success: boolean;
  statusCode: number;
  expired: boolean;
  error?: string;
}

/**
 * RFC 8291 Message Encryption for Web Push (aes128gcm)
 */
function encryptPayload(
  payloadText: string,
  clientPublicKeyBase64Url: string,
  clientAuthBase64Url: string
): Buffer {
  const clientPublicKey = Buffer.from(clientPublicKeyBase64Url, 'base64url');
  const clientAuth = Buffer.from(clientAuthBase64Url, 'base64url');

  if (clientPublicKey.length !== 65) {
    throw new Error(`Invalid client public key length: expected 65 bytes, got ${clientPublicKey.length}`);
  }

  // 1. Generate ephemeral local server ECDH keypair
  const serverEcdh = crypto.createECDH('prime256v1');
  serverEcdh.generateKeys();
  const serverPublicKey = serverEcdh.getPublicKey(); // 65 bytes uncompressed

  // 2. Compute shared secret
  const sharedSecret = serverEcdh.computeSecret(clientPublicKey);

  // 3. Salt (16 bytes random)
  const salt = crypto.randomBytes(16);

  // 4. Derive PRK (Pseudo-Random Key) via HKDF
  const authInfo = Buffer.concat([
    Buffer.from('WebPush: info\0', 'utf8'),
    clientPublicKey,
    serverPublicKey
  ]);
  const prk = Buffer.from(crypto.hkdfSync('sha256', sharedSecret, clientAuth, authInfo, 32));

  // 5. Derive Content Encryption Key (CEK, 16 bytes) and Nonce (12 bytes)
  const cekInfo = Buffer.from('Content-Encoding: aes128gcm\0', 'utf8');
  const cek = Buffer.from(crypto.hkdfSync('sha256', prk, salt, cekInfo, 16));

  const nonceInfo = Buffer.from('Content-Encoding: nonce\0', 'utf8');
  const nonce = Buffer.from(crypto.hkdfSync('sha256', prk, salt, nonceInfo, 12));

  // 6. Format body with record padding delimiter (0x02 = end of record)
  const payloadBuffer = Buffer.from(payloadText, 'utf8');
  const record = Buffer.concat([payloadBuffer, Buffer.from([2])]);

  // 7. AES-128-GCM cipher
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(record), cipher.final()]);
  const tag = cipher.getAuthTag();

  // 8. RFC 8291 Header: salt (16B) + rs (4B = 4096) + idlen (1B = 65) + serverPublicKey (65B)
  const rsBuf = Buffer.alloc(4);
  rsBuf.writeUInt32BE(4096, 0);
  const header = Buffer.concat([
    salt,
    rsBuf,
    Buffer.from([serverPublicKey.length]),
    serverPublicKey
  ]);

  return Buffer.concat([header, encrypted, tag]);
}

/**
 * Creates an RFC 8292 ES256 VAPID JWT token
 */
function createVapidJwt(aud: string, sub: string, pemPrivate: string): string {
  const header = Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      aud,
      exp: Math.floor(Date.now() / 1000) + 86400, // 24 hours
      sub
    })
  ).toString('base64url');

  const unsignedToken = `${header}.${payload}`;
  const signer = crypto.createSign('SHA256');
  signer.update(unsignedToken);
  // Web Push requires raw IEEE-P1363 (64 bytes: r || s) signature format
  const signature = signer.sign({ key: pemPrivate, dsaEncoding: 'ieee-p1363' }, 'base64url');

  return `${unsignedToken}.${signature}`;
}

export class WebPushDispatcher {
  /**
   * Dispatches a single encrypted push notification to a browser push endpoint
   */
  static async sendNotification(
    subscription: PushSubscriptionItem,
    payload: PushNotificationPayload,
    options: { ttl?: number; urgency?: 'very-low' | 'low' | 'normal' | 'high' } = {}
  ): Promise<DispatchResult> {
    try {
      const vapid = await VapidManager.getVapidKeys();
      const subject = VapidManager.getSubject();

      const endpointUrl = new URL(subscription.endpoint);
      const audience = endpointUrl.origin;
      const jwt = createVapidJwt(audience, subject, vapid.pemPrivate);

      // Serialize payload
      const payloadString = JSON.stringify({
        id: payload.id || crypto.randomUUID(),
        title: payload.title,
        message: payload.message,
        category: payload.category || 'SYSTEM',
        priority: payload.priority || 'NORMAL',
        sound: payload.sound || 'SYSTEM',
        icon: payload.icon || '/pwa-192x192.png',
        badge: payload.badge || '/favicon.png',
        tag: payload.tag || `arcadefx-${Date.now()}`,
        targetUrl: payload.targetUrl || '/bot',
        timestamp: payload.timestamp || Date.now(),
        data: {
          category: payload.category || 'SYSTEM',
          priority: payload.priority || 'NORMAL',
          sound: payload.sound || 'SYSTEM',
          targetUrl: payload.targetUrl || '/bot',
          ...(payload.data || {})
        }
      });

      // Encrypt with aes128gcm
      const encryptedBody = encryptPayload(
        payloadString,
        subscription.keys.p256dh,
        subscription.keys.auth
      );

      const ttl = options.ttl ?? 86400;
      const urgency = options.urgency ?? (payload.priority === 'CRITICAL' ? 'high' : 'normal');

      const headers: Record<string, string> = {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        'TTL': String(ttl),
        'Urgency': urgency,
        'Authorization': `vapid t=${jwt}, k=${vapid.publicKey}`
      };

      const response = await fetch(subscription.endpoint, {
        method: 'POST',
        headers,
        body: encryptedBody
      });

      const statusCode = response.status;
      const isSuccess = statusCode === 200 || statusCode === 201 || statusCode === 202;
      const isExpired = statusCode === 404 || statusCode === 410;

      let errorMsg: string | undefined = undefined;
      if (!isSuccess) {
        try {
          const bodyText = await response.text();
          errorMsg = `Push service returned ${statusCode}: ${bodyText.substring(0, 160)}`;
        } catch {
          errorMsg = `Push service returned ${statusCode}`;
        }
      }

      return {
        success: isSuccess,
        statusCode,
        expired: isExpired,
        error: errorMsg
      };
    } catch (err: any) {
      return {
        success: false,
        statusCode: 0,
        expired: false,
        error: err.message || 'Push dispatch failed'
      };
    }
  }
}
