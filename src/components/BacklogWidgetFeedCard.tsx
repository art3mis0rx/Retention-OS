import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  RefreshCw,
  RotateCw,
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
import { buildBacklogWidgetSvg } from '../utils/widgetChart';

interface BacklogWidgetFeedCardProps {
  googleUser: User | null;
  state: AppState;
  isStoragePaused: boolean;
  onTokenChange: (token: string | null) => void;
  onToast: (msg: string) => void;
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
  const [chartTheme, setChartTheme] = useState<'dark' | 'light'>('dark');
  const [chartDays, setChartDays] = useState<14 | 30>(30);
  const [endpointStatus, setEndpointStatus] = useState<'checking' | 'ok' | 'missing' | 'error'>('checking');
  const [endpointCode, setEndpointCode] = useState<number | null>(null);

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

  const origin =
    typeof window !== 'undefined' ? window.location.origin : '';
  const isPreviewHost =
    /^https?:\/\/ais-(dev|pre)-/i.test(origin);
  const feedUrl = feed ? `${origin}/api/widget/backlog/${feed.token}` : '';
  const maskedUrl = feed ? `${origin}/api/widget/backlog/${maskToken(feed.token)}` : '';
  const kwgtTotalFormula = feedUrl ? `$wg("${feedUrl}", json, .total)$` : '';
  const chartPngUrl = feed
    ? `${origin}/api/widget/backlog/${feed.token}/chart.png?theme=${chartTheme}&days=${chartDays}`
    : '';
  const maskedChartUrl = feed
    ? `${origin}/api/widget/backlog/${maskToken(feed.token)}/chart.png?theme=${chartTheme}&days=${chartDays}`
    : '';

  // Render instant preview directly from synced feed data (works offline, on PWA, and before redeploy)
  const previewSrc = useMemo(() => {
    if (!feed) return '';
    const bySub: Record<string, number> = {};
    Object.entries(feed.bySub).forEach(([k, v]) => {
      if (typeof v === 'number') bySub[k] = v;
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
        updatedAt: new Date(feed.updatedAtMs ?? Date.now()).toISOString(),
      },
      { theme: chartTheme, days: chartDays },
    );
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [feed, chartTheme, chartDays]);

  // Check whether the hosted /api/widget/backlog PNG endpoint is actually deployed and healthy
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

  const subjectKeys = feed
    ? Object.keys(feed.bySub).slice(0, 3)
    : [];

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
            ? 'Widget graph image URL copied'
            : 'KWGT formula copied',
      );
    } catch {
      onToast('Could not copy automatically — reveal and select the text');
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
      const nextFeed = await rotateWidgetFeedInCloud(
        googleUser.uid,
        feed.token,
        state,
      );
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

  return (
    <section className="liquid-glass p-6 space-y-4">
      <div className="flex items-start gap-2.5">
        <Smartphone className="w-4 h-4 ui-accent-text shrink-0 mt-0.5" />
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Backlog widget feed
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Creates a private read-only JSON link for home-screen widgets like KWGT on Android. Shares only your backlog count and subject totals — never your email, name, or notes.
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
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 ui-btn-primary px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              {busy === 'enable' ? 'Creating private link...' : 'Enable read-only widget feed'}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Status line */}
          <div className="rounded-xl liquid-glass-inset px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <span className="font-bold text-emerald-700 dark:text-emerald-300">
              Active · {feed.total} pending
            </span>
            <span className="text-[11px] text-slate-600 dark:text-slate-300">
              Synced {formatSyncTime(feed.updatedAtMs)}
            </span>
          </div>

          {/* Live graph widget preview */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <ImageIcon className="w-3.5 h-3.5 ui-accent-text" />
                Live graph widget preview
              </span>
              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-lg liquid-glass-inset p-0.5 text-[11px] font-semibold">
                  {(['dark', 'light'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setChartTheme(t)}
                      className={`px-2 py-0.5 rounded-md capitalize cursor-pointer transition-colors ${
                        chartTheme === t
                          ? 'ui-btn-primary'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="inline-flex rounded-lg liquid-glass-inset p-0.5 text-[11px] font-semibold">
                  {([14, 30] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setChartDays(d)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                        chartDays === d
                          ? 'ui-btn-primary'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden border border-slate-200/70 dark:border-white/10 bg-slate-900/5 dark:bg-slate-950/30">
              <img
                src={previewSrc}
                alt="Backlog trend graph widget preview"
                className="w-full h-auto block"
              />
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
                  className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-primary px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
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
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-200 leading-relaxed">
                  You are on a private preview link (<span className="font-mono">ais-dev / ais-pre</span>). External apps like KWGT cannot open preview links — copy the Graph URL from your live published site.
                </div>
              ) : endpointStatus === 'missing' ? (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-200 leading-relaxed">
                  The preview above is live from your synced data, but the external KWGT endpoint (<span className="font-mono">/api/widget/...</span>) is not deployed on this host yet (HTTP 404). Push and redeploy the latest code to Vercel so KWGT can load the PNG.
                </div>
              ) : endpointStatus === 'error' ? (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-200 leading-relaxed">
                  The preview above is live, but the external KWGT PNG endpoint returned{' '}
                  <span className="font-mono font-bold">{endpointCode ? `HTTP ${endpointCode}` : 'a server error'}</span>. Redeploy the latest update to Vercel and refresh.
                </div>
              ) : null}
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                For KWGT on Android: add <span className="font-semibold">Image</span> → tap Bitmap → enable formula → paste this URL. Updates automatically whenever you log backlog (tap Sync now after editing older entries).
              </p>
            </div>
          </div>

          {/* Private feed URL */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Private feed URL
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
                className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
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
                {showUrl
                  ? kwgtTotalFormula
                  : `$wg("${maskedUrl}", json, .total)$`}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy(kwgtTotalFormula, 'formula')}
                className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-tonal px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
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
                className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${busy === 'sync' ? 'animate-spin' : ''}`}
                />
                Sync now
              </button>
              <button
                type="button"
                disabled={busy !== null || isStoragePaused}
                onClick={() => void handleRotate()}
                className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <RotateCw
                  className={`w-3.5 h-3.5 ${busy === 'rotate' ? 'animate-spin' : ''}`}
                />
                Rotate link
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setConfirmDisable(true)}
                className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-danger px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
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
