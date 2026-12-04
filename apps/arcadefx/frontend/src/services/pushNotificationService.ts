import { soundEngine, NotificationSoundType } from './soundEngine';

/**
 * Converts a base64url string to a Uint8Array suitable for pushManager.subscribe applicationServerKey
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Detects browser and OS names for descriptive device registration
 */
function detectDeviceMetadata(): { browser: string; os: string; platform: string; deviceName: string } {
  const ua = navigator.userAgent;
  let browser = 'Unknown Browser';
  let os = 'Unknown OS';

  // OS detection
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  // Browser detection
  if (/Edg/i.test(ua)) browser = 'Microsoft Edge';
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/Chrome/i.test(ua) && !/Edg/i.test(ua)) browser = 'Google Chrome';
  else if (/Firefox/i.test(ua)) browser = 'Mozilla Firefox';
  else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = 'Apple Safari';

  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const platform = isMobile ? 'mobile' : 'desktop';
  const deviceName = `${browser} on ${os}`;

  return { browser, os, platform, deviceName };
}

export class PushNotificationService {
  private static foregroundListenerInitialized = false;

  /**
   * Checks if the current browser environment supports Service Workers and the Push API
   */
  static isPushSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
  }

  /**
   * Returns current browser Notification permission status
   */
  static getPermissionStatus(): NotificationPermission | 'unsupported' {
    if (!this.isPushSupported()) return 'unsupported';
    return Notification.permission;
  }

  /**
   * Requests permission and subscribes device to push notifications
   */
  static async subscribeDevice(apiClient: any): Promise<{ success: boolean; deviceId?: string; error?: string }> {
    if (!this.isPushSupported()) {
      return { success: false, error: 'Web Push is not supported on this browser or platform.' };
    }

    try {
      // 1. Request browser permission following direct user interaction
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        return {
          success: false,
          error: permission === 'denied'
            ? 'Notifications were blocked. Please enable permissions in your browser site settings.'
            : 'Notification permission request was dismissed.'
        };
      }

      // 2. Obtain active Service Worker registration
      const registration = await navigator.serviceWorker.ready;
      if (!registration.pushManager) {
        return { success: false, error: 'PushManager is unavailable on the Service Worker.' };
      }

      // 3. Fetch VAPID Public Key from backend API
      const vapidRes = await apiClient.getVapidPublicKey();
      if (!vapidRes?.publicKey) {
        throw new Error('Failed to retrieve VAPID public key from backend server.');
      }

      const applicationServerKey = urlBase64ToUint8Array(vapidRes.publicKey);

      // 4. Subscribe to browser push service
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as unknown as BufferSource
      });

      const subJson = subscription.toJSON();
      if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
        throw new Error('Push subscription failed to provide valid endpoint or authentication keys.');
      }

      // 5. Register subscription with ArcadeFX backend
      const meta = detectDeviceMetadata();
      const backendRes = await apiClient.subscribePushDevice({
        endpoint: subJson.endpoint,
        keys: subJson.keys,
        deviceName: meta.deviceName,
        browser: meta.browser,
        os: meta.os,
        platform: meta.platform,
        userAgent: navigator.userAgent
      });

      // 6. Initialize audio context & trigger welcome sound
      soundEngine.play('EXECUTION', true);

      // 7. Initialize foreground message listener
      this.initForegroundListener();

      return {
        success: true,
        deviceId: backendRes?.deviceId
      };
    } catch (err: any) {
      console.error('[PushNotificationService] Subscription error:', err);
      return {
        success: false,
        error: err.message || 'Failed to activate web push notifications.'
      };
    }
  }

  /**
   * Unsubscribes current device from push notifications
   */
  static async unsubscribeDevice(apiClient: any): Promise<{ success: boolean; error?: string }> {
    if (!this.isPushSupported()) return { success: true };

    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        await apiClient.unsubscribePushDevice(subscription.endpoint);
        await subscription.unsubscribe();
      }

      return { success: true };
    } catch (err: any) {
      console.error('[PushNotificationService] Unsubscribe error:', err);
      return { success: false, error: err.message };
    }
  }

  /**
   * Listens for push messages received while the tab is active in the foreground
   */
  static initForegroundListener(onNotificationReceived?: (payload: any) => void): void {
    if (this.foregroundListenerInitialized || typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;

    this.foregroundListenerInitialized = true;

    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data;
      if (data && data.type === 'ARCADE_FX_PUSH_RECEIVED' && data.payload) {
        const payload = data.payload;
        // Play corresponding foreground synthesized audio chime
        const soundType = (payload.soundType || payload.sound || 'SYSTEM') as NotificationSoundType;
        soundEngine.play(soundType);

        if (onNotificationReceived) {
          onNotificationReceived(payload);
        }
      }
    });
  }
}
