import { initDatabase, getDatabase } from '../src/db/db';
import { VapidManager } from '../src/services/notifications/vapidManager';
import { WebPushDispatcher } from '../src/services/notifications/webPushDispatcher';
import { NotificationDeduplication } from '../src/services/notifications/notificationDeduplication';
import { NotificationService } from '../src/services/notifications/notificationService';
import { AuthService } from '../src/services/auth.service';
import { app } from '../src/app';
import request from 'supertest';
import crypto from 'crypto';

describe('Web Push Notification System & Sound Alert Pipeline', () => {
  const TEST_USER_ID = 'user-test-push-999';
  const TEST_EMAIL = 'pushtest@arcadefx.live';
  let authToken: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await initDatabase();
    const db = getDatabase();
    // Ensure test user exists
    await db.run(
      `INSERT OR IGNORE INTO users (id, email, password_hash, first_name, last_name) 
       VALUES (?, ?, 'hash', 'Push', 'Tester')`,
      [TEST_USER_ID, TEST_EMAIL]
    );

    await AuthService.syncSupabaseUser({
      id: TEST_USER_ID,
      email: TEST_EMAIL,
      user_metadata: { first_name: 'Push', last_name: 'Tester' }
    });

    authToken = AuthService.generateToken({
      id: TEST_USER_ID,
      email: TEST_EMAIL,
      role: 'trader',
      subscription_tier: 'PRO'
    });
  });

  describe('1. VAPID Key Management', () => {
    it('generates and persists valid P-256 VAPID keys', async () => {
      const keys = await VapidManager.getVapidKeys();
      expect(keys.publicKey).toBeDefined();
      expect(keys.privateKey).toBeDefined();
      expect(keys.pemPrivate).toContain('BEGIN PRIVATE KEY');
      expect(keys.pemPublic).toContain('BEGIN PUBLIC KEY');
      // 65 bytes uncompressed EC point in base64url format is 87 characters
      expect(keys.publicKey.length).toBe(87);

      const cachedKey = await VapidManager.getPublicKey();
      expect(cachedKey).toBe(keys.publicKey);
    });
  });

  describe('2. Deduplication & Routine Alert Suppression', () => {
    it('detects and suppresses duplicate notifications within rolling window', () => {
      const key = NotificationDeduplication.computeKey(
        'TRADING',
        'Gold Buy Executed',
        '0.50 lots XAUUSD filled at 2740.50'
      );
      expect(NotificationDeduplication.isDuplicate(key)).toBe(false);
      expect(NotificationDeduplication.isDuplicate(key)).toBe(true);
    });

    it('suppresses routine rejected-trade alerts by default', () => {
      const res = NotificationDeduplication.shouldSuppressRoutineAlert(
        'TRADING',
        'Order Rejected by Broker',
        'Execution error: off quotes / insufficient margin',
        'HIGH'
      );
      expect(res.suppress).toBe(true);
      expect(res.reason).toContain('suppressed by default');
    });

    it('does NOT suppress critical execution warnings', () => {
      const res = NotificationDeduplication.shouldSuppressRoutineAlert(
        'RISK',
        'Critical Risk Breach',
        'Max drawdown threshold reached. Bot halted.',
        'CRITICAL'
      );
      expect(res.suppress).toBe(false);
    });
  });

  describe('3. Push Subscription & Device Management', () => {
    // Generate dummy client keys for testing
    const clientEcdh = crypto.createECDH('prime256v1');
    clientEcdh.generateKeys();
    const clientP256dh = clientEcdh.getPublicKey('base64url');
    const clientAuth = crypto.randomBytes(16).toString('base64url');
    const testEndpoint = 'https://fcm.googleapis.com/fcm/send/test-token-12345';

    it('subscribes a new browser device and returns deviceId', async () => {
      const res = await NotificationService.subscribeDevice(TEST_USER_ID, {
        endpoint: testEndpoint,
        keys: {
          p256dh: clientP256dh,
          auth: clientAuth
        },
        deviceName: 'Chrome on Windows 11',
        browser: 'Chrome',
        os: 'Windows',
        platform: 'desktop'
      });

      expect(res.success).toBe(true);
      expect(res.deviceId).toBeDefined();

      const devices = await NotificationService.getDevices(TEST_USER_ID);
      expect(devices.length).toBeGreaterThan(0);
      const dev = devices.find((d) => d.id === res.deviceId);
      expect(dev).toBeDefined();
      expect(dev.deviceName).toBe('Chrome on Windows 11');
    });

    it('retrieves and updates user notification preferences', async () => {
      const prefs = await NotificationService.getPreferences(TEST_USER_ID);
      expect(prefs.pushEnabled).toBe(true);
      expect(prefs.soundEnabled).toBe(true);

      const updated = await NotificationService.updatePreferences(TEST_USER_ID, {
        soundEnabled: false,
        marketHighImpact: false
      });

      expect(updated.soundEnabled).toBe(false);
      expect(updated.marketHighImpact).toBe(false);
      expect(updated.pushEnabled).toBe(true);

      // Re-enable for subsequent tests
      await NotificationService.updatePreferences(TEST_USER_ID, {
        soundEnabled: true,
        marketHighImpact: true
      });
    });

    it('dispatches a notification to registered user and records in history', async () => {
      const res = await NotificationService.dispatch({
        userId: TEST_USER_ID,
        title: 'XAUUSD Bullish Breakout',
        message: 'Gold has pierced resistance at $2,750 with institutional volume.',
        category: 'MARKET',
        priority: 'HIGH',
        sound: 'SIGNAL',
        targetUrl: '/charts?symbol=XAUUSD',
        data: { symbol: 'XAUUSD', price: 2750.25 }
      });

      expect(res.notificationId).toBeDefined();
      expect(res.deliveredCount).toBeGreaterThan(0);

      const history = await NotificationService.getHistory(TEST_USER_ID);
      expect(history.notifications.length).toBeGreaterThan(0);
      const item = history.notifications.find((n) => n.id === res.notificationId);
      expect(item).toBeDefined();
      expect(item.title).toBe('XAUUSD Bullish Breakout');
      expect(item.soundType).toBe('SIGNAL');
      expect(item.is_read).toBe(0);
    });

    it('marks notification as read, marks all read, and clears history', async () => {
      const historyBefore = await NotificationService.getHistory(TEST_USER_ID);
      const firstId = historyBefore.notifications[0].id;

      await NotificationService.markRead(TEST_USER_ID, firstId);
      let updatedHistory = await NotificationService.getHistory(TEST_USER_ID);
      const readItem = updatedHistory.notifications.find((n) => n.id === firstId);
      expect(readItem?.is_read).toBe(1);

      await NotificationService.markAllRead(TEST_USER_ID);
      updatedHistory = await NotificationService.getHistory(TEST_USER_ID);
      expect(updatedHistory.unreadCount).toBe(0);

      await NotificationService.clearHistory(TEST_USER_ID);
      const historyAfter = await NotificationService.getHistory(TEST_USER_ID);
      expect(historyAfter.notifications.length).toBe(0);
    });

    it('sends a test notification successfully to registered device', async () => {
      const testRes = await NotificationService.sendTestNotification(TEST_USER_ID);
      expect(testRes.success).toBe(true);
      expect(testRes.notificationId).toBeDefined();
      expect(testRes.devicesCount).toBeGreaterThan(0);
    });

    it('unsubscribes and deletes a registered device', async () => {
      let devicesBefore = await NotificationService.getDevices(TEST_USER_ID);
      if (devicesBefore.length === 0) {
        await NotificationService.subscribeDevice(TEST_USER_ID, {
          endpoint: 'https://push.example.com/sub/del-test',
          keys: { p256dh: clientP256dh, auth: clientAuth },
          deviceName: 'Deletion Test Device'
        });
        devicesBefore = await NotificationService.getDevices(TEST_USER_ID);
      }
      const devId = devicesBefore[0].id;

      const deleted = await NotificationService.deleteDevice(TEST_USER_ID, devId);
      expect(deleted).toBe(true);

      const devicesAfter = await NotificationService.getDevices(TEST_USER_ID);
      expect(devicesAfter.find((d) => d.id === devId)).toBeUndefined();
    });
  });

  describe('4. Canonical Notification API Endpoints & Dual-Mount Routing', () => {
    let createdDeviceId: string;

    it('GET /api/v1/notifications/vapid-public-key returns 200 with public key', async () => {
      const res = await request(app).get('/api/v1/notifications/vapid-public-key');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(typeof res.body.publicKey).toBe('string');
      expect(res.body.publicKey.length).toBe(87);
    });

    it('GET /api/v1/notifications/devices requires authentication (401)', async () => {
      const res = await request(app).get('/api/v1/notifications/devices');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('POST /api/v1/notifications/devices registers a new device push subscription (200)', async () => {
      const clientEcdh = crypto.createECDH('prime256v1');
      clientEcdh.generateKeys();
      const p256dh = clientEcdh.getPublicKey('base64url');
      const auth = crypto.randomBytes(16).toString('base64url');

      const res = await request(app)
        .post('/api/v1/notifications/devices')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/test-endpoint-99',
          keys: { p256dh, auth },
          deviceName: 'Firefox on Linux (Test)',
          browser: 'Firefox',
          os: 'Linux'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.deviceId).toBeDefined();
      createdDeviceId = res.body.deviceId;
    });

    it('GET /api/v1/notifications/devices returns registered devices list for authenticated user', async () => {
      const res = await request(app)
        .get('/api/v1/notifications/devices')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.devices)).toBe(true);
      const found = res.body.devices.find((d: any) => d.id === createdDeviceId);
      expect(found).toBeDefined();
      expect(found.deviceName).toBe('Firefox on Linux (Test)');
    });

    it('GET /api/v1/notifications/preferences retrieves user notification preferences', async () => {
      const res = await request(app)
        .get('/api/v1/notifications/preferences')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.preferences).toBeDefined();
      expect(res.body.preferences.pushEnabled).toBe(true);
    });

    it('PUT /api/v1/notifications/preferences updates preferences persistently', async () => {
      const res = await request(app)
        .put('/api/v1/notifications/preferences')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          pushEnabled: true,
          soundEnabled: false,
          marketGoldAlerts: true
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.preferences.soundEnabled).toBe(false);

      // Restore
      await request(app)
        .put('/api/v1/notifications/preferences')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ soundEnabled: true });
    });

    it('POST /api/v1/notifications/test sends genuine verification test alert', async () => {
      const res = await request(app)
        .post('/api/v1/notifications/test')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ deviceId: createdDeviceId });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.notificationId).toBeDefined();
    });

    it('DELETE /api/v1/notifications/devices/:id removes registered device', async () => {
      const res = await request(app)
        .delete(`/api/v1/notifications/devices/${createdDeviceId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const check = await request(app)
        .get('/api/v1/notifications/devices')
        .set('Authorization', `Bearer ${authToken}`);
      expect(check.body.devices.find((d: any) => d.id === createdDeviceId)).toBeUndefined();
    });

    it('Dual-mounted /v1/notifications and /api/notifications routes work identically', async () => {
      const res1 = await request(app).get('/v1/notifications/vapid-public-key');
      expect(res1.status).toBe(200);
      expect(res1.body.success).toBe(true);

      const res2 = await request(app).get('/api/notifications/vapid-public-key');
      expect(res2.status).toBe(200);
      expect(res2.body.success).toBe(true);
    });
  });
});
