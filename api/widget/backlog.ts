import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import {
  WIDGET_TOKEN_REGEX,
  buildBacklogWidgetSvg,
  decodeFirestoreFieldsToWidgetPayload,
  parseChartQueryParams,
  type WidgetFeedPayload,
} from '../../src/utils/widgetChart';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

interface ReqLike {
  method?: string;
  query?: Record<string, unknown>;
}

interface ResLike {
  setHeader(name: string, value: string): unknown;
  status(code: number): ResLike;
  json(body: unknown): unknown;
  send(body: string | Buffer): unknown;
  end(): unknown;
}

// Configure fontconfig so sharp/librsvg always finds bundled Liberation fonts on Vercel Lambda
const fontsDir = path.join(process.cwd(), 'api', 'fonts');
if (!process.env.FONTCONFIG_PATH && fs.existsSync(path.join(fontsDir, 'fonts.conf'))) {
  process.env.FONTCONFIG_PATH = fontsDir;
  process.env.FONTCONFIG_FILE = path.join(fontsDir, 'fonts.conf');
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  const envProject = process.env.FIREBASE_PROJECT_ID;
  const envDb = process.env.FIREBASE_DATABASE_ID;
  const envKey = process.env.FIREBASE_API_KEY;
  if (envProject && envDb && envKey) {
    return {
      projectId: envProject,
      firestoreDatabaseId: envDb,
      apiKey: envKey,
    };
  }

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

const firebaseConfig = loadFirebaseConfig();
const WIDGET_CACHE_TTL_MS = 30_000;
const WIDGET_CACHE_MAX = 200;

const payloadCache = new Map<string, { expiresAt: number; payload: WidgetFeedPayload }>();

function getQueryParam(query: Record<string, unknown>, key: string): string {
  const raw = query[key];
  const val = Array.isArray(raw) ? raw[0] : raw;
  return typeof val === 'string' ? val.trim() : '';
}

async function fetchPayloadByToken(
  token: string,
): Promise<{ ok: true; payload: WidgetFeedPayload } | { ok: false; status: number; error: string }> {
  if (!WIDGET_TOKEN_REGEX.test(token)) {
    return { ok: false, status: 400, error: 'Invalid widget feed token.' };
  }
  if (!firebaseConfig) {
    return { ok: false, status: 503, error: 'Widget feed service is not configured.' };
  }

  const cached = payloadCache.get(token);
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
      payloadCache.delete(token);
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
    if (payloadCache.size >= WIDGET_CACHE_MAX) {
      const oldest = payloadCache.keys().next().value;
      if (oldest) payloadCache.delete(oldest);
    }
    payloadCache.set(token, { expiresAt: Date.now() + WIDGET_CACHE_TTL_MS, payload });
    return { ok: true, payload };
  } catch {
    return { ok: false, status: 502, error: 'Could not reach widget feed service.' };
  }
}

export default async function handler(req: ReqLike, res: ResLike) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=30');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const query = req.query && typeof req.query === 'object' ? req.query : {};
  const token = getQueryParam(query, 'token');
  const format = getQueryParam(query, 'format') || 'json';

  if (format !== 'json' && format !== 'svg' && format !== 'png') {
    return res.status(400).json({ error: 'Unsupported widget format.' });
  }

  const result = await fetchPayloadByToken(token);
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }

  if (format === 'json') {
    return res.status(200).json(result.payload);
  }

  const opts = parseChartQueryParams(query);
  const svg = buildBacklogWidgetSvg(result.payload, opts);

  if (format === 'svg') {
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    return res.status(200).send(svg);
  }

  try {
    const png = await sharp(Buffer.from(svg))
      .png({ compressionLevel: 8 })
      .toBuffer();
    res.setHeader('Content-Type', 'image/png');
    return res.status(200).send(png);
  } catch {
    return res.status(500).json({ error: 'Could not render widget graph right now.' });
  }
}
