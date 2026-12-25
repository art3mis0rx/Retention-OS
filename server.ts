import express from 'express';
import fs from 'fs';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import * as webpush from 'web-push';
import { GoogleGenAI, Type } from '@google/genai';
import {
  WIDGET_TOKEN_REGEX,
  buildBacklogWidgetSvg,
  decodeFirestoreFieldsToWidgetPayload,
  parseChartQueryParams,
  type WidgetFeedPayload,
} from './src/utils/widgetChart';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const STREAM_LABELS: Record<string, string> = {
  'class-9': 'Class 9 Foundation (Science, Maths, Social Science, English, Hindi)',
  'class-10': 'Class 10 Boards (Science, Maths, Social Science, English, Hindi)',
  'science-pcm': 'Science (PCM — Physics, Chemistry, Mathematics)',
  'science-pcb': 'Science (PCB — Biology, Physics, Chemistry)',
  'science-pcmb': 'Science (PCMB — Physics, Chemistry, Mathematics, Biology)',
  commerce: 'Commerce (Accountancy, Economics, Business Studies, Commercial Law, Applied Maths)',
  humanities: 'Humanities / Arts (History, Political Science, Geography, Economics, English)',
  general: 'Competitive / General Studies (Quantitative Aptitude, Logical Reasoning, Verbal & English, General Awareness)',
};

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

function sanitizeShortText(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen) || fallback;
}

function sanitizeNotificationBody(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/\r\n/g, '\n')
    .replace(/\t+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLen);
}

function resolvePushTopicLabel(
  scope: string,
  targetStream: string,
  priority: string,
  rawTopic: string,
): string {
  const baseTopic =
    rawTopic ||
    (scope === 'user'
      ? 'Personal'
      : scope === 'stream'
        ? PUSH_STREAM_SHORT_LABELS[targetStream] || 'Stream Update'
        : 'Announcement');
  if (priority === 'urgent') {
    return baseTopic.toLowerCase().includes('urgent') ? baseTopic : `URGENT · ${baseTopic}`;
  }
  if (priority === 'important') {
    return baseTopic.toLowerCase().includes('important') ? baseTopic : `Important · ${baseTopic}`;
  }
  return baseTopic;
}

function createStudentAiClient(rawApiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: rawApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const WIDGET_CACHE_TTL_MS = 30_000;
const WIDGET_CACHE_MAX = 500;

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    if (
      typeof parsed.projectId === 'string' &&
      typeof parsed.firestoreDatabaseId === 'string' &&
      typeof parsed.apiKey === 'string' &&
      parsed.projectId &&
      parsed.firestoreDatabaseId &&
      parsed.apiKey
    ) {
      return {
        projectId: parsed.projectId,
        firestoreDatabaseId: parsed.firestoreDatabaseId,
        apiKey: parsed.apiKey,
      };
    }
    return null;
  } catch {
    return null;
  }
}

const firebaseConfig = loadFirebaseConfig();

function cleanEnvValue(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const VAPID_PUBLIC_KEY = cleanEnvValue(process.env.VAPID_PUBLIC_KEY);
const VAPID_PRIVATE_KEY = cleanEnvValue(process.env.VAPID_PRIVATE_KEY);
const RAW_VAPID_SUBJECT = cleanEnvValue(process.env.VAPID_SUBJECT);
const VAPID_SUBJECT =
  RAW_VAPID_SUBJECT.startsWith('mailto:') || RAW_VAPID_SUBJECT.startsWith('https://')
    ? RAW_VAPID_SUBJECT
    : RAW_VAPID_SUBJECT.includes('@')
      ? `mailto:${RAW_VAPID_SUBJECT}`
      : 'mailto:admin@recallos.app';

const PUSH_CONFIGURED = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
let pushInitialized = false;
if (PUSH_CONFIGURED) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    pushInitialized = true;
  } catch (err) {
    console.error(
      'Web Push initialization failed:',
      err instanceof Error ? err.message.slice(0, 120) : 'invalid VAPID keys',
    );
  }
}

const PUSH_SUB_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_PUSH_SCOPES = new Set(['all', 'stream', 'user']);
const ALLOWED_PUSH_STREAMS = new Set([
  'class-9',
  'class-10',
  'science-pcm',
  'science-pcb',
  'science-pcmb',
  'commerce',
  'humanities',
  'general',
]);
const ALLOWED_PUSH_PRIORITIES = new Set(['info', 'important', 'urgent']);

const ALLOWED_PUSH_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'web.push.apple.com',
  'push.apple.com',
  'notify.windows.com',
  'push.samsung.com',
  'push.opera.com',
];

function isSafePushEndpoint(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string' || rawUrl.length < 10 || rawUrl.length > 1024) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return false;
  }
  return ALLOWED_PUSH_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
}

interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseBearerToken(
  idToken: string,
): Promise<VerifiedFirebaseIdentity | null> {
  if (!firebaseConfig || !idToken || idToken.length < 50 || idToken.length > 4096) {
    return null;
  }
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };
    const user = json.users?.[0];
    if (!user || typeof user.localId !== 'string' || !user.localId) {
      return null;
    }
    return {
      uid: user.localId,
      email: typeof user.email === 'string' ? user.email.toLowerCase() : '',
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

interface StoredPushSub {
  id: string;
  ownerId: string;
  stream: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

function readFirestoreString(
  fields: Record<string, Record<string, unknown>> | undefined,
  key: string,
): string {
  const val = fields?.[key]?.stringValue;
  return typeof val === 'string' ? val : '';
}

async function readFirestoreErrorDetail(upstream: globalThis.Response): Promise<string> {
  try {
    const errJson = (await upstream.json()) as {
      error?: { status?: string; message?: string };
    };
    const code = typeof errJson?.error?.status === 'string' ? errJson.error.status : '';
    const msg =
      typeof errJson?.error?.message === 'string'
        ? errJson.error.message.replace(/[\r\n]+/g, ' ').slice(0, 140)
        : '';
    return [code, msg].filter(Boolean).join(': ');
  } catch {
    return '';
  }
}

async function listPushSubscriptionsViaRest(
  idToken: string,
  callerEmail: string,
): Promise<{ ok: true; subs: StoredPushSub[] } | { ok: false; status: number; error: string }> {
  if (!firebaseConfig) {
    return { ok: false, status: 503, error: 'Firebase configuration is unavailable.' };
  }
  const runQueryUrl =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
    `/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}` +
    `/documents:runQuery`;

  const upstream = await fetch(runQueryUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'pushSubscriptions' }],
        limit: 500,
      },
    }),
  });

  if (upstream.status === 401 || upstream.status === 403) {
    const detail = await readFirestoreErrorDetail(upstream);
    console.error('Admin pushSubscriptions query denied:', {
      status: upstream.status,
      detail: detail.slice(0, 140),
    });
    const isAdminEmail = callerEmail.toLowerCase() === 'abhisheknvs1744@gmail.com';
    return {
      ok: false,
      status: upstream.status === 401 ? 401 : 403,
      error: isAdminEmail
        ? `Firestore denied reading pushSubscribers (HTTP ${upstream.status}${detail ? ` — ${detail}` : ''}).`
        : 'Only the verified developer admin can send push broadcasts.',
    };
  }
  if (!upstream.ok) {
    return { ok: false, status: 502, error: 'Could not load push subscribers right now.' };
  }

  const rows = (await upstream.json()) as Array<{
    document?: {
      name?: string;
      fields?: Record<string, Record<string, unknown>>;
    };
  }>;

  const collected: StoredPushSub[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const d = row.document;
    if (!d) continue;
    const fullName = typeof d.name === 'string' ? d.name : '';
    const id = fullName.split('/').pop() || '';
    if (!PUSH_SUB_ID_REGEX.test(id)) continue;
    const ownerId = readFirestoreString(d.fields, 'ownerId');
    const stream = readFirestoreString(d.fields, 'stream');
    const endpoint = readFirestoreString(d.fields, 'endpoint');
    const p256dh = readFirestoreString(d.fields, 'p256dh');
    const auth = readFirestoreString(d.fields, 'auth');
    if (!ownerId || !endpoint || !p256dh || !auth) continue;
    collected.push({ id, ownerId, stream, endpoint, p256dh, auth });
  }

  return { ok: true, subs: collected };
}

async function deletePushSubscriptionViaRest(idToken: string, subId: string): Promise<void> {
  if (!firebaseConfig || !PUSH_SUB_ID_REGEX.test(subId)) return;
  const docUrl =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
    `/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}` +
    `/documents/pushSubscriptions/${encodeURIComponent(subId)}`;
  await fetch(docUrl, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  }).catch(() => {
    // Best-effort cleanup of expired subscription
  });
}

async function listOwnPushSubscriptionsViaRest(
  idToken: string,
  ownerId: string,
): Promise<{ ok: true; subs: StoredPushSub[] } | { ok: false; status: number; error: string }> {
  if (!firebaseConfig) {
    return { ok: false, status: 503, error: 'Firebase configuration is unavailable.' };
  }
  const runQueryUrl =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
    `/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}` +
    `/documents:runQuery`;

  const upstream = await fetch(runQueryUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'pushSubscriptions' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'ownerId' },
            op: 'EQUAL',
            value: { stringValue: ownerId },
          },
        },
        limit: 20,
      },
    }),
  });

  if (upstream.status === 401 || upstream.status === 403) {
    return {
      ok: false,
      status: 403,
      error: 'Please sign in with an approved account before testing push notifications.',
    };
  }
  if (!upstream.ok) {
    return { ok: false, status: 502, error: 'Could not read your device subscriptions.' };
  }

  const rows = (await upstream.json()) as Array<{
    document?: {
      name?: string;
      fields?: Record<string, Record<string, unknown>>;
    };
  }>;

  const collected: StoredPushSub[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const d = row.document;
    if (!d) continue;
    const fullName = typeof d.name === 'string' ? d.name : '';
    const id = fullName.split('/').pop() || '';
    if (!PUSH_SUB_ID_REGEX.test(id)) continue;
    const subOwnerId = readFirestoreString(d.fields, 'ownerId');
    if (subOwnerId !== ownerId) continue;
    const stream = readFirestoreString(d.fields, 'stream');
    const endpoint = readFirestoreString(d.fields, 'endpoint');
    const p256dh = readFirestoreString(d.fields, 'p256dh');
    const auth = readFirestoreString(d.fields, 'auth');
    if (!endpoint || !p256dh || !auth) continue;
    collected.push({ id, ownerId: subOwnerId, stream, endpoint, p256dh, auth });
  }
  return { ok: true, subs: collected };
}

const WIDGET_CHART_CACHE_MAX = 100;

const widgetCache = new Map<string, { expiresAt: number; payload: WidgetFeedPayload }>();
const widgetPngCache = new Map<string, { expiresAt: number; png: Buffer }>();

function setWidgetCacheEntry(token: string, payload: WidgetFeedPayload): void {
  if (widgetCache.size >= WIDGET_CACHE_MAX) {
    const oldestKey = widgetCache.keys().next().value;
    if (oldestKey) widgetCache.delete(oldestKey);
  }
  widgetCache.set(token, {
    expiresAt: Date.now() + WIDGET_CACHE_TTL_MS,
    payload,
  });
}

function setWidgetPngCacheEntry(key: string, png: Buffer): void {
  if (widgetPngCache.size >= WIDGET_CHART_CACHE_MAX) {
    const oldestKey = widgetPngCache.keys().next().value;
    if (oldestKey) widgetPngCache.delete(oldestKey);
  }
  widgetPngCache.set(key, {
    expiresAt: Date.now() + WIDGET_CACHE_TTL_MS,
    png,
  });
}

type WidgetLoadResult =
  | { ok: true; payload: WidgetFeedPayload }
  | { ok: false; status: number; error: string };

async function loadWidgetPayloadByToken(token: string): Promise<WidgetLoadResult> {
  if (!WIDGET_TOKEN_REGEX.test(token)) {
    return { ok: false, status: 400, error: 'Invalid widget feed token.' };
  }
  if (!firebaseConfig) {
    return { ok: false, status: 503, error: 'Widget feed service is not configured.' };
  }

  const cached = widgetCache.get(token);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: true, payload: cached.payload };
  }

  try {
    const firestoreUrl =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
      `/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}` +
      `/documents/widgetFeeds/${encodeURIComponent(token)}` +
      `?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

    const upstream = await fetch(firestoreUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (upstream.status === 404) {
      widgetCache.delete(token);
      return { ok: false, status: 404, error: 'Widget feed not found or disabled.' };
    }

    if (!upstream.ok) {
      return { ok: false, status: 502, error: 'Could not read widget feed right now.' };
    }

    const docJson = (await upstream.json()) as {
      fields?: Record<string, Record<string, unknown>>;
    };
    if (!docJson.fields || typeof docJson.fields !== 'object') {
      return { ok: false, status: 404, error: 'Widget feed is empty.' };
    }

    const payload = decodeFirestoreFieldsToWidgetPayload(docJson.fields);
    setWidgetCacheEntry(token, payload);
    return { ok: true, payload };
  } catch {
    return { ok: false, status: 502, error: 'Could not reach widget feed service.' };
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '1mb' }));

  // Exposes only the public VAPID key (never the private key)
  app.get('/api/push/public-key', (_req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (!pushInitialized || !VAPID_PUBLIC_KEY) {
      return res.json({ enabled: false, publicKey: null });
    }
    return res.json({ enabled: true, publicKey: VAPID_PUBLIC_KEY });
  });

  // Verified developer-only Web Push broadcast endpoint
  app.post('/api/push/send', async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    if (!pushInitialized) {
      return res.status(503).json({
        code: 'PUSH_NOT_CONFIGURED',
        error:
          'Web Push is not configured on the server yet. Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to environment variables.',
      });
    }

    const authHeader = req.header('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    const idToken = match?.[1]?.trim() || '';
    if (!idToken) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const identity = await verifyFirebaseBearerToken(idToken);
    if (!identity || !identity.emailVerified) {
      return res.status(401).json({ error: 'Invalid or unverified sign-in session.' });
    }

    const {
      scope = 'all',
      targetStream = '',
      targetUid = '',
      priority = 'info',
      topic = '',
      title = '',
      body = '',
    } = (req.body ?? {}) as Record<string, unknown>;

    const safeScope = typeof scope === 'string' && ALLOWED_PUSH_SCOPES.has(scope) ? scope : 'all';
    const safeStream = typeof targetStream === 'string' ? targetStream.trim() : '';
    const safeTargetUid = typeof targetUid === 'string' ? targetUid.trim() : '';
    const safePriority =
      typeof priority === 'string' && ALLOWED_PUSH_PRIORITIES.has(priority) ? priority : 'info';
    const safeTopic = sanitizeShortText(topic, 40);
    const safeTitle = sanitizeShortText(title, 120);
    const safeBody = sanitizeNotificationBody(body, 500);

    if (!safeTitle || !safeBody) {
      return res.status(400).json({ error: 'Both notification title and message are required.' });
    }
    if (safeScope === 'stream' && !ALLOWED_PUSH_STREAMS.has(safeStream)) {
      return res.status(400).json({ error: 'Select a valid target academic stream.' });
    }
    if (safeScope === 'user' && !PUSH_SUB_ID_REGEX.test(safeTargetUid)) {
      return res.status(400).json({ error: 'Select a valid target student.' });
    }

    // Read subscriptions with the caller's own Bearer ID token so Firestore's isAdmin() rule enforces access
    const subsRes = await listPushSubscriptionsViaRest(idToken, identity.email);
    if (!subsRes.ok) {
      return res.status(subsRes.status).json({ error: subsRes.error });
    }

    const matched = subsRes.subs.filter((sub) => {
      if (sub.ownerId === identity.uid && safeScope !== 'user') return false;
      if (safeScope === 'stream') return sub.stream === safeStream;
      if (safeScope === 'user') return sub.ownerId === safeTargetUid;
      return true;
    });

    const topicLabel = resolvePushTopicLabel(safeScope, safeStream, safePriority, safeTopic);
    const displayTitle = `${topicLabel} — ${safeTitle}`.slice(0, 140);

    const notificationPayload = JSON.stringify({
      title: displayTitle,
      topic: topicLabel,
      body: safeBody,
      priority: safePriority,
      timestamp: Date.now(),
      url: '/',
      tag: `recall-os-${safeScope}-${Date.now()}`,
    });

    let sent = 0;
    let failed = 0;
    let lastErrorStatus: number | undefined;
    let lastError: string | undefined;
    const staleIds: string[] = [];

    const batchSize = 15;
    for (let i = 0; i < matched.length; i += batchSize) {
      const slice = matched.slice(i, i + batchSize);
      const results = await Promise.allSettled(
        slice.map(async (sub) => {
          if (!isSafePushEndpoint(sub.endpoint)) {
            throw Object.assign(new Error('Disallowed push endpoint host'), { statusCode: 400 });
          }
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            notificationPayload,
            {
              TTL: 86400,
              urgency: safePriority === 'urgent' ? 'high' : 'normal',
            },
          );
          return sub.id;
        }),
      );

      results.forEach((result, idx) => {
        if (result.status === 'fulfilled') {
          sent += 1;
        } else {
          failed += 1;
          const errObj = result.reason as { statusCode?: number; message?: string } | null | undefined;
          const statusCode = typeof errObj?.statusCode === 'number' ? errObj.statusCode : 0;
          lastErrorStatus = statusCode;
          lastError =
            statusCode === 404 || statusCode === 410
              ? `HTTP ${statusCode}: Subscription expired and was removed.`
              : statusCode === 403 || statusCode === 401
                ? `HTTP ${statusCode}: VAPID key mismatch or rejected by push service.`
                : statusCode === 400
                  ? 'HTTP 400: Push service rejected request (check VAPID keys/subject).'
                  : 'Push delivery failed before reaching the browser push service.';
          if (statusCode === 404 || statusCode === 410) {
            staleIds.push(slice[idx].id);
          }
        }
      });
    }

    await Promise.allSettled(
      staleIds.map((subId) => deletePushSubscriptionViaRest(idToken, subId)),
    );

    return res.json({
      sent,
      failed,
      removed: staleIds.length,
      totalMatched: matched.length,
      ...(lastErrorStatus !== undefined ? { lastErrorStatus } : {}),
      ...(lastError ? { lastError } : {}),
    });
  });

  // Self-service test push endpoint: delivers strictly to the signed-in caller's own device(s)
  app.post('/api/push/test', async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    if (!pushInitialized) {
      return res.status(503).json({
        code: 'PUSH_NOT_CONFIGURED',
        error:
          'Web Push is not configured on the server yet. Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to Secrets.',
      });
    }

    const authHeader = req.header('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    const idToken = match?.[1]?.trim() || '';
    if (!idToken) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const identity = await verifyFirebaseBearerToken(idToken);
    if (!identity || !identity.emailVerified) {
      return res.status(401).json({ error: 'Invalid or unverified sign-in session.' });
    }

    const subsRes = await listOwnPushSubscriptionsViaRest(idToken, identity.uid);
    if (!subsRes.ok) {
      return res.status(subsRes.status).json({ error: subsRes.error });
    }

    if (subsRes.subs.length === 0) {
      return res.json({ sent: 0, failed: 0, removed: 0, totalMatched: 0 });
    }

    const notificationPayload = JSON.stringify({
      title: 'Test Alert — Recall OS Push Works',
      topic: 'Test Alert',
      body: 'Real announcements appear like this with the topic and full message—separate from Chrome\'s "Tap to copy URL" bar.',
      priority: 'important',
      timestamp: Date.now(),
      url: '/',
      tag: `recall-os-test-${Date.now()}`,
    });

    let sent = 0;
    let failed = 0;
    let lastErrorStatus: number | undefined;
    let lastError: string | undefined;
    const staleIds: string[] = [];

    const results = await Promise.allSettled(
      subsRes.subs.map(async (sub) => {
        if (!isSafePushEndpoint(sub.endpoint)) {
          throw Object.assign(new Error('Disallowed push endpoint host'), { statusCode: 400 });
        }
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          notificationPayload,
          { TTL: 300, urgency: 'high' },
        );
        return sub.id;
      }),
    );

    results.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        sent += 1;
      } else {
        failed += 1;
        const errObj = result.reason as { statusCode?: number } | null | undefined;
        const statusCode = typeof errObj?.statusCode === 'number' ? errObj.statusCode : 0;
        lastErrorStatus = statusCode;
        lastError =
          statusCode === 404 || statusCode === 410
            ? `HTTP ${statusCode}: Subscription expired and was removed. Re-enable notifications.`
            : statusCode === 403 || statusCode === 401
              ? `HTTP ${statusCode}: VAPID key mismatch or rejected by push service.`
              : statusCode === 400
                ? 'HTTP 400: Push service rejected request (check VAPID keys/subject).'
                : 'Push delivery failed before reaching the browser push service.';
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(subsRes.subs[idx].id);
        }
      }
    });

    await Promise.allSettled(
      staleIds.map((subId) => deletePushSubscriptionViaRest(idToken, subId)),
    );

    return res.json({
      sent,
      failed,
      removed: staleIds.length,
      totalMatched: subsRes.subs.length,
      ...(lastErrorStatus !== undefined ? { lastErrorStatus } : {}),
      ...(lastError ? { lastError } : {}),
    });
  });

  // Strictly read-only, PII-free backlog feed for Android (KWGT) & external home-screen widgets
  app.get('/api/widget/backlog/:token', async (req, res) => {
    const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=30');

    const result = await loadWidgetPayloadByToken(token);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json(result.payload);
  });

  // Read-only SVG graph widget endpoint
  app.get('/api/widget/backlog/:token/chart.svg', async (req, res) => {
    const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=30');

    const result = await loadWidgetPayloadByToken(token);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    const opts = parseChartQueryParams(req.query as Record<string, unknown>);
    const svg = buildBacklogWidgetSvg(result.payload, opts);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    return res.send(svg);
  });

  // Read-only high-DPI PNG graph widget endpoint (for KWGT Bitmap URL on Android / HyperOS)
  app.get('/api/widget/backlog/:token/chart.png', async (req, res) => {
    const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=30');

    const result = await loadWidgetPayloadByToken(token);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    const opts = parseChartQueryParams(req.query as Record<string, unknown>);
    const cacheKey = `${token}:${JSON.stringify(opts)}:${result.payload.updatedAt}`;
    const cachedPng = widgetPngCache.get(cacheKey);
    if (cachedPng && cachedPng.expiresAt > Date.now()) {
      res.setHeader('Content-Type', 'image/png');
      return res.send(cachedPng.png);
    }

    try {
      const svg = buildBacklogWidgetSvg(result.payload, opts);
      const png = await sharp(Buffer.from(svg))
        .png({ compressionLevel: 8 })
        .toBuffer();
      setWidgetPngCacheEntry(cacheKey, png);
      res.setHeader('Content-Type', 'image/png');
      return res.send(png);
    } catch {
      return res.status(500).json({ error: 'Could not render widget graph right now.' });
    }
  });

  app.post('/api/quiz', async (req, res) => {
    try {
      // Strictly require each student's own personal Gemini API key
      const rawKeyHeader = req.header('x-gemini-api-key');
      const studentApiKey = typeof rawKeyHeader === 'string' ? rawKeyHeader.trim() : '';

      if (!studentApiKey || studentApiKey.length < 20 || studentApiKey.length > 200 || /\s/.test(studentApiKey)) {
        return res.status(401).json({
          code: 'MISSING_USER_API_KEY',
          error: 'Please add your personal Gemini API key in Settings before generating an AI quiz.',
        });
      }

      const {
        concepts = [],
        traps = [],
        stream = 'science-pcm',
        examTarget = 'JEE Main',
        subjects = [],
      } = req.body ?? {};

      const safeStreamId =
        typeof stream === 'string' && stream in STREAM_LABELS ? stream : 'science-pcm';
      const streamLabel = STREAM_LABELS[safeStreamId];
      const safeExam = sanitizeShortText(examTarget, 60, 'JEE Main');
      const displayExam = safeExam === 'Both' ? 'JEE Main & Advanced' : safeExam;

      const safeSubjects = Array.isArray(subjects)
        ? subjects
            .map((s) => sanitizeShortText(s, 40))
            .filter(Boolean)
            .slice(0, 8)
        : ['Physics', 'Physical Chem', 'Organic Chem', 'Inorganic Chem', 'Maths'];
      const subjectListStr =
        safeSubjects.length > 0
          ? safeSubjects.join(', ')
          : 'Physics, Physical Chem, Organic Chem, Inorganic Chem, Maths';

      const safeConcepts = Array.isArray(concepts)
        ? concepts.slice(0, 12).map((c) => ({
            sub: sanitizeShortText(c?.sub, 40),
            ch: sanitizeShortText(c?.ch, 80),
            t: sanitizeShortText(c?.t, 120),
          }))
        : [];
      const safeTraps = Array.isArray(traps)
        ? traps.slice(0, 8).map((t) => ({
            ch: sanitizeShortText(t?.ch, 80),
            trap: sanitizeShortText(t?.trap, 180),
          }))
        : [];

      const ai = createStudentAiClient(studentApiKey);

      const prompt = `You are an elite ${displayExam} examiner and professor for the ${streamLabel} stream.
Write exactly 5 original multiple-choice questions mixing different chapters so consecutive questions differ (interleaving).
Allowed subjects for this student: ${subjectListStr}
Student's logged concepts: ${JSON.stringify(safeConcepts)}
Student's active traps to exploit: ${JSON.stringify(safeTraps)}

Requirements:
- Tailor every question strictly to the ${displayExam} syllabus and ${streamLabel} stream.
- Every "subject" value MUST be chosen from: ${subjectListStr}.
- If the student's concepts/traps list is small or empty, draw high-yield ${displayExam} problems across ${subjectListStr}.
- Distractors must reflect realistic student mistakes (e.g., formula mix-ups, sign/unit slips, journal/accounting adjustment traps, section/article confusion, or misreading conditions).
- Use clean Unicode symbols when writing formulas or numbers (e.g. Δ, θ, π, √, ², ³, →, ≠, ≤, ≥, ₹, %) — NO LaTeX backslashes and NO dollar signs ($).
- Each question must have exactly 4 concise options in "opts", and "ans" must be the 0-based index (0, 1, 2, or 3).
- "sol" must give a crisp step-by-step explanation starting from the core formula, rule, or principle.
- "trap" must name the exact trap or distractor logic students fall into.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                subject: {
                  type: Type.STRING,
                  description: `One of: ${subjectListStr}`,
                },
                chapter: {
                  type: Type.STRING,
                  description: `Specific ${displayExam} chapter or topic name`,
                },
                q: {
                  type: Type.STRING,
                  description: `Full ${displayExam}-level question text using clean Unicode`,
                },
                opts: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Exactly 4 answer choices',
                },
                ans: {
                  type: Type.INTEGER,
                  description: '0-based index of the correct choice (0 to 3)',
                },
                sol: {
                  type: Type.STRING,
                  description: 'Step-by-step solution starting from the root formula, rule, or concept',
                },
                trap: {
                  type: Type.STRING,
                  description: 'Common trap or distractor pitfall exploited by the choices',
                },
              },
              required: ['subject', 'chapter', 'q', 'opts', 'ans', 'sol', 'trap'],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const parsed = JSON.parse(rawText);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return res.status(502).json({ error: 'Quiz model returned an empty set. Please try again.' });
      }

      const fallbackSubject = safeSubjects[0] || 'Core Domain';
      const questions = parsed.slice(0, 5).map((item) => ({
        subject: String(item.subject || fallbackSubject),
        chapter: String(item.chapter || 'General'),
        q: String(item.q || ''),
        opts: Array.isArray(item.opts) ? item.opts.slice(0, 4).map(String) : ['A', 'B', 'C', 'D'],
        ans: typeof item.ans === 'number' && item.ans >= 0 && item.ans <= 3 ? item.ans : 0,
        sol: String(item.sol || ''),
        trap: String(item.trap || ''),
      }));

      return res.json({ questions });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate quiz';
      // Log only error class/status without ever logging request headers or API keys
      console.error('Quiz generation error:', message.slice(0, 200));
      if (
        message.includes('API_KEY_INVALID') ||
        message.includes('API key not valid') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('403')
      ) {
        return res.status(401).json({
          code: 'INVALID_USER_API_KEY',
          error: 'Your personal Gemini API key was rejected. Check or re-paste your key in Settings.',
        });
      }
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        return res.status(429).json({
          error: 'Your Gemini API key reached its rate limit. Wait a moment and try again.',
        });
      }
      return res.status(500).json({ error: 'Could not generate quiz right now. Please retry.' });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Recall OS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
