import type {
  AppState,
  BacklogEntry,
  Concept,
  ExamTarget,
  GlassConfig,
  GlassPresetId,
  MaterialContrastMode,
  MaterialControlShape,
  MaterialSeedId,
  MaterialYouConfig,
  MistakeCategory,
  StreamId,
  Subject,
  ThemeMode,
  UiStyle,
  UserPreferences,
} from '../types';
import {
  ALL_SUBJECTS,
  coerceExamForStream,
  getStreamConfig,
  inferStreamFromExam,
  isValidExamTarget,
  isValidStreamId,
  isValidSubject,
} from './streams';

export const STORAGE_KEY = 'jeeos2';

export const SUBJECTS: Subject[] = ALL_SUBJECTS;

export const CHAPTERS: string[] = getStreamConfig('science-pcm').chapters;

export const MISTAKE_CATEGORIES: MistakeCategory[] = [
  'Formula forgotten',
  'Sign / unit trap',
  'Calculation slip',
  'Misread question',
  'No derivation clarity',
  'Rule / section forgotten',
  'Format / journal trap',
  'Concept / date mix-up',
];

export const STAGE_NAMES = ['Day 1', 'Day 3', 'Day 7', 'Day 21', 'Mastered'] as const;

export const PLAYBOOK_RULES = [
  'Derive, don’t memorise: one root equation beats twelve formulas.',
  'Interleave 3 chapters in one set to train topic recognition.',
  'Closed-book first: blank paper, then fill gaps with a red pen.',
  'Pair every equation with a sketch (two memory routes).',
  'Replay for 2 minutes after studying, and protect 7 hours of sleep.',
  'Log every wrong answer. “Silly mistakes” repeat until written down.',
];

const pad2 = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayISO(): string {
  return toISO(new Date());
}

function parseUTC(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(isoDate: string, n: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return toISO(new Date(y, m - 1, d + n));
}

export function daysDiff(a: string, b: string): number {
  return Math.round((parseUTC(a) - parseUTC(b)) / 864e5);
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

export const DEFAULT_GLASS_CONFIG: GlassConfig = {
  preset: 'diamond',
  refractionScale: 8,
  blur: 0,
  saturation: 134,
  tintOpacity: 0.35,
  borderOpacity: 0.28,
  radius: 22,
  gridOpacity: 1,
  useRefraction: true,
};

export interface GlassPresetDefinition {
  id: Exclude<GlassPresetId, 'custom'>;
  name: string;
  ior: string;
  fresnel: string;
  config: GlassConfig;
}

export const GLASS_PRESETS: GlassPresetDefinition[] = [
  {
    id: 'diamond',
    name: 'Diamond',
    ior: 'IOR 2.40',
    fresnel: 'F0 17.0%',
    config: { ...DEFAULT_GLASS_CONFIG },
  },
  {
    id: 'sapphire',
    name: 'Sapphire',
    ior: 'IOR 1.77',
    fresnel: 'F0 7.7%',
    config: {
      preset: 'sapphire',
      refractionScale: 12,
      blur: 2,
      saturation: 156,
      tintOpacity: 0.28,
      borderOpacity: 0.36,
      radius: 24,
      gridOpacity: 1,
      useRefraction: true,
    },
  },
  {
    id: 'quartz',
    name: 'Clear Quartz',
    ior: 'IOR 1.54',
    fresnel: 'F0 4.5%',
    config: {
      preset: 'quartz',
      refractionScale: 5,
      blur: 0,
      saturation: 122,
      tintOpacity: 0.22,
      borderOpacity: 0.26,
      radius: 18,
      gridOpacity: 1,
      useRefraction: true,
    },
  },
  {
    id: 'frosted',
    name: 'Frosted Crown',
    ior: 'IOR 1.52',
    fresnel: 'F0 4.3%',
    config: {
      preset: 'frosted',
      refractionScale: 6,
      blur: 10,
      saturation: 145,
      tintOpacity: 0.5,
      borderOpacity: 0.42,
      radius: 22,
      gridOpacity: 0.85,
      useRefraction: true,
    },
  },
  {
    id: 'prism',
    name: 'Heavy Prism',
    ior: 'IOR 2.65',
    fresnel: 'F0 20.4%',
    config: {
      preset: 'prism',
      refractionScale: 18,
      blur: 0,
      saturation: 178,
      tintOpacity: 0.25,
      borderOpacity: 0.4,
      radius: 26,
      gridOpacity: 1,
      useRefraction: true,
    },
  },
];

const GLASS_PRESET_IDS: GlassPresetId[] = [
  'diamond',
  'sapphire',
  'quartz',
  'frosted',
  'prism',
  'custom',
];

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeGlassConfig(raw: unknown): GlassConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_GLASS_CONFIG };
  const obj = raw as Record<string, unknown>;
  const preset = GLASS_PRESET_IDS.includes(obj.preset as GlassPresetId)
    ? (obj.preset as GlassPresetId)
    : DEFAULT_GLASS_CONFIG.preset;
  return {
    preset,
    refractionScale: Math.round(
      clampNum(obj.refractionScale, DEFAULT_GLASS_CONFIG.refractionScale, 0, 24),
    ),
    blur: Math.round(clampNum(obj.blur, DEFAULT_GLASS_CONFIG.blur, 0, 20) * 10) / 10,
    saturation: Math.round(
      clampNum(obj.saturation, DEFAULT_GLASS_CONFIG.saturation, 100, 220),
    ),
    tintOpacity:
      Math.round(
        clampNum(obj.tintOpacity, DEFAULT_GLASS_CONFIG.tintOpacity, 0.08, 0.85) * 100,
      ) / 100,
    borderOpacity:
      Math.round(
        clampNum(obj.borderOpacity, DEFAULT_GLASS_CONFIG.borderOpacity, 0.05, 0.75) * 100,
      ) / 100,
    radius: Math.round(clampNum(obj.radius, DEFAULT_GLASS_CONFIG.radius, 10, 32)),
    gridOpacity:
      Math.round(clampNum(obj.gridOpacity, DEFAULT_GLASS_CONFIG.gridOpacity, 0, 1) * 100) /
      100,
    useRefraction:
      typeof obj.useRefraction === 'boolean'
        ? obj.useRefraction
        : DEFAULT_GLASS_CONFIG.useRefraction,
  };
}

export interface MaterialYouToneSet {
  surface: string;
  surfaceLow: string;
  surfaceContainer: string;
  surfaceHigh: string;
  surfaceHighest: string;
  surfaceInset: string;
  outlineVariant: string;
  outlineSubtle: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  onSurface: string;
  onSurfaceVariant: string;
}

export interface MaterialYouPaletteDefinition {
  id: MaterialSeedId;
  name: string;
  tagline: string;
  swatches: [string, string, string];
  light: MaterialYouToneSet;
  dark: MaterialYouToneSet;
}

export const DEFAULT_MATERIAL_YOU_CONFIG: MaterialYouConfig = {
  seed: 'terracotta',
  cornerRadius: 20,
  tonalElevation: 60,
  contrast: 'standard',
  controlShape: 'rounded',
};

export interface UiThemeDefinition {
  id: UiStyle;
  name: string;
  tagline: string;
  lightPreview: [string, string, string]; // [surface, card, primary]
  darkPreview: [string, string, string];
  lightMetaColor: string;
  darkMetaColor: string;
  secret?: boolean;
}

export const UI_THEME_DEFINITIONS: UiThemeDefinition[] = [
  {
    id: 'material-you',
    name: 'Material You',
    tagline: 'Dynamic tonal surfaces with 10 color seeds & custom geometry',
    lightPreview: ['#FFF8F5', '#F6EAE4', '#9E4226'],
    darkPreview: ['#181210', '#271E1B', '#FFB59C'],
    lightMetaColor: '#FFF8F5',
    darkMetaColor: '#181210',
  },
  {
    id: 'liquid-glass',
    name: 'Liquid Glass',
    tagline: 'Refractive prism glass over studio architectural grid',
    lightPreview: ['#E6EEFF', '#FFFFFF', '#4F46E5'],
    darkPreview: ['#070B16', '#151E34', '#818CF8'],
    lightMetaColor: '#e6eeff',
    darkMetaColor: '#070b16',
  },
  {
    id: 'paper-editorial',
    name: 'Editorial Paper',
    tagline: 'Warm archival notebook pages with crisp ink borders',
    lightPreview: ['#FAF7F0', '#F3EDE0', '#1E3A5F'],
    darkPreview: ['#171513', '#23201C', '#93C5FD'],
    lightMetaColor: '#FAF7F0',
    darkMetaColor: '#171513',
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    tagline: 'Calm low-glare Scandinavian mist and glacier blue tones',
    lightPreview: ['#F2F5F8', '#E7EDF4', '#1D5B8F'],
    darkPreview: ['#0F1722', '#172233', '#7CC4FA'],
    lightMetaColor: '#F2F5F8',
    darkMetaColor: '#0F1722',
  },
  {
    id: 'obsidian-focus',
    name: 'Obsidian Focus',
    tagline: 'High-contrast OLED monochrome studio with emerald accents',
    lightPreview: ['#F8F9FA', '#EFF2F5', '#057A55'],
    darkPreview: ['#090A0D', '#13161C', '#34D399'],
    lightMetaColor: '#F8F9FA',
    darkMetaColor: '#090A0D',
  },
  {
    id: 'crimson-atelier',
    name: 'Crimson Atelier',
    tagline: 'Blush paper & crimson cathedral with ink arches and drifting motes',
    lightPreview: ['#FAF1EC', '#EFC4C4', '#9E1E32'],
    darkPreview: ['#160509', '#6E0B1B', '#E25568'],
    lightMetaColor: '#FAF1EC',
    darkMetaColor: '#160509',
    secret: true,
  },
];

export const PUBLIC_UI_THEME_DEFINITIONS: UiThemeDefinition[] = UI_THEME_DEFINITIONS.filter(
  (t) => !t.secret,
);

export const VALID_UI_STYLES: UiStyle[] = UI_THEME_DEFINITIONS.map((t) => t.id);

export function getUiThemeDefinition(style: UiStyle): UiThemeDefinition {
  return (
    UI_THEME_DEFINITIONS.find((t) => t.id === style) ?? UI_THEME_DEFINITIONS[0]
  );
}

export const MATERIAL_YOU_PALETTES: MaterialYouPaletteDefinition[] = [
  {
    id: 'indigo',
    name: 'Iris Indigo',
    tagline: 'Pixel tonal violet-blue',
    swatches: ['#4653B8', '#DFE0FF', '#E1E0F9'],
    light: {
      surface: '#FBF8FF',
      surfaceLow: '#F4F0FA',
      surfaceContainer: '#EEEAF6',
      surfaceHigh: '#E7E2F0',
      surfaceHighest: '#E0DAE9',
      surfaceInset: '#F7F4FC',
      outlineVariant: '#C7C4D6',
      outlineSubtle: 'rgba(70, 83, 184, 0.14)',
      primary: '#4653B8',
      onPrimary: '#FFFFFF',
      primaryContainer: '#DFE0FF',
      onPrimaryContainer: '#0F1B6B',
      secondaryContainer: '#E1E0F9',
      onSecondaryContainer: '#1A1A2E',
      onSurface: '#1B1B23',
      onSurfaceVariant: '#46464F',
    },
    dark: {
      surface: '#12131A',
      surfaceLow: '#1A1B24',
      surfaceContainer: '#20222E',
      surfaceHigh: '#2A2C3B',
      surfaceHighest: '#353748',
      surfaceInset: '#171822',
      outlineVariant: '#464759',
      outlineSubtle: 'rgba(188, 194, 255, 0.15)',
      primary: '#BCC2FF',
      onPrimary: '#1C2678',
      primaryContainer: '#333E94',
      onPrimaryContainer: '#E0E0FF',
      secondaryContainer: '#3B3E58',
      onSecondaryContainer: '#E2E0F9',
      onSurface: '#E5E1EC',
      onSurfaceVariant: '#C6C5D0',
    },
  },
  {
    id: 'sage',
    name: 'Botanical Sage',
    tagline: 'Calm organic green',
    swatches: ['#34693F', '#B6F1BC', '#D5E8D0'],
    light: {
      surface: '#F7FBF3',
      surfaceLow: '#F0F5EB',
      surfaceContainer: '#E8EFE3',
      surfaceHigh: '#DFE8D9',
      surfaceHighest: '#D6E1CF',
      surfaceInset: '#F3F8EE',
      outlineVariant: '#C1C9BC',
      outlineSubtle: 'rgba(52, 105, 63, 0.14)',
      primary: '#34693F',
      onPrimary: '#FFFFFF',
      primaryContainer: '#B6F1BC',
      onPrimaryContainer: '#002109',
      secondaryContainer: '#D5E8D0',
      onSecondaryContainer: '#111F12',
      onSurface: '#181D18',
      onSurfaceVariant: '#424940',
    },
    dark: {
      surface: '#101510',
      surfaceLow: '#181D18',
      surfaceContainer: '#1E241E',
      surfaceHigh: '#282F28',
      surfaceHighest: '#333A33',
      surfaceInset: '#151A15',
      outlineVariant: '#424940',
      outlineSubtle: 'rgba(155, 212, 161, 0.15)',
      primary: '#9BD4A1',
      onPrimary: '#003915',
      primaryContainer: '#1B5129',
      onPrimaryContainer: '#B6F1BC',
      secondaryContainer: '#3A4B3A',
      onSecondaryContainer: '#D5E8D0',
      onSurface: '#E0E4DC',
      onSurfaceVariant: '#C1C9BC',
    },
  },
  {
    id: 'terracotta',
    name: 'Warm Clay',
    tagline: 'Sunlit ochre & coral',
    swatches: ['#9C4228', '#FFDBD0', '#F5DDD4'],
    light: {
      surface: '#FFF8F5',
      surfaceLow: '#FDF1EB',
      surfaceContainer: '#F7E9E2',
      surfaceHigh: '#F0DFD7',
      surfaceHighest: '#E8D5CC',
      surfaceInset: '#FAF3EF',
      outlineVariant: '#D7C2B9',
      outlineSubtle: 'rgba(156, 66, 40, 0.14)',
      primary: '#9C4228',
      onPrimary: '#FFFFFF',
      primaryContainer: '#FFDBD0',
      onPrimaryContainer: '#3A0A00',
      secondaryContainer: '#F5DDD4',
      onSecondaryContainer: '#2C160F',
      onSurface: '#221916',
      onSurfaceVariant: '#52433E',
    },
    dark: {
      surface: '#1A120F',
      surfaceLow: '#221916',
      surfaceContainer: '#291F1C',
      surfaceHigh: '#342925',
      surfaceHighest: '#40332F',
      surfaceInset: '#1F1613',
      outlineVariant: '#52433E',
      outlineSubtle: 'rgba(255, 181, 158, 0.15)',
      primary: '#FFB59E',
      onPrimary: '#5D1904',
      primaryContainer: '#7C2B13',
      onPrimaryContainer: '#FFDBD0',
      secondaryContainer: '#5C4037',
      onSecondaryContainer: '#F5DDD4',
      onSurface: '#F0DFD9',
      onSurfaceVariant: '#D7C2B9',
    },
  },
  {
    id: 'ocean',
    name: 'Pacific Teal',
    tagline: 'Crisp coastal cyan',
    swatches: ['#006874', '#9EEFFD', '#CDE7EC'],
    light: {
      surface: '#F4FBFC',
      surfaceLow: '#ECF5F6',
      surfaceContainer: '#E4EFF1',
      surfaceHigh: '#D9E8EA',
      surfaceHighest: '#CFE0E3',
      surfaceInset: '#F0F8F9',
      outlineVariant: '#BEC9CB',
      outlineSubtle: 'rgba(0, 104, 116, 0.14)',
      primary: '#006874',
      onPrimary: '#FFFFFF',
      primaryContainer: '#9EEFFD',
      onPrimaryContainer: '#001F24',
      secondaryContainer: '#CDE7EC',
      onSecondaryContainer: '#051F23',
      onSurface: '#161D1E',
      onSurfaceVariant: '#3F484A',
    },
    dark: {
      surface: '#0E1415',
      surfaceLow: '#161D1E',
      surfaceContainer: '#1C2425',
      surfaceHigh: '#262F30',
      surfaceHighest: '#313B3C',
      surfaceInset: '#131A1B',
      outlineVariant: '#3F484A',
      outlineSubtle: 'rgba(130, 211, 224, 0.15)',
      primary: '#82D3E0',
      onPrimary: '#00363D',
      primaryContainer: '#004F58',
      onPrimaryContainer: '#9EEFFD',
      secondaryContainer: '#334B4F',
      onSecondaryContainer: '#CDE7EC',
      onSurface: '#DDE4E5',
      onSurfaceVariant: '#BEC9CB',
    },
  },
  {
    id: 'plum',
    name: 'Mulberry Rose',
    tagline: 'Expressive M3 berry',
    swatches: ['#8E4466', '#FFD8E7', '#F5DCE4'],
    light: {
      surface: '#FFF7F9',
      surfaceLow: '#FCEFF3',
      surfaceContainer: '#F5E7EC',
      surfaceHigh: '#EDE0E5',
      surfaceHighest: '#E5D6DC',
      surfaceInset: '#FAF1F4',
      outlineVariant: '#D4C2C8',
      outlineSubtle: 'rgba(142, 68, 102, 0.14)',
      primary: '#8E4466',
      onPrimary: '#FFFFFF',
      primaryContainer: '#FFD8E7',
      onPrimaryContainer: '#3A0722',
      secondaryContainer: '#F5DCE4',
      onSecondaryContainer: '#2A151D',
      onSurface: '#21191C',
      onSurfaceVariant: '#504348',
    },
    dark: {
      surface: '#191114',
      surfaceLow: '#21191C',
      surfaceContainer: '#281F23',
      surfaceHigh: '#33292D',
      surfaceHighest: '#3F3438',
      surfaceInset: '#1E1519',
      outlineVariant: '#504348',
      outlineSubtle: 'rgba(255, 176, 208, 0.15)',
      primary: '#FFB0D0',
      onPrimary: '#561737',
      primaryContainer: '#722D4E',
      onPrimaryContainer: '#FFD8E7',
      secondaryContainer: '#5A3F49',
      onSecondaryContainer: '#F5DCE4',
      onSurface: '#EEDFE4',
      onSurfaceVariant: '#D4C2C8',
    },
  },
  {
    id: 'amber',
    name: 'Honey Ochre',
    tagline: 'Warm golden parchment & amber',
    swatches: ['#8A5A00', '#FFDEA8', '#F2E0C4'],
    light: {
      surface: '#FFFBF3',
      surfaceLow: '#FAF3E6',
      surfaceContainer: '#F4EBD9',
      surfaceHigh: '#EDE2CC',
      surfaceHighest: '#E6D9C0',
      surfaceInset: '#FCF6EB',
      outlineVariant: '#D4C5AA',
      outlineSubtle: 'rgba(138, 90, 0, 0.14)',
      primary: '#8A5A00',
      onPrimary: '#FFFFFF',
      primaryContainer: '#FFDEA8',
      onPrimaryContainer: '#2C1A00',
      secondaryContainer: '#F2E0C4',
      onSecondaryContainer: '#261A07',
      onSurface: '#211B13',
      onSurfaceVariant: '#504536',
    },
    dark: {
      surface: '#17130D',
      surfaceLow: '#201B13',
      surfaceContainer: '#272117',
      surfaceHigh: '#322B1E',
      surfaceHighest: '#3D3526',
      surfaceInset: '#1D1810',
      outlineVariant: '#524735',
      outlineSubtle: 'rgba(255, 200, 112, 0.16)',
      primary: '#F9BD57',
      onPrimary: '#472C00',
      primaryContainer: '#664100',
      onPrimaryContainer: '#FFDEA8',
      secondaryContainer: '#4E3F29',
      onSecondaryContainer: '#F4E2C6',
      onSurface: '#EDE2D3',
      onSurfaceVariant: '#D3C5B0',
    },
  },
  {
    id: 'crimson',
    name: 'Garnet Red',
    tagline: 'Focused ruby & rose slate',
    swatches: ['#9E2A3B', '#FFD9DD', '#F4DDE0'],
    light: {
      surface: '#FFF8F8',
      surfaceLow: '#FCF0F1',
      surfaceContainer: '#F6E7E8',
      surfaceHigh: '#F0DCDF',
      surfaceHighest: '#E9D2D5',
      surfaceInset: '#FDF3F4',
      outlineVariant: '#D8BFC2',
      outlineSubtle: 'rgba(158, 42, 59, 0.14)',
      primary: '#9E2A3B',
      onPrimary: '#FFFFFF',
      primaryContainer: '#FFD9DD',
      onPrimaryContainer: '#40000D',
      secondaryContainer: '#F4DDE0',
      onSecondaryContainer: '#2C1518',
      onSurface: '#23191A',
      onSurfaceVariant: '#534345',
    },
    dark: {
      surface: '#191112',
      surfaceLow: '#23191B',
      surfaceContainer: '#2B2022',
      surfaceHigh: '#362A2C',
      surfaceHighest: '#423437',
      surfaceInset: '#1F1617',
      outlineVariant: '#574346',
      outlineSubtle: 'rgba(255, 179, 187, 0.16)',
      primary: '#FFB2BC',
      onPrimary: '#620E20',
      primaryContainer: '#801F31',
      onPrimaryContainer: '#FFD9DD',
      secondaryContainer: '#5A3F43',
      onSecondaryContainer: '#F7DFE2',
      onSurface: '#F0DEE0',
      onSurfaceVariant: '#D7C1C4',
    },
  },
  {
    id: 'cobalt',
    name: 'Royal Cobalt',
    tagline: 'Crisp electric sky & sapphire',
    swatches: ['#1557B0', '#D3E4FF', '#DCE6F7'],
    light: {
      surface: '#F9FBFF',
      surfaceLow: '#F1F5FC',
      surfaceContainer: '#E8EFFA',
      surfaceHigh: '#DFE8F6',
      surfaceHighest: '#D5E1F2',
      surfaceInset: '#F4F7FD',
      outlineVariant: '#BECAE0',
      outlineSubtle: 'rgba(21, 87, 176, 0.14)',
      primary: '#1557B0',
      onPrimary: '#FFFFFF',
      primaryContainer: '#D3E4FF',
      onPrimaryContainer: '#001C3B',
      secondaryContainer: '#DCE6F7',
      onSecondaryContainer: '#121D2E',
      onSurface: '#181C23',
      onSurfaceVariant: '#424752',
    },
    dark: {
      surface: '#0F131B',
      surfaceLow: '#171C27',
      surfaceContainer: '#1E2533',
      surfaceHigh: '#273042',
      surfaceHighest: '#323C52',
      surfaceInset: '#141923',
      outlineVariant: '#424C61',
      outlineSubtle: 'rgba(164, 200, 255, 0.16)',
      primary: '#A4C8FF',
      onPrimary: '#003064',
      primaryContainer: '#00468C',
      onPrimaryContainer: '#D3E4FF',
      secondaryContainer: '#34445E',
      onSecondaryContainer: '#DCE6F7',
      onSurface: '#E2E7F2',
      onSurfaceVariant: '#C1C8D6',
    },
  },
  {
    id: 'forest',
    name: 'Emerald Pine',
    tagline: 'Deep woodland moss & jade',
    swatches: ['#0E6B4E', '#A8F2D2', '#CFE9DD'],
    light: {
      surface: '#F6FBF8',
      surfaceLow: '#EEF6F2',
      surfaceContainer: '#E4F0EA',
      surfaceHigh: '#DAE9E2',
      surfaceHighest: '#D0E2DA',
      surfaceInset: '#F1F8F5',
      outlineVariant: '#BACCC3',
      outlineSubtle: 'rgba(14, 107, 78, 0.14)',
      primary: '#0E6B4E',
      onPrimary: '#FFFFFF',
      primaryContainer: '#A8F2D2',
      onPrimaryContainer: '#002116',
      secondaryContainer: '#CFE9DD',
      onSecondaryContainer: '#0E2018',
      onSurface: '#161D1A',
      onSurfaceVariant: '#3E4944',
    },
    dark: {
      surface: '#0E1512',
      surfaceLow: '#161F1B',
      surfaceContainer: '#1C2823',
      surfaceHigh: '#24332D',
      surfaceHighest: '#2E3F38',
      surfaceInset: '#131C18',
      outlineVariant: '#3E4F47',
      outlineSubtle: 'rgba(134, 219, 186, 0.16)',
      primary: '#86DBBA',
      onPrimary: '#003828',
      primaryContainer: '#00513B',
      onPrimaryContainer: '#A8F2D2',
      secondaryContainer: '#2E4B3F',
      onSecondaryContainer: '#CFE9DD',
      onSurface: '#DFE8E3',
      onSurfaceVariant: '#BDCAC3',
    },
  },
  {
    id: 'monochrome',
    name: 'Graphite Ink',
    tagline: 'Minimal neutral monochrome M3',
    swatches: ['#3F434A', '#E1E3E8', '#E6E8EC'],
    light: {
      surface: '#FAFAFB',
      surfaceLow: '#F3F4F6',
      surfaceContainer: '#ECEEF1',
      surfaceHigh: '#E4E7EB',
      surfaceHighest: '#DCDFE5',
      surfaceInset: '#F6F7F9',
      outlineVariant: '#C4C8D0',
      outlineSubtle: 'rgba(63, 67, 74, 0.14)',
      primary: '#3F434A',
      onPrimary: '#FFFFFF',
      primaryContainer: '#E1E3E8',
      onPrimaryContainer: '#16181C',
      secondaryContainer: '#E6E8EC',
      onSecondaryContainer: '#1C1E22',
      onSurface: '#181A1E',
      onSurfaceVariant: '#4B4F57',
    },
    dark: {
      surface: '#111214',
      surfaceLow: '#191B1F',
      surfaceContainer: '#202227',
      surfaceHigh: '#2A2D33',
      surfaceHighest: '#353941',
      surfaceInset: '#16181C',
      outlineVariant: '#4A4E57',
      outlineSubtle: 'rgba(218, 222, 230, 0.15)',
      primary: '#D4D8E0',
      onPrimary: '#1D2024',
      primaryContainer: '#363A42',
      onPrimaryContainer: '#EFF1F5',
      secondaryContainer: '#383C44',
      onSecondaryContainer: '#E5E8EE',
      onSurface: '#E7E9EE',
      onSurfaceVariant: '#C2C6CE',
    },
  },
];

const MATERIAL_SEED_IDS: MaterialSeedId[] = [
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

const MATERIAL_CONTRAST_MODES: MaterialContrastMode[] = ['standard', 'medium', 'high'];
const MATERIAL_CONTROL_SHAPES: MaterialControlShape[] = ['rounded', 'pill'];

export function getMaterialYouPalette(seed: MaterialSeedId): MaterialYouPaletteDefinition {
  return (
    MATERIAL_YOU_PALETTES.find((p) => p.id === seed) ??
    MATERIAL_YOU_PALETTES.find((p) => p.id === DEFAULT_MATERIAL_YOU_CONFIG.seed) ??
    MATERIAL_YOU_PALETTES[0]
  );
}

export function normalizeMaterialYouConfig(raw: unknown): MaterialYouConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MATERIAL_YOU_CONFIG };
  const obj = raw as Record<string, unknown>;
  const seed = MATERIAL_SEED_IDS.includes(obj.seed as MaterialSeedId)
    ? (obj.seed as MaterialSeedId)
    : DEFAULT_MATERIAL_YOU_CONFIG.seed;
  const contrast = MATERIAL_CONTRAST_MODES.includes(obj.contrast as MaterialContrastMode)
    ? (obj.contrast as MaterialContrastMode)
    : DEFAULT_MATERIAL_YOU_CONFIG.contrast;
  const controlShape = MATERIAL_CONTROL_SHAPES.includes(
    obj.controlShape as MaterialControlShape,
  )
    ? (obj.controlShape as MaterialControlShape)
    : DEFAULT_MATERIAL_YOU_CONFIG.controlShape;
  return {
    seed,
    cornerRadius: Math.round(
      clampNum(obj.cornerRadius, DEFAULT_MATERIAL_YOU_CONFIG.cornerRadius, 10, 28),
    ),
    tonalElevation: Math.round(
      clampNum(obj.tonalElevation, DEFAULT_MATERIAL_YOU_CONFIG.tonalElevation, 0, 100),
    ),
    contrast,
    controlShape,
  };
}

export const DEFAULT_PREFS: UserPreferences = {
  dailyGoal: 5,
  stream: 'science-pcm',
  defaultSubject: 'Physics',
  backlogAutoPrompt: true,
  replaySound: true,
  examTarget: 'Both',
  examDate: '',
  theme: 'light',
  uiStyle: 'material-you',
  glass: { ...DEFAULT_GLASS_CONFIG },
  materialYou: { ...DEFAULT_MATERIAL_YOU_CONFIG },
};

export function normalizePrefs(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_PREFS,
      glass: { ...DEFAULT_GLASS_CONFIG },
      materialYou: { ...DEFAULT_MATERIAL_YOU_CONFIG },
    };
  }
  const obj = raw as Record<string, unknown>;
  const dailyGoalRaw = Number(obj.dailyGoal);
  const dailyGoal =
    Number.isFinite(dailyGoalRaw) && dailyGoalRaw >= 1
      ? Math.min(30, Math.max(1, Math.round(dailyGoalRaw)))
      : DEFAULT_PREFS.dailyGoal;

  const stream: StreamId = isValidStreamId(obj.stream)
    ? obj.stream
    : isValidExamTarget(obj.examTarget)
      ? inferStreamFromExam(obj.examTarget)
      : DEFAULT_PREFS.stream;

  const streamCfg = getStreamConfig(stream);
  const examTarget: ExamTarget = isValidExamTarget(obj.examTarget)
    ? coerceExamForStream(stream, obj.examTarget)
    : streamCfg.defaultExam;

  const defaultSubject: Subject = isValidSubject(obj.defaultSubject)
    ? obj.defaultSubject
    : streamCfg.subjects[0];

  const backlogAutoPrompt =
    typeof obj.backlogAutoPrompt === 'boolean'
      ? obj.backlogAutoPrompt
      : DEFAULT_PREFS.backlogAutoPrompt;
  const replaySound =
    typeof obj.replaySound === 'boolean'
      ? obj.replaySound
      : DEFAULT_PREFS.replaySound;
  const examDate =
    typeof obj.examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.examDate)
      ? obj.examDate
      : '';
  const theme: ThemeMode = obj.theme === 'dark' ? 'dark' : 'light';
  const uiStyle: UiStyle = VALID_UI_STYLES.includes(obj.uiStyle as UiStyle)
    ? (obj.uiStyle as UiStyle)
    : 'material-you';
  const glass = normalizeGlassConfig(obj.glass);
  const materialYou = normalizeMaterialYouConfig(obj.materialYou);

  return {
    dailyGoal,
    stream,
    defaultSubject,
    backlogAutoPrompt,
    replaySound,
    examTarget,
    examDate,
    theme,
    uiStyle,
    glass,
    materialYou,
  };
}

export function createSeedState(
  stream: StreamId = 'science-pcm',
  examTarget?: ExamTarget,
): AppState {
  const t = todayISO();
  const cfg = getStreamConfig(stream);
  const resolvedExam = examTarget
    ? coerceExamForStream(stream, examTarget)
    : stream === 'science-pcm'
      ? DEFAULT_PREFS.examTarget
      : cfg.defaultExam;

  return {
    sample: 1,
    rt: '20:00',
    prefs: {
      ...DEFAULT_PREFS,
      stream,
      examTarget: resolvedExam,
      defaultSubject: cfg.subjects[0],
      glass: { ...DEFAULT_GLASS_CONFIG },
      materialYou: { ...DEFAULT_MATERIAL_YOU_CONFIG },
    },
    c: cfg.sampleConcepts.map((item, idx) => ({
      id: uid(),
      sub: item.sub,
      ch: item.ch,
      t: item.t,
      f: item.f,
      h: item.h,
      k: idx === 0 ? 0 : 1,
      lr: addDays(t, idx === 0 ? -1 : -2),
      due: t,
      rc: 0,
    })),
    m: [
      {
        id: uid(),
        ...cfg.sampleMistake,
        sev: 'HIGH',
      },
    ],
    bl: [],
    log: {},
    st: { streak: 0, last: '', lm: '', lb: '' },
  };
}

export function emptySubjectCounts(
  subjects: Subject[] = getStreamConfig('science-pcm').subjects,
): Partial<Record<Subject, number>> {
  const counts: Partial<Record<Subject, number>> = {};
  for (const s of subjects) {
    counts[s] = 0;
  }
  return counts;
}

export function sumSubjectCounts(bySub: Partial<Record<Subject, number>>): number {
  let total = 0;
  for (const s of ALL_SUBJECTS) {
    const val = Number(bySub[s]);
    if (Number.isFinite(val) && val > 0) {
      total += Math.round(val);
    }
  }
  return total;
}

export function normalizeBacklogEntries(raw: unknown): BacklogEntry[] {
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<string, BacklogEntry>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const date = typeof obj.date === 'string' ? obj.date : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const rawBySub =
      obj.bySub && typeof obj.bySub === 'object'
        ? (obj.bySub as Record<string, unknown>)
        : {};
    const bySub: Partial<Record<Subject, number>> = {};
    for (const s of ALL_SUBJECTS) {
      const n = Number(rawBySub[s]);
      if (Number.isFinite(n) && n > 0) {
        bySub[s] = Math.min(999, Math.round(n));
      }
    }
    const total = sumSubjectCounts(bySub);
    const note =
      typeof obj.note === 'string' && obj.note.trim()
        ? obj.note.trim()
        : undefined;
    byDate.set(date, { date, bySub, total, ...(note ? { note } : {}) });
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.c) && Array.isArray(parsed.m)) {
        return {
          sample: parsed.sample ?? 0,
          c: parsed.c,
          m: parsed.m,
          bl: normalizeBacklogEntries(parsed.bl),
          log: parsed.log ?? {},
          st: {
            streak: parsed.st?.streak ?? 0,
            last: parsed.st?.last ?? '',
            lm: parsed.st?.lm ?? '',
            lb: parsed.st?.lb ?? '',
            ...(isValidSubject(parsed.st?.lastSub)
              ? { lastSub: parsed.st.lastSub }
              : {}),
            ...(typeof parsed.st?.lastCh === 'string' && parsed.st.lastCh.trim()
              ? { lastCh: parsed.st.lastCh.trim() }
              : {}),
          },
          rt: parsed.rt || '20:00',
          prefs: normalizePrefs(parsed.prefs),
        };
      }
    }
  } catch {
    // ignore corrupted localStorage and fall back to seed
  }
  return createSeedState();
}

export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function conceptRetention(c: Concept): number {
  const halfLife = [1.2, 3.5, 8, 20, 60][Math.min(4, Math.max(0, c.k))];
  const elapsed = Math.max(0, daysDiff(todayISO(), c.lr));
  return Math.round(100 * Math.exp(-elapsed / halfLife));
}

export function brainRetention(concepts: Concept[]): number {
  if (!concepts.length) return 0;
  return Math.round(
    concepts.reduce((acc, c) => acc + conceptRetention(c), 0) / concepts.length,
  );
}

export function getDueConcepts(concepts: Concept[]): Concept[] {
  const t = todayISO();
  return concepts
    .filter((c) => c.k < 4 && c.due && c.due <= t)
    .sort((a, b) => a.due.localeCompare(b.due) || a.k - b.k);
}

export function retentionColor(p: number, isDark = false): string {
  if (isDark) {
    if (p >= 70) return '#34d399';
    if (p >= 40) return '#fbbf24';
    return '#fb7185';
  }
  if (p >= 70) return '#059669';
  if (p >= 40) return '#d97706';
  return '#e11d48';
}

export function retentionStateText(p: number): string {
  if (p >= 70) return 'Strong';
  if (p >= 40) return 'Fading';
  return 'At risk';
}

export function bumpStreakAndLog(state: AppState): AppState {
  const t = todayISO();
  const prevStreak = state.st.streak;
  const last = state.st.last;
  const nextStreak =
    last === t ? prevStreak : last === addDays(t, -1) ? prevStreak + 1 : 1;

  return {
    ...state,
    log: {
      ...state.log,
      [t]: (state.log[t] || 0) + 1,
    },
    st: {
      ...state.st,
      streak: nextStreak,
      last: t,
    },
  };
}

export interface StreakStats {
  current: number;
  best: number;
  todayDone: boolean;
  todayCount: number;
  last7: { dateKey: string; dayShort: string; done: boolean; isToday: boolean }[];
}

export function computeStreakStats(
  log: Record<string, number>,
  st: AppState['st'],
): StreakStats {
  const today = todayISO();
  const yesterday = addDays(today, -1);
  const todayCount = log[today] || 0;
  const todayDone = todayCount > 0;

  // Count consecutive days from study log ending today (or yesterday if pending today)
  let logStreak = 0;
  let cursor = todayDone ? today : yesterday;
  while ((log[cursor] || 0) > 0) {
    logStreak += 1;
    cursor = addDays(cursor, -1);
  }

  const storedAlive = st.last === today || st.last === yesterday;
  const current = Math.max(logStreak, storedAlive ? st.streak : 0);

  // Compute all-time longest consecutive streak from log dates
  const activeDates = Object.keys(log)
    .filter((k) => (log[k] || 0) > 0)
    .sort();
  let bestFromLog = 0;
  let run = 0;
  for (let i = 0; i < activeDates.length; i++) {
    if (i === 0 || daysDiff(activeDates[i], activeDates[i - 1]) === 1) {
      run += 1;
    } else if (daysDiff(activeDates[i], activeDates[i - 1]) > 1) {
      run = 1;
    }
    if (run > bestFromLog) bestFromLog = run;
  }
  const best = Math.max(bestFromLog, current);

  const dayLetters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const offset = i - 6;
    const dateKey = addDays(today, offset);
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return {
      dateKey,
      dayShort: dayLetters[dt.getDay()],
      done: (log[dateKey] || 0) > 0,
      isToday: offset === 0,
    };
  });

  return { current, best, todayDone, todayCount, last7 };
}

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function exportICS(concepts: Concept[], timeHHMM: string): number {
  const tm = timeHHMM || '20:00';
  const hm = tm.replace(':', '') + '00';
  const z = (x: string) => x.replace(/-/g, '');
  const q = (x: string) =>
    String(x || '')
      .replace(/[\\;,]/g, '\\$&')
      .replace(/\n/g, '\\n');

  const TIPS = [
    'Close your notes. Write the formula and derivation from memory, then check.',
    'Solve 10-15 fresh questions on this topic.',
    'Mix it with 2 other chapters in a timed set.',
    'Teach it aloud for 2 minutes, then do 5 PYQs.',
  ];

  const events: string[] = [];
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');

  concepts.forEach((c) => {
    if (!c || c.k >= 4 || !c.due) return;
    let d = c.due;
    for (let i = c.k; i < 4; i++) {
      events.push(
        'BEGIN:VEVENT',
        `UID:${c.id}-${i}@jee-recall`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${z(d)}T${hm}`,
        'DURATION:PT15M',
        `SUMMARY:${q(`Recall (${STAGE_NAMES[i]}): ${c.t}`)}`,
        `DESCRIPTION:${q(`${c.ch}. ${TIPS[i]}`)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'DESCRIPTION:Recall time',
        'TRIGGER:PT0M',
        'END:VALARM',
        'END:VEVENT',
      );
      if (i < 3) {
        d = addDays(d, [2, 4, 14][i]);
      }
    }
  });

  if (!events.length) return 0;

  const icsText = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Recall OS//EN',
    'CALSCALE:GREGORIAN',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsText], { type: 'text/calendar' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'recall-os-reminders.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return events.length;
}

export function playChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
    osc.start();
    osc.stop(ctx.currentTime + 1.2);
  } catch {
    // ignore audio context restrictions
  }
}

export function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${pad2(s)}`;
}
