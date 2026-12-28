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

interface WidgetSubHistoryPoint {
  date: string;
  bySub: Record<string, number>;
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
  subHistory?: WidgetSubHistoryPoint[];
  updatedAt: string;
}

type WidgetChartTheme = 'dark' | 'light';
type WidgetChartDays = 7 | 14 | 30;
type WidgetChartSize = '4x3' | '4x2' | '4x4' | '2x2';
type WidgetTextScale = 'normal' | 'large' | 'xl';
type WidgetChartView = 'trend' | 'subjects' | 'bars' | 'ring';
type WidgetChartStyle =
  | 'material-you'
  | 'liquid-glass'
  | 'paper-editorial'
  | 'nordic-slate'
  | 'obsidian-focus'
  | 'crimson-atelier';

type WidgetChartSeed =
  | 'terracotta'
  | 'indigo'
  | 'sage'
  | 'ocean'
  | 'plum'
  | 'amber'
  | 'crimson'
  | 'cobalt'
  | 'forest'
  | 'monochrome';

interface WidgetChartOptions {
  theme: WidgetChartTheme;
  days: WidgetChartDays;
  chart: WidgetChartView;
  style: WidgetChartStyle;
  seed: WidgetChartSeed;
  size: WidgetChartSize;
  textScale: WidgetTextScale;
  bgOpacity: number;
  radius: number;
  strokeWidth: number;
  accentHex: string;
  title: string;
  subjectFilter: string;
  showHeader: boolean;
  showDelta: boolean;
  showGrid: boolean;
  showDots: boolean;
  showSubjects: boolean;
  showBorder: boolean;
}

const WIDGET_TOKEN_REGEX = /^wf_[a-f0-9]{48}$/;
const WIDGET_HISTORY_ENTRY_REGEX = /^(\d{4}-\d{2}-\d{2}):(\d{1,4})$/;
const WIDGET_SUB_HISTORY_ENTRY_REGEX = /^(\d{4}-\d{2}-\d{2})\|(.*)$/;
const WIDGET_CACHE_TTL_MS = 30_000;
const WIDGET_CACHE_MAX = 200;

const VALID_STYLES: WidgetChartStyle[] = [
  'material-you',
  'liquid-glass',
  'paper-editorial',
  'nordic-slate',
  'obsidian-focus',
  'crimson-atelier',
];

const VALID_SEEDS: WidgetChartSeed[] = [
  'terracotta',
  'indigo',
  'sage',
  'ocean',
  'plum',
  'amber',
  'crimson',
  'cobalt',
  'forest',
  'monochrome',
];

const VALID_SIZES: WidgetChartSize[] = ['4x3', '4x2', '4x4', '2x2'];
const VALID_SCALES: WidgetTextScale[] = ['normal', 'large', 'xl'];

const SIZE_DIMENSIONS: Record<WidgetChartSize, { W: number; H: number; OUT_W: number; OUT_H: number }> = {
  '4x3': { W: 800, H: 600, OUT_W: 1200, OUT_H: 900 },
  '4x2': { W: 840, H: 420, OUT_W: 1260, OUT_H: 630 },
  '4x4': { W: 760, H: 760, OUT_W: 1140, OUT_H: 1140 },
  '2x2': { W: 600, H: 600, OUT_W: 900, OUT_H: 900 },
};

const TEXT_SCALE_FACTOR: Record<WidgetTextScale, number> = {
  normal: 1.0,
  large: 1.18,
  xl: 1.32,
};

const SUBJECT_COLORS: Record<string, string> = {
  Physics: '#6366f1',
  'Physical Chem': '#8b5cf6',
  'Organic Chem': '#f59e0b',
  'Inorganic Chem': '#14b8a6',
  Chemistry: '#8b5cf6',
  Science: '#0ea5e9',
  Maths: '#ec4899',
  Biology: '#10b981',
  'Social Science': '#d97706',
  Hindi: '#f43f5e',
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
  Science: 'Sci',
  Maths: 'Maths',
  Biology: 'Bio',
  'Social Science': 'SST',
  Hindi: 'Hindi',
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

interface ResolvedWidgetPalette {
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textMuted: string;
  textSubtle: string;
  grid: string;
  axisLine: string;
  divider: string;
  track: string;
  accent: string;
  trendDown: string;
  trendUp: string;
  trendFlat: string;
}

const M3_SEED_TOKENS: Record<
  WidgetChartSeed,
  {
    light: { bg: string; border: string; text: string; muted: string; accent: string; track: string };
    dark: { bg: string; border: string; text: string; muted: string; accent: string; track: string };
  }
> = {
  terracotta: {
    light: { bg: '#F7E9E2', border: '#D7C2B9', text: '#221916', muted: '#5A4A44', accent: '#9C4228', track: '#E5D2C9' },
    dark: { bg: '#231A17', border: '#4A3A34', text: '#F4E5DF', muted: '#CBB6AE', accent: '#FFB59E', track: '#3B2E29' },
  },
  indigo: {
    light: { bg: '#EEEAF6', border: '#C7C4D6', text: '#1B1B23', muted: '#4C4C57', accent: '#4653B8', track: '#DAD5E7' },
    dark: { bg: '#1D1F2B', border: '#3E4054', text: '#EAE6F2', muted: '#BCBBD0', accent: '#BCC2FF', track: '#313447' },
  },
  sage: {
    light: { bg: '#E8EFE3', border: '#C1C9BC', text: '#181D18', muted: '#454D43', accent: '#34693F', track: '#D3DDD0' },
    dark: { bg: '#1C221C', border: '#3B433B', text: '#E4EAE0', muted: '#B6C0B2', accent: '#9BD4A1', track: '#2D362D' },
  },
  ocean: {
    light: { bg: '#E4EFF1', border: '#BEC9CB', text: '#161D1E', muted: '#424C4E', accent: '#006874', track: '#CFE0E3' },
    dark: { bg: '#182122', border: '#384446', text: '#E1E9EA', muted: '#B4C1C3', accent: '#82D3E0', track: '#2B3638' },
  },
  plum: {
    light: { bg: '#F5E7EC', border: '#D4C2C8', text: '#21191C', muted: '#53454A', accent: '#8E4466', track: '#E3CFD6' },
    dark: { bg: '#241B1F', border: '#4A3A41', text: '#F2E3E8', muted: '#CEBAC1', accent: '#FFB0D0', track: '#382C31' },
  },
  amber: {
    light: { bg: '#F4EBD9', border: '#D4C5AA', text: '#211B13', muted: '#554A3B', accent: '#8A5A00', track: '#E3D5BC' },
    dark: { bg: '#231D14', border: '#4C4130', text: '#F1E6D7', muted: '#CBBDAA', accent: '#F9BD57', track: '#372E20' },
  },
  crimson: {
    light: { bg: '#F6E7E8', border: '#D8BFC2', text: '#23191A', muted: '#574648', accent: '#9E2A3B', track: '#E6CFD2' },
    dark: { bg: '#251B1D', border: '#4E3C3F', text: '#F4E2E4', muted: '#D1BCBF', accent: '#FFB2BC', track: '#3A2C2F' },
  },
  cobalt: {
    light: { bg: '#E8EFFA', border: '#BECAE0', text: '#181C23', muted: '#464D5A', accent: '#1557B0', track: '#D2DDF0' },
    dark: { bg: '#1B222F', border: '#3A465C', text: '#E6ECF7', muted: '#B8C3D6', accent: '#A4C8FF', track: '#2D374A' },
  },
  forest: {
    light: { bg: '#E4F0EA', border: '#BACCC3', text: '#161D1A', muted: '#424E48', accent: '#0E6B4E', track: '#CEE0D7' },
    dark: { bg: '#18241F', border: '#354840', text: '#E2ECE7', muted: '#B3C4BC', accent: '#86DBBA', track: '#293A33' },
  },
  monochrome: {
    light: { bg: '#ECEEF1', border: '#C4C8D0', text: '#181A1E', muted: '#4E525B', accent: '#3F434A', track: '#D7DAE0' },
    dark: { bg: '#1D1F24', border: '#3E424B', text: '#EBEDF2', muted: '#B7BCC6', accent: '#D4D8E0', track: '#2F333B' },
  },
};

function resolvePalette(
  theme: WidgetChartTheme,
  style: WidgetChartStyle,
  seed: WidgetChartSeed,
): ResolvedWidgetPalette {
  const isDark = theme === 'dark';
  const trendDown = isDark ? '#58D6A2' : '#0B7A54';
  const trendUp = isDark ? '#F58A98' : '#BE354D';
  const trendFlat = isDark ? '#F0BE68' : '#B4690E';

  if (style === 'paper-editorial') {
    return isDark
      ? {
          cardBg: '#221F1B', cardBorder: '#3B352E', textPrimary: '#F2ECE1', textMuted: '#C7BDAE',
          textSubtle: '#A89E8E', grid: 'rgba(242,236,225,0.14)', axisLine: 'rgba(242,236,225,0.22)',
          divider: 'rgba(242,236,225,0.12)', track: '#332E27', accent: '#93C5FD',
          trendDown, trendUp, trendFlat,
        }
      : {
          cardBg: '#FFFDF8', cardBorder: '#D9CFBC', textPrimary: '#1F1B16', textMuted: '#5C5346',
          textSubtle: '#73695A', grid: 'rgba(31,27,22,0.12)', axisLine: 'rgba(31,27,22,0.20)',
          divider: 'rgba(31,27,22,0.11)', track: '#EAE1D0', accent: '#1E3A5F',
          trendDown, trendUp, trendFlat,
        };
  }

  if (style === 'nordic-slate') {
    return isDark
      ? {
          cardBg: '#172334', cardBorder: '#2E4059', textPrimary: '#E7F0F9', textMuted: '#A8BDD4',
          textSubtle: '#8DA4BF', grid: 'rgba(231,240,249,0.14)', axisLine: 'rgba(231,240,249,0.22)',
          divider: 'rgba(231,240,249,0.12)', track: '#25354C', accent: '#7CC4FA',
          trendDown, trendUp, trendFlat,
        }
      : {
          cardBg: '#FFFFFF', cardBorder: '#CFDCE8', textPrimary: '#14202C', textMuted: '#4C6074',
          textSubtle: '#61758A', grid: 'rgba(20,32,44,0.12)', axisLine: 'rgba(20,32,44,0.20)',
          divider: 'rgba(20,32,44,0.11)', track: '#E1E9F2', accent: '#1D5B8F',
          trendDown, trendUp, trendFlat,
        };
  }

  if (style === 'obsidian-focus') {
    return isDark
      ? {
          cardBg: '#13161C', cardBorder: '#2A303C', textPrimary: '#F3F4F6', textMuted: '#A3AAB6',
          textSubtle: '#88909E', grid: 'rgba(243,244,246,0.13)', axisLine: 'rgba(243,244,246,0.21)',
          divider: 'rgba(243,244,246,0.11)', track: '#242934', accent: '#34D399',
          trendDown, trendUp, trendFlat,
        }
      : {
          cardBg: '#FFFFFF', cardBorder: '#D4D9E0', textPrimary: '#111317', textMuted: '#4E5561',
          textSubtle: '#636A76', grid: 'rgba(17,19,23,0.11)', axisLine: 'rgba(17,19,23,0.19)',
          divider: 'rgba(17,19,23,0.10)', track: '#E5E8ED', accent: '#057A55',
          trendDown, trendUp, trendFlat,
        };
  }

  if (style === 'crimson-atelier') {
    return isDark
      ? {
          cardBg: '#260910', cardBorder: 'rgba(244,205,210,0.24)', textPrimary: '#FAF0EE', textMuted: '#D7A7AE',
          textSubtle: '#BA858E', grid: 'rgba(244,205,210,0.13)', axisLine: 'rgba(244,205,210,0.22)',
          divider: 'rgba(244,205,210,0.14)', track: '#42121D', accent: '#E25568',
          trendDown, trendUp, trendFlat,
        }
      : {
          cardBg: '#FFF9F5', cardBorder: 'rgba(74,28,36,0.22)', textPrimary: '#2B1015', textMuted: '#6B3B43',
          textSubtle: '#85535C', grid: 'rgba(74,28,36,0.11)', axisLine: 'rgba(74,28,36,0.20)',
          divider: 'rgba(74,28,36,0.12)', track: '#F2E0DE', accent: '#9E1E32',
          trendDown, trendUp, trendFlat,
        };
  }

  if (style === 'liquid-glass') {
    return isDark
      ? {
          cardBg: '#11182B', cardBorder: 'rgba(226,232,240,0.22)', textPrimary: '#F1F5F9', textMuted: '#B6C3D5',
          textSubtle: '#91A2B9', grid: 'rgba(226,232,240,0.14)', axisLine: 'rgba(226,232,240,0.22)',
          divider: 'rgba(226,232,240,0.13)', track: 'rgba(226,232,240,0.16)', accent: '#818CF8',
          trendDown, trendUp, trendFlat,
        }
      : {
          cardBg: '#F4F7FF', cardBorder: 'rgba(79,70,229,0.22)', textPrimary: '#0F172A', textMuted: '#475569',
          textSubtle: '#5D6C80', grid: 'rgba(15,23,42,0.12)', axisLine: 'rgba(15,23,42,0.20)',
          divider: 'rgba(15,23,42,0.11)', track: '#DDE5F5', accent: '#4F46E5',
          trendDown, trendUp, trendFlat,
        };
  }

  const m3 = (M3_SEED_TOKENS[seed] ?? M3_SEED_TOKENS.terracotta)[isDark ? 'dark' : 'light'];
  return {
    cardBg: m3.bg,
    cardBorder: m3.border,
    textPrimary: m3.text,
    textMuted: m3.muted,
    textSubtle: isDark ? 'rgba(244,238,232,0.68)' : 'rgba(34,25,22,0.64)',
    grid: isDark ? 'rgba(255,248,242,0.14)' : 'rgba(34,25,22,0.12)',
    axisLine: isDark ? 'rgba(255,248,242,0.22)' : 'rgba(34,25,22,0.20)',
    divider: isDark ? 'rgba(255,248,242,0.13)' : 'rgba(34,25,22,0.12)',
    track: m3.track,
    accent: m3.accent,
    trendDown,
    trendUp,
    trendFlat,
  };
}

const payloadCache = new Map<string, { expiresAt: number; payload: WidgetFeedPayload }>();

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  const envProject = process.env.FIREBASE_PROJECT_ID;
  const envDb = process.env.FIREBASE_DATABASE_ID;
  const envKey = process.env.FIREBASE_API_KEY;
  if (envProject && envDb && envKey) {
    return { projectId: envProject, firestoreDatabaseId: envDb, apiKey: envKey };
  }

  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    if (
      typeof parsed.projectId === 'string' &&
      typeof parsed.firestoreDatabaseId === 'string' &&
      typeof parsed.apiKey === 'string' &&
      parsed.projectId && parsed.firestoreDatabaseId && parsed.apiKey
    ) {
      return { projectId: parsed.projectId, firestoreDatabaseId: parsed.firestoreDatabaseId, apiKey: parsed.apiKey };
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

function clampInt(raw: string, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampFloat(raw: string, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function parseBool(raw: string, fallback: boolean): boolean {
  if (!raw) return fallback;
  if (raw === '0' || raw === 'false' || raw === 'off' || raw === 'no') return false;
  if (raw === '1' || raw === 'true' || raw === 'on' || raw === 'yes') return true;
  return fallback;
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

function decodeFirestoreFields(fields: Record<string, Record<string, unknown>>): WidgetFeedPayload {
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

  const subHistory: WidgetSubHistoryPoint[] = [];
  const rawSubValues = (
    fields.subHistory?.arrayValue as { values?: Array<{ stringValue?: unknown }> } | undefined
  )?.values;
  if (Array.isArray(rawSubValues)) {
    for (const item of rawSubValues) {
      if (typeof item?.stringValue !== 'string' || item.stringValue.length > 400) continue;
      const match = WIDGET_SUB_HISTORY_ENTRY_REGEX.exec(item.stringValue.trim());
      if (!match) continue;
      const entryMap: Record<string, number> = {};
      if (match[2]) {
        for (const pair of match[2].split(',')) {
          const eqIdx = pair.indexOf('=');
          if (eqIdx <= 0) continue;
          const subName = pair.slice(0, eqIdx).trim();
          const count = Number.parseInt(pair.slice(eqIdx + 1).trim(), 10);
          if (subName in SUBJECT_COLORS && Number.isFinite(count) && count >= 0) {
            entryMap[subName] = Math.min(999, count);
          }
        }
      }
      subHistory.push({ date: match[1], bySub: entryMap });
    }
  }
  subHistory.sort((a, b) => a.date.localeCompare(b.date));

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
    subHistory: subHistory.slice(-30),
    updatedAt,
  };
}

function computeNiceTicks(rawMax: number, targetIntervals = 4): { yMax: number; ticks: number[] } {
  if (rawMax <= 0) return { yMax: 4, ticks: [0, 1, 2, 3, 4] };
  const rawStep = rawMax / targetIntervals;
  const candidates = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 50, 100, 200, 250];
  const step = candidates.find((c) => c >= rawStep) ?? Math.ceil(rawStep / 50) * 50;
  const yMax = Math.ceil(rawMax / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= yMax; v += step) ticks.push(v);
  return { yMax, ticks };
}

function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildSubjectLinesBody(
  payload: WidgetFeedPayload,
  opts: WidgetChartOptions,
  palette: ResolvedWidgetPalette,
  dims: { W: number; H: number },
  layout: {
    padX: number;
    topY: number;
    isCompact: boolean;
    isWide: boolean;
    isTall: boolean;
    s: number;
    fontSans: string;
    fontMono: string;
    dotFill: string;
    dateDisplay: string;
    streamText: string;
  },
): string {
  const { W, H } = dims;
  const { padX, topY, isCompact, isWide, isTall, s, fontSans, fontMono, dotFill, dateDisplay, streamText } = layout;

  const filterSub = opts.subjectFilter && opts.subjectFilter in SUBJECT_COLORS ? opts.subjectFilter : '';
  const defaultTitle = filterSub || 'By Subject';
  const headerTitleText = escapeXml((opts.title && opts.title.trim()) || defaultTitle);

  const fsHeader = Math.round(19 * s);
  const fsDate = Math.round((isCompact ? 17 : 18) * s);
  const fsAxis = Math.round((isCompact ? 16 : isWide ? 15 : 17) * s);
  const fsLegend = Math.round((isCompact ? 14 : isWide ? 14 : isTall ? 17 : 16) * Math.min(1.12, s));

  const rawSubHistory = (payload.subHistory ?? [])
    .filter((pt) => pt && pt.date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-opts.days);

  const hasCloudHistory = rawSubHistory.length > 0;
  const series: WidgetSubHistoryPoint[] = hasCloudHistory
    ? rawSubHistory
    : Object.keys(payload.bySub).length > 0
      ? [{ date: payload.date || '', bySub: { ...payload.bySub } }]
      : [];

  const subjectSet = new Set<string>();
  Object.keys(payload.bySub).forEach((name) => {
    if (name in SUBJECT_COLORS) subjectSet.add(name);
  });
  series.forEach((pt) => {
    Object.keys(pt.bySub).forEach((name) => {
      if (name in SUBJECT_COLORS) subjectSet.add(name);
    });
  });

  const canonicalOrder = Object.keys(SUBJECT_COLORS);
  let activeSubjects = canonicalOrder.filter((sub) => subjectSet.has(sub));
  if (filterSub) {
    activeSubjects = [filterSub];
  } else if (activeSubjects.length > 6) {
    const latestMap = series[series.length - 1]?.bySub ?? payload.bySub;
    activeSubjects = activeSubjects
      .sort((a, b) => (latestMap[b] ?? 0) - (latestMap[a] ?? 0))
      .slice(0, 6);
  }

  let cursorY = topY;
  let headerSvg = '';
  if (opts.showHeader) {
    const headerBaseline = cursorY + fsHeader * 0.8;
    const leftText = isCompact
      ? headerTitleText
      : `${headerTitleText}  ·  ${streamText}  ·  ${opts.days}d`;
    headerSvg = `
    <text x="${padX}" y="${headerBaseline.toFixed(1)}" font-family="${fontSans}" font-size="${fsHeader}" font-weight="700" fill="${palette.textMuted}">${leftText}</text>
    <text x="${W - padX}" y="${headerBaseline.toFixed(1)}" text-anchor="end" font-family="${fontSans}" font-size="${fsDate}" font-weight="600" fill="${palette.textSubtle}">${escapeXml(dateDisplay)}</text>`;
    cursorY = headerBaseline + (isCompact ? 14 : 18);
  }

  let legendSvg = '';
  if (opts.showSubjects && activeSubjects.length > 0) {
    const useShort = isCompact || isWide || activeSubjects.length >= 5;
    const chipH = Math.round(fsLegend + 16);
    const gapX = isCompact ? 10 : 12;
    const gapY = isCompact ? 8 : 10;
    const maxRowW = W - padX * 2;
    const pillPadX = isCompact ? 10 : 12;

    const items = activeSubjects.map((name) => {
      const label = useShort ? (SUBJECT_SHORT[name] || name) : name;
      const estW = Math.round(pillPadX * 2 + 16 + label.length * fsLegend * 0.6);
      return { name, label, color: SUBJECT_COLORS[name] || palette.accent, w: estW };
    });

    const rows: Array<typeof items> = [];
    let currentRow: typeof items = [];
    let rowW = 0;
    items.forEach((it) => {
      const nextW = currentRow.length === 0 ? it.w : rowW + gapX + it.w;
      if (currentRow.length > 0 && nextW > maxRowW) {
        rows.push(currentRow);
        currentRow = [it];
        rowW = it.w;
      } else {
        currentRow.push(it);
        rowW = nextW;
      }
    });
    if (currentRow.length > 0) rows.push(currentRow);

    const pillsMarkup: string[] = [];
    rows.slice(0, isWide ? 1 : 2).forEach((row, rIdx) => {
      let rx = padX;
      const ry = cursorY + rIdx * (chipH + gapY);
      row.forEach((it) => {
        const dashY = ry + chipH / 2;
        const textY = dashY + fsLegend * 0.34;
        pillsMarkup.push(`
          <g>
            <rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${it.w}" height="${chipH}" rx="${Math.round(chipH / 2)}"
              fill="${palette.cardBg}" fill-opacity="0.55" stroke="${palette.cardBorder}" stroke-width="1.2" />
            <line x1="${(rx + pillPadX).toFixed(1)}" y1="${dashY.toFixed(1)}" x2="${(rx + pillPadX + 10).toFixed(1)}" y2="${dashY.toFixed(1)}"
              stroke="${it.color}" stroke-width="3" stroke-linecap="round" />
            <text x="${(rx + pillPadX + 16).toFixed(1)}" y="${textY.toFixed(1)}" font-family="${fontSans}" font-size="${fsLegend}" font-weight="700" fill="${palette.textPrimary}">${escapeXml(it.label)}</text>
          </g>`);
        rx += it.w + gapX;
      });
    });

    const renderedRows = Math.min(rows.length, isWide ? 1 : 2);
    legendSvg = pillsMarkup.join('');
    cursorY += renderedRows * chipH + (renderedRows - 1) * gapY + (isWide ? 16 : 22);
  } else {
    cursorY += 10;
  }

  if (series.length === 0 || activeSubjects.length === 0) {
    return `${headerSvg}${legendSvg}
    <text x="${W / 2}" y="${((cursorY + H) * 0.5).toFixed(1)}" text-anchor="middle" font-family="${fontSans}" font-size="${Math.round(20 * s)}" font-weight="600" fill="${palette.textSubtle}">No subject history logged yet</text>`;
  }

  const padL = opts.showGrid ? Math.round(padX + fsAxis * 2.15 + 10) : padX;
  const padR = padX;
  const xLabelH = opts.showGrid ? Math.round(fsAxis + 18) : 12;
  const footerNoteH = !hasCloudHistory ? Math.round(16 * s + 10) : 0;
  const plotTop = cursorY + 8;
  const plotBottom = Math.max(plotTop + 100, H - xLabelH - footerNoteH - (isCompact ? 20 : 28));
  const plotW = Math.max(100, W - padL - padR);
  const plotH = Math.max(90, plotBottom - plotTop);

  let maxData = 0;
  series.forEach((pt) => {
    activeSubjects.forEach((sub) => {
      const val = pt.bySub[sub] ?? 0;
      if (val > maxData) maxData = val;
    });
  });

  const { yMax, ticks } = computeNiceTicks(maxData, isWide ? 2 : isCompact ? 3 : 4);
  const yAt = (val: number): number =>
    plotBottom - (Math.max(0, Math.min(yMax, val)) / Math.max(1, yMax)) * plotH;
  const xAt = (idx: number): number =>
    series.length === 1
      ? padL + plotW * 0.5
      : padL + (idx / (series.length - 1)) * plotW;

  let gridSvg = '';
  let xLabelsSvg = '';
  if (opts.showGrid) {
    gridSvg = ticks
      .map((val, i) => {
        const y = yAt(val);
        return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}"
          stroke="${i === 0 ? palette.axisLine : palette.grid}" stroke-width="1.35" ${i > 0 ? 'stroke-dasharray="5 6"' : ''} />
        <text x="${padL - 12}" y="${(y + fsAxis * 0.34).toFixed(1)}" text-anchor="end"
          font-family="${fontMono}" font-size="${fsAxis}" font-weight="600" fill="${palette.textSubtle}">${val}</text>`;
      })
      .join('');

    const todayIso = getLocalTodayIso();
    const maxLabels = isCompact ? 3 : isWide ? 5 : 6;
    const labelIndices: number[] = [];
    if (series.length <= maxLabels) {
      for (let i = 0; i < series.length; i += 1) labelIndices.push(i);
    } else {
      for (let i = 0; i < maxLabels; i += 1) {
        const idx = Math.round((i / (maxLabels - 1)) * (series.length - 1));
        if (!labelIndices.includes(idx)) labelIndices.push(idx);
      }
    }

    xLabelsSvg = labelIndices
      .map((idx, pos) => {
        const pt = series[idx];
        if (!pt?.date) return '';
        const text = pt.date === todayIso ? 'Today' : formatShortDate(pt.date);
        const anchor =
          labelIndices.length === 1
            ? 'middle'
            : pos === 0
              ? 'start'
              : pos === labelIndices.length - 1
                ? 'end'
                : 'middle';
        return `<text x="${xAt(idx).toFixed(1)}" y="${(plotBottom + fsAxis + 12).toFixed(1)}" text-anchor="${anchor}"
          font-family="${fontSans}" font-size="${fsAxis}" font-weight="600" fill="${palette.textSubtle}">${escapeXml(text)}</text>`;
      })
      .join('');
  }

  const strokeW = Math.max(2.2, Math.min(5.5, opts.strokeWidth * 0.85));
  const dotR = Math.max(4, strokeW + 1.5);
  const dotStep = series.length > 18 ? 2 : 1;

  const linesMarkup: string[] = [];
  const dotsMarkup: string[] = [];

  const latestMap = series[series.length - 1]?.bySub ?? payload.bySub;
  const drawOrder = [...activeSubjects].sort((a, b) => (latestMap[a] ?? 0) - (latestMap[b] ?? 0));

  drawOrder.forEach((sub) => {
    const color =
      filterSub && opts.accentHex && /^[a-f0-9]{6}$/i.test(opts.accentHex)
        ? `#${opts.accentHex}`
        : SUBJECT_COLORS[sub] || palette.accent;

    const coords = series.map((pt, idx) => ({
      x: xAt(idx),
      y: yAt(pt.bySub[sub] ?? 0),
    }));

    if (coords.length === 1) {
      const p = coords[0];
      linesMarkup.push(
        `<line x1="${padL.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${(padL + plotW).toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="${color}" stroke-width="${strokeW.toFixed(1)}" stroke-dasharray="7 6" opacity="0.65" stroke-linecap="round" />`,
      );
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
      linesMarkup.push(
        `<path d="${segs.join(' ')}" fill="none" stroke="${color}" stroke-width="${strokeW.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />`,
      );
    }

    if (opts.showDots) {
      coords.forEach((pt, idx) => {
        const isEnd = idx === 0 || idx === coords.length - 1;
        if (!isEnd && idx % dotStep !== 0) return;
        const rDot = isEnd && coords.length > 1 ? dotR + 0.5 : dotR;
        dotsMarkup.push(
          `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${rDot.toFixed(1)}" fill="${dotFill}" stroke="${color}" stroke-width="${(strokeW * 0.72).toFixed(1)}" />`,
        );
      });
    }
  });

  const syncNoteSvg = !hasCloudHistory
    ? `<text x="${W / 2}" y="${(H - 14).toFixed(1)}" text-anchor="middle" font-family="${fontSans}" font-size="${Math.round(13 * s)}" font-weight="600" fill="${palette.textSubtle}">Tap Sync once in Recall OS to load full subject history</text>`
    : '';

  return `${headerSvg}${legendSvg}${gridSvg}${linesMarkup.join('')}${dotsMarkup.join('')}${xLabelsSvg}${syncNoteSvg}`;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeDonutArc(
  cx: number,
  cy: number,
  outerR: number,
  startDeg: number,
  endDeg: number,
): string {
  const sweep = endDeg - startDeg;
  const largeArc = sweep > 180 ? 1 : 0;
  const start = polarToCartesian(cx, cy, outerR, startDeg);
  const end = polarToCartesian(cx, cy, outerR, endDeg);
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${outerR.toFixed(2)} ${outerR.toFixed(2)} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function buildSubjectsOrRingBody(
  payload: WidgetFeedPayload,
  opts: WidgetChartOptions,
  palette: ResolvedWidgetPalette,
  dims: { W: number; H: number },
  layout: {
    padX: number;
    topY: number;
    isCompact: boolean;
    isWide: boolean;
    isTall: boolean;
    s: number;
    fontSans: string;
    fontMono: string;
    trendColor: string;
    deltaLabel: string;
    dateDisplay: string;
    streamText: string;
  },
): string {
  const { W, H } = dims;
  const { padX, topY, isCompact, isWide, isTall, s, fontSans, fontMono, trendColor, dateDisplay, streamText } = layout;

  const isRing = opts.chart === 'ring';
  const defaultTitle = isRing ? 'Subject Share' : 'By Subject';
  const headerTitleText = escapeXml((opts.title && opts.title.trim()) || defaultTitle);

  const fsHeader = Math.round(19 * s);
  const fsDate = Math.round((isCompact ? 17 : 18) * s);
  const fsTotal = Math.round((isCompact ? 62 : isTall ? 78 : isWide ? 56 : 68) * s);
  const fsUnit = Math.round((isCompact ? 17 : isWide ? 16 : 20) * s);
  const fsMeta = Math.round((isCompact ? 15 : isWide ? 14 : 17) * s);
  const fsDelta = Math.round((isCompact ? 16 : isWide ? 16 : 19) * s);
  const fsAxis = Math.round((isCompact ? 15 : isWide ? 14 : 16) * s);

  const rankedSubs = Object.entries(payload.bySub)
    .map(([name, count]) => ({ name, count: Math.max(0, Math.round(count)) }))
    .sort((a, b) => b.count - a.count);
  const positiveSubs = rankedSubs.filter((x) => x.count > 0);
  const activeSubs = (positiveSubs.length > 0 ? positiveSubs : rankedSubs).slice(0, isCompact ? 5 : 6);
  const totalFromSubs = rankedSubs.reduce((acc, x) => acc + x.count, 0);
  const denom = Math.max(totalFromSubs, payload.total, 0);
  const topEntry = positiveSubs[0] ?? null;

  let cursorY = topY;
  let headerSvg = '';
  if (opts.showHeader) {
    const headerBaseline = cursorY + fsHeader * 0.8;
    const leftText = isCompact ? headerTitleText : `${headerTitleText}  ·  ${streamText}`;
    headerSvg = `
    <text x="${padX}" y="${headerBaseline.toFixed(1)}" font-family="${fontSans}" font-size="${fsHeader}" font-weight="700" fill="${palette.textMuted}">${leftText}</text>
    <text x="${W - padX}" y="${headerBaseline.toFixed(1)}" text-anchor="end" font-family="${fontSans}" font-size="${fsDate}" font-weight="600" fill="${palette.textSubtle}">${escapeXml(dateDisplay)}</text>`;
    cursorY = headerBaseline + (isCompact ? 14 : 16);
  }

  let kpiSvg = '';
  let contentTop = cursorY + 8;

  if (!isRing || !isCompact) {
    const totalStr = String(payload.total);
    const kpiBaseline = cursorY + fsTotal * 0.8;
    const totalWidthEst = totalStr.length * fsTotal * 0.6;
    const unitX = padX + totalWidthEst + (isCompact ? 12 : 16);
    const countLabel =
      positiveSubs.length > 0
        ? `${positiveSubs.length} ${positiveSubs.length === 1 ? 'subject' : 'subjects'}`
        : 'All clear';

    let rightCallout = '';
    if (opts.showDelta && topEntry && !isCompact) {
      const topShort = SUBJECT_SHORT[topEntry.name] || topEntry.name;
      const topColor = SUBJECT_COLORS[topEntry.name] || trendColor;
      const calloutText = `Top: ${topShort} (${topEntry.count})`;
      rightCallout = `
      <circle cx="${(W - padX - calloutText.length * fsDelta * 0.56 - 14).toFixed(1)}" cy="${(kpiBaseline - fsDelta * 0.34).toFixed(1)}" r="6" fill="${topColor}" />
      <text x="${W - padX}" y="${(kpiBaseline - fsDelta * 0.08).toFixed(1)}" text-anchor="end" font-family="${fontSans}" font-size="${fsDelta}" font-weight="700" fill="${palette.textPrimary}">${escapeXml(calloutText)}</text>`;
    }

    kpiSvg = `
    <text x="${padX}" y="${kpiBaseline.toFixed(1)}" font-family="${fontMono}" font-size="${fsTotal}" font-weight="700" fill="${palette.textPrimary}">${totalStr}</text>
    ${(!isCompact || totalStr.length <= 2)
      ? `<text x="${unitX.toFixed(1)}" y="${(kpiBaseline - fsMeta - 8).toFixed(1)}" font-family="${fontSans}" font-size="${fsUnit}" font-weight="700" fill="${palette.textMuted}">pending</text>
         <text x="${unitX.toFixed(1)}" y="${(kpiBaseline - 2).toFixed(1)}" font-family="${fontSans}" font-size="${fsMeta}" font-weight="500" fill="${palette.textSubtle}">${escapeXml(countLabel)}</text>`
      : ''}
    ${rightCallout}`;
    contentTop = kpiBaseline + (isWide ? 18 : isCompact ? 22 : 26);
  }

  const divSvg = `<line x1="${padX}" y1="${contentTop.toFixed(1)}" x2="${W - padX}" y2="${contentTop.toFixed(1)}" stroke="${palette.divider}" stroke-width="1.2" />`;
  const bodyTop = contentTop + (isWide ? 16 : isCompact ? 18 : 22);
  const bodyBottom = H - (isCompact ? 26 : 32);
  const bodyH = Math.max(80, bodyBottom - bodyTop);

  if (activeSubs.length === 0) {
    return `${headerSvg}${kpiSvg}${divSvg}
    <text x="${W / 2}" y="${(bodyTop + bodyH * 0.5).toFixed(1)}" text-anchor="middle" font-family="${fontSans}" font-size="${Math.round(20 * s)}" font-weight="600" fill="${palette.textSubtle}">No subjects logged yet</text>`;
  }

  if (isRing) {
    const strokeThickness = isCompact ? 34 : isTall ? 48 : isWide ? 36 : 44;
    let cx = 0;
    let cy = 0;
    let ringR = 0;
    let legendX = padX;
    let legendY = bodyTop;
    let legendW = W - padX * 2;
    let legendRowH = 44;
    const legendList = activeSubs.slice(0, isCompact ? 4 : 6);

    if (isCompact) {
      ringR = Math.min(bodyH * 0.27, (W - padX * 2) * 0.27, 94);
      cx = W / 2;
      cy = bodyTop + ringR + strokeThickness * 0.55;
      legendY = cy + ringR + strokeThickness * 0.7 + 14;
      const availLegendH = Math.max(60, bodyBottom - legendY);
      const rowsNeeded = Math.ceil(legendList.length / 2);
      legendRowH = Math.min(44, Math.floor(availLegendH / Math.max(1, rowsNeeded)));
    } else {
      ringR = Math.min(bodyH * 0.43, isWide ? 96 : isTall ? 162 : 138) - strokeThickness * 0.35;
      cx = padX + ringR + strokeThickness * 0.65 + (isWide ? 18 : 10);
      cy = bodyTop + bodyH * 0.5;
      legendX = cx + ringR + strokeThickness * 0.65 + (isWide ? 48 : 42);
      legendW = Math.max(180, W - padX - legendX);
      const maxRowH = isWide ? 42 : isTall ? 68 : 54;
      legendRowH = Math.min(maxRowH, Math.floor(bodyH / Math.max(1, legendList.length)));
      legendY = bodyTop + (bodyH - legendRowH * legendList.length) * 0.5;
    }

    let arcsSvg = `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${ringR.toFixed(1)}" fill="none" stroke="${palette.track}" stroke-width="${strokeThickness}" />`;
    if (denom > 0 && positiveSubs.length > 0) {
      const gapDeg = positiveSubs.length === 1 ? 0 : Math.min(3.5, 18 / positiveSubs.length);
      let angleCursor = 0;
      const segments: string[] = [];
      const segList = positiveSubs.slice(0, 6);
      const segTotal = segList.reduce((acc, x) => acc + x.count, 0);
      segList.forEach((sub, idx) => {
        const share = sub.count / Math.max(segTotal, 1);
        const rawSweep = share * 360;
        const startDeg = angleCursor + gapDeg / 2;
        const endDeg = angleCursor + rawSweep - gapDeg / 2;
        angleCursor += rawSweep;
        if (endDeg - startDeg <= 0.4) return;
        const color = SUBJECT_COLORS[sub.name] || palette.accent;
        if (segList.length === 1 && share >= 0.999) {
          segments.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${ringR.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${strokeThickness}" />`);
        } else {
          segments.push(
            `<path d="${describeDonutArc(cx, cy, ringR, startDeg, endDeg)}" fill="none" stroke="${color}" stroke-width="${strokeThickness}" stroke-linecap="butt" data-idx="${idx}" />`,
          );
        }
      });
      arcsSvg += segments.join('');
    }

    const fsCenterVal = Math.round((isCompact ? 42 : isWide ? 40 : isTall ? 58 : 48) * Math.min(1.18, s));
    const fsCenterLbl = Math.round((isCompact ? 13 : 14) * Math.min(1.18, s));
    const centerSvg = `
      <text x="${cx.toFixed(1)}" y="${(cy + fsCenterVal * 0.14).toFixed(1)}" text-anchor="middle" font-family="${fontMono}" font-size="${fsCenterVal}" font-weight="700" fill="${palette.textPrimary}">${payload.total}</text>
      <text x="${cx.toFixed(1)}" y="${(cy + fsCenterVal * 0.14 + fsCenterLbl + 10).toFixed(1)}" text-anchor="middle" font-family="${fontSans}" font-size="${fsCenterLbl}" font-weight="600" fill="${palette.textSubtle}">${payload.total === 0 ? 'All clear' : 'pending'}</text>`;

    let legendSvg = '';
    if (isCompact) {
      const colGap = 18;
      const colW = (legendW - colGap) / 2;
      const fsLeg = Math.round(15 * Math.min(1.15, s));
      legendSvg = legendList
        .map((sub, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const lx = legendX + col * (colW + colGap);
          const ly = legendY + row * legendRowH + legendRowH * 0.52;
          const color = SUBJECT_COLORS[sub.name] || palette.accent;
          const name = escapeXml(SUBJECT_SHORT[sub.name] || sub.name.slice(0, 7));
          const pct = denom > 0 ? `${Math.round((sub.count / denom) * 100)}%` : '0%';
          return `
            <circle cx="${(lx + 6).toFixed(1)}" cy="${(ly - fsLeg * 0.32).toFixed(1)}" r="5.5" fill="${color}" />
            <text x="${(lx + 19).toFixed(1)}" y="${ly.toFixed(1)}" font-family="${fontSans}" font-size="${fsLeg}" font-weight="700" fill="${palette.textMuted}">${name}</text>
            <text x="${(lx + colW).toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="end" font-family="${fontMono}" font-size="${fsLeg}" font-weight="700" fill="${palette.textPrimary}">${sub.count}${opts.showSubjects ? ` · ${pct}` : ''}</text>`;
        })
        .join('');
    } else {
      const fsLeg = Math.round((isWide ? 16 : isTall ? 20 : 18) * Math.min(1.15, s));
      const fsVal = Math.round((isWide ? 16 : isTall ? 21 : 18) * Math.min(1.15, s));
      legendSvg = legendList
        .map((sub, idx) => {
          const ly = legendY + idx * legendRowH + legendRowH * 0.62;
          const color = SUBJECT_COLORS[sub.name] || palette.accent;
          const rawLabel = isWide ? (SUBJECT_SHORT[sub.name] || sub.name) : sub.name;
          const name = escapeXml(rawLabel.length > 16 ? `${rawLabel.slice(0, 15)}…` : rawLabel);
          const pct = denom > 0 ? Math.round((sub.count / denom) * 100) : 0;
          const valueStr = opts.showSubjects ? `${sub.count}  (${pct}%)` : `${sub.count}`;
          return `
            <circle cx="${(legendX + 7).toFixed(1)}" cy="${(ly - fsLeg * 0.33).toFixed(1)}" r="6.5" fill="${color}" />
            <text x="${(legendX + 24).toFixed(1)}" y="${ly.toFixed(1)}" font-family="${fontSans}" font-size="${fsLeg}" font-weight="700" fill="${palette.textMuted}">${name}</text>
            <text x="${(legendX + legendW).toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="end" font-family="${fontMono}" font-size="${fsVal}" font-weight="700" fill="${palette.textPrimary}">${valueStr}</text>`;
        })
        .join('');
    }

    return `${headerSvg}${kpiSvg}${divSvg}${arcsSvg}${centerSvg}${legendSvg}`;
  }

  // Dedicated "By Subject" Horizontal Bar Chart
  const maxVal = computeNiceMax(Math.max(...activeSubs.map((x) => x.count), 1));
  const midVal = Math.round(maxVal / 2);

  if (isWide) {
    const colGap = 36;
    const colW = (W - padX * 2 - colGap) / 2;
    const rowsPerCol = Math.ceil(activeSubs.length / 2);
    const rowH = Math.floor(bodyH / Math.max(1, rowsPerCol));
    const fsName = Math.round(16 * Math.min(1.16, s));
    const fsVal = Math.round(16 * Math.min(1.16, s));
    const barH = 12;

    const cells = activeSubs.map((sub, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = padX + col * (colW + colGap);
      const cy = bodyTop + row * rowH + rowH * 0.34;
      const color = SUBJECT_COLORS[sub.name] || palette.accent;
      const label = escapeXml(SUBJECT_SHORT[sub.name] || sub.name.slice(0, 10));
      const pct = denom > 0 ? Math.round((sub.count / denom) * 100) : 0;
      const valText = opts.showSubjects ? `${sub.count} · ${pct}%` : `${sub.count}`;
      const ratio = sub.count > 0 ? Math.max(sub.count / maxVal, 0.04) : 0;
      return `
        <g>
          <circle cx="${(cx + 5).toFixed(1)}" cy="${(cy - fsName * 0.34).toFixed(1)}" r="4.8" fill="${color}" />
          <text x="${(cx + 16).toFixed(1)}" y="${cy.toFixed(1)}" font-family="${fontSans}" font-size="${fsName}" font-weight="700" fill="${palette.textMuted}">${label}</text>
          <text x="${(cx + colW).toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="end" font-family="${fontMono}" font-size="${fsVal}" font-weight="700" fill="${palette.textPrimary}">${valText}</text>
          <rect x="${cx.toFixed(1)}" y="${(cy + 10).toFixed(1)}" width="${colW.toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="${palette.track}" />
          ${ratio > 0 ? `<rect x="${cx.toFixed(1)}" y="${(cy + 10).toFixed(1)}" width="${(ratio * colW).toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="${color}" />` : ''}
        </g>`;
    });
    return `${headerSvg}${kpiSvg}${divSvg}${cells.join('')}`;
  }

  const axisSpaceH = opts.showGrid ? Math.round(fsAxis + 16) : 6;
  const chartBottom = bodyBottom - axisSpaceH;
  const chartH = Math.max(80, chartBottom - bodyTop);
  const labelW = isCompact ? 86 : 168;
  const valW = opts.showSubjects ? (isCompact ? 62 : 112) : (isCompact ? 42 : 56);
  const barX = padX + labelW;
  const barW = Math.max(100, W - padX - barX - valW);
  const rowH = Math.floor(chartH / activeSubs.length);
  const barH = Math.max(14, Math.min(isTall ? 30 : 24, Math.floor(rowH * 0.42)));
  const fsName = Math.round((isCompact ? 16 : isTall ? 20 : 18) * Math.min(1.16, s));
  const fsVal = Math.round((isCompact ? 16 : isTall ? 21 : 19) * Math.min(1.16, s));

  let gridSvg = '';
  if (opts.showGrid) {
    const ticks = isCompact ? [0, maxVal] : [0, midVal, maxVal];
    gridSvg = ticks
      .map((val, i) => {
        const x = barX + (val / maxVal) * barW;
        const anchor = i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle';
        return `
          <line x1="${x.toFixed(1)}" y1="${bodyTop.toFixed(1)}" x2="${x.toFixed(1)}" y2="${chartBottom.toFixed(1)}"
            stroke="${i === 0 ? palette.axisLine : palette.grid}" stroke-width="1.2" ${i > 0 ? 'stroke-dasharray="5 6"' : ''} />
          <text x="${x.toFixed(1)}" y="${(chartBottom + fsAxis + 10).toFixed(1)}" text-anchor="${anchor}"
            font-family="${fontMono}" font-size="${fsAxis}" font-weight="600" fill="${palette.textSubtle}">${val}</text>`;
      })
      .join('');
  }

  const rows = activeSubs.map((sub, idx) => {
    const centerY = bodyTop + idx * rowH + rowH * 0.5;
    const color = SUBJECT_COLORS[sub.name] || palette.accent;
    const rawName = isCompact ? (SUBJECT_SHORT[sub.name] || sub.name) : sub.name;
    const maxChars = isCompact ? 8 : 15;
    const label = escapeXml(rawName.length > maxChars ? `${rawName.slice(0, maxChars - 1)}…` : rawName);
    const ratio = sub.count > 0 ? Math.max(sub.count / maxVal, 0.03) : 0;
    const pct = denom > 0 ? Math.round((sub.count / denom) * 100) : 0;
    const valText = opts.showSubjects ? (isCompact ? `${sub.count}` : `${sub.count}  ${pct}%`) : `${sub.count}`;
    return `
      <g>
        <circle cx="${(padX + 6).toFixed(1)}" cy="${centerY.toFixed(1)}" r="${isCompact ? 5 : 5.5}" fill="${color}" />
        <text x="${(padX + 20).toFixed(1)}" y="${(centerY + fsName * 0.34).toFixed(1)}" font-family="${fontSans}" font-size="${fsName}" font-weight="700" fill="${palette.textMuted}">${label}</text>
        <rect x="${barX.toFixed(1)}" y="${(centerY - barH / 2).toFixed(1)}" width="${barW.toFixed(1)}" height="${barH}" rx="${(barH / 2).toFixed(1)}" fill="${palette.track}" />
        ${ratio > 0 ? `<rect x="${barX.toFixed(1)}" y="${(centerY - barH / 2).toFixed(1)}" width="${(ratio * barW).toFixed(1)}" height="${barH}" rx="${(barH / 2).toFixed(1)}" fill="${color}" />` : ''}
        <text x="${W - padX}" y="${(centerY + fsVal * 0.34).toFixed(1)}" text-anchor="end" font-family="${fontMono}" font-size="${fsVal}" font-weight="700" fill="${palette.textPrimary}">${valText}</text>
      </g>`;
  });

  return `${headerSvg}${kpiSvg}${divSvg}${gridSvg}${rows.join('')}`;
}

function buildSvg(payload: WidgetFeedPayload, opts: WidgetChartOptions): string {
  const isDark = opts.theme === 'dark';
  const palette = resolvePalette(opts.theme, opts.style, opts.seed);
  const { W, H, OUT_W, OUT_H } = SIZE_DIMENSIONS[opts.size] ?? SIZE_DIMENSIONS['4x3'];
  const s = TEXT_SCALE_FACTOR[opts.textScale] ?? 1.18;
  const isCompact = opts.size === '2x2';
  const isWide = opts.size === '4x2';
  const isTall = opts.size === '4x4';

  const fontSans = 'Liberation Sans, DejaVu Sans, sans-serif';
  const fontMono = 'Liberation Mono, DejaVu Sans Mono, monospace';

  const bgAlpha = Math.max(0, Math.min(1, opts.bgOpacity / 100));
  const dotFill = bgAlpha < 0.25 ? (isDark ? '#0F172A' : '#FFFFFF') : palette.cardBg;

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

  const trendColor = opts.accentHex && /^[a-f0-9]{6}$/i.test(opts.accentHex)
    ? `#${opts.accentHex}`
    : trendKind === 'down'
      ? palette.trendDown
      : trendKind === 'up'
        ? palette.trendUp
        : palette.trendFlat;

  const deltaLabel =
    delta !== null
      ? delta < 0
        ? `-${Math.abs(delta)} cleared`
        : delta > 0
          ? `+${delta} added`
          : 'Steady'
      : payload.total === 0
        ? 'All clear'
        : 'Day 1';

  const headerTitleText = escapeXml((opts.title && opts.title.trim()) || 'Backlog');
  const streamText = escapeXml(payload.stream || 'Recall OS');
  const dateDisplay = payload.date ? formatShortDate(payload.date) : 'Waiting';

  const padX = isCompact ? 34 : 42;
  const topY = isCompact ? 36 : 42;
  const r = Math.max(0, Math.min(44, opts.radius));
  const borderRect = opts.showBorder && bgAlpha > 0
    ? `<rect x="0.9" y="0.9" width="${W - 1.8}" height="${H - 1.8}" rx="${Math.max(0, r - 0.8).toFixed(1)}" fill="none" stroke="${palette.cardBorder}" stroke-width="1.8" />`
    : opts.showBorder
      ? `<rect x="0.9" y="0.9" width="${W - 1.8}" height="${H - 1.8}" rx="${Math.max(0, r - 0.8).toFixed(1)}" fill="none" stroke="${palette.cardBorder}" stroke-opacity="0.45" stroke-width="1.5" />`
      : '';

  if (opts.chart === 'subjects') {
    const inner = buildSubjectLinesBody(payload, opts, palette, { W, H }, {
      padX,
      topY,
      isCompact,
      isWide,
      isTall,
      s,
      fontSans,
      fontMono,
      dotFill,
      dateDisplay,
      streamText,
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <clipPath id="cardClip">
      <rect x="0" y="0" width="${W}" height="${H}" rx="${r}" ry="${r}" />
    </clipPath>
  </defs>
  <g clip-path="url(#cardClip)">
    ${bgAlpha > 0 ? `<rect x="0" y="0" width="${W}" height="${H}" rx="${r}" fill="${palette.cardBg}" fill-opacity="${bgAlpha.toFixed(2)}" />` : ''}
    ${inner}
  </g>
  ${borderRect}
</svg>`;
  }

  if (opts.chart === 'bars' || opts.chart === 'ring') {
    const inner = buildSubjectsOrRingBody(payload, opts, palette, { W, H }, {
      padX,
      topY,
      isCompact,
      isWide,
      isTall,
      s,
      fontSans,
      fontMono,
      trendColor,
      deltaLabel,
      dateDisplay,
      streamText,
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <clipPath id="cardClip">
      <rect x="0" y="0" width="${W}" height="${H}" rx="${r}" ry="${r}" />
    </clipPath>
  </defs>
  <g clip-path="url(#cardClip)">
    ${bgAlpha > 0 ? `<rect x="0" y="0" width="${W}" height="${H}" rx="${r}" fill="${palette.cardBg}" fill-opacity="${bgAlpha.toFixed(2)}" />` : ''}
    ${inner}
  </g>
  ${borderRect}
</svg>`;
  }

  const fsHeader = Math.round(19 * s);
  const fsDate = Math.round((isCompact ? 17 : 18) * s);
  const fsTotal = Math.round((isCompact ? 76 : isTall ? 92 : isWide ? 64 : 80) * s);
  const fsUnit = Math.round((isCompact ? 20 : isWide ? 18 : 22) * s);
  const fsMeta = Math.round((isCompact ? 16 : isWide ? 15 : 18) * s);
  const fsDelta = Math.round((isCompact ? 19 : isWide ? 18 : 21) * s);
  const fsAxis = Math.round((isCompact ? 17 : isWide ? 16 : 18) * s);
  const fsSubName = Math.round((isCompact ? 18 : isWide ? 16 : 19) * s);
  const fsSubVal = Math.round((isCompact ? 20 : isWide ? 18 : 22) * s);

  let cursorY = topY;
  let headerSvg = '';
  if (opts.showHeader) {
    const headerBaseline = cursorY + fsHeader * 0.8;
    const leftText = isCompact ? headerTitleText : `${headerTitleText}  ·  ${streamText}`;
    headerSvg = `
    <text x="${padX}" y="${headerBaseline.toFixed(1)}" font-family="${fontSans}" font-size="${fsHeader}" font-weight="700" fill="${palette.textMuted}">${leftText}</text>
    <text x="${W - padX}" y="${headerBaseline.toFixed(1)}" text-anchor="end" font-family="${fontSans}" font-size="${fsDate}" font-weight="600" fill="${palette.textSubtle}">${escapeXml(dateDisplay)}</text>`;
    cursorY = headerBaseline + (isCompact ? 16 : 18);
  }

  const totalStr = String(payload.total);
  const kpiBaseline = cursorY + fsTotal * 0.82;
  const totalWidthEst = totalStr.length * fsTotal * 0.61;
  const unitX = padX + totalWidthEst + (isCompact ? 14 : 18);
  const subTitle = escapeXml(
    isCompact
      ? `${opts.days}d · ${rawSeries.length} logs`
      : `${opts.days}d trend · ${rawSeries.length} ${rawSeries.length === 1 ? 'log' : 'logs'}`,
  );

  const arrowScale = Math.max(1.1, s * 1.15);
  const arrowPath =
    trendKind === 'down'
      ? 'M 0 0 L 5.5 5.5 L 9.5 1.5 L 14 6 M 10 6 L 14 6 L 14 2'
      : trendKind === 'up'
        ? 'M 0 6 L 5.5 0.5 L 9.5 4.5 L 14 0 M 10 0 L 14 0 L 14 4'
        : 'M 0 3 L 13 3';
  const deltaTextW = deltaLabel.length * fsDelta * 0.56 + 24 * arrowScale * 0.8;

  const deltaSvg = opts.showDelta
    ? `
    <g transform="translate(${(W - padX - deltaTextW).toFixed(1)}, ${(kpiBaseline - (isCompact ? fsDelta * 0.25 : fsTotal * 0.30)).toFixed(1)})">
      <path d="${arrowPath}" transform="translate(0, ${(-7 * arrowScale).toFixed(1)}) scale(${arrowScale.toFixed(2)})" fill="none" stroke="${trendColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <text x="${(18 * arrowScale + 6).toFixed(1)}" y="0" font-family="${fontSans}" font-size="${fsDelta}" font-weight="700" fill="${trendColor}">${escapeXml(deltaLabel)}</text>
    </g>`
    : '';

  const showUnitInline = !isCompact || totalStr.length <= 2;
  const kpiSvg = `
    <text x="${padX}" y="${kpiBaseline.toFixed(1)}" font-family="${fontMono}" font-size="${fsTotal}" font-weight="700" fill="${palette.textPrimary}">${totalStr}</text>
    ${showUnitInline
      ? `<text x="${unitX.toFixed(1)}" y="${(kpiBaseline - fsMeta - 10).toFixed(1)}" font-family="${fontSans}" font-size="${fsUnit}" font-weight="700" fill="${palette.textMuted}">pending</text>
         <text x="${unitX.toFixed(1)}" y="${(kpiBaseline - 4).toFixed(1)}" font-family="${fontSans}" font-size="${fsMeta}" font-weight="500" fill="${palette.textSubtle}">${subTitle}</text>`
      : `<text x="${padX}" y="${(kpiBaseline + fsMeta + 8).toFixed(1)}" font-family="${fontSans}" font-size="${fsMeta}" font-weight="600" fill="${palette.textSubtle}">pending · ${subTitle}</text>`}
    ${deltaSvg}`;

  const kpiBottom = showUnitInline ? kpiBaseline + (isCompact ? 24 : 26) : kpiBaseline + fsMeta + 24;

  const maxSubs = isCompact ? 3 : isTall ? 5 : isWide ? 4 : 4;
  const subEntries = Object.entries(payload.bySub)
    .map(([name, count]) => ({ name, count: Math.max(0, count) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, maxSubs);
  const subSectionH = opts.showSubjects
    ? isCompact ? 110 : isWide ? 86 : isTall ? 172 : 120
    : 0;

  const plotTop = kpiBottom + (isWide ? 10 : 18);
  const xLabelH = opts.showGrid ? Math.round(fsAxis + 18) : 10;
  const plotBottom = Math.max(plotTop + 110, H - subSectionH - xLabelH - (opts.showSubjects ? 16 : 26));
  const padL = opts.showGrid ? Math.round(padX + fsAxis * 2.1 + 10) : padX;
  const padR = padX;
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

  let gridSvg = '';
  let xLabelsSvg = '';
  if (opts.showGrid) {
    const yTicks = isWide
      ? [{ val: yMax, y: yAt(yMax) }, { val: 0, y: yAt(0) }]
      : [{ val: yMax, y: yAt(yMax) }, { val: yMid, y: yAt(yMid) }, { val: 0, y: yAt(0) }];
    gridSvg = yTicks
      .map(
        (t, i) => `
        <line x1="${padL}" y1="${t.y.toFixed(1)}" x2="${padL + plotW}" y2="${t.y.toFixed(1)}"
          stroke="${i === yTicks.length - 1 ? palette.axisLine : palette.grid}" stroke-width="1.4" ${i < yTicks.length - 1 ? 'stroke-dasharray="5 6"' : ''} />
        <text x="${padL - 12}" y="${(t.y + fsAxis * 0.34).toFixed(1)}" text-anchor="end"
          font-family="${fontMono}" font-size="${fsAxis}" font-weight="600" fill="${palette.textSubtle}">${t.val}</text>`,
      )
      .join('');

    const xLabelIndices: number[] = [];
    if (coords.length === 1 && coords[0].date) {
      xLabelIndices.push(0);
    } else if (coords.length === 2 || isCompact) {
      xLabelIndices.push(0, coords.length - 1);
    } else if (coords.length >= 3) {
      xLabelIndices.push(0, Math.floor((coords.length - 1) / 2), coords.length - 1);
    }
    xLabelsSvg = xLabelIndices
      .map((idx, pos) => {
        const pt = coords[idx];
        if (!pt || !pt.date) return '';
        const anchor =
          xLabelIndices.length === 1
            ? 'middle'
            : pos === 0 ? 'start' : pos === xLabelIndices.length - 1 ? 'end' : 'middle';
        return `<text x="${pt.x.toFixed(1)}" y="${(plotBottom + fsAxis + 12).toFixed(1)}" text-anchor="${anchor}"
          font-family="${fontSans}" font-size="${fsAxis}" font-weight="600" fill="${palette.textSubtle}">${escapeXml(formatShortDate(pt.date))}</text>`;
      })
      .join('');
  }

  const strokeW = Math.max(2, Math.min(6, opts.strokeWidth));
  const dotR = Math.max(4.5, strokeW + 1.8);
  const dotStep = coords.length > 14 ? Math.ceil(coords.length / 10) : 1;
  const dotsSvg =
    opts.showDots && coords.length > 1
      ? coords
          .slice(0, -1)
          .filter((_, idx) => idx % dotStep === 0)
          .map(
            (pt) => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${dotR.toFixed(1)}"
              fill="${dotFill}" stroke="${trendColor}" stroke-width="${(strokeW * 0.72).toFixed(1)}" />`,
          )
          .join('')
      : '';

  const lastPt = coords[coords.length - 1];
  const lastDotSvg = opts.showDots
    ? `<circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="${(dotR + 6).toFixed(1)}" fill="${trendColor}" opacity="0.18" />
       <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="${(dotR + 1.2).toFixed(1)}" fill="${dotFill}" stroke="${trendColor}" stroke-width="${(strokeW * 0.85).toFixed(1)}" />`
    : '';

  let subjectsSvg = '';
  if (opts.showSubjects) {
    const divY = H - subSectionH - 4;
    const maxSub = Math.max(...subEntries.map((x) => x.count), 1);
    const barH = isWide ? 7 : isCompact ? 8 : 9;
    if (subEntries.length === 0) {
      subjectsSvg = `
        <line x1="${padX}" y1="${divY}" x2="${W - padX}" y2="${divY}" stroke="${palette.divider}" stroke-width="1.2" />
        <text x="${W / 2}" y="${(divY + subSectionH * 0.55).toFixed(1)}" text-anchor="middle" font-family="${fontSans}" font-size="${fsSubName}" font-weight="600" fill="${palette.textSubtle}">No subjects logged yet</text>`;
    } else if (isTall) {
      const innerX = padX;
      const innerW = W - padX * 2;
      const rowH = Math.floor((subSectionH - 18) / subEntries.length);
      const rows = subEntries
        .map((sub, idx) => {
          const ry = divY + 20 + idx * rowH;
          const color = SUBJECT_COLORS[sub.name] || palette.accent;
          const shortName = escapeXml(SUBJECT_SHORT[sub.name] || sub.name.slice(0, 8));
          const ratio = sub.count > 0 ? Math.max(sub.count / maxSub, 0.06) : 0;
          const labelW = 104;
          const valW = 54;
          const barX = innerX + labelW;
          const barTotalW = innerW - labelW - valW;
          return `
            <g>
              <text x="${innerX}" y="${(ry + rowH * 0.42).toFixed(1)}" font-family="${fontSans}" font-size="${fsSubName}" font-weight="700" fill="${palette.textMuted}">${shortName}</text>
              <rect x="${barX}" y="${(ry + rowH * 0.42 - barH + 1).toFixed(1)}" width="${barTotalW}" height="${barH + 1}" rx="${((barH + 1) / 2).toFixed(1)}" fill="${palette.track}" />
              ${ratio > 0 ? `<rect x="${barX}" y="${(ry + rowH * 0.42 - barH + 1).toFixed(1)}" width="${(ratio * barTotalW).toFixed(1)}" height="${barH + 1}" rx="${((barH + 1) / 2).toFixed(1)}" fill="${color}" />` : ''}
              <text x="${W - padX}" y="${(ry + rowH * 0.42).toFixed(1)}" text-anchor="end" font-family="${fontMono}" font-size="${fsSubVal}" font-weight="700" fill="${palette.textPrimary}">${sub.count}</text>
            </g>`;
        })
        .join('');
      subjectsSvg = `
        <line x1="${padX}" y1="${divY}" x2="${W - padX}" y2="${divY}" stroke="${palette.divider}" stroke-width="1.2" />
        ${rows}`;
    } else if (isWide) {
      const stripW = W - padX * 2;
      const gap = 22;
      const colW = (stripW - gap * (subEntries.length - 1)) / subEntries.length;
      const textY = divY + 34;
      const barY = divY + 46;
      const cols = subEntries
        .map((sub, idx) => {
          const cx = padX + idx * (colW + gap);
          const color = SUBJECT_COLORS[sub.name] || palette.accent;
          const shortName = escapeXml(SUBJECT_SHORT[sub.name] || sub.name.slice(0, 7));
          const ratio = sub.count > 0 ? Math.max(sub.count / maxSub, 0.08) : 0;
          return `
            <g>
              <text x="${cx.toFixed(1)}" y="${textY}" font-family="${fontSans}" font-size="${fsSubName}" font-weight="700" fill="${palette.textMuted}">${shortName}</text>
              <text x="${(cx + colW).toFixed(1)}" y="${textY}" text-anchor="end" font-family="${fontMono}" font-size="${fsSubVal}" font-weight="700" fill="${palette.textPrimary}">${sub.count}</text>
              <rect x="${cx.toFixed(1)}" y="${barY}" width="${colW.toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="${palette.track}" />
              ${ratio > 0 ? `<rect x="${cx.toFixed(1)}" y="${barY}" width="${(ratio * colW).toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="${color}" />` : ''}
            </g>`;
        })
        .join('');
      subjectsSvg = `
        <line x1="${padX}" y1="${divY}" x2="${W - padX}" y2="${divY}" stroke="${palette.divider}" stroke-width="1.2" />
        ${cols}`;
    } else if (isCompact) {
      const stripW = W - padX * 2;
      const gap = 18;
      const colW = (stripW - gap * (subEntries.length - 1)) / subEntries.length;
      const textY = divY + 42;
      const barY = divY + 56;
      const cols = subEntries
        .map((sub, idx) => {
          const cx = padX + idx * (colW + gap);
          const color = SUBJECT_COLORS[sub.name] || palette.accent;
          const shortName = escapeXml(SUBJECT_SHORT[sub.name] || sub.name.slice(0, 6));
          const ratio = sub.count > 0 ? Math.max(sub.count / maxSub, 0.08) : 0;
          return `
            <g>
              <text x="${cx.toFixed(1)}" y="${textY}" font-family="${fontSans}" font-size="${fsSubName}" font-weight="700" fill="${palette.textMuted}">${shortName}</text>
              <text x="${(cx + colW).toFixed(1)}" y="${textY}" text-anchor="end" font-family="${fontMono}" font-size="${fsSubVal}" font-weight="700" fill="${palette.textPrimary}">${sub.count}</text>
              <rect x="${cx.toFixed(1)}" y="${barY}" width="${colW.toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="${palette.track}" />
              ${ratio > 0 ? `<rect x="${cx.toFixed(1)}" y="${barY}" width="${(ratio * colW).toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="${color}" />` : ''}
            </g>`;
        })
        .join('');
      subjectsSvg = `
        <line x1="${padX}" y1="${divY}" x2="${W - padX}" y2="${divY}" stroke="${palette.divider}" stroke-width="1.2" />
        ${cols}`;
    } else {
      const stripW = W - padX * 2;
      const colGap = 34;
      const colW = (stripW - colGap) / 2;
      const rowH = 48;
      const startY = divY + 28;
      const cells = subEntries.slice(0, 4).map((sub, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = padX + col * (colW + colGap);
        const cy = startY + row * rowH;
        const color = SUBJECT_COLORS[sub.name] || palette.accent;
        const shortName = escapeXml(SUBJECT_SHORT[sub.name] || sub.name.slice(0, 8));
        const ratio = sub.count > 0 ? Math.max(sub.count / maxSub, 0.08) : 0;
        return `
          <g>
            <text x="${cx.toFixed(1)}" y="${cy + 12}" font-family="${fontSans}" font-size="${fsSubName}" font-weight="700" fill="${palette.textMuted}">${shortName}</text>
            <text x="${(cx + colW).toFixed(1)}" y="${cy + 12}" text-anchor="end" font-family="${fontMono}" font-size="${fsSubVal}" font-weight="700" fill="${palette.textPrimary}">${sub.count}</text>
            <rect x="${cx.toFixed(1)}" y="${cy + 22}" width="${colW.toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="${palette.track}" />
            ${ratio > 0 ? `<rect x="${cx.toFixed(1)}" y="${cy + 22}" width="${(ratio * colW).toFixed(1)}" height="${barH}" rx="${barH / 2}" fill="${color}" />` : ''}
          </g>`;
      });
      subjectsSvg = `
        <line x1="${padX}" y1="${divY}" x2="${W - padX}" y2="${divY}" stroke="${palette.divider}" stroke-width="1.2" />
        ${cells.join('')}`;
    }
  }



  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${trendColor}" stop-opacity="${isDark ? '0.26' : '0.20'}" />
      <stop offset="100%" stop-color="${trendColor}" stop-opacity="0.0" />
    </linearGradient>
    <clipPath id="cardClip">
      <rect x="0" y="0" width="${W}" height="${H}" rx="${r}" ry="${r}" />
    </clipPath>
  </defs>

  <g clip-path="url(#cardClip)">
    ${bgAlpha > 0 ? `<rect x="0" y="0" width="${W}" height="${H}" rx="${r}" fill="${palette.cardBg}" fill-opacity="${bgAlpha.toFixed(2)}" />` : ''}

    ${headerSvg}
    ${kpiSvg}

    ${gridSvg}
    <path d="${areaPath}" fill="url(#areaGrad)" />
    <path d="${linePath}" fill="none" stroke="${trendColor}" stroke-width="${strokeW.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" ${coords.length === 1 ? 'stroke-dasharray="8 7" opacity="0.7"' : ''} />
    ${dotsSvg}
    ${lastDotSvg}
    ${xLabelsSvg}

    ${subjectsSvg}
  </g>

  ${borderRect}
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

  const rawDays = getQueryParam(query, 'days');
  const rawChart = getQueryParam(query, 'chart').toLowerCase();
  const chart: WidgetChartView =
    rawChart === 'subjects' || rawChart === 'subject' || rawChart === 'lines' || rawChart === 'line'
      ? 'subjects'
      : rawChart === 'bars' || rawChart === 'bar'
        ? 'bars'
        : rawChart === 'ring' || rawChart === 'donut'
          ? 'ring'
          : 'trend';
  const rawStyle = getQueryParam(query, 'style').toLowerCase() as WidgetChartStyle;
  const rawSeed = getQueryParam(query, 'seed').toLowerCase() as WidgetChartSeed;
  const rawSize = getQueryParam(query, 'size').toLowerCase() as WidgetChartSize;
  const rawScale = getQueryParam(query, 'scale').toLowerCase() as WidgetTextScale;
  const rawAccent = getQueryParam(query, 'accent').replace(/^#/, '').trim();
  const rawSubFilter = getQueryParam(query, 'sub').trim();
  const subjectFilter = rawSubFilter && rawSubFilter in SUBJECT_COLORS ? rawSubFilter : '';

  const opts: WidgetChartOptions = {
    theme: getQueryParam(query, 'theme').toLowerCase() === 'light' ? 'light' : 'dark',
    days: rawDays === '7' ? 7 : rawDays === '14' ? 14 : 30,
    chart,
    style: VALID_STYLES.includes(rawStyle) ? rawStyle : 'material-you',
    seed: VALID_SEEDS.includes(rawSeed) ? rawSeed : 'terracotta',
    size: VALID_SIZES.includes(rawSize) ? rawSize : '4x3',
    textScale: VALID_SCALES.includes(rawScale) ? rawScale : 'large',
    bgOpacity: clampInt(getQueryParam(query, 'bg'), 100, 0, 100),
    radius: clampInt(getQueryParam(query, 'radius'), 26, 0, 44),
    strokeWidth: clampFloat(getQueryParam(query, 'stroke'), 4, 2, 6),
    accentHex: /^[a-f0-9]{6}$/i.test(rawAccent) ? rawAccent.toLowerCase() : '',
    title: getQueryParam(query, 'title').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 32),
    subjectFilter,
    showHeader: parseBool(getQueryParam(query, 'header'), true),
    showDelta: parseBool(getQueryParam(query, 'delta'), true),
    showGrid: parseBool(getQueryParam(query, 'grid'), true),
    showDots: parseBool(getQueryParam(query, 'dots'), true),
    showSubjects: parseBool(getQueryParam(query, 'subs'), true),
    showBorder: parseBool(getQueryParam(query, 'border'), true),
  };

  const svg = buildSvg(result.payload, opts);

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
  } catch {
    return res.status(500).json({
      error: 'Could not render widget graph PNG right now.',
    });
  }
}
