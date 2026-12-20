import fs from 'node:fs';
import path from 'node:path';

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

interface WidgetHistoryPoint {
  date: string;
  total: number;
}

interface WidgetFeedPayload {
  total: number;
  date: string;
  label: string;
  stream: string;
  bySub: Record<string, number>;
  topSubject: string;
  topCount: number;
  history: WidgetHistoryPoint[];
  updatedAt: string;
}

type WidgetChartTheme = 'dark' | 'light';
type WidgetChartDays = 14 | 30;

const WIDGET_TOKEN_REGEX = /^wf_[a-f0-9]{48}$/;
const WIDGET_HISTORY_ENTRY_REGEX = /^(\d{4}-\d{2}-\d{2}):(\d{1,4})$/;
const WIDGET_CACHE_TTL_MS = 30_000;
const WIDGET_CACHE_MAX = 200;

const SUBJECT_COLORS: Record<string, string> = {
  Physics: '#6366f1',
  'Physical Chem': '#8b5cf6',
  'Organic Chem': '#f59e0b',
  'Inorganic Chem': '#14b8a6',
  Chemistry: '#8b5cf6',
  Maths: '#ec4899',
  Biology: '#10b981',
  Accountancy: '#4f46e5',
  Economics: '#0ea5e9',
  'Business Studies': '#f59e0b',
  'Commercial Law': '#a855f7',
  'Applied Maths': '#ec4899',
  History: '#d97706',
  'Political Science': '#6366f1',
  Geography: '#10b981',
  English: '#06b6d4',
  'Quantitative Aptitude': '#6366f1',
  'Logical Reasoning': '#8b5cf6',
  'Verbal & English': '#0ea5e9',
  'General Awareness': '#f59e0b',
  'Core Domain': '#10b981',
};

const SUBJECT_SHORT: Record<string, string> = {
  Physics: 'Phy',
  'Physical Chem': 'P.Chem',
  'Organic Chem': 'O.Chem',
  'Inorganic Chem': 'I.Chem',
  Chemistry: 'Chem',
  Maths: 'Maths',
  Biology: 'Bio',
  Accountancy: 'Accts',
  Economics: 'Econ',
  'Business Studies': 'BST',
  'Commercial Law': 'Law',
  'Applied Maths': 'App.M',
  History: 'Hist',
  'Political Science': 'Pol Sci',
  Geography: 'Geog',
  English: 'Eng',
  'Quantitative Aptitude': 'Quant',
  'Logical Reasoning': 'LR',
  'Verbal & English': 'Verbal',
  'General Awareness': 'GA',
  'Core Domain': 'Core',
};

const payloadCache = new Map<string, { expiresAt: number; payload: WidgetFeedPayload }>();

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

function getQueryParam(query: Record<string, unknown>, key: string): string {
  const raw = query[key];
  const val = Array.isArray(raw) ? raw[0] : raw;
  return typeof val === 'string' ? val.trim() : '';
}

function escapeXml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatShortDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const idx = Number.parseInt(m[2], 10) - 1;
  const day = Number.parseInt(m[3], 10);
  if (idx < 0 || idx > 11 || !Number.isFinite(day)) return isoDate;
  return `${months[idx]} ${day}`;
}

function computeNiceMax(rawMax: number): number {
  if (rawMax <= 0) return 4;
  if (rawMax <= 4) return 4;
  if (rawMax <= 10) return Math.ceil(rawMax / 2) * 2;
  if (rawMax <= 25) return Math.ceil(rawMax / 5) * 5;
  if (rawMax <= 100) return Math.ceil(rawMax / 10) * 10;
  return Math.ceil(rawMax / 25) * 25;
}

function decodeFirestoreFields(
  fields: Record<string, Record<string, unknown>>,
): WidgetFeedPayload {
  const getInt = (key: string): number => {
    const raw = fields[key]?.integerValue;
    const n = Number.parseInt(String(raw ?? '0'), 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const getStr = (key: string): string => {
    const raw = fields[key]?.stringValue;
    return typeof raw === 'string' ? raw : '';
  };

  const bySub: Record<string, number> = {};
  const mapFields = (
    fields.bySub?.mapValue as { fields?: Record<string, Record<string, unknown>> } | undefined
  )?.fields;
  if (mapFields && typeof mapFields === 'object') {
    for (const [subName, valObj] of Object.entries(mapFields)) {
      const n = Number.parseInt(String(valObj?.integerValue ?? '0'), 10);
      if (Number.isFinite(n) && n >= 0) {
        bySub[subName] = Math.min(999, n);
      }
    }
  }

  const history: WidgetHistoryPoint[] = [];
  const rawValues = (
    fields.history?.arrayValue as { values?: Array<{ stringValue?: unknown }> } | undefined
  )?.values;
  if (Array.isArray(rawValues)) {
    for (const item of rawValues) {
      if (typeof item?.stringValue !== 'string') continue;
      const match = WIDGET_HISTORY_ENTRY_REGEX.exec(item.stringValue.trim());
      if (!match) continue;
      const count = Number.parseInt(match[2], 10);
      if (Number.isFinite(count) && count >= 0) {
        history.push({ date: match[1], total: Math.min(9990, count) });
      }
    }
  }
  history.sort((a, b) => a.date.localeCompare(b.date));

  const total = Math.min(9990, getInt('total'));
  const updatedRaw = fields.updatedAt?.timestampValue;
  const updatedAt =
    typeof updatedRaw === 'string' && updatedRaw ? updatedRaw : new Date().toISOString();

  return {
    total,
    date: getStr('date'),
    label: total === 0 ? 'All clear' : `${total} pending`,
    stream: getStr('streamLabel').slice(0, 48),
    bySub,
    topSubject: getStr('topSubject'),
    topCount: Math.min(999, getInt('topCount')),
    history: history.slice(-30),
    updatedAt,
  };
}

function buildSvg(
  payload: WidgetFeedPayload,
  opts: { theme: WidgetChartTheme; days: WidgetChartDays },
): string {
  const isDark = opts.theme === 'dark';
  const W = 840;
  const H = 440;
  const OUT_W = 1260;
  const OUT_H = 660;

  const fontSans = 'Liberation Sans, DejaVu Sans, sans-serif';
  const fontMono = 'Liberation Mono, DejaVu Sans Mono, monospace';

  const palette = isDark
    ? {
        bgStart: '#0c1222',
        bgEnd: '#141e35',
        cardBorder: 'rgba(148,163,184,0.20)',
        textPrimary: '#f8fafc',
        textMuted: '#94a3b8',
        textSubtle: '#64748b',
        grid: 'rgba(148,163,184,0.16)',
        divider: 'rgba(148,163,184,0.14)',
        track: 'rgba(148,163,184,0.16)',
        badgeBg: 'rgba(148,163,184,0.14)',
        glowOpacity: '0.18',
      }
    : {
        bgStart: '#ffffff',
        bgEnd: '#f1f5f9',
        cardBorder: '#cbd5e1',
        textPrimary: '#0f172a',
        textMuted: '#475569',
        textSubtle: '#64748b',
        grid: 'rgba(100,116,139,0.20)',
        divider: 'rgba(100,116,139,0.16)',
        track: '#e2e8f0',
        badgeBg: 'rgba(15,23,42,0.06)',
        glowOpacity: '0.12',
      };

  const rawSeries = payload.history.slice(-opts.days);
  const series: WidgetHistoryPoint[] =
    rawSeries.length > 0
      ? rawSeries
      : [{ date: payload.date || '', total: payload.total }];

  const latestVal = series[series.length - 1].total;
  const prevVal = series.length >= 2 ? series[series.length - 2].total : null;
  const delta = prevVal !== null ? latestVal - prevVal : null;

  let trendKind: 'down' | 'up' | 'flat' = 'flat';
  if (delta !== null && delta < 0) trendKind = 'down';
  else if (delta !== null && delta > 0) trendKind = 'up';
  else if (payload.total === 0) trendKind = 'down';

  const trendColor =
    trendKind === 'down'
      ? isDark ? '#34d399' : '#059669'
      : trendKind === 'up'
        ? isDark ? '#fb7185' : '#e11d48'
        : isDark ? '#818cf8' : '#4f46e5';

  const deltaBg =
    trendKind === 'down'
      ? isDark ? 'rgba(52,211,153,0.16)' : 'rgba(5,150,105,0.12)'
      : trendKind === 'up'
        ? isDark ? 'rgba(251,113,133,0.16)' : 'rgba(225,29,72,0.12)'
        : isDark ? 'rgba(129,140,248,0.18)' : 'rgba(79,70,229,0.10)';

  const deltaLabel =
    delta !== null
      ? delta < 0
        ? `-${Math.abs(delta)} vs prev`
        : delta > 0
          ? `+${delta} vs prev`
          : 'No change'
      : payload.total === 0
        ? 'All clear'
        : 'First check-in';

  const streamText = escapeXml(payload.stream || 'Recall OS');
  const dateDisplay = payload.date ? formatShortDate(payload.date) : 'Waiting for check-in';
  const subTitle = escapeXml(
    `${opts.days}d trend · ${rawSeries.length} ${rawSeries.length === 1 ? 'log' : 'logs'}`,
  );

  const padL = 62;
  const padR = 36;
  const plotTop = 148;
  const plotBottom = 314;
  const plotW = W - padL - padR;
  const plotH = plotBottom - plotTop;

  const maxData = Math.max(...series.map((p) => p.total), payload.total, 0);
  const yMax = computeNiceMax(maxData);
  const yMid = Math.round(yMax / 2);

  const yAt = (val: number): number =>
    plotBottom - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  const coords = series.map((pt, idx) => {
    const x =
      series.length === 1
        ? padL + plotW * 0.5
        : padL + (idx / (series.length - 1)) * plotW;
    return { x, y: yAt(pt.total), date: pt.date, total: pt.total };
  });

  let linePath = '';
  let areaPath = '';
  if (coords.length === 1) {
    const p = coords[0];
    linePath = `M ${padL.toFixed(1)} ${p.y.toFixed(1)} L ${(padL + plotW).toFixed(1)} ${p.y.toFixed(1)}`;
    areaPath = `${linePath} L ${(padL + plotW).toFixed(1)} ${plotBottom.toFixed(1)} L ${padL.toFixed(1)} ${plotBottom.toFixed(1)} Z`;
  } else {
    const segs: string[] = [`M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`];
    for (let i = 1; i < coords.length; i += 1) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const midX = ((prev.x + curr.x) / 2).toFixed(1);
      segs.push(
        `C ${midX} ${prev.y.toFixed(1)}, ${midX} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`,
      );
    }
    linePath = segs.join(' ');
    const last = coords[coords.length - 1];
    const first = coords[0];
    areaPath = `${linePath} L ${last.x.toFixed(1)} ${plotBottom.toFixed(1)} L ${first.x.toFixed(1)} ${plotBottom.toFixed(1)} Z`;
  }

  const yTicks = [
    { val: yMax, y: yAt(yMax) },
    { val: yMid, y: yAt(yMid) },
    { val: 0, y: yAt(0) },
  ];
  const gridSvg = yTicks
    .map(
      (t, i) => `
      <line x1="${padL}" y1="${t.y.toFixed(1)}" x2="${padL + plotW}" y2="${t.y.toFixed(1)}"
        stroke="${palette.grid}" stroke-width="1" ${i < 2 ? 'stroke-dasharray="4 6"' : ''} />
      <text x="${padL - 12}" y="${(t.y + 4).toFixed(1)}" text-anchor="end"
        font-family="${fontMono}" font-size="11.5" fill="${palette.textSubtle}">${t.val}</text>`,
    )
    .join('');

  const xLabelIndices: number[] = [];
  if (coords.length === 1 && coords[0].date) {
    xLabelIndices.push(0);
  } else if (coords.length === 2) {
    xLabelIndices.push(0, 1);
  } else if (coords.length >= 3) {
    xLabelIndices.push(0, Math.floor((coords.length - 1) / 2), coords.length - 1);
  }
  const xLabelsSvg = xLabelIndices
    .map((idx, pos) => {
      const pt = coords[idx];
      if (!pt.date) return '';
      const anchor =
        xLabelIndices.length === 1
          ? 'middle'
          : pos === 0
            ? 'start'
            : pos === xLabelIndices.length - 1
              ? 'end'
              : 'middle';
      return `<text x="${pt.x.toFixed(1)}" y="${plotBottom + 20}" text-anchor="${anchor}"
        font-family="${fontSans}" font-size="11.5" font-weight="500" fill="${palette.textSubtle}">${escapeXml(formatShortDate(pt.date))}</text>`;
    })
    .join('');

  const dotsSvg =
    coords.length <= 14 && coords.length > 1
      ? coords
          .slice(0, -1)
          .map(
            (pt) => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3"
              fill="${palette.bgStart}" stroke="${trendColor}" stroke-width="1.8" opacity="0.85" />`,
          )
          .join('')
      : '';

  const lastPt = coords[coords.length - 1];

  const subEntries = Object.entries(payload.bySub)
    .map(([name, count]) => ({ name, count: Math.max(0, count) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const subTotal = subEntries.reduce((acc, s) => acc + s.count, 0);
  const maxSub = Math.max(...subEntries.map((s) => s.count), 1);

  let subjectsSvg = '';
  if (subEntries.length > 0) {
    const stripX = 34;
    const stripW = W - 68;
    const gap = 16;
    const colW = (stripW - gap * (subEntries.length - 1)) / subEntries.length;
    subjectsSvg = subEntries
      .map((s, idx) => {
        const cx = stripX + idx * (colW + gap);
        const color = SUBJECT_COLORS[s.name] || (isDark ? '#818cf8' : '#4f46e5');
        const shortName = escapeXml(SUBJECT_SHORT[s.name] || s.name.slice(0, 7));
        const ratio = subTotal > 0 ? Math.max(s.count / maxSub, s.count > 0 ? 0.08 : 0) : 0;
        const barW = ratio * colW;
        return `
        <g>
          <circle cx="${(cx + 4.5).toFixed(1)}" cy="382" r="4" fill="${color}" />
          <text x="${(cx + 14).toFixed(1)}" y="386" font-family="${fontSans}" font-size="12" font-weight="600" fill="${palette.textMuted}">${shortName}</text>
          <text x="${(cx + colW).toFixed(1)}" y="386" text-anchor="end" font-family="${fontMono}" font-size="12.5" font-weight="700" fill="${palette.textPrimary}">${s.count}</text>
          <rect x="${cx.toFixed(1)}" y="396" width="${colW.toFixed(1)}" height="6" rx="3" fill="${palette.track}" />
          ${barW > 0 ? `<rect x="${cx.toFixed(1)}" y="396" width="${barW.toFixed(1)}" height="6" rx="3" fill="${color}" />` : ''}
        </g>`;
      })
      .join('');
  } else {
    subjectsSvg = `<text x="${W / 2}" y="392" text-anchor="middle" font-family="${fontSans}" font-size="12" fill="${palette.textSubtle}">No subject backlog breakdown yet</text>`;
  }

  const deltaPillW = Math.max(96, deltaLabel.length * 7.6 + 22);
  const totalStr = String(payload.total);
  const totalOffset = 34 + totalStr.length * 31 + 14;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="cardBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.bgStart}" />
      <stop offset="100%" stop-color="${palette.bgEnd}" />
    </linearGradient>
    <radialGradient id="cornerGlow" cx="0.88" cy="0.12" r="0.65">
      <stop offset="0%" stop-color="${trendColor}" stop-opacity="${palette.glowOpacity}" />
      <stop offset="100%" stop-color="${trendColor}" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${trendColor}" stop-opacity="${isDark ? '0.32' : '0.24'}" />
      <stop offset="100%" stop-color="${trendColor}" stop-opacity="0.01" />
    </linearGradient>
    <clipPath id="cardClip">
      <rect x="0" y="0" width="${W}" height="${H}" rx="28" ry="28" />
    </clipPath>
  </defs>

  <g clip-path="url(#cardClip)">
    <rect x="0" y="0" width="${W}" height="${H}" rx="28" fill="url(#cardBg)" />
    <rect x="0" y="0" width="${W}" height="${H}" rx="28" fill="url(#cornerGlow)" />

    <text x="34" y="42" font-family="${fontSans}" font-size="13" font-weight="700" letter-spacing="0.4" fill="${palette.textMuted}">BACKLOG TREND</text>
    <rect x="158" y="25" width="${Math.max(76, streamText.length * 7.2 + 20)}" height="24" rx="12" fill="${palette.badgeBg}" />
    <text x="${158 + Math.max(76, streamText.length * 7.2 + 20) / 2}" y="41" text-anchor="middle" font-family="${fontSans}" font-size="11.5" font-weight="600" fill="${palette.textPrimary}">${streamText}</text>

    <text x="${W - 34}" y="42" text-anchor="end" font-family="${fontSans}" font-size="12.5" font-weight="600" fill="${palette.textSubtle}">${escapeXml(dateDisplay)}</text>

    <text x="34" y="106" font-family="${fontMono}" font-size="52" font-weight="700" fill="${palette.textPrimary}">${totalStr}</text>
    <text x="${totalOffset}" y="86" font-family="${fontSans}" font-size="14" font-weight="600" fill="${palette.textMuted}">pending items</text>
    <text x="${totalOffset}" y="106" font-family="${fontSans}" font-size="12" font-weight="500" fill="${palette.textSubtle}">${subTitle}</text>

    <rect x="${W - 34 - deltaPillW}" y="68" width="${deltaPillW}" height="32" rx="16" fill="${deltaBg}" />
    <text x="${W - 34 - deltaPillW / 2}" y="89" text-anchor="middle" font-family="${fontSans}" font-size="13" font-weight="700" fill="${trendColor}">${escapeXml(deltaLabel)}</text>

    ${gridSvg}
    <path d="${areaPath}" fill="url(#areaGrad)" />
    <path d="${linePath}" fill="none" stroke="${trendColor}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" ${coords.length === 1 ? 'stroke-dasharray="6 6" opacity="0.55"' : ''} />
    ${dotsSvg}
    <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="10" fill="${trendColor}" opacity="0.22" />
    <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="5" fill="${palette.bgStart}" stroke="${trendColor}" stroke-width="2.8" />
    ${xLabelsSvg}

    <line x1="34" y1="358" x2="${W - 34}" y2="358" stroke="${palette.divider}" stroke-width="1" />
    ${subjectsSvg}
  </g>

  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="27.5" fill="none" stroke="${palette.cardBorder}" stroke-width="1.5" />
</svg>`;
}

async function fetchPayloadByToken(
  token: string,
): Promise<{ ok: true; payload: WidgetFeedPayload } | { ok: false; status: number; error: string }> {
  if (!WIDGET_TOKEN_REGEX.test(token)) {
    return { ok: false, status: 400, error: 'Invalid widget feed token.' };
  }

  const firebaseConfig = loadFirebaseConfig();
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

    const payload = decodeFirestoreFields(docJson.fields);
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

  const theme: WidgetChartTheme = getQueryParam(query, 'theme') === 'light' ? 'light' : 'dark';
  const days: WidgetChartDays = getQueryParam(query, 'days') === '14' ? 14 : 30;
  const svg = buildSvg(result.payload, { theme, days });

  if (format === 'svg') {
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    return res.status(200).send(svg);
  }

  // Lazy-load sharp only when rendering PNG so JSON & SVG never fail on native binary issues
  try {
    const fontsDir = path.join(process.cwd(), 'api', 'fonts');
    const fontsConf = path.join(fontsDir, 'fonts.conf');
    if (!process.env.FONTCONFIG_PATH && fs.existsSync(fontsConf)) {
      process.env.FONTCONFIG_PATH = fontsDir;
      process.env.FONTCONFIG_FILE = fontsConf;
    }

    const sharpMod = await import('sharp');
    const sharp = sharpMod.default;
    const png = await sharp(Buffer.from(svg))
      .png({ compressionLevel: 8 })
      .toBuffer();
    res.setHeader('Content-Type', 'image/png');
    return res.status(200).send(png);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'PNG renderer unavailable';
    return res.status(500).json({
      error: 'Could not render widget graph PNG right now.',
      detail: message.slice(0, 160),
    });
  }
}
