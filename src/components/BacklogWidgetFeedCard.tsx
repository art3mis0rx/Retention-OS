import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Palette,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { AppState, WidgetFeedRecord } from '../types';
import {
  createWidgetFeedInCloud,
  deleteWidgetFeedInCloud,
  fetchMyWidgetFeed,
  rotateWidgetFeedInCloud,
  syncWidgetFeedInCloud,
} from '../utils/firestoreSync';
import {
  MATERIAL_YOU_PALETTES,
  PUBLIC_UI_THEME_DEFINITIONS,
  UI_THEME_DEFINITIONS,
  getMaterialYouPalette,
  getUiThemeDefinition,
} from '../utils/scheduler';
import {
  DEFAULT_WIDGET_OPTIONS,
  SUBJECT_COLORS,
  buildBacklogWidgetSvg,
  serializeWidgetQueryParams,
  type WidgetChartDays,
  type WidgetChartOptions,
  type WidgetChartSeed,
  type WidgetChartSize,
  type WidgetChartStyle,
  type WidgetChartView,
  type WidgetSubHistoryPoint,
  type WidgetTextScale,
} from '../utils/widgetChart';
import { getSubjectsForStream } from '../utils/streams';

interface BacklogWidgetFeedCardProps {
  googleUser: User | null;
  state: AppState;
  isStoragePaused: boolean;
  onTokenChange: (token: string | null) => void;
  onToast: (msg: string) => void;
}

const CUSTOMIZER_STORAGE_KEY = 'recall_widget_customizer_v1';

interface StoredCustomizerState {
  matchAppTheme: boolean;
  customTheme: 'dark' | 'light';
  customStyle: WidgetChartStyle;
  customSeed: WidgetChartSeed;
  size: WidgetChartSize;
  textScale: WidgetTextScale;
  days: WidgetChartDays;
  chart: WidgetChartView;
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

const SIZE_OPTIONS: Array<{ id: WidgetChartSize; label: string; hint: string }> = [
  { id: '4x3', label: '4×3', hint: 'Balanced (default)' },
  { id: '4x2', label: '4×2', hint: 'Wide strip' },
  { id: '4x4', label: '4×4', hint: 'Full card' },
  { id: '2x2', label: '2×2', hint: 'Compact square' },
];

const SCALE_OPTIONS: Array<{ id: WidgetTextScale; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Large' },
  { id: 'xl', label: 'XL' },
];

const DAY_OPTIONS: WidgetChartDays[] = [7, 14, 30];

const CHART_OPTIONS: Array<{ id: WidgetChartView; label: string }> = [
  { id: 'trend', label: 'Trend' },
  { id: 'subjects', label: 'By subject' },
  { id: 'bars', label: 'Bars' },
  { id: 'ring', label: 'Ring' },
];

const ACCENT_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '6366f1', label: 'Indigo' },
  { hex: '0ea5e9', label: 'Sky' },
  { hex: '10b981', label: 'Emerald' },
  { hex: 'f59e0b', label: 'Amber' },
  { hex: 'e11d48', label: 'Rose' },
  { hex: 'a855f7', label: 'Violet' },
];

const VISIBILITY_TOGGLES: Array<{
  key: 'showHeader' | 'showDelta' | 'showGrid' | 'showDots' | 'showSubjects' | 'showBorder';
  label: string;
}> = [
  { key: 'showHeader', label: 'Header & date' },
  { key: 'showDelta', label: 'Trend delta' },
  { key: 'showGrid', label: 'Grid lines' },
  { key: 'showDots', label: 'Data points' },
  { key: 'showSubjects', label: 'Subject breakdown' },
  { key: 'showBorder', label: 'Card border' },
];

function createDefaultCustomizer(state: AppState): StoredCustomizerState {
  return {
    matchAppTheme: true,
    customTheme: state.prefs.theme,
    customStyle: state.prefs.uiStyle,
    customSeed: state.prefs.materialYou.seed,
    size: DEFAULT_WIDGET_OPTIONS.size,
    textScale: DEFAULT_WIDGET_OPTIONS.textScale,
    days: DEFAULT_WIDGET_OPTIONS.days,
    chart: DEFAULT_WIDGET_OPTIONS.chart,
    bgOpacity: DEFAULT_WIDGET_OPTIONS.bgOpacity,
    radius: DEFAULT_WIDGET_OPTIONS.radius,
    strokeWidth: DEFAULT_WIDGET_OPTIONS.strokeWidth,
    accentHex: '',
    title: '',
    subjectFilter: '',
    showHeader: DEFAULT_WIDGET_OPTIONS.showHeader,
    showDelta: DEFAULT_WIDGET_OPTIONS.showDelta,
    showGrid: DEFAULT_WIDGET_OPTIONS.showGrid,
    showDots: DEFAULT_WIDGET_OPTIONS.showDots,
    showSubjects: DEFAULT_WIDGET_OPTIONS.showSubjects,
    showBorder: DEFAULT_WIDGET_OPTIONS.showBorder,
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function loadCustomizer(state: AppState): StoredCustomizerState {
  const fallback = createDefaultCustomizer(state);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(CUSTOMIZER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredCustomizerState>;
    const validSizes: WidgetChartSize[] = ['4x3', '4x2', '4x4', '2x2'];
    const validScales: WidgetTextScale[] = ['normal', 'large', 'xl'];
    const validDays: WidgetChartDays[] = [7, 14, 30];
    const validCharts: WidgetChartView[] = ['trend', 'subjects', 'bars', 'ring'];
    const validStyles = UI_THEME_DEFINITIONS.map((t) => t.id) as WidgetChartStyle[];
    const validSeeds = MATERIAL_YOU_PALETTES.map((p) => p.id) as WidgetChartSeed[];
    const accentRaw = typeof parsed.accentHex === 'string' ? parsed.accentHex.replace(/^#/, '').trim() : '';
    const subFilterRaw = typeof parsed.subjectFilter === 'string' ? parsed.subjectFilter.trim() : '';

    return {
      matchAppTheme: typeof parsed.matchAppTheme === 'boolean' ? parsed.matchAppTheme : fallback.matchAppTheme,
      customTheme: parsed.customTheme === 'light' || parsed.customTheme === 'dark' ? parsed.customTheme : fallback.customTheme,
      customStyle: validStyles.includes(parsed.customStyle as WidgetChartStyle)
        ? (parsed.customStyle as WidgetChartStyle)
        : fallback.customStyle,
      customSeed: validSeeds.includes(parsed.customSeed as WidgetChartSeed)
        ? (parsed.customSeed as WidgetChartSeed)
        : fallback.customSeed,
      size: validSizes.includes(parsed.size as WidgetChartSize)
        ? (parsed.size as WidgetChartSize)
        : fallback.size,
      textScale: validScales.includes(parsed.textScale as WidgetTextScale)
        ? (parsed.textScale as WidgetTextScale)
        : fallback.textScale,
      days: validDays.includes(parsed.days as WidgetChartDays)
        ? (parsed.days as WidgetChartDays)
        : fallback.days,
      chart: validCharts.includes(parsed.chart as WidgetChartView)
        ? (parsed.chart as WidgetChartView)
        : fallback.chart,
      bgOpacity: clampInt(parsed.bgOpacity, 0, 100, fallback.bgOpacity),
      radius: clampInt(parsed.radius, 0, 44, fallback.radius),
      strokeWidth: clampInt(parsed.strokeWidth, 2, 6, fallback.strokeWidth),
      accentHex: /^[a-f0-9]{6}$/i.test(accentRaw) ? accentRaw.toLowerCase() : '',
      title: typeof parsed.title === 'string' ? parsed.title.slice(0, 32) : '',
      subjectFilter: subFilterRaw && subFilterRaw in SUBJECT_COLORS ? subFilterRaw : '',
      showHeader: typeof parsed.showHeader === 'boolean' ? parsed.showHeader : fallback.showHeader,
      showDelta: typeof parsed.showDelta === 'boolean' ? parsed.showDelta : fallback.showDelta,
      showGrid: typeof parsed.showGrid === 'boolean' ? parsed.showGrid : fallback.showGrid,
      showDots: typeof parsed.showDots === 'boolean' ? parsed.showDots : fallback.showDots,
      showSubjects: typeof parsed.showSubjects === 'boolean' ? parsed.showSubjects : fallback.showSubjects,
      showBorder: typeof parsed.showBorder === 'boolean' ? parsed.showBorder : fallback.showBorder,
    };
  } catch {
    return fallback;
  }
}

function maskToken(token: string): string {
  if (token.length <= 12) return '••••••••';
  return `${token.slice(0, 7)}••••••••••••••••${token.slice(-6)}`;
}

function formatSyncTime(ms: number | null): string {
  if (!ms) return 'Not synced yet';
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export function BacklogWidgetFeedCard({
  googleUser,
  state,
  isStoragePaused,
  onTokenChange,
  onToast,
}: BacklogWidgetFeedCardProps) {
  const [feed, setFeed] = useState<WidgetFeedRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<'enable' | 'sync' | 'rotate' | 'disable' | null>(null);
  const [showUrl, setShowUrl] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'url' | 'formula' | 'chart' | null>(null);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customizer, setCustomizer] = useState<StoredCustomizerState>(() => loadCustomizer(state));
  const [endpointStatus, setEndpointStatus] = useState<'checking' | 'ok' | 'missing' | 'error'>('checking');
  const [endpointCode, setEndpointCode] = useState<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOMIZER_STORAGE_KEY, JSON.stringify(customizer));
    } catch {
      // Ignore storage quota issues
    }
  }, [customizer]);

  const updateCustomizer = useCallback((patch: Partial<StoredCustomizerState>) => {
    setCustomizer((prev) => ({ ...prev, ...patch }));
  }, []);

  const effectiveOpts = useMemo<WidgetChartOptions>(() => {
    const theme = customizer.matchAppTheme ? state.prefs.theme : customizer.customTheme;
    const style = customizer.matchAppTheme ? state.prefs.uiStyle : customizer.customStyle;
    const seed = customizer.matchAppTheme ? state.prefs.materialYou.seed : customizer.customSeed;
    return {
      theme,
      style,
      seed,
      size: customizer.size,
      textScale: customizer.textScale,
      days: customizer.days,
      chart: customizer.chart,
      bgOpacity: customizer.bgOpacity,
      radius: customizer.radius,
      strokeWidth: customizer.strokeWidth,
      accentHex: customizer.accentHex,
      title: customizer.title,
      subjectFilter: customizer.subjectFilter,
      showHeader: customizer.showHeader,
      showDelta: customizer.showDelta,
      showGrid: customizer.showGrid,
      showDots: customizer.showDots,
      showSubjects: customizer.showSubjects,
      showBorder: customizer.showBorder,
    };
  }, [customizer, state.prefs.theme, state.prefs.uiStyle, state.prefs.materialYou.seed]);

  const activeThemeLabel = useMemo(() => {
    const def = getUiThemeDefinition(effectiveOpts.style);
    if (effectiveOpts.style === 'material-you') {
      const m3 = getMaterialYouPalette(effectiveOpts.seed);
      return `${def.name} · ${m3.name}`;
    }
    return def.name;
  }, [effectiveOpts.style, effectiveOpts.seed]);

  const loadFeed = useCallback(async () => {
    if (!googleUser?.uid) {
      setFeed(null);
      return;
    }
    setLoading(true);
    try {
      const existing = await fetchMyWidgetFeed(googleUser.uid);
      setFeed(existing);
      onTokenChange(existing?.token ?? null);
    } catch {
      // Keep quiet on transient load issues
    } finally {
      setLoading(false);
    }
  }, [googleUser?.uid, onTokenChange]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const isPreviewHost = /^https?:\/\/ais-(dev|pre)-/i.test(origin);
  const queryStr = useMemo(() => serializeWidgetQueryParams(effectiveOpts), [effectiveOpts]);

  const feedUrl = feed ? `${origin}/api/widget/backlog/${feed.token}` : '';
  const maskedUrl = feed ? `${origin}/api/widget/backlog/${maskToken(feed.token)}` : '';
  const kwgtTotalFormula = feedUrl ? `$wg("${feedUrl}", json, .total)$` : '';
  const chartPngUrl = feed
    ? `${origin}/api/widget/backlog/${feed.token}/chart.png?${queryStr}`
    : '';
  const maskedChartUrl = feed
    ? `${origin}/api/widget/backlog/${maskToken(feed.token)}/chart.png?${queryStr}`
    : '';

  const streamSubjects = useMemo(
    () => getSubjectsForStream(state.prefs.stream),
    [state.prefs.stream],
  );

  const localSubHistory = useMemo<WidgetSubHistoryPoint[]>(() => {
    const sorted = [...state.bl]
      .filter((entry) => /^\d{4}-\d{2}-\d{2}$/.test(entry.date))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30);
    return sorted.map((entry) => {
      const map: Record<string, number> = {};
      streamSubjects.forEach((sub) => {
        map[sub] = Math.max(0, Math.round(entry.bySub?.[sub] ?? 0));
      });
      if (entry.bySub) {
        Object.entries(entry.bySub).forEach(([k, v]) => {
          if (k in SUBJECT_COLORS && !(k in map) && typeof v === 'number' && v > 0) {
            map[k] = Math.max(0, Math.round(v));
          }
        });
      }
      return { date: entry.date, bySub: map };
    });
  }, [state.bl, streamSubjects]);

  const hasCloudSubHistory = (feed?.subHistory?.length ?? 0) > 0;

  const previewSrc = useMemo(() => {
    if (!feed) return '';
    const bySub: Record<string, number> = {};
    Object.entries(feed.bySub).forEach(([k, v]) => {
      if (typeof v === 'number') bySub[k] = v;
    });
    const cloudSubHist: WidgetSubHistoryPoint[] = (feed.subHistory ?? []).map((pt) => {
      const clean: Record<string, number> = {};
      Object.entries(pt.bySub).forEach(([k, v]) => {
        if (typeof v === 'number') clean[k] = v;
      });
      return { date: pt.date, bySub: clean };
    });
    const svg = buildBacklogWidgetSvg(
      {
        total: feed.total,
        date: feed.date,
        label: feed.total === 0 ? 'All clear' : `${feed.total} pending`,
        stream: feed.streamLabel,
        bySub,
        topSubject: feed.topSubject,
        topCount: feed.topCount,
        history: feed.history ?? [],
        subHistory: cloudSubHist.length > 0 ? cloudSubHist : localSubHistory,
        updatedAt: new Date(feed.updatedAtMs ?? Date.now()).toISOString(),
      },
      effectiveOpts,
    );
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [feed, effectiveOpts, localSubHistory]);

  useEffect(() => {
    if (!feed || isPreviewHost || !chartPngUrl) {
      setEndpointStatus('checking');
      setEndpointCode(null);
      return;
    }
    let cancelled = false;
    setEndpointStatus('checking');
    setEndpointCode(null);
    fetch(chartPngUrl, { method: 'GET' })
      .then((res) => {
        if (cancelled) return;
        const ctype = res.headers.get('content-type') || '';
        setEndpointCode(res.status);
        if (res.ok && ctype.startsWith('image/')) {
          setEndpointStatus('ok');
        } else if (res.status === 404) {
          setEndpointStatus('missing');
        } else {
          setEndpointStatus('error');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEndpointCode(null);
          setEndpointStatus('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [feed, isPreviewHost, chartPngUrl]);

  const subjectKeys = feed ? Object.keys(feed.bySub).slice(0, 3) : [];

  const handleCopy = async (text: string, key: 'url' | 'formula' | 'chart') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
      onToast(
        key === 'url'
          ? 'Widget feed URL copied'
          : key === 'chart'
            ? 'Customized widget graph URL copied'
            : 'KWGT formula copied',
      );
    } catch {
      onToast('Could not copy automatically — reveal and select the text');
    }
  };

  const handlePreset = (preset: 'large-4x3' | 'subjects' | 'minimal' | 'compact' | 'reset') => {
    if (preset === 'reset') {
      setCustomizer(createDefaultCustomizer(state));
      onToast('Widget reset to default 4×3 Large');
      return;
    }
    if (preset === 'subjects') {
      updateCustomizer({
        chart: 'subjects',
        subjectFilter: '',
        size: '4x3',
        days: 30,
        textScale: 'large',
        bgOpacity: 100,
        radius: 26,
        strokeWidth: 4,
        showHeader: true,
        showDelta: true,
        showGrid: true,
        showDots: true,
        showSubjects: true,
        showBorder: true,
      });
      onToast('Applied By subject preset');
      return;
    }
    if (preset === 'large-4x3') {
      updateCustomizer({
        chart: 'trend',
        size: '4x3',
        textScale: 'large',
        days: 30,
        bgOpacity: 100,
        radius: 26,
        strokeWidth: 4,
        showHeader: true,
        showDelta: true,
        showGrid: true,
        showDots: true,
        showSubjects: true,
        showBorder: true,
      });
      onToast('Applied Large 4×3 preset');
      return;
    }
    if (preset === 'minimal') {
      updateCustomizer({
        chart: 'trend',
        size: '4x3',
        textScale: 'xl',
        bgOpacity: 0,
        strokeWidth: 5,
        showHeader: true,
        showDelta: false,
        showGrid: false,
        showDots: true,
        showSubjects: false,
        showBorder: false,
      });
      onToast('Applied Minimal Clear preset');
      return;
    }
    if (preset === 'compact') {
      updateCustomizer({
        chart: 'trend',
        size: '2x2',
        textScale: 'large',
        days: 14,
        bgOpacity: 92,
        radius: 28,
        strokeWidth: 4,
        showHeader: true,
        showDelta: true,
        showGrid: false,
        showDots: true,
        showSubjects: true,
        showBorder: true,
      });
      onToast('Applied Compact 2×2 preset');
    }
  };

  const handleEnable = async () => {
    if (!googleUser?.uid) {
      onToast('Sign in with Google first to create a widget feed');
      return;
    }
    setBusy('enable');
    try {
      const created = await createWidgetFeedInCloud(googleUser.uid, state);
      setFeed(created);
      setShowUrl(true);
      onTokenChange(created.token);
      onToast('Read-only backlog widget feed enabled');
    } catch {
      onToast('Could not enable widget feed right now');
    } finally {
      setBusy(null);
    }
  };

  const handleSyncNow = async () => {
    if (!feed) return;
    setBusy('sync');
    try {
      const updated = await syncWidgetFeedInCloud(feed.token, state);
      if (updated) {
        setFeed((prev) =>
          prev
            ? {
                ...prev,
                ...updated,
                ownerId: prev.ownerId,
                createdAtMs: prev.createdAtMs,
              }
            : null,
        );
        onToast(`Widget feed synced (${updated.total} pending)`);
      }
    } catch {
      onToast('Could not sync widget feed right now');
    } finally {
      setBusy(null);
    }
  };

  const handleRotate = async () => {
    if (!googleUser?.uid || !feed) return;
    setBusy('rotate');
    try {
      const nextFeed = await rotateWidgetFeedInCloud(googleUser.uid, feed.token, state);
      setFeed(nextFeed);
      setShowUrl(true);
      onTokenChange(nextFeed.token);
      onToast('New widget link created — previous link revoked');
    } catch {
      onToast('Could not rotate widget link');
    } finally {
      setBusy(null);
    }
  };

  const handleDisable = async () => {
    if (!feed) return;
    setBusy('disable');
    try {
      await deleteWidgetFeedInCloud(feed.token);
      setFeed(null);
      setConfirmDisable(false);
      setShowUrl(false);
      onTokenChange(null);
      onToast('Widget feed disabled and link deleted');
    } catch {
      onToast('Could not disable widget feed');
    } finally {
      setBusy(null);
    }
  };

  const previewBackdropClass =
    customizer.bgOpacity < 100
      ? 'bg-[radial-gradient(circle_at_1px_1px,rgba(148,163,184,0.38)_1px,transparent_0)] [background-size:16px_16px] bg-slate-200/70 dark:bg-slate-800/70 p-2'
      : '';

  return (
    <section className="liquid-glass sanctuary-card p-6 space-y-5">
      <div className="flex items-start gap-3">
        <Smartphone className="w-4 h-4 ui-accent-text shrink-0 mt-1" />
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Home-screen backlog widget
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Built for crisp 4×3 readability on your phone. Tune size, text scale, opacity, colors, and visible elements — every change updates the live preview and Graph URL immediately.
          </p>
        </div>
      </div>

      {!googleUser ? (
        <div className="rounded-xl liquid-glass-inset px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
          Sign in with Google above to generate your private widget link.
        </div>
      ) : loading ? (
        <div className="rounded-xl liquid-glass-inset px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
          Checking widget feed status...
        </div>
      ) : !feed ? (
        <div className="space-y-3">
          {isStoragePaused ? (
            <div className="rounded-xl liquid-glass-inset px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
              Cloud storage is currently paused for your account. Ask the developer for cloud access before enabling a live widget feed.
            </div>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleEnable()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-primary sanctuary-press px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              {busy === 'enable' ? 'Creating private link...' : 'Enable read-only widget feed'}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Quiet inline metadata row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10 text-xs tabular-nums">
            <span className="font-semibold text-emerald-700 dark:text-emerald-300">
              Live · {feed.total} pending
            </span>
            <span className="text-[11px] text-slate-600 dark:text-slate-300">
              Synced {formatSyncTime(feed.updatedAtMs)}
            </span>
          </div>

          {/* Live graph widget preview */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <ImageIcon className="w-3.5 h-3.5 ui-accent-text shrink-0" />
                  Live preview · {customizer.size.replace('x', '×')}
                </span>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {CHART_OPTIONS.find((c) => c.id === customizer.chart)?.label ?? 'Trend'}
                  {customizer.chart === 'subjects' && customizer.subjectFilter ? ` (${customizer.subjectFilter})` : ''} · {activeThemeLabel} ·{' '}
                  {effectiveOpts.theme === 'dark' ? 'Dark' : 'Light'} ·{' '}
                  {customizer.textScale.toUpperCase()} text
                  {customizer.chart === 'trend' || customizer.chart === 'subjects' ? ` · ${customizer.days}d` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handlePreset('reset')}
                className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold ui-btn-secondary sanctuary-press whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                Reset
              </button>
            </div>

            <div
              className={`rounded-2xl overflow-hidden transition-colors duration-200 ${previewBackdropClass}`}
            >
              <img
                src={previewSrc}
                alt="Customized backlog trend graph widget preview"
                className="w-full h-auto block mx-auto"
              />
            </div>

            {/* Always-visible quick customization strip */}
            <div className="rounded-2xl liquid-glass-inset p-3.5 space-y-3">
              {/* Chart view selector */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Chart view
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-900/5 dark:bg-white/5 p-0.5">
                  {CHART_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateCustomizer({ chart: opt.id })}
                      className={`min-h-[34px] rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        customizer.chart === opt.id
                          ? 'ui-btn-primary'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Subject filter strip for multi-line "By subject" chart */}
              {customizer.chart === 'subjects' && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-active={!customizer.subjectFilter}
                      onClick={() => updateCustomizer({ subjectFilter: '' })}
                      className="min-h-[30px] px-2.5 py-0.5 text-[11px] ui-chip whitespace-nowrap cursor-pointer"
                    >
                      All subjects
                    </button>
                    {streamSubjects.map((sub) => {
                      const active = customizer.subjectFilter === sub;
                      return (
                        <button
                          key={sub}
                          type="button"
                          data-active={active}
                          onClick={() => updateCustomizer({ subjectFilter: active ? '' : sub })}
                          className="min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] ui-chip whitespace-nowrap cursor-pointer"
                        >
                          <span
                            className="w-2.5 h-0.5 rounded-full shrink-0"
                            style={{ backgroundColor: SUBJECT_COLORS[sub] || '#6366f1' }}
                          />
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                  {!hasCloudSubHistory && localSubHistory.length > 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
                      Tap <span className="font-bold">Sync now</span> below once so your external KWGT link receives your full subject-line history.
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Size selector */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Widget size
                  </span>
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-900/5 dark:bg-white/5 p-0.5">
                    {SIZE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.hint}
                        onClick={() => updateCustomizer({ size: opt.id })}
                        className={`min-h-[34px] rounded-lg text-[11px] font-bold tabular-nums transition-colors cursor-pointer ${
                          customizer.size === opt.id
                            ? 'ui-btn-primary'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Text scale selector */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Text size
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900/5 dark:bg-white/5 p-0.5">
                    {SCALE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateCustomizer({ textScale: opt.id })}
                        className={`min-h-[34px] rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          customizer.textScale === opt.id
                            ? 'ui-btn-primary'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Window selector */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    History window
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900/5 dark:bg-white/5 p-0.5">
                    {DAY_OPTIONS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => updateCustomizer({ days: d })}
                        className={`min-h-[34px] rounded-lg text-[11px] font-bold tabular-nums transition-colors cursor-pointer ${
                          customizer.days === d
                            ? 'ui-btn-primary'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                        }`}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 1-tap presets */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-900/8 dark:border-white/8">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                  Presets
                </span>
                <button
                  type="button"
                  onClick={() => handlePreset('large-4x3')}
                  className="min-h-[32px] px-2.5 py-1 text-[11px] font-semibold ui-btn-secondary sanctuary-press rounded-lg cursor-pointer"
                >
                  Large 4×3
                </button>
                <button
                  type="button"
                  onClick={() => handlePreset('subjects')}
                  className="min-h-[32px] px-2.5 py-1 text-[11px] font-semibold ui-btn-secondary sanctuary-press rounded-lg cursor-pointer"
                >
                  By subject
                </button>
                <button
                  type="button"
                  onClick={() => handlePreset('minimal')}
                  className="min-h-[32px] px-2.5 py-1 text-[11px] font-semibold ui-btn-secondary sanctuary-press rounded-lg cursor-pointer"
                >
                  Minimal Clear
                </button>
                <button
                  type="button"
                  onClick={() => handlePreset('compact')}
                  className="min-h-[32px] px-2.5 py-1 text-[11px] font-semibold ui-btn-secondary sanctuary-press rounded-lg cursor-pointer"
                >
                  Compact 2×2
                </button>
              </div>

              {/* Expandable full customizer */}
              <div className="pt-2 border-t border-slate-900/8 dark:border-white/8">
                <button
                  type="button"
                  onClick={() => setCustomizerOpen((open) => !open)}
                  aria-expanded={customizerOpen}
                  className="w-full min-h-[38px] flex items-center justify-between gap-2 px-2 py-1 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <SlidersHorizontal className="w-3.5 h-3.5 ui-accent-text" />
                    Customize appearance & layout
                  </span>
                  {customizerOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </button>

                {customizerOpen && (
                  <div className="mt-3 pt-3 border-t border-slate-900/8 dark:border-white/8 space-y-4">
                    {/* Theme override */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                          <Palette className="w-3.5 h-3.5 ui-accent-text" />
                          Theme & palette
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCustomizer({ matchAppTheme: !customizer.matchAppTheme })
                          }
                          className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                            customizer.matchAppTheme ? 'ui-btn-tonal' : 'ui-btn-secondary'
                          }`}
                        >
                          {customizer.matchAppTheme ? 'Matching app' : 'Custom theme'}
                        </button>
                      </div>

                      {!customizer.matchAppTheme && (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-2 gap-1.5">
                            {(['dark', 'light'] as const).map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => updateCustomizer({ customTheme: t })}
                                className={`min-h-[36px] rounded-xl text-xs font-semibold capitalize transition-colors cursor-pointer ${
                                  customizer.customTheme === t ? 'ui-btn-primary' : 'ui-btn-secondary'
                                }`}
                              >
                                {t} mode
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                            {PUBLIC_UI_THEME_DEFINITIONS.map((def) => (
                              <button
                                key={def.id}
                                type="button"
                                onClick={() => updateCustomizer({ customStyle: def.id as WidgetChartStyle })}
                                className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-left truncate transition-colors cursor-pointer ${
                                  customizer.customStyle === def.id ? 'ui-btn-primary' : 'ui-btn-secondary'
                                }`}
                              >
                                {def.name}
                              </button>
                            ))}
                          </div>
                          {customizer.customStyle === 'material-you' && (
                            <div className="space-y-1.5">
                              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Material You color seed
                              </span>
                              <div className="grid grid-cols-5 gap-1.5">
                                {MATERIAL_YOU_PALETTES.map((pal) => {
                                  const selected = customizer.customSeed === pal.id;
                                  return (
                                    <button
                                      key={pal.id}
                                      type="button"
                                      title={pal.name}
                                      onClick={() => updateCustomizer({ customSeed: pal.id as WidgetChartSeed })}
                                      className={`min-h-[36px] rounded-xl flex items-center justify-center border transition-all cursor-pointer ${
                                        selected
                                          ? 'border-slate-900 dark:border-white ring-2 ring-offset-1 ring-slate-900/20 dark:ring-white/30'
                                          : 'border-transparent hover:border-slate-400/50'
                                      }`}
                                      style={{ backgroundColor: pal.swatches[0] }}
                                    >
                                      {selected && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Custom title */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="widget-custom-title"
                        className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        <span>Custom title</span>
                        <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                          {customizer.title.length}/32
                        </span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="widget-custom-title"
                          type="text"
                          maxLength={32}
                          value={customizer.title}
                          onChange={(e) => updateCustomizer({ title: e.target.value.slice(0, 32) })}
                          placeholder="Backlog"
                          className="flex-1 min-w-0 min-h-[38px] rounded-xl liquid-glass-inset px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                        />
                        {customizer.title && (
                          <button
                            type="button"
                            onClick={() => updateCustomizer({ title: '' })}
                            className="min-h-[38px] px-3 text-[11px] font-semibold ui-btn-secondary rounded-xl cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Sliders: Background opacity, Corner radius, Line thickness */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <span>Background</span>
                          <span className="font-mono tabular-nums">{customizer.bgOpacity}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={customizer.bgOpacity}
                          onChange={(e) =>
                            updateCustomizer({ bgOpacity: Number.parseInt(e.target.value, 10) })
                          }
                          aria-label="Background opacity"
                          className="w-full accent-indigo-600 cursor-pointer"
                        />
                        <div className="flex items-center justify-between gap-1">
                          {[0, 50, 85, 100].map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => updateCustomizer({ bgOpacity: v })}
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer tabular-nums"
                            >
                              {v}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <span>Corner radius</span>
                          <span className="font-mono tabular-nums">{customizer.radius}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={44}
                          step={2}
                          value={customizer.radius}
                          onChange={(e) =>
                            updateCustomizer({ radius: Number.parseInt(e.target.value, 10) })
                          }
                          aria-label="Corner radius"
                          className="w-full accent-indigo-600 cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <span>Line thickness</span>
                          <span className="font-mono tabular-nums">{customizer.strokeWidth}px</span>
                        </div>
                        <input
                          type="range"
                          min={2}
                          max={6}
                          step={1}
                          value={customizer.strokeWidth}
                          onChange={(e) =>
                            updateCustomizer({ strokeWidth: Number.parseInt(e.target.value, 10) })
                          }
                          aria-label="Line thickness"
                          className="w-full accent-indigo-600 cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Line / Accent color */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Line & accent color
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {customizer.accentHex ? `#${customizer.accentHex.toUpperCase()}` : 'Auto (trend)'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateCustomizer({ accentHex: '' })}
                          className={`min-h-[34px] px-3 text-[11px] font-semibold rounded-xl transition-colors cursor-pointer ${
                            !customizer.accentHex ? 'ui-btn-primary' : 'ui-btn-secondary'
                          }`}
                        >
                          Auto
                        </button>
                        {ACCENT_SWATCHES.map((sw) => {
                          const selected = customizer.accentHex.toLowerCase() === sw.hex;
                          return (
                            <button
                              key={sw.hex}
                              type="button"
                              title={sw.label}
                              onClick={() => updateCustomizer({ accentHex: sw.hex })}
                              className={`w-8 h-8 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
                                selected
                                  ? 'border-slate-900 dark:border-white ring-2 ring-offset-1 ring-slate-900/20 dark:ring-white/30'
                                  : 'border-white/40 dark:border-black/30'
                              }`}
                              style={{ backgroundColor: `#${sw.hex}` }}
                            >
                              {selected && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                            </button>
                          );
                        })}
                        <label
                          className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl ui-btn-secondary text-[11px] font-semibold cursor-pointer"
                          title="Pick any hex color"
                        >
                          <input
                            type="color"
                            value={customizer.accentHex ? `#${customizer.accentHex}` : '#6366f1'}
                            onChange={(e) =>
                              updateCustomizer({
                                accentHex: e.target.value.replace(/^#/, '').toLowerCase(),
                              })
                            }
                            aria-label="Pick custom accent color"
                            className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer"
                          />
                          Custom
                        </label>
                      </div>
                    </div>

                    {/* Visibility toggles */}
                    <div className="space-y-2">
                      <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                        Visible elements
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {VISIBILITY_TOGGLES.map((item) => {
                          const checked = customizer[item.key];
                          return (
                            <label
                              key={item.key}
                              className={`min-h-[38px] flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors select-none ${
                                checked
                                  ? 'border-indigo-500/35 bg-indigo-500/10 text-slate-900 dark:text-white'
                                  : 'border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  updateCustomizer({ [item.key]: e.target.checked } as Partial<StoredCustomizerState>)
                                }
                                className="w-3.5 h-3.5 accent-indigo-600 rounded cursor-pointer"
                              />
                              <span className="truncate">{item.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Graph image URL */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 rounded-lg liquid-glass-inset px-3 py-2 text-[11px] font-mono text-slate-800 dark:text-slate-100 truncate select-all">
                  {showUrl ? chartPngUrl : maskedChartUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopy(chartPngUrl, 'chart')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-primary sanctuary-press px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedKey === 'chart' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Graph URL
                    </>
                  )}
                </button>
              </div>
              {isPreviewHost ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-200 leading-relaxed">
                  You are on a private preview link (<span className="font-mono">ais-dev / ais-pre</span>). External apps like KWGT cannot open preview links — copy the Graph URL from your live published site.
                </div>
              ) : endpointStatus === 'missing' ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-200 leading-relaxed">
                  The preview above is live from your synced data, but the external KWGT endpoint (<span className="font-mono">/api/widget/...</span>) is not deployed on this host yet (HTTP 404). Push and redeploy the latest code to Vercel so KWGT can load the PNG.
                </div>
              ) : endpointStatus === 'error' ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-200 leading-relaxed">
                  The preview above is live, but the external KWGT PNG endpoint returned{' '}
                  <span className="font-mono font-bold">
                    {endpointCode ? `HTTP ${endpointCode}` : 'a server error'}
                  </span>
                  . Redeploy the latest update to Vercel and refresh.
                </div>
              ) : null}
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                For KWGT on Android: place a <span className="font-semibold">{customizer.size.replace('x', '×')}</span> KWGT widget → add <span className="font-semibold">Image</span> → tap Bitmap → enable formula → paste this Graph URL and save. Copy the URL again whenever you change your customization.
              </p>
            </div>
          </div>

          {/* Private feed URL */}
          <div className="space-y-1.5 pt-2 border-t border-slate-900/10 dark:border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Private JSON feed URL
              </span>
              <button
                type="button"
                onClick={() => setShowUrl((s) => !s)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold ui-accent-text cursor-pointer"
              >
                {showUrl ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    Hide
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    Reveal
                  </>
                )}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 min-w-0 rounded-lg liquid-glass-inset px-3 py-2 text-[11px] font-mono text-slate-800 dark:text-slate-100 truncate select-all">
                {showUrl ? feedUrl : maskedUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy(feedUrl, 'url')}
                className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary sanctuary-press px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedKey === 'url' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          {/* KWGT Formula */}
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              KWGT total count formula
            </span>
            <div className="flex items-center gap-2">
              <code className="flex-1 min-w-0 rounded-lg liquid-glass-inset px-3 py-2 text-[11px] font-mono text-slate-800 dark:text-slate-100 truncate select-all">
                {showUrl ? kwgtTotalFormula : `$wg("${maskedUrl}", json, .total)$`}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy(kwgtTotalFormula, 'formula')}
                className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-tonal sanctuary-press px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedKey === 'formula' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Formula
                  </>
                )}
              </button>
            </div>
            {subjectKeys.length > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Replace <span className="font-mono">.total</span> with{' '}
                <span className="font-mono">.label</span>,{' '}
                <span className="font-mono">.topSubject</span>, or{' '}
                <span className="font-mono">
                  .bySub.{subjectKeys[0].includes(' ') ? `["${subjectKeys[0]}"]` : subjectKeys[0]}
                </span>
                .
              </p>
            )}
          </div>

          {/* Actions */}
          {!confirmDisable ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy !== null || isStoragePaused}
                onClick={() => void handleSyncNow()}
                className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary sanctuary-press px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy === 'sync' ? 'animate-spin' : ''}`} />
                Sync now
              </button>
              <button
                type="button"
                disabled={busy !== null || isStoragePaused}
                onClick={() => void handleRotate()}
                className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary sanctuary-press px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <RotateCw className={`w-3.5 h-3.5 ${busy === 'rotate' ? 'animate-spin' : ''}`} />
                Rotate link
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setConfirmDisable(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-danger sanctuary-press px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Disable
              </button>
            </div>
          ) : (
            <div className="rounded-xl liquid-glass-inset p-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                Revoke this link? Existing widgets will stop updating.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleDisable()}
                  className="min-h-[34px] ui-btn-danger-solid px-3 py-1 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busy === 'disable' ? 'Removing...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirmDisable(false)}
                  className="min-h-[34px] ui-btn-secondary px-3 py-1 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Anyone with this secret URL can view your backlog count only. Rotate or disable it anytime to revoke access immediately. Updates automatically whenever you save or adjust backlog.
          </p>
        </div>
      )}
    </section>
  );
}
