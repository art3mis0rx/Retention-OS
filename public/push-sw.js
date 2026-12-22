/* Background Web Push listener for Recall OS (imported by Workbox service worker). */

function normalizePushUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed.slice(0, 200);
}

function buildDisplayTitle(payload) {
  const rawTitle =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim().slice(0, 140)
      : 'Recall OS Update';
  const topic =
    typeof payload.topic === 'string' && payload.topic.trim()
      ? payload.topic.trim().slice(0, 48)
      : '';
  const priority =
    payload.priority === 'urgent'
      ? 'URGENT'
      : payload.priority === 'important'
        ? 'Important'
        : '';

  // If the server already prefixed the topic/priority into title, keep it clean without duplicating
  if (rawTitle.includes(' — ') || rawTitle.startsWith('URGENT ·') || rawTitle.startsWith('Important ·')) {
    return rawTitle;
  }

  const labelParts = [];
  if (priority && (!topic || !topic.toLowerCase().includes(priority.toLowerCase()))) {
    labelParts.push(priority);
  }
  if (topic) {
    labelParts.push(topic);
  }

  if (labelParts.length === 0) {
    return rawTitle;
  }
  return `${labelParts.join(' · ')} — ${rawTitle}`.slice(0, 140);
}

function buildDisplayBody(payload) {
  if (typeof payload.body === 'string' && payload.body.trim()) {
    return payload.body.replace(/\r\n/g, '\n').trim().slice(0, 500);
  }
  return 'Open Recall OS to read the full update.';
}

async function showSafeNotification(title, body, targetUrl, tag, isUrgent, timestamp, topic) {
  const richOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    timestamp,
    renotify: true,
    requireInteraction: isUrgent,
    vibrate: isUrgent ? [200, 100, 200] : [100, 50, 100],
    actions: [{ action: 'open', title: 'Open Recall OS' }],
    data: { url: targetUrl, topic },
  };
  try {
    await self.registration.showNotification(title, richOptions);
  } catch {
    // Fallback for mobile browsers that reject actions/vibrate/timestamp options
    await self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
      data: { url: targetUrl },
    });
  }
}

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json() || {};
    } catch {
      try {
        payload = { body: event.data.text() };
      } catch {
        payload = {};
      }
    }
  }

  const title = buildDisplayTitle(payload);
  const body = buildDisplayBody(payload);
  const targetUrl = normalizePushUrl(payload.url);
  const tag =
    typeof payload.tag === 'string' && payload.tag.trim()
      ? payload.tag.trim().slice(0, 64)
      : 'recall-os-announcement';
  const isUrgent = payload.priority === 'urgent';
  const timestamp =
    typeof payload.timestamp === 'number' && Number.isFinite(payload.timestamp)
      ? payload.timestamp
      : Date.now();
  const topic = typeof payload.topic === 'string' ? payload.topic : '';

  event.waitUntil(
    showSafeNotification(title, body, targetUrl, tag, isUrgent, timestamp, topic),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = normalizePushUrl(event.notification?.data?.url);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          return client.focus().then((focused) => {
            if (focused && 'navigate' in focused && targetUrl !== '/') {
              return focused.navigate(targetUrl).catch(() => focused);
            }
            return focused;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
