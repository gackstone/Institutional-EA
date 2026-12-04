/**
 * ArcadeFX.live - Web Push & Background Notification Service Worker
 * Compatible with Android Chrome, Desktop Chrome, Edge, Firefox, and Safari 16.4+
 */

self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = {
        title: 'ArcadeFX Alert',
        message: event.data.text()
      };
    }
  }

  const title = data.title || 'ArcadeFX Market Alert';
  const targetUrl = data.targetUrl || (data.data && data.data.targetUrl) || '/bot';
  const category = data.category || (data.data && data.data.category) || 'SYSTEM';
  const priority = data.priority || (data.data && data.data.priority) || 'NORMAL';
  const soundType = data.sound || (data.data && data.data.sound) || 'SYSTEM';

  const notificationOptions = {
    body: data.message || 'Important update from ArcadeFX.live',
    icon: data.icon || '/pwa-192x192.png',
    badge: data.badge || '/favicon.png',
    tag: data.tag || `arcadefx-${category.toLowerCase()}-${Date.now()}`,
    data: {
      targetUrl,
      category,
      priority,
      soundType,
      notificationId: data.id || null,
      timestamp: data.timestamp || Date.now()
    },
    // Vibration pattern for mobile devices (long-short-long for critical, short-short for normal)
    vibrate: priority === 'CRITICAL' ? [300, 150, 300, 150, 450] : [150, 100, 150],
    renotify: true,
    requireInteraction: priority === 'CRITICAL'
  };

  // 1. Send postMessage to any active frontend tabs so they can play the high-fidelity synthesized audio
  const clientBroadcast = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        client.postMessage({
          type: 'ARCADE_FX_PUSH_RECEIVED',
          payload: {
            title,
            message: notificationOptions.body,
            category,
            priority,
            soundType,
            targetUrl,
            timestamp: Date.now()
          }
        });
      }
    });

  // 2. Display the system notification on OS / browser notification tray
  const showNotification = self.registration.showNotification(title, notificationOptions);

  event.waitUntil(Promise.all([clientBroadcast, showNotification]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const notifData = event.notification.data || {};
  let targetUrl = notifData.targetUrl || '/bot';

  // Ensure absolute URL if needed
  if (!targetUrl.startsWith('http')) {
    targetUrl = self.location.origin + targetUrl;
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a tab is already open, focus it and navigate
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return;
        }
      }
      // If no tab is open, open a new window
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

self.addEventListener('notificationclose', (event) => {
  // Can track dismiss metrics if needed
});

self.addEventListener('pushsubscriptionchange', (event) => {
  // When browser refreshes or expires push subscription, re-register
  event.waitUntil(
    self.registration.pushManager
      .subscribe(event.oldSubscription ? event.oldSubscription.options : { userVisibleOnly: true })
      .then((newSubscription) => {
        // Broadcast new subscription to active clients to sync with backend
        return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
          for (const client of clientList) {
            client.postMessage({
              type: 'ARCADE_FX_SUBSCRIPTION_REFRESHED',
              subscription: newSubscription.toJSON()
            });
          }
        });
      })
      .catch((err) => {
        console.warn('[push-sw] Push subscription refresh failed:', err);
      })
  );
});
