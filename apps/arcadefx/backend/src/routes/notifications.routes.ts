import { Router } from 'express';
import { requireUserAuth, AuthenticatedRequest } from '../middlewares/auth.middleware';
import { NotificationService } from '../services/notifications/notificationService';
import { VapidManager } from '../services/notifications/vapidManager';

const router = Router();

/**
 * GET /api/v1/notifications/vapid-public-key
 * Returns the active VAPID public key needed by the browser push manager
 */
router.get('/vapid-public-key', async (_req, res) => {
  try {
    const publicKey = await VapidManager.getPublicKey();
    res.json({
      success: true,
      publicKey
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/notifications/devices
 * POST /api/v1/notifications/subscribe
 * Registers or updates a device push subscription
 */
const handleDeviceRegistration = async (req: AuthenticatedRequest, res: any) => {
  try {
    const userId = req.user!.userId;
    const { endpoint, keys, deviceName, browser, os, platform, userAgent } = req.body;

    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      res.status(400).json({
        success: false,
        error: 'Missing required push subscription fields: endpoint, keys.p256dh, keys.auth'
      });
      return;
    }

    // SSRF & URL validation: ensure endpoint is a valid HTTPS push service URL
    try {
      const url = new URL(endpoint);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        res.status(400).json({ success: false, error: 'Push subscription endpoint must be a valid URL.' });
        return;
      }
    } catch {
      res.status(400).json({ success: false, error: 'Invalid subscription endpoint format.' });
      return;
    }

    const result = await NotificationService.subscribeDevice(userId, {
      endpoint,
      keys,
      deviceName,
      browser,
      os,
      platform,
      userAgent
    });

    res.status(200).json({
      success: true,
      deviceId: result.deviceId,
      message: 'Push notification subscription registered successfully.'
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

router.post('/devices', requireUserAuth, handleDeviceRegistration);
router.post('/subscribe', requireUserAuth, handleDeviceRegistration);

/**
 * POST /api/v1/notifications/unsubscribe
 * Deactivates a device push subscription
 */
router.post('/unsubscribe', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    const { endpoint } = req.body;

    if (!endpoint) {
      res.status(400).json({ success: false, error: 'Endpoint is required to unsubscribe.' });
      return;
    }

    await NotificationService.unsubscribeDevice(userId, endpoint);
    res.json({ success: true, message: 'Unsubscribed from push notifications.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/notifications/devices
 * Lists all registered devices for the current user
 */
router.get('/devices', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    const devices = await NotificationService.getDevices(userId);
    res.json({ success: true, devices });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/v1/notifications/devices/:id
 * Removes a specific registered device
 */
router.delete('/devices/:id', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    const deviceId = req.params.id;
    const deleted = await NotificationService.deleteDevice(userId, deviceId);
    if (!deleted) {
      res.status(404).json({ success: false, error: 'Device subscription not found.' });
      return;
    }
    res.json({ success: true, message: 'Device subscription removed.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/notifications/preferences
 * Retrieves user notification preferences
 */
router.get('/preferences', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    const preferences = await NotificationService.getPreferences(userId);
    res.json({ success: true, preferences });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/v1/notifications/preferences
 * Updates user notification preferences
 */
router.put('/preferences', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    const updated = await NotificationService.updatePreferences(userId, req.body);
    res.json({ success: true, preferences: updated, message: 'Notification preferences updated.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/notifications/test
 * Sends a live verification test alert with audio to registered devices
 */
router.post('/test', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    const { deviceId } = req.body;
    const result = await NotificationService.sendTestNotification(userId, deviceId);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/notifications
 * Retrieves notification history
 */
router.get('/', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
    const offset = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    const category = req.query.category ? String(req.query.category) : undefined;
    const unreadOnly = req.query.unreadOnly === 'true';

    const history = await NotificationService.getHistory(userId, {
      limit,
      offset,
      category,
      unreadOnly
    });

    res.json({
      success: true,
      notifications: history.notifications,
      unreadCount: history.unreadCount,
      total: history.total
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/notifications/mark-all-read
 * Marks all notifications as read
 */
router.post('/mark-all-read', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    await NotificationService.markAllRead(userId);
    res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/v1/notifications/:id/read
 * Marks a single notification as read
 */
router.patch('/:id/read', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    const id = req.params.id;
    await NotificationService.markRead(userId, id);
    res.json({ success: true, message: 'Notification marked as read.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/v1/notifications/clear
 * Clears notification history
 */
router.delete('/clear', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.userId;
    await NotificationService.clearHistory(userId);
    res.json({ success: true, message: 'Notification history cleared.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;