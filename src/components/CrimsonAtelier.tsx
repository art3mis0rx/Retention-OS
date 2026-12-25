import { useEffect, useState } from 'react';
import { Lock, Moon, RotateCcw, Sun } from 'lucide-react';
import atelierWashLight from '../assets/images/atelier_wash_light_1797960346885.jpg';
import atelierWashDark from '../assets/images/atelier_wash_dark_1797960348051.jpg';

export const ATELIER_CODE = '4747';
export const ATELIER_PREFS_KEY = 'recallos_atelier_prefs';
const ATELIER_PREFS_EVENT = 'recallos-atelier-prefs';

export type AtelierIntensity = 'full' | 'balanced' | 'calm';

export interface AtelierPrefs {
  intensity: AtelierIntensity;
  particles: boolean;
}

export const DEFAULT_ATELIER_PREFS: AtelierPrefs = {
  intensity: 'full',
  particles: true,
};

function sanitizeAtelierPrefs(raw: unknown): AtelierPrefs {
  if (!raw || typeof raw !== 'object') return DEFAULT_ATELIER_PREFS;
  const obj = raw as Record<string, unknown>;
  const intensity: AtelierIntensity =
    obj.intensity === 'balanced' || obj.intensity === 'calm' || obj.intensity === 'full'
      ? obj.intensity
      : 'full';
  const particles = typeof obj.particles === 'boolean' ? obj.particles : true;
  return { intensity, particles };
}

export function loadAtelierPrefs(): AtelierPrefs {
  if (typeof window === 'undefined') return DEFAULT_ATELIER_PREFS;
  try {
    const raw = window.localStorage.getItem(ATELIER_PREFS_KEY);
    if (!raw) return DEFAULT_ATELIER_PREFS;
    return sanitizeAtelierPrefs(JSON.parse(raw));
  } catch {
    return DEFAULT_ATELIER_PREFS;
  }
}

export function saveAtelierPrefs(next: AtelierPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ATELIER_PREFS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(ATELIER_PREFS_EVENT, { detail: next }));
  } catch {
    // Ignore storage quota issues for cosmetic preferences
  }
}

export function useAtelierPrefs(): [AtelierPrefs, (patch: Partial<AtelierPrefs>) => void] {
  const [prefs, setPrefs] = useState<AtelierPrefs>(() => loadAtelierPrefs());

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<AtelierPrefs>).detail;
      setPrefs(sanitizeAtelierPrefs(detail ?? loadAtelierPrefs()));
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === ATELIER_PREFS_KEY) {
        setPrefs(loadAtelierPrefs());
      }
    };
    window.addEventListener(ATELIER_PREFS_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(ATELIER_PREFS_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const update = (patch: Partial<AtelierPrefs>) => {
    setPrefs((prev) => {
      const next = sanitizeAtelierPrefs({ ...prev, ...patch });
      saveAtelierPrefs(next);
      return next;
    });
  };

  return [prefs, update];
}

interface MoteSpec {
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  opacity: number;
  alt?: boolean;
}

const ATMOSPHERE_MOTES: MoteSpec[] = [
  { left: '6%', top: '18%', size: 2.5, delay: '0s', duration: '15s', opacity: 0.55 },
  { left: '12%', top: '62%', size: 3.5, delay: '-4s', duration: '19s', opacity: 0.35, alt: true },
  { left: '19%', top: '34%', size: 2, delay: '-8s', duration: '17s', opacity: 0.5 },
  { left: '25%', top: '79%', size: 3, delay: '-2s', duration: '21s', opacity: 0.4 },
  { left: '31%', top: '12%', size: 2, delay: '-11s', duration: '16s', opacity: 0.48, alt: true },
  { left: '38%', top: '48%', size: 4, delay: '-6s', duration: '23s', opacity: 0.28 },
  { left: '44%', top: '86%', size: 2.5, delay: '-13s', duration: '18s', opacity: 0.42 },
  { left: '51%', top: '22%', size: 2, delay: '-3s', duration: '20s', opacity: 0.52, alt: true },
  { left: '58%', top: '68%', size: 3, delay: '-9s', duration: '22s', opacity: 0.36 },
  { left: '64%', top: '14%', size: 2.5, delay: '-14s', duration: '17s', opacity: 0.45 },
  { left: '70%', top: '41%', size: 3.5, delay: '-5s', duration: '24s', opacity: 0.3, alt: true },
  { left: '76%', top: '83%', size: 2, delay: '-10s', duration: '16s', opacity: 0.5 },
  { left: '82%', top: '27%', size: 3, delay: '-1s', duration: '19s', opacity: 0.42 },
  { left: '88%', top: '57%', size: 2.5, delay: '-7s', duration: '21s', opacity: 0.48, alt: true },
  { left: '93%', top: '19%', size: 2, delay: '-12s', duration: '18s', opacity: 0.55 },
  { left: '95%', top: '74%', size: 3.5, delay: '-4.5s', duration: '22s', opacity: 0.34 },
  { left: '15%', top: '89%', size: 2, delay: '-7.5s', duration: '18s', opacity: 0.4 },
  { left: '42%', top: '6%', size: 2.5, delay: '-2.5s', duration: '20s', opacity: 0.46, alt: true },
  { left: '67%', top: '91%', size: 2, delay: '-11.5s', duration: '17s', opacity: 0.38 },
  { left: '79%', top: '63%', size: 2.5, delay: '-6.5s', duration: '23s', opacity: 0.42 },
];

const INTENSITY_OPACITY: Record<AtelierIntensity, { washLight: number; washDark: number; ink: number; shafts: number }> = {
  full: { washLight: 0.92, washDark: 0.94, ink: 1, shafts: 1 },
  balanced: { washLight: 0.62, washDark: 0.68, ink: 0.65, shafts: 0.65 },
  calm: { washLight: 0.34, washDark: 0.4, ink: 0.32, shafts: 0.3 },
};

export function AtelierOrbitalEmblem({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="27" stroke="currentColor" strokeWidth="0.9" opacity="0.38" />
      <circle cx="32" cy="32" r="19" stroke="currentColor" strokeWidth="0.85" opacity="0.62" />
      <line x1="32" y1="2" x2="32" y2="62" stroke="currentColor" strokeWidth="0.7" opacity="0.28" />
      <line x1="2" y1="32" x2="62" y2="32" stroke="currentColor" strokeWidth="0.7" opacity="0.2" />
      <polygon
        points="32,10 44,32 32,54 20,32"
        stroke="currentColor"
        strokeWidth="0.8"
        opacity="0.45"
      />
      <circle cx="32" cy="32" r="4" fill="currentColor" opacity="0.9" />
      <circle cx="32" cy="13" r="2" fill="currentColor" opacity="0.65" />
      <circle cx="32" cy="51" r="2" fill="currentColor" opacity="0.45" />
    </svg>
  );
}

interface CrimsonAtelierBackdropProps {
  isDark: boolean;
}

export function CrimsonAtelierBackdrop({ isDark }: CrimsonAtelierBackdropProps) {
  const [prefs] = useAtelierPrefs();
  const layers = INTENSITY_OPACITY[prefs.intensity];

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none atelier-canvas-base"
    >
      {/* Layer 1: Soft watercolor blush-paper wash (light) */}
      <img
        src={atelierWashLight}
        alt=""
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700"
        style={{ opacity: isDark ? 0 : layers.washLight }}
      />

      {/* Layer 1: Deep crimson cathedral watercolor wash (dark) */}
      <img
        src={atelierWashDark}
        alt=""
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700"
        style={{ opacity: isDark ? layers.washDark : 0 }}
      />

      {/* Layer 1b: Subtle tonal veil to guarantee WCAG body contrast over washes */}
      <div
        className={`absolute inset-0 transition-colors duration-700 ${
          isDark
            ? 'bg-gradient-to-b from-[#160509]/48 via-[#1A060B]/30 to-[#110307]/62'
            : 'bg-gradient-to-b from-[#FAF1EC]/42 via-[#FAF1EC]/24 to-[#F3DDD8]/45'
        }`}
      />

      {/* Layer 1c: Volumetric diagonal ruby-crimson light shafts (Dark mode) */}
      {isDark && (
        <div
          className="absolute inset-0 atelier-shafts transition-opacity duration-700"
          style={{ opacity: layers.shafts }}
        />
      )}

      {/* Layer 2: Fine-ink architectural arches, hanging orbital rings & faceted polygons */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        className={`absolute inset-0 w-full h-full transition-opacity duration-700 ${
          isDark ? 'text-[#F4CDD2]' : 'text-[#4A1C24]'
        }`}
        style={{ opacity: (isDark ? 0.22 : 0.16) * layers.ink }}
      >
        {/* Outer vaulted gothic arcade silhouettes */}
        <path
          d="M -20 920 L -20 340 Q 90 120 220 340 L 220 920"
          stroke="currentColor"
          strokeWidth="1.2"
          opacity="0.7"
        />
        <path
          d="M 1220 920 L 1220 340 Q 1350 120 1460 340 L 1460 920"
          stroke="currentColor"
          strokeWidth="1.2"
          opacity="0.7"
        />
        {/* Grand central cathedral arch framing the horizon */}
        <path
          d="M 170 920 L 170 300 C 170 110, 420 40, 720 40 C 1020 40, 1270 110, 1270 300 L 1270 920"
          stroke="currentColor"
          strokeWidth="0.95"
          opacity="0.48"
        />
        <path
          d="M 240 920 L 240 315 C 240 155, 455 92, 720 92 C 985 92, 1200 155, 1200 315 L 1200 920"
          stroke="currentColor"
          strokeWidth="0.65"
          opacity="0.34"
        />

        {/* Faceted geometric pillar ink cuts (Left & Right) */}
        <g stroke="currentColor" strokeWidth="0.7" opacity="0.52">
          <polyline points="170,380 218,430 192,540 240,615 186,740 240,860" />
          <polyline points="1270,380 1222,430 1248,540 1200,615 1254,740 1200,860" />
          <line x1="170" y1="540" x2="240" y2="540" />
          <line x1="1200" y1="540" x2="1270" y2="540" />
          <polygon points="88,690 128,638 158,722 104,768" />
          <polygon points="1312,670 1356,622 1384,704 1326,742" />
          {/* Architectural truss cross-braces */}
          <line x1="0" y1="810" x2="195" y2="900" />
          <line x1="1440" y1="810" x2="1245" y2="900" />
          <line x1="120" y1="0" x2="240" y2="195" opacity="0.45" />
          <line x1="1320" y1="0" x2="1200" y2="195" opacity="0.45" />
        </g>

        {/* Celestial hanging orbital rings & delicate bells (echoing GRIS) */}
        <g stroke="currentColor" strokeWidth="0.9">
          {/* Left hanging astrolabe */}
          <line x1="118" y1="0" x2="118" y2="390" strokeWidth="0.75" opacity="0.6" />
          <circle cx="118" cy="436" r="46" opacity="0.68" />
          <circle cx="118" cy="436" r="34" strokeWidth="0.65" opacity="0.48" />
          <circle cx="118" cy="390" r="9" opacity="0.58" />
          <path d="M 108 482 L 108 524 L 128 524 L 128 482" opacity="0.52" />

          {/* Upper-left secondary bell */}
          <line x1="305" y1="0" x2="305" y2="185" strokeWidth="0.7" opacity="0.45" />
          <circle cx="305" cy="212" r="27" opacity="0.45" />
          <path d="M 297 239 L 297 272 L 313 272 L 313 239" opacity="0.4" />

          {/* Right hanging astrolabe */}
          <line x1="1324" y1="0" x2="1324" y2="352" strokeWidth="0.75" opacity="0.6" />
          <circle cx="1324" cy="404" r="52" opacity="0.68" />
          <circle cx="1324" cy="404" r="37" strokeWidth="0.65" opacity="0.48" />
          <circle cx="1324" cy="352" r="10" opacity="0.58" />
          <path d="M 1312 456 L 1312 504 L 1336 504 L 1336 456" opacity="0.52" />

          {/* Upper-right secondary orbital moon */}
          <line x1="1138" y1="0" x2="1138" y2="162" strokeWidth="0.7" opacity="0.42" />
          <circle
            cx="1138"
            cy="208"
            r="46"
            fill={isDark ? 'rgba(244,205,210,0.06)' : 'rgba(207,207,211,0.34)'}
            opacity="0.55"
          />
          <circle cx="1138" cy="208" r="64" strokeDasharray="3 7" strokeWidth="0.7" opacity="0.34" />
        </g>

        {/* Central delicate floating shard silhouettes */}
        <g stroke="currentColor" strokeWidth="0.75" opacity="0.4">
          <polygon points="468,782 486,746 506,794" />
          <polygon points="942,764 962,732 978,778 954,792" />
        </g>

        {/* Vertical constellation pearl row (iconic GRIS motif on right margin) */}
        <g fill="currentColor" opacity={isDark ? 0.58 : 0.4}>
          {[282, 312, 342, 372, 402, 432, 462, 492].map((cy, idx) => (
            <circle key={cy} cx="1062" cy={cy} r={idx === 0 || idx === 7 ? 3 : 3.6} />
          ))}
        </g>
        <line x1="1062" y1="264" x2="1062" y2="510" stroke="currentColor" strokeWidth="0.5" opacity="0.22" />

        {/* Subtle horizon blush/crimson baseline rule */}
        <line x1="0" y1="846" x2="1440" y2="846" stroke="currentColor" strokeWidth="0.9" opacity="0.45" />
      </svg>

      {/* Layer 3: Drifting atmospheric dust motes (compositor-only) */}
      {prefs.particles && (
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{ opacity: layers.ink }}
        >
          {ATMOSPHERE_MOTES.map((mote, i) => (
            <span
              key={i}
              className={`absolute rounded-full atelier-mote ${
                mote.alt ? 'atelier-mote-alt' : ''
              } ${isDark ? 'bg-[#F3DCDD]' : 'bg-[#9E1E32]'}`}
              style={{
                left: mote.left,
                top: mote.top,
                width: `${mote.size}px`,
                height: `${mote.size}px`,
                opacity: isDark ? mote.opacity : mote.opacity * 0.42,
                animationDelay: mote.delay,
                animationDuration: mote.duration,
                boxShadow: isDark
                  ? `0 0 ${mote.size * 3}px rgba(247, 210, 215, 0.55)`
                  : `0 0 ${mote.size * 2}px rgba(158, 30, 50, 0.25)`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface CrimsonAtelierPanelProps {
  isDark: boolean;
  isActive: boolean;
  onSetTheme: (theme: 'light' | 'dark') => void;
  onActivate: () => void;
  onReturnStandard: () => void;
  onLock: () => void;
  onToast: (msg: string) => void;
}

export function CrimsonAtelierPanel({
  isDark,
  isActive,
  onSetTheme,
  onActivate,
  onReturnStandard,
  onLock,
  onToast,
}: CrimsonAtelierPanelProps) {
  const [prefs, updatePrefs] = useAtelierPrefs();

  const intensityOptions: Array<{ id: AtelierIntensity; label: string; hint: string }> = [
    { id: 'full', label: 'Full', hint: 'Washes, arches, facets & motes' },
    { id: 'balanced', label: 'Balanced', hint: 'Softer atmosphere behind cards' },
    { id: 'calm', label: 'Calm', hint: 'Whisper-light tinted vellum' },
  ];

  return (
    <section
      className="liquid-glass-strong p-6 space-y-6 atelier-panel-frame"
      aria-label="Crimson Atelier secret theme controls"
    >
      {/* Header with Orbital Ring Emblem */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-full liquid-glass-inset flex items-center justify-center ui-accent-text shrink-0">
            <AtelierOrbitalEmblem className="w-9 h-9" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-[26px] leading-tight tracking-[0.14em] uppercase text-slate-900 dark:text-white">
              Crimson Atelier
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {isDark ? 'Crimson Cathedral' : 'Blush Paper'} · Watercolor &amp; fine-ink sanctuary
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isActive && (
            <button
              type="button"
              onClick={() => {
                onActivate();
                onToast('Crimson Atelier enabled');
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold ui-btn-primary whitespace-nowrap cursor-pointer"
            >
              Apply style
            </button>
          )}
          <button
            type="button"
            onClick={onLock}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold ui-btn-secondary whitespace-nowrap cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            Lock panel
          </button>
        </div>
      </div>

      {/* Delicate Orbital Hairline Divider */}
      <div className="flex items-center gap-3 opacity-60" aria-hidden="true">
        <span className="h-px flex-1 bg-current opacity-20" />
        <span className="w-1.5 h-1.5 rounded-full bg-current opacity-50" />
        <span className="w-2.5 h-2.5 rounded-full border border-current opacity-70" />
        <span className="w-1.5 h-1.5 rounded-full bg-current opacity-50" />
        <span className="h-px flex-1 bg-current opacity-20" />
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Light / Dark Mood */}
        <div className="rounded-xl liquid-glass-inset p-4 space-y-3">
          <div>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              Paper &amp; Cathedral mood
            </span>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Syncs with the app&rsquo;s Light and Dark mode switch.
            </p>
          </div>
          <div
            className="grid grid-cols-2 gap-1 p-1 ui-segmented"
            role="radiogroup"
            aria-label="Crimson Atelier mood"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!isDark}
              data-active={!isDark}
              onClick={() => onSetTheme('light')}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
            >
              <Sun className="w-3.5 h-3.5 shrink-0" />
              Blush Paper
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={isDark}
              data-active={isDark}
              onClick={() => onSetTheme('dark')}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
            >
              <Moon className="w-3.5 h-3.5 shrink-0" />
              Cathedral
            </button>
          </div>
        </div>

        {/* Atmosphere Intensity */}
        <div className="rounded-xl liquid-glass-inset p-4 space-y-3">
          <div>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              Atmosphere depth
            </span>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {intensityOptions.find((o) => o.id === prefs.intensity)?.hint}
            </p>
          </div>
          <div
            className="grid grid-cols-3 gap-1 p-1 ui-segmented"
            role="radiogroup"
            aria-label="Atmosphere depth"
          >
            {intensityOptions.map((opt) => {
              const active = prefs.intensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-active={active}
                  onClick={() => updatePrefs({ intensity: opt.id })}
                  className="min-h-[42px] px-2 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Drifting Motes & Return Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-900/10 dark:border-white/10">
        <div className="flex items-center justify-between sm:justify-start gap-4">
          <div>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              Drifting motes
            </span>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Gentle floating particles across the canvas (pauses under reduced motion).
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.particles}
            data-checked={prefs.particles}
            aria-label="Toggle drifting motes"
            onClick={() => updatePrefs({ particles: !prefs.particles })}
            className="ui-switch-track shrink-0 cursor-pointer"
          >
            <span className="ui-switch-thumb" />
          </button>
        </div>

        <button
          type="button"
          onClick={onReturnStandard}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold ui-btn-secondary whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          Return to standard theme
        </button>
      </div>
    </section>
  );
}
