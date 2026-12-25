import type { User } from 'firebase/auth';
import type {
  DeveloperAnnouncementPriority,
  DeveloperAnnouncementScope,
  StreamId,
} from '../types';
import {
  deletePushSubscriptionInCloud,
  upsertPushSubscriptionInCloud,
} from './firestoreSync';

export interface PushServerStatus {
  enabled: boolean;
  publicKey: string | null;
}

export interface PushBroadcastResult {
  sent: number;
  failed: number;
  removed: number;
  totalMatched: number;
  lastErrorStatus?: number;
  lastError?: string;
}

export interface PushDeviceDiagnostics {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  swState: 'active' | 'installing' | 'missing' | 'unsupported';
  subscribed: boolean;
  endpointHost: string | null;
  keyMismatch: boolean;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    typeof crypto !== 'undefined' &&
    Boolean(crypto.subtle)
  );
}

export function isIosNonStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return !isStandalone;
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const bytes = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    bytes[i] = rawData.charCodeAt(i);
  }
  return bytes.buffer;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function normalizeBase64UrlKey(key: string): string {
  return key.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').trim();
}

function doesSubscriptionMatchServerKey(sub: PushSubscription, serverPublicKey: string): boolean {
  const existingBuf = sub.options?.applicationServerKey;
  if (!existingBuf) return true;
  try {
    const existingBase64 = normalizeBase64UrlKey(arrayBufferToBase64Url(existingBuf));
    const serverBase64 = normalizeBase64UrlKey(serverPublicKey);
    return existingBase64 === serverBase64;
  } catch {
    return true;
  }
}

async function computePushSubId(endpoint: string): Promise<string> {
  const encoded = new TextEncoder().encode(endpoint);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `ps_${hex.slice(0, 32)}`;
}

export async function fetchPushServerStatus(): Promise<PushServerStatus> {
  try {
    const res = await fetch('/api/push/public-key', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return { enabled: false, publicKey: null };
    }
    const data = (await res.json()) as { enabled?: unknown; publicKey?: unknown };
    if (data.enabled === true && typeof data.publicKey === 'string' && data.publicKey.length > 20) {
      return { enabled: true, publicKey: data.publicKey };
    }
    return { enabled: false, publicKey: null };
  } catch {
    return { enabled: false, publicKey: null };
  }
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function getPushDeviceDiagnostics(
  serverPublicKey?: string | null,
): Promise<PushDeviceDiagnostics> {
  if (!isWebPushSupported()) {
    return {
      supported: false,
      permission: 'unsupported',
      swState: 'unsupported',
      subscribed: false,
      endpointHost: null,
      keyMismatch: false,
    };
  }
  const permission = Notification.permission;
  const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  const swState: PushDeviceDiagnostics['swState'] = !reg
    ? 'missing'
    : reg.active
      ? 'active'
      : 'installing';
  const sub = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
  let endpointHost: string | null = null;
  if (sub?.endpoint) {
    try {
      endpointHost = new URL(sub.endpoint).hostname;
    } catch {
      endpointHost = 'unknown';
    }
  }
  const keyMismatch =
    Boolean(sub && serverPublicKey) &&
    !doesSubscriptionMatchServerKey(sub as PushSubscription, serverPublicKey as string);
  return {
    supported: true,
    permission,
    swState,
    subscribed: Boolean(sub),
    endpointHost,
    keyMismatch,
  };
}

export async function sendLocalTestNotification(): Promise<void> {
  if (!isWebPushSupported()) {
    throw new Error('This browser does not support notifications.');
  }
  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Notifications are blocked for this site in Chrome settings.'
        : 'Notification permission was dismissed.',
    );
  }
  const reg = await navigator.serviceWorker.ready;
  await reg.update().catch(() => {});
  const options: NotificationOptions = {
    body: 'Local phone test works! If Server Test Push still fails, the issue is on Vercel/VAPID keys.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `recall-os-local-test-${Date.now()}`,
  };
  await reg.showNotification('Local Test — Recall OS Alerts Work', options);
}

export async function enablePushNotificationsForDevice(
  user: User,
  stream: StreamId,
  forceReset = false,
): Promise<{ refreshedKey: boolean }> {
  if (!isWebPushSupported()) {
    throw new Error('This browser does not support push notifications.');
  }

  const serverStatus = await fetchPushServerStatus();
  if (!serverStatus.enabled || !serverStatus.publicKey) {
    throw new Error('Push notifications are not configured on the server yet.');
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Notifications are blocked in your browser settings.'
        : 'Notification permission was dismissed.',
    );
  }

  const reg = await navigator.serviceWorker.ready;
  await reg.update().catch(() => {});

  let sub = await reg.pushManager.getSubscription();
  let refreshedKey = false;
  if (sub && (forceReset || !doesSubscriptionMatchServerKey(sub, serverStatus.publicKey))) {
    const oldSubId = await computePushSubId(sub.endpoint);
    await sub.unsubscribe().catch(() => {});
    await deletePushSubscriptionInCloud(oldSubId).catch(() => {});
    sub = null;
    refreshedKey = true;
  }

  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(serverStatus.publicKey),
    });
  }

  const p256dhBuf = sub.getKey('p256dh');
  const authBuf = sub.getKey('auth');
  if (!p256dhBuf || !authBuf) {
    throw new Error('Browser did not return valid push encryption keys.');
  }

  const subId = await computePushSubId(sub.endpoint);
  await upsertPushSubscriptionInCloud(user, stream, {
    subId,
    endpoint: sub.endpoint,
    p256dh: arrayBufferToBase64Url(p256dhBuf),
    auth: arrayBufferToBase64Url(authBuf),
  });
  return { refreshedKey };
}

export async function disablePushNotificationsForDevice(): Promise<void> {
  if (!isWebPushSupported()) return;
  const sub = await getActivePushSubscription();
  if (!sub) return;
  const subId = await computePushSubId(sub.endpoint);
  await sub.unsubscribe().catch(() => {
    // Proceed to remove cloud subscription record regardless
  });
  await deletePushSubscriptionInCloud(subId).catch(() => {
    // Ignore if already cleaned up server-side
  });
}

export const PUSH_TOPIC_PRESETS = [
  'Exam Update',
  'Sunday Drill',
  'Study Reminder',
  'Schedule Change',
  'New Feature',
  'Personal Note',
] as const;

const PUSH_STREAM_SHORT_LABELS: Record<string, string> = {
  'class-9': 'Class 9',
  'class-10': 'Class 10',
  'science-pcm': 'Science PCM',
  'science-pcb': 'Science PCB',
  'science-pcmb': 'Science PCMB',
  commerce: 'Commerce',
  humanities: 'Humanities',
  general: 'General',
};

export function resolvePushTopicLabel(params: {
  scope: DeveloperAnnouncementScope;
  targetStream?: StreamId | '';
  priority: DeveloperAnnouncementPriority;
  topic?: string;
}): string {
  const customTopic = (params.topic || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 40);
  const baseTopic =
    customTopic ||
    (params.scope === 'user'
      ? 'Personal'
      : params.scope === 'stream' && params.targetStream
        ? PUSH_STREAM_SHORT_LABELS[params.targetStream] || 'Stream Update'
        : 'Announcement');

  if (params.priority === 'urgent') {
    return baseTopic.toLowerCase().includes('urgent') ? baseTopic : `URGENT · ${baseTopic}`;
  }
  if (params.priority === 'important') {
    return baseTopic.toLowerCase().includes('important') ? baseTopic : `Important · ${baseTopic}`;
  }
  return baseTopic;
}

export function formatPushNotificationTitle(params: {
  scope: DeveloperAnnouncementScope;
  targetStream?: StreamId | '';
  priority: DeveloperAnnouncementPriority;
  topic?: string;
  title: string;
}): string {
  const topicLabel = resolvePushTopicLabel(params);
  const cleanTitle = params.title.replace(/[\r\n\t]+/g, ' ').trim();
  if (!cleanTitle) return topicLabel;
  return `${topicLabel} — ${cleanTitle}`.slice(0, 140);
}

export async function sendPushBroadcastByAdmin(
  adminUser: User,
  payload: {
    scope: DeveloperAnnouncementScope;
    targetStream?: StreamId | '';
    targetUid?: string;
    priority: DeveloperAnnouncementPriority;
    topic?: string;
    title: string;
    body: string;
  },
): Promise<PushBroadcastResult> {
  const idToken = await adminUser.getIdToken();
  const res = await fetch('/api/push/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<PushBroadcastResult> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not send push notification.');
  }
  return {
    sent: Number(data.sent || 0),
    failed: Number(data.failed || 0),
    removed: Number(data.removed || 0),
    totalMatched: Number(data.totalMatched || 0),
    ...(typeof data.lastErrorStatus === 'number' ? { lastErrorStatus: data.lastErrorStatus } : {}),
    ...(typeof data.lastError === 'string' && data.lastError ? { lastError: data.lastError } : {}),
  };
}

export async function sendTestPushToMyDevices(user: User): Promise<PushBroadcastResult> {
  const idToken = await user.getIdToken();
  const res = await fetch('/api/push/test', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
  });
  const data = (await res.json().catch(() => ({}))) as Partial<PushBroadcastResult> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not send test push notification.');
  }
  return {
    sent: Number(data.sent || 0),
    failed: Number(data.failed || 0),
    removed: Number(data.removed || 0),
    totalMatched: Number(data.totalMatched || 0),
    ...(typeof data.lastErrorStatus === 'number' ? { lastErrorStatus: data.lastErrorStatus } : {}),
    ...(typeof data.lastError === 'string' && data.lastError ? { lastError: data.lastError } : {}),
  };
}

