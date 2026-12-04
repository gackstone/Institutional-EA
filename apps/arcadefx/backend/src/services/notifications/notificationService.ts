import crypto from 'crypto';
import { getDatabase } from '../../db/db';
import { WebPushDispatcher, PushNotificationPayload } from './webPushDispatcher';
import { NotificationDeduplication } from './notificationDeduplication';

export interface DeviceSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceName?: string;
  browser?: string;
  os?: string;
  platform?: string;
  userAgent?: string;
}

export interface UserNotificationPreferences {
  userId: string;
  pushEnabled: boolean;
  soundEnabled: boolean;
  tradingSignals: boolean;
  tradeExecuted: boolean;
  takeProfitHit: boolean;
  stopLossHit: boolean;
  positionClosed: boolean;
  riskWarnings: boolean;
  marketHighImpact: boolean;
  marketUsdReleases: boolean;
  marketGoldAlerts: boolean;
  systemConnectionLoss: boolean;
  systemConnectionRestored: boolean;
  systemBotDisconnect: boolean;
  systemMaintenance: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface DispatchNotificationOptions {
  userId: string;
  title: string;
  message: string;
  category?: 'TRADING' | 'MARKET' | 'SYSTEM' | 'RISK';
  priority?: 'CRITICAL' | 'HIGH' | 'NORMAL' | 'SILENT';
  sound?: 'SIGNAL' | 'EXECUTION' | 'TP_SL' | 'RISK' | 'MARKET' | 'SYSTEM';
  targetUrl?: string;
  dedupKey?: string;
  data?: Record<string, any>;
}

export class NotificationService {
  /**
   * Registers or updates a device push subscription
   */
  static async subscribeDevice(
    userId: string,
    input: DeviceSubscriptionInput
  ): Promise<{ success: boolean; deviceId: string }> {
    if (!input.endpoint || !input.keys?.p256dh || !input.keys?.auth) {
      throw new Error('Invalid push subscription: endpoint, p256dh, and auth are mandatory.');
    }

    const db = getDatabase();
    const existing = await db.get<{ id: string }>(
      'SELECT id FROM push_subscriptions WHERE endpoint = ?',
      [input.endpoint]
    );

    const deviceId = existing?.id || `dev-${crypto.randomUUID()}`;
    const deviceName = input.deviceName || `${input.browser || 'Web Browser'} on ${input.os || 'Device'}`;

    await db.run(
      `INSERT INTO push_subscriptions 
        (id, user_id, endpoint, p256dh, auth, device_name, browser, os, platform, user_agent, is_active, last_used_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (endpoint) DO UPDATE SET
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        device_name = excluded.device_name,
        browser = excluded.browser,
        os = excluded.os,
        platform = excluded.platform,
        user_agent = excluded.user_agent,
        is_active = 1,
        last_used_at = CURRENT_TIMESTAMP`,
      [
        deviceId,
        userId,
        input.endpoint,
        input.keys.p256dh,
        input.keys.auth,
        deviceName,
        input.browser || 'Unknown Browser',
        input.os || 'Unknown OS',
        input.platform || 'web',
        input.userAgent || ''
      ]
    );

    // Also ensure default preferences are initialized for user
    await this.getPreferences(userId);

    console.log(`[NotificationService] Subscribed device [${deviceId}] for user [${userId}] (${deviceName})`);
    return { success: true, deviceId };
  }

  /**
   * Unsubscribes a device by push endpoint
   */
  static async unsubscribeDevice(userId: string, endpoint: string): Promise<boolean> {
    const db = getDatabase();
    await db.run(
      'UPDATE push_subscriptions SET is_active = 0 WHERE user_id = ? AND endpoint = ?',
      [userId, endpoint]
    );
    return true;
  }

  /**
   * Lists all active registered devices for a user
   */
  static async getDevices(userId: string): Promise<any[]> {
    const db = getDatabase();
    const rows = await db.query(
      `SELECT id, device_name, browser, os, platform, is_active, last_used_at, created_at 
       FROM push_subscriptions 
       WHERE user_id = ? AND is_active = 1 
       ORDER BY last_used_at DESC`,
      [userId]
    );

    return rows.map((r) => ({
      id: r.id,
      deviceName: r.device_name,
      browser: r.browser,
      os: r.os,
      platform: r.platform,
      lastUsedAt: r.last_used_at,
      createdAt: r.created_at
    }));
  }

  /**
   * Deletes a registered device
   */
  static async deleteDevice(userId: string, deviceId: string): Promise<boolean> {
    const db = getDatabase();
    const res = await db.run(
      'DELETE FROM push_subscriptions WHERE id = ? AND user_id = ?',
      [deviceId, userId]
    );
    return res.changes > 0;
  }

  /**
   * Retrieves notification preferences for a user
   */
  static async getPreferences(userId: string): Promise<UserNotificationPreferences> {
    const db = getDatabase();
    const row = await db.get<any>(
      'SELECT * FROM user_notification_preferences WHERE user_id = ?',
      [userId]
    );

    if (row) {
      return {
        userId: row.user_id,
        pushEnabled: Boolean(row.push_enabled),
        soundEnabled: Boolean(row.sound_enabled),
        tradingSignals: Boolean(row.trading_signals),
        tradeExecuted: Boolean(row.trade_executed),
        takeProfitHit: Boolean(row.take_profit_hit),
        stopLossHit: Boolean(row.stop_loss_hit),
        positionClosed: Boolean(row.position_closed),
        riskWarnings: Boolean(row.risk_warnings),
        marketHighImpact: Boolean(row.market_high_impact),
        marketUsdReleases: Boolean(row.market_usd_releases),
        marketGoldAlerts: Boolean(row.market_gold_alerts),
        systemConnectionLoss: Boolean(row.system_connection_loss),
        systemConnectionRestored: Boolean(row.system_connection_restored),
        systemBotDisconnect: Boolean(row.system_bot_disconnect),
        systemMaintenance: Boolean(row.system_maintenance),
        quietHoursEnabled: Boolean(row.quiet_hours_enabled),
        quietHoursStart: row.quiet_hours_start || '22:00',
        quietHoursEnd: row.quiet_hours_end || '07:00'
      };
    }

    // Default preferences
    const defaults: UserNotificationPreferences = {
      userId,
      pushEnabled: true,
      soundEnabled: true,
      tradingSignals: true,
      tradeExecuted: true,
      takeProfitHit: true,
      stopLossHit: true,
      positionClosed: true,
      riskWarnings: true,
      marketHighImpact: true,
      marketUsdReleases: true,
      marketGoldAlerts: true,
      systemConnectionLoss: true,
      systemConnectionRestored: true,
      systemBotDisconnect: true,
      systemMaintenance: true,
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00'
    };

    await db.run(
      `INSERT OR IGNORE INTO user_notification_preferences 
        (user_id, push_enabled, sound_enabled, trading_signals, trade_executed, take_profit_hit, stop_loss_hit,
         position_closed, risk_warnings, market_high_impact, market_usd_releases, market_gold_alerts,
         system_connection_loss, system_connection_restored, system_bot_disconnect, system_maintenance,
         quiet_hours_enabled, quiet_hours_start, quiet_hours_end)
       VALUES (?, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, '22:00', '07:00')`,
      [userId]
    );

    return defaults;
  }

  /**
   * Updates user notification preferences
   */
  static async updatePreferences(
    userId: string,
    prefs: Partial<UserNotificationPreferences>
  ): Promise<UserNotificationPreferences> {
    const current = await this.getPreferences(userId);
    const updated: UserNotificationPreferences = { ...current, ...prefs };
    const db = getDatabase();

    await db.run(
      `INSERT INTO user_notification_preferences 
        (user_id, push_enabled, sound_enabled, trading_signals, trade_executed, take_profit_hit, stop_loss_hit,
         position_closed, risk_warnings, market_high_impact, market_usd_releases, market_gold_alerts,
         system_connection_loss, system_connection_restored, system_bot_disconnect, system_maintenance,
         quiet_hours_enabled, quiet_hours_start, quiet_hours_end, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id) DO UPDATE SET
        push_enabled = excluded.push_enabled,
        sound_enabled = excluded.sound_enabled,
        trading_signals = excluded.trading_signals,
        trade_executed = excluded.trade_executed,
        take_profit_hit = excluded.take_profit_hit,
        stop_loss_hit = excluded.stop_loss_hit,
        position_closed = excluded.position_closed,
        risk_warnings = excluded.risk_warnings,
        market_high_impact = excluded.market_high_impact,
        market_usd_releases = excluded.market_usd_releases,
        market_gold_alerts = excluded.market_gold_alerts,
        system_connection_loss = excluded.system_connection_loss,
        system_connection_restored = excluded.system_connection_restored,
        system_bot_disconnect = excluded.system_bot_disconnect,
        system_maintenance = excluded.system_maintenance,
        quiet_hours_enabled = excluded.quiet_hours_enabled,
        quiet_hours_start = excluded.quiet_hours_start,
        quiet_hours_end = excluded.quiet_hours_end,
        updated_at = CURRENT_TIMESTAMP`,
      [
        userId,
        updated.pushEnabled ? 1 : 0,
        updated.soundEnabled ? 1 : 0,
        updated.tradingSignals ? 1 : 0,
        updated.tradeExecuted ? 1 : 0,
        updated.takeProfitHit ? 1 : 0,
        updated.stopLossHit ? 1 : 0,
        updated.positionClosed ? 1 : 0,
        updated.riskWarnings ? 1 : 0,
        updated.marketHighImpact ? 1 : 0,
        updated.marketUsdReleases ? 1 : 0,
        updated.marketGoldAlerts ? 1 : 0,
        updated.systemConnectionLoss ? 1 : 0,
        updated.systemConnectionRestored ? 1 : 0,
        updated.systemBotDisconnect ? 1 : 0,
        updated.systemMaintenance ? 1 : 0,
        updated.quietHoursEnabled ? 1 : 0,
        updated.quietHoursStart,
        updated.quietHoursEnd
      ]
    );

    return updated;
  }

  /**
   * Determines if quiet hours are currently in effect for user
   */
  private static isInQuietHours(start: string, end: string): boolean {
    try {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      const [startH, startM] = start.split(':').map(Number);
      const [endH, endM] = end.split(':').map(Number);

      const startMinutes = startH * 60 + startM;
      const endMinutes = endH * 60 + endM;

      if (startMinutes < endMinutes) {
        return currentMinutes >= startMinutes && currentMinutes < endMinutes;
      } else {
        // Crosses midnight (e.g. 22:00 to 07:00)
        return currentMinutes >= startMinutes || currentMinutes < endMinutes;
      }
    } catch {
      return false;
    }
  }

  /**
   * Dispatches a notification across stored database history and registered push devices
   */
  static async dispatch(
    options: DispatchNotificationOptions
  ): Promise<{ deliveredCount: number; notificationId: string; suppressed?: boolean; reason?: string }> {
    const {
      userId,
      title,
      message,
      category = 'SYSTEM',
      priority = 'NORMAL',
      sound = 'SYSTEM',
      targetUrl = '/bot',
      dedupKey,
      data = {}
    } = options;

    // 1. Business suppression check (e.g. routine rejected orders suppressed by default)
    const suppressionCheck = NotificationDeduplication.shouldSuppressRoutineAlert(
      category,
      title,
      message,
      priority
    );
    if (suppressionCheck.suppress) {
      return {
        deliveredCount: 0,
        notificationId: '',
        suppressed: true,
        reason: suppressionCheck.reason
      };
    }

    // 2. Deduplication check
    const computedKey = NotificationDeduplication.computeKey(category, title, message, dedupKey);
    if (NotificationDeduplication.isDuplicate(computedKey)) {
      return {
        deliveredCount: 0,
        notificationId: '',
        suppressed: true,
        reason: 'Duplicate notification suppressed within rolling window.'
      };
    }

    // 3. User Preference check
    const prefs = await this.getPreferences(userId);
    if (!prefs.pushEnabled && priority !== 'CRITICAL') {
      return {
        deliveredCount: 0,
        notificationId: '',
        suppressed: true,
        reason: 'User has disabled push notifications.'
      };
    }

    // Category specific preference check
    if (category === 'TRADING' && !prefs.tradeExecuted && !prefs.tradingSignals && priority !== 'CRITICAL') {
      return { deliveredCount: 0, notificationId: '', suppressed: true, reason: 'Trading alerts disabled by user.' };
    }
    if (category === 'MARKET' && !prefs.marketHighImpact && !prefs.marketGoldAlerts && priority !== 'CRITICAL') {
      return { deliveredCount: 0, notificationId: '', suppressed: true, reason: 'Market alerts disabled by user.' };
    }
    if (category === 'SYSTEM' && !prefs.systemConnectionLoss && !prefs.systemBotDisconnect && priority !== 'CRITICAL') {
      return { deliveredCount: 0, notificationId: '', suppressed: true, reason: 'System alerts disabled by user.' };
    }

    // Quiet hours check (critical alerts always bypass quiet hours)
    if (prefs.quietHoursEnabled && priority !== 'CRITICAL') {
      if (this.isInQuietHours(prefs.quietHoursStart, prefs.quietHoursEnd)) {
        return { deliveredCount: 0, notificationId: '', suppressed: true, reason: 'Quiet hours active.' };
      }
    }

    // 4. Record notification in database
    const notificationId = `notif-${crypto.randomUUID()}`;
    const db = getDatabase();

    await db.run(
      `INSERT INTO notifications 
        (id, user_id, title, message, type, category, priority, sound_type, delivery_status, target_url, dedup_key, data_json, is_read, link, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, CURRENT_TIMESTAMP)`,
      [
        notificationId,
        userId,
        title,
        message,
        category,
        category,
        priority,
        sound,
        'QUEUED',
        targetUrl,
        computedKey,
        JSON.stringify(data),
        targetUrl
      ]
    );

    // 5. Query active push subscriptions for user
    const subscriptions = await db.query<{ id: string; endpoint: string; p256dh: string; auth: string }>(
      'SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? AND is_active = 1',
      [userId]
    );

    if (subscriptions.length === 0) {
      await db.run('UPDATE notifications SET delivery_status = ? WHERE id = ?', ['DELIVERED', notificationId]);
      return { deliveredCount: 0, notificationId };
    }

    const payload: PushNotificationPayload = {
      id: notificationId,
      title,
      message,
      category,
      priority,
      sound: prefs.soundEnabled ? sound : undefined,
      targetUrl,
      timestamp: Date.now(),
      data
    };

    // 6. Asynchronous dispatch across registered devices
    let acceptedCount = 0;
    const deadSubscriptionIds: string[] = [];

    // Run without blocking
    Promise.allSettled(
      subscriptions.map(async (sub) => {
        const result = await WebPushDispatcher.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload
        );

        if (result.success) {
          acceptedCount++;
          await db.run('UPDATE push_subscriptions SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [sub.id]);
        } else if (result.expired) {
          console.log(`[NotificationService] Pruning expired push subscription [${sub.id}]`);
          deadSubscriptionIds.push(sub.id);
        }
      })
    ).then(async () => {
      // Cleanup dead endpoints
      for (const id of deadSubscriptionIds) {
        await db.run('DELETE FROM push_subscriptions WHERE id = ?', [id]);
      }

      await db.run('UPDATE notifications SET delivery_status = ? WHERE id = ?', [
        acceptedCount > 0 ? 'DELIVERED' : 'FAILED',
        notificationId
      ]);
    }).catch((err) => {
      console.error(`[NotificationService] Async push dispatch error:`, err);
    });

    return {
      deliveredCount: subscriptions.length,
      notificationId
    };
  }

  /**
   * Dispatches a real test push notification to user's registered devices
   */
  static async sendTestNotification(
    userId: string,
    targetDeviceId?: string
  ): Promise<{ success: boolean; notificationId: string; devicesCount: number; message: string }> {
    const db = getDatabase();
    let query = 'SELECT id, endpoint, p256dh, auth, device_name FROM push_subscriptions WHERE user_id = ? AND is_active = 1';
    const params: any[] = [userId];

    if (targetDeviceId) {
      query += ' AND id = ?';
      params.push(targetDeviceId);
    }

    const devices = await db.query<any>(query, params);
    if (devices.length === 0) {
      return {
        success: false,
        notificationId: '',
        devicesCount: 0,
        message: 'No registered push devices found. Please enable browser notifications first.'
      };
    }

    const notificationId = `test-${crypto.randomUUID()}`;
    const payload: PushNotificationPayload = {
      id: notificationId,
      title: 'ArcadeFX Alert: System Verification Active',
      message: 'Browser push notifications and audible sound alerts are configured successfully.',
      category: 'SYSTEM',
      priority: 'HIGH',
      sound: 'EXECUTION',
      targetUrl: '/bot',
      timestamp: Date.now(),
      data: { isTest: true }
    };

    let delivered = 0;
    for (const dev of devices) {
      const res = await WebPushDispatcher.sendNotification(
        { endpoint: dev.endpoint, keys: { p256dh: dev.p256dh, auth: dev.auth } },
        payload
      );
      if (res.success) delivered++;
    }

    // Save in notification history as well
    await db.run(
      `INSERT INTO notifications 
        (id, user_id, title, message, type, category, priority, sound_type, delivery_status, target_url, is_read, link, created_at)
       VALUES (?, ?, ?, ?, 'SYSTEM', 'SYSTEM', 'HIGH', 'EXECUTION', 'DELIVERED', '/bot', 0, '/bot', CURRENT_TIMESTAMP)`,
      [notificationId, userId, payload.title, payload.message]
    );

    return {
      success: true,
      notificationId,
      devicesCount: devices.length,
      message: `Test notification sent to ${devices.length} registered device(s).`
    };
  }

  /**
   * Retrieves notification history
   */
  static async getHistory(
    userId: string,
    options: { limit?: number; offset?: number; category?: string; unreadOnly?: boolean } = {}
  ): Promise<{ notifications: any[]; unreadCount: number; total: number }> {
    const db = getDatabase();
    const limit = options.limit ?? 50;
    const offset = options.offset ?? 0;

    let whereClause = 'WHERE user_id = ?';
    const params: any[] = [userId];

    if (options.category && options.category !== 'ALL') {
      whereClause += ' AND category = ?';
      params.push(options.category);
    }

    if (options.unreadOnly) {
      whereClause += ' AND is_read = 0';
    }

    const rows = await db.query(
      `SELECT id, title, message, type, category, priority, sound_type, delivery_status, target_url, is_read, link, created_at 
       FROM notifications 
       ${whereClause} 
       ORDER BY created_at DESC 
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const unreadCountRow = await db.get<{ count: number }>(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0',
      [userId]
    );

    const totalRow = await db.get<{ count: number }>(
      `SELECT COUNT(*) as count FROM notifications ${whereClause}`,
      params
    );

    return {
      notifications: rows.map((r) => ({
        id: r.id,
        title: r.title,
        message: r.message,
        type: r.type,
        category: r.category || 'SYSTEM',
        priority: r.priority || 'NORMAL',
        soundType: r.sound_type || 'SYSTEM',
        deliveryStatus: r.delivery_status || 'DELIVERED',
        targetUrl: r.target_url || r.link || '/bot',
        is_read: r.is_read,
        created_at: r.created_at
      })),
      unreadCount: unreadCountRow?.count || 0,
      total: totalRow?.count || 0
    };
  }

  /**
   * Marks a notification as read
   */
  static async markRead(userId: string, id: string): Promise<boolean> {
    const db = getDatabase();
    const res = await db.run(
      'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    return res.changes > 0;
  }

  /**
   * Marks all notifications as read for a user
   */
  static async markAllRead(userId: string): Promise<boolean> {
    const db = getDatabase();
    await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [userId]);
    return true;
  }

  /**
   * Clears notification history
   */
  static async clearHistory(userId: string): Promise<boolean> {
    const db = getDatabase();
    await db.run('DELETE FROM notifications WHERE user_id = ?', [userId]);
    return true;
  }
}
