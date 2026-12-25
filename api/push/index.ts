import fs from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

interface ReqLike {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, unknown>;
  body?: unknown;
}

interface ResLike {
  setHeader(name: string, value: string): unknown;
  status(code: number): ResLike;
  json(body: unknown): unknown;
  end(): unknown;
}

interface StoredPushSub {
  id: string;
  ownerId: string;
  stream: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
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

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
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
  } catch {
    return null;
  }
  return null;
}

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

function getPushConfig(): {
  initialized: boolean;
  publicKey: string;
} {
  const publicKey = cleanEnvValue(process.env.VAPID_PUBLIC_KEY);
  const privateKey = cleanEnvValue(process.env.VAPID_PRIVATE_KEY);
  const rawSubject = cleanEnvValue(process.env.VAPID_SUBJECT);
  const subject =
    rawSubject.startsWith('mailto:') || rawSubject.startsWith('https://')
      ? rawSubject
      : rawSubject.includes('@')
        ? `mailto:${rawSubject}`
        : 'mailto:admin@recallos.app';

  if (!publicKey || !privateKey) {
    return { initialized: false, publicKey: '' };
  }
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    return { initialized: true, publicKey };
  } catch (err) {
    console.error(
      'Web Push initialization failed:',
      err instanceof Error ? err.message.slice(0, 120) : 'invalid VAPID keys',
    );
    return { initialized: false, publicKey: '' };
  }
}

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

function sanitizeShortText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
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

function readHeader(req: ReqLike, name: string): string {
  const headers = req.headers;
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      if (typeof v === 'string') return v;
      if (Array.isArray(v) && typeof v[0] === 'string') return v[0];
    }
  }
  return '';
}

function readBodyObject(req: ReqLike): Record<string, unknown> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      const parsed = JSON.parse(req.body) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function readQueryParam(req: ReqLike, key: string): string {
  const raw = req.query?.[key];
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0].trim();
  return '';
}

function readFirestoreString(
  fields: Record<string, Record<string, unknown>> | undefined,
  key: string,
): string {
  const val = fields?.[key]?.stringValue;
  return typeof val === 'string' ? val : '';
}

async function verifyFirebaseBearerToken(
  firebaseConfig: FirebaseAppletConfig,
  idToken: string,
): Promise<VerifiedFirebaseIdentity | null> {
  if (!idToken || idToken.length < 50 || idToken.length > 4096) return null;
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
    if (!user || typeof user.localId !== 'string' || !user.localId) return null;
    return {
      uid: user.localId,
      email: typeof user.email === 'string' ? user.email.toLowerCase() : '',
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

async function readFirestoreErrorDetail(upstream: Response): Promise<string> {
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
  firebaseConfig: FirebaseAppletConfig,
  idToken: string,
  callerEmail: string,
): Promise<{ ok: true; subs: StoredPushSub[] } | { ok: false; status: number; error: string }> {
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
    const baseMsg = isAdminEmail
      ? `Firestore denied reading pushSubscribers (HTTP ${upstream.status}${detail ? ` — ${detail}` : ''}).`
      : 'Only the verified developer admin can send push broadcasts.';
    return {
      ok: false,
      status: upstream.status === 401 ? 401 : 403,
      error: baseMsg,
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
    const id = (typeof d.name === 'string' ? d.name : '').split('/').pop() || '';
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

async function listOwnPushSubscriptionsViaRest(
  firebaseConfig: FirebaseAppletConfig,
  idToken: string,
  ownerId: string,
): Promise<{ ok: true; subs: StoredPushSub[] } | { ok: false; status: number; error: string }> {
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
    const id = (typeof d.name === 'string' ? d.name : '').split('/').pop() || '';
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

async function deletePushSubscriptionViaRest(
  firebaseConfig: FirebaseAppletConfig,
  idToken: string,
  subId: string,
): Promise<void> {
  if (!PUSH_SUB_ID_REGEX.test(subId)) return;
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

function describePushFailure(reason: unknown): { statusCode: number; summary: string } {
  const errObj = reason as { statusCode?: number; body?: string; message?: string } | null | undefined;
  const statusCode = typeof errObj?.statusCode === 'number' ? errObj.statusCode : 0;
  const rawBody = typeof errObj?.body === 'string' ? errObj.body.toLowerCase() : '';
  const rawMsg = typeof errObj?.message === 'string' ? errObj.message.toLowerCase() : '';
  const combined = `${rawBody} ${rawMsg}`;

  if (statusCode === 404 || statusCode === 410) {
    return { statusCode, summary: `HTTP ${statusCode}: Subscription expired and was removed. Tap Enable again.` };
  }
  if (statusCode === 403) {
    if (combined.includes('vapid') || combined.includes('mismatch') || combined.includes('sender')) {
      return {
        statusCode,
        summary: 'HTTP 403: VAPID key mismatch. Re-enable notifications on this device to refresh its key.',
      };
    }
    return {
      statusCode,
      summary: 'HTTP 403: Push service rejected this key. Check VAPID keys on Vercel and re-enable on this device.',
    };
  }
  if (statusCode === 401) {
    return {
      statusCode,
      summary: 'HTTP 401: Push service rejected VAPID authorization. Verify VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY match.',
    };
  }
  if (statusCode === 400) {
    if (combined.includes('endpoint')) {
      return { statusCode, summary: 'HTTP 400: Push endpoint rejected. Reset and re-enable notifications on this device.' };
    }
    if (combined.includes('subject') || combined.includes('jwt')) {
      return { statusCode, summary: 'HTTP 400: Invalid VAPID_SUBJECT. Set it to mailto:you@example.com in Vercel.' };
    }
    return { statusCode, summary: 'HTTP 400: Push service rejected the request. Check VAPID_SUBJECT and keys.' };
  }
  if (rawMsg.includes('disallowed push endpoint host')) {
    return { statusCode: 400, summary: 'Unsupported browser push service host.' };
  }
  if (statusCode > 0) {
    return { statusCode, summary: `HTTP ${statusCode}: Push service delivery error.` };
  }
  return { statusCode: 0, summary: 'Push delivery failed before reaching the browser push service.' };
}

async function deliverBatch(
  firebaseConfig: FirebaseAppletConfig,
  idToken: string,
  subs: StoredPushSub[],
  payloadJson: string,
  ttlSeconds: number,
  urgency: 'normal' | 'high',
) {
  let sent = 0;
  let failed = 0;
  let lastErrorStatus: number | undefined;
  let lastError: string | undefined;
  const staleIds: string[] = [];

  const batchSize = 15;
  for (let i = 0; i < subs.length; i += batchSize) {
    const slice = subs.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      slice.map(async (sub) => {
        if (!isSafePushEndpoint(sub.endpoint)) {
          throw Object.assign(new Error('Disallowed push endpoint host'), { statusCode: 400 });
        }
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payloadJson,
          { TTL: ttlSeconds, urgency },
        );
        return sub.id;
      }),
    );

    results.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        sent += 1;
      } else {
        failed += 1;
        const info = describePushFailure(result.reason);
        lastErrorStatus = info.statusCode;
        lastError = info.summary;
        let host = 'unknown';
        try {
          host = new URL(slice[idx].endpoint).hostname;
        } catch {
          host = 'invalid';
        }
        console.error('Web Push delivery failed:', { host, statusCode: info.statusCode });
        if (info.statusCode === 404 || info.statusCode === 410) {
          staleIds.push(slice[idx].id);
        }
      }
    });
  }

  await Promise.allSettled(
    staleIds.map((subId) => deletePushSubscriptionViaRest(firebaseConfig, idToken, subId)),
  );

  return {
    sent,
    failed,
    removed: staleIds.length,
    totalMatched: subs.length,
    ...(lastErrorStatus !== undefined ? { lastErrorStatus } : {}),
    ...(lastError ? { lastError } : {}),
  };
}

export default async function handler(req: ReqLike, res: ResLike) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  const action = readQueryParam(req, 'action');
  const method = (req.method || 'GET').toUpperCase();
  const pushConfig = getPushConfig();

  // Route: GET /api/push/public-key
  if (action === 'public-key') {
    if (method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed.' });
    }
    if (!pushConfig.initialized || !pushConfig.publicKey) {
      return res.status(200).json({ enabled: false, publicKey: null });
    }
    return res.status(200).json({ enabled: true, publicKey: pushConfig.publicKey });
  }

  if (action !== 'send' && action !== 'test') {
    return res.status(404).json({ error: 'Unknown push endpoint.' });
  }

  if (method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  if (!pushConfig.initialized) {
    return res.status(503).json({
      code: 'PUSH_NOT_CONFIGURED',
      error:
        'Web Push is not configured on Vercel yet. Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY and redeploy.',
    });
  }

  const firebaseConfig = loadFirebaseConfig();
  if (!firebaseConfig) {
    return res.status(503).json({ error: 'Firebase configuration is unavailable.' });
  }

  const authHeader = readHeader(req, 'authorization');
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const idToken = match?.[1]?.trim() || '';
  if (!idToken) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const identity = await verifyFirebaseBearerToken(firebaseConfig, idToken);
  if (!identity || !identity.emailVerified) {
    return res.status(401).json({ error: 'Invalid or unverified sign-in session.' });
  }

  // Route: POST /api/push/test (caller's own device(s) only)
  if (action === 'test') {
    const subsRes = await listOwnPushSubscriptionsViaRest(firebaseConfig, idToken, identity.uid);
    if (!subsRes.ok) {
      return res.status(subsRes.status).json({ error: subsRes.error });
    }
    if (subsRes.subs.length === 0) {
      return res.status(200).json({ sent: 0, failed: 0, removed: 0, totalMatched: 0 });
    }
    const payload = JSON.stringify({
      title: 'Test Alert — Recall OS Push Works',
      topic: 'Test Alert',
      body: 'Real announcements appear like this with the topic and full message—separate from Chrome\'s "Tap to copy URL" bar.',
      priority: 'important',
      timestamp: Date.now(),
      url: '/',
      tag: `recall-os-test-${Date.now()}`,
    });
    const summary = await deliverBatch(firebaseConfig, idToken, subsRes.subs, payload, 300, 'high');
    return res.status(200).json(summary);
  }

  // Route: POST /api/push/send (verified developer admin via Firestore isAdmin() rule)
  const body = readBodyObject(req);
  const safeScope =
    typeof body.scope === 'string' && ALLOWED_PUSH_SCOPES.has(body.scope) ? body.scope : 'all';
  const safeStream = typeof body.targetStream === 'string' ? body.targetStream.trim() : '';
  const safeTargetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
  const safePriority =
    typeof body.priority === 'string' && ALLOWED_PUSH_PRIORITIES.has(body.priority)
      ? body.priority
      : 'info';
  const safeTopic = sanitizeShortText(body.topic, 40);
  const safeTitle = sanitizeShortText(body.title, 120);
  const safeBody = sanitizeNotificationBody(body.body, 500);

  if (!safeTitle || !safeBody) {
    return res.status(400).json({ error: 'Both notification title and message are required.' });
  }
  if (safeScope === 'stream' && !ALLOWED_PUSH_STREAMS.has(safeStream)) {
    return res.status(400).json({ error: 'Select a valid target academic stream.' });
  }
  if (safeScope === 'user' && !PUSH_SUB_ID_REGEX.test(safeTargetUid)) {
    return res.status(400).json({ error: 'Select a valid target student.' });
  }

  const subsRes = await listPushSubscriptionsViaRest(firebaseConfig, idToken, identity.email);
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

  const payload = JSON.stringify({
    title: displayTitle,
    topic: topicLabel,
    body: safeBody,
    priority: safePriority,
    timestamp: Date.now(),
    url: '/',
    tag: `recall-os-${safeScope}-${Date.now()}`,
  });
  const summary = await deliverBatch(
    firebaseConfig,
    idToken,
    matched,
    payload,
    86400,
    safePriority === 'urgent' ? 'high' : 'normal',
  );
  return res.status(200).json(summary);
}
