import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Delete,
  Layers,
  Lock,
  Move,
  Palette,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  GlassConfig,
  MaterialContrastMode,
  MaterialControlShape,
  MaterialYouConfig,
  UiStyle,
} from '../types';
import {
  DEFAULT_GLASS_CONFIG,
  DEFAULT_MATERIAL_YOU_CONFIG,
  GLASS_PRESETS,
  MATERIAL_YOU_PALETTES,
  PUBLIC_UI_THEME_DEFINITIONS,
  getMaterialYouPalette,
  getUiThemeDefinition,
} from '../utils/scheduler';
import { ATELIER_CODE } from './CrimsonAtelier';

function getCurrentTimePasscode(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}${mm}`;
}

interface GlassLabLockModalProps {
  onUnlock: () => void;
  onUnlockAtelier?: () => void;
  onClose: () => void;
}

export function GlassLabLockModal({
  onUnlock,
  onUnlockAtelier,
  onClose,
}: GlassLabLockModalProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);

  const verifyCode = useCallback(
    (candidate: string) => {
      if (candidate === ATELIER_CODE && onUnlockAtelier) {
        onUnlockAtelier();
      } else if (candidate === getCurrentTimePasscode()) {
        onUnlock();
      } else {
        setError(true);
        window.setTimeout(() => {
          setCode('');
        }, 320);
      }
    },
    [onUnlock, onUnlockAtelier],
  );

  const pushDigit = useCallback(
    (digit: string) => {
      setError(false);
      setCode((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          window.setTimeout(() => verifyCode(next), 90);
        }
        return next;
      });
    },
    [verifyCode],
  );

  const popDigit = useCallback(() => {
    setError(false);
    setCode((prev) => prev.slice(0, -1));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        popDigit();
      } else if (e.key === 'Enter' && code.length === 4) {
        e.preventDefault();
        verifyCode(code);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [code, onClose, popDigit, pushDigit, verifyCode]);

  const keypadRows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Restricted access"
    >
      <div className="w-full max-w-xs liquid-glass-strong p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl liquid-glass-inset flex items-center justify-center ui-accent-text shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Restricted Lab
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Enter 4-digit access code
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lock dialog"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center ui-icon-btn cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4-Digit Masked Passcode Indicator */}
        <div className="space-y-2">
          <div
            className="grid grid-cols-4 gap-2.5 px-2"
            aria-label={`${code.length} of 4 digits entered`}
          >
            {[0, 1, 2, 3].map((slot) => {
              const filled = slot < code.length;
              return (
                <div
                  key={slot}
                  className={`h-12 rounded-xl liquid-glass-inset flex items-center justify-center transition-colors ${
                    error
                      ? 'border-rose-500/60 dark:border-rose-400/60'
                      : filled
                        ? 'border-indigo-500/50 dark:border-indigo-400/50'
                        : ''
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full transition-all duration-150 ${
                      filled
                        ? error
                          ? 'bg-rose-600 dark:bg-rose-400 scale-110'
                          : 'bg-indigo-600 dark:bg-indigo-400 scale-100'
                        : 'bg-slate-400/35 dark:bg-slate-600/50 scale-75'
                    }`}
                  />
                </div>
              );
            })}
          </div>
          <p
            className={`text-center text-xs font-semibold min-h-[18px] transition-opacity ${
              error
                ? 'text-rose-700 dark:text-rose-300 opacity-100'
                : 'text-slate-500 dark:text-slate-400 opacity-0'
            }`}
            aria-live="polite"
          >
            Incorrect access code
          </p>
        </div>

        {/* Numeric Keypad */}
        <div className="space-y-2">
          {keypadRows.map((row, rowIdx) => (
            <div key={rowIdx} className="grid grid-cols-3 gap-2">
              {row.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => pushDigit(digit)}
                  className="min-h-[48px] ui-keypad-key text-base font-bold active:scale-[0.97] tabular-nums cursor-pointer"
                >
                  {digit}
                </button>
              ))}
            </div>
          ))}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setCode('');
                setError(false);
              }}
              className="min-h-[48px] ui-keypad-key-subtle text-xs font-semibold cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => pushDigit('0')}
              className="min-h-[48px] ui-keypad-key text-base font-bold active:scale-[0.97] tabular-nums cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={popDigit}
              aria-label="Delete last digit"
              className="min-h-[48px] flex items-center justify-center ui-keypad-key-subtle cursor-pointer"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface LiquidGlassLabPanelProps {
  uiStyle: UiStyle;
  config: GlassConfig;
  materialYou: MaterialYouConfig;
  isDark: boolean;
  onChangeUiStyle: (next: UiStyle) => void;
  onChange: (next: GlassConfig) => void;
  onChangeMaterialYou: (next: MaterialYouConfig) => void;
  onLock: () => void;
  onToast: (msg: string) => void;
}

export function LiquidGlassLabPanel({
  uiStyle,
  config,
  materialYou,
  isDark,
  onChangeUiStyle,
  onChange,
  onChangeMaterialYou,
  onLock,
  onToast,
}: LiquidGlassLabPanelProps) {
  const [copiedCss, setCopiedCss] = useState(false);
  const [lensOffset, setLensOffset] = useState({ x: 0, y: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, origX: 0, origY: 0 });

  const isMaterialYou = uiStyle === 'material-you';
  const isLiquidGlass = uiStyle === 'liquid-glass';
  const activeThemeDef = getUiThemeDefinition(uiStyle);
  const activeM3Palette = getMaterialYouPalette(materialYou.seed);
  const activeM3Tone = isDark ? activeM3Palette.dark : activeM3Palette.light;

  const updateField = <K extends keyof GlassConfig>(key: K, value: GlassConfig[K]) => {
    onChange({
      ...config,
      preset: 'custom',
      [key]: value,
    });
  };

  const handleCopyRecipe = async () => {
    let cssText = '';
    if (isMaterialYou) {
      cssText = `/* Material You (Material Design 3) — ${activeM3Palette.name} (${isDark ? 'Dark' : 'Light'}) */
:root {
  --m3-radius: ${materialYou.cornerRadius}px;
  --m3-surface: ${activeM3Tone.surface};
  --m3-surface-low: ${activeM3Tone.surfaceLow};
  --m3-surface-container: ${activeM3Tone.surfaceContainer};
  --m3-surface-high: ${activeM3Tone.surfaceHigh};
  --m3-primary: ${activeM3Tone.primary};
  --m3-primary-container: ${activeM3Tone.primaryContainer};
  --m3-secondary-container: ${activeM3Tone.secondaryContainer};
}`;
    } else if (!isLiquidGlass) {
      const preview = isDark ? activeThemeDef.darkPreview : activeThemeDef.lightPreview;
      cssText = `/* ${activeThemeDef.name} (${isDark ? 'Dark' : 'Light'}) */
/* data-ui="${activeThemeDef.id}" | surface=${preview[0]} | card=${preview[1]} | primary=${preview[2]} */`;
    } else {
      const bgColor = isDark
        ? `rgba(15, 23, 42, ${Math.min(0.88, Math.max(0.12, config.tintOpacity + 0.07)).toFixed(2)})`
        : `rgba(255, 255, 255, ${config.tintOpacity.toFixed(2)})`;
      const borderAlpha = isDark
        ? Math.min(0.65, Math.max(0.06, config.borderOpacity * 0.65)).toFixed(2)
        : config.borderOpacity.toFixed(2);
      const refraction = config.useRefraction ? 'url(#vitra-refraction) ' : '';
      cssText = `/* Vitra Lab — Liquid Glass Optical Recipe (${config.preset}) */
.liquid-glass {
  border-radius: ${config.radius}px;
  background: ${bgColor};
  backdrop-filter: ${refraction}blur(${config.blur.toFixed(1)}px) saturate(${config.saturation}%);
  -webkit-backdrop-filter: blur(${config.blur.toFixed(1)}px) saturate(${config.saturation}%);
  border: 1px solid rgba(255, 255, 255, ${borderAlpha});
}
/* SVG feDisplacementMap scale="${config.useRefraction ? config.refractionScale : 0}" */`;
    }

    try {
      await navigator.clipboard.writeText(cssText);
      setCopiedCss(true);
      onToast(
        isMaterialYou
          ? 'Copied Material You tokens'
          : isLiquidGlass
            ? 'Copied Liquid Glass CSS recipe'
            : `Copied ${activeThemeDef.name} tokens`,
      );
      window.setTimeout(() => setCopiedCss(false), 1600);
    } catch {
      onToast('Clipboard unavailable in this browser');
    }
  };

  const handleResetActiveStyle = () => {
    if (isMaterialYou) {
      onChangeMaterialYou({ ...DEFAULT_MATERIAL_YOU_CONFIG });
      onToast('Restored Material You defaults');
    } else if (isLiquidGlass) {
      onChange({ ...DEFAULT_GLASS_CONFIG });
      setLensOffset({ x: 0, y: 0 });
      onToast('Restored Diamond optical preset');
    } else {
      onChangeUiStyle('material-you');
      onChangeMaterialYou({ ...DEFAULT_MATERIAL_YOU_CONFIG });
      onToast('Restored default Material You theme');
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: lensOffset.x,
      origY: lensOffset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const stage = stageRef.current;
    const maxX = stage ? Math.max(32, stage.clientWidth / 2 - 110) : 90;
    const maxY = stage ? Math.max(20, stage.clientHeight / 2 - 58) : 44;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setLensOffset({
      x: Math.max(-maxX, Math.min(maxX, dragRef.current.origX + dx)),
      y: Math.max(-maxY, Math.min(maxY, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active && dragRef.current.pointerId === e.pointerId) {
      dragRef.current.active = false;
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <section
      aria-label="Hidden UI Theme Lab"
      className="liquid-glass p-6 space-y-6 ring-1 ring-indigo-500/30 dark:ring-indigo-400/30"
    >
      {/* Lab Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-900/10 dark:border-white/12">
        <div>
          <div className="flex items-center gap-2 text-slate-900 dark:text-white">
            {isMaterialYou ? (
              <Palette className="w-4 h-4 m3-accent-text shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-indigo-700 dark:text-indigo-300 shrink-0" />
            )}
            <h2 className="text-base font-extrabold tracking-tight">
              UI Theme Lab · {activeThemeDef.name}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {activeThemeDef.tagline}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyRecipe}
            className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-tonal px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {copiedCss ? (
              <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {isLiquidGlass ? 'Copy CSS' : 'Copy tokens'}
          </button>
          <button
            type="button"
            onClick={handleResetActiveStyle}
            className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {isLiquidGlass ? 'Diamond default' : 'M3 default'}
          </button>
          <button
            type="button"
            onClick={onLock}
            className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-danger px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            Lock lab
          </button>
        </div>
      </div>

      {/* Design System Switcher: All 5 Themes */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            Interface themes
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            Active:{' '}
            <span className="font-bold text-slate-900 dark:text-white">
              {activeThemeDef.name}
            </span>
          </span>
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
          role="radiogroup"
          aria-label="Interface themes"
        >
          {PUBLIC_UI_THEME_DEFINITIONS.map((themeDef) => {
            const active = uiStyle === themeDef.id;
            const preview: [string, string, string] =
              themeDef.id === 'material-you'
                ? isDark
                  ? [
                      activeM3Palette.dark.surface,
                      activeM3Palette.dark.surfaceContainer,
                      activeM3Palette.dark.primary,
                    ]
                  : [
                      activeM3Palette.light.surface,
                      activeM3Palette.light.surfaceContainer,
                      activeM3Palette.light.primary,
                    ]
                : isDark
                  ? themeDef.darkPreview
                  : themeDef.lightPreview;

            return (
              <button
                key={themeDef.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  if (!active) {
                    onChangeUiStyle(themeDef.id);
                    onToast(`Switched to ${themeDef.name}`);
                  }
                }}
                className={`rounded-xl p-3 text-left transition-all cursor-pointer border flex flex-col justify-between gap-2 ${
                  active
                    ? 'liquid-glass-inset border-slate-900/40 dark:border-white/45 ring-1 ring-inset ring-slate-900/15 dark:ring-white/20'
                    : 'liquid-glass-inset border-transparent hover:border-slate-900/20 dark:hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1" aria-hidden="true">
                    {preview.map((hex, idx) => (
                      <span
                        key={idx}
                        className="w-3.5 h-3.5 rounded-sm border border-black/15 dark:border-white/20"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                  {active && <Check className="w-3.5 h-3.5 ui-accent-text shrink-0" />}
                </div>
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {themeDef.name}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300 line-clamp-2">
                    {themeDef.tagline}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Studio Controls */}
      {isMaterialYou ? (
        /* Material You (M3) Dynamic Color & Tonal Surface Studio */
        <div className="space-y-6 pt-2 border-t border-slate-900/10 dark:border-white/12">
          {/* Dynamic Color Seed Picker */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 dark:text-white">
                Dynamic color seed
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                Active:{' '}
                <span className="font-bold m3-accent-text">{activeM3Palette.name}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {MATERIAL_YOU_PALETTES.map((palette) => {
                const active = materialYou.seed === palette.id;
                const previewTone = isDark ? palette.dark : palette.light;
                return (
                  <button
                    key={palette.id}
                    type="button"
                    onClick={() =>
                      onChangeMaterialYou({ ...materialYou, seed: palette.id })
                    }
                    className={`min-h-[68px] rounded-2xl p-3 text-left transition-all cursor-pointer border flex flex-col justify-between gap-2 ${
                      active
                        ? 'border-2 shadow-xs'
                        : 'liquid-glass-inset hover:brightness-[0.98] dark:hover:brightness-110'
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: previewTone.secondaryContainer,
                            borderColor: previewTone.primary,
                            color: previewTone.onSecondaryContainer,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className="w-7 h-7 rounded-full overflow-hidden grid grid-cols-2 grid-rows-2 border border-black/10 dark:border-white/15 shrink-0"
                      >
                        <span
                          className="col-span-2"
                          style={{ backgroundColor: palette.swatches[0] }}
                        />
                        <span style={{ backgroundColor: palette.swatches[1] }} />
                        <span style={{ backgroundColor: palette.swatches[2] }} />
                      </span>
                      {active && (
                        <Check
                          className="w-4 h-4 shrink-0"
                          style={{ color: previewTone.primary }}
                        />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold truncate">{palette.name}</div>
                      <div className="text-[11px] opacity-75 truncate">
                        {palette.tagline}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Material You Tonal Surface Specimen + Sliders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Tonal Hierarchy Specimen */}
            <div className="lg:col-span-6 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  M3 tonal surface hierarchy
                </span>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {isDark ? 'Dark tones' : 'Light tones'}
                </span>
              </div>

              <div
                className="flex-1 p-4 border flex flex-col justify-between gap-3 transition-all"
                style={{
                  backgroundColor: activeM3Tone.surface,
                  borderColor: activeM3Tone.outlineVariant,
                  borderRadius: `${materialYou.cornerRadius}px`,
                }}
              >
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Low', bg: activeM3Tone.surfaceLow },
                    { label: 'Container', bg: activeM3Tone.surfaceContainer },
                    { label: 'High', bg: activeM3Tone.surfaceHigh },
                  ].map((step) => (
                    <div
                      key={step.label}
                      className="p-2.5 border text-center"
                      style={{
                        backgroundColor: step.bg,
                        borderColor: activeM3Tone.outlineSubtle,
                        borderRadius: `${Math.max(10, materialYou.cornerRadius - 10)}px`,
                        color: activeM3Tone.onSurface,
                      }}
                    >
                      <div className="text-[11px] font-bold">{step.label}</div>
                      <div className="mt-0.5 font-mono text-[10px] opacity-75">
                        {step.bg}
                      </div>
                    </div>
                  ))}
                </div>

                <div
                  className="p-3.5 border flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: activeM3Tone.surfaceContainer,
                    borderColor: activeM3Tone.outlineSubtle,
                    borderRadius: `${Math.max(12, materialYou.cornerRadius - 6)}px`,
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap"
                      style={{
                        backgroundColor: activeM3Tone.secondaryContainer,
                        color: activeM3Tone.onSecondaryContainer,
                      }}
                    >
                      Active nav pill
                    </span>
                    <span
                      className="text-xs font-semibold truncate"
                      style={{ color: activeM3Tone.onSurfaceVariant }}
                    >
                      Tonal card
                    </span>
                  </div>
                  <span
                    className="px-3 py-1.5 rounded-2xl text-[11px] font-bold whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: activeM3Tone.primaryContainer,
                      color: activeM3Tone.onPrimaryContainer,
                    }}
                  >
                    Extended FAB
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Material You Geometry & Elevation Controls */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-3">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900 dark:text-white">
                    M3 surface geometry
                  </span>
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                    radius={materialYou.cornerRadius}px · elev={materialYou.tonalElevation}%
                  </span>
                </div>

                {/* Surface Corner Radius */}
                <div className="rounded-2xl liquid-glass-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor="m3-radius"
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      Surface corner radius
                    </label>
                    <span className="font-mono font-semibold m3-accent-text">
                      {materialYou.cornerRadius}px
                    </span>
                  </div>
                  <input
                    id="m3-radius"
                    type="range"
                    min={10}
                    max={28}
                    step={2}
                    value={materialYou.cornerRadius}
                    onChange={(e) =>
                      onChangeMaterialYou({
                        ...materialYou,
                        cornerRadius: Number(e.target.value),
                      })
                    }
                    className="lab-slider"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>10px</span>
                    <span>Default: 20px</span>
                    <span>28px</span>
                  </div>
                </div>

                {/* Tonal Elevation */}
                <div className="rounded-2xl liquid-glass-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor="m3-elevation"
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      Card tonal elevation
                    </label>
                    <span className="font-mono font-semibold m3-accent-text">
                      {materialYou.tonalElevation}%
                    </span>
                  </div>
                  <input
                    id="m3-elevation"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={materialYou.tonalElevation}
                    onChange={(e) =>
                      onChangeMaterialYou({
                        ...materialYou,
                        tonalElevation: Number(e.target.value),
                      })
                    }
                    className="lab-slider"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>0% Flat</span>
                    <span>M3 Level 1: 60%</span>
                    <span>100% Lifted</span>
                  </div>
                </div>

                {/* Material You Surface Contrast & Control Shape */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl liquid-glass-inset p-3 space-y-2">
                    <span className="block text-xs font-bold text-slate-900 dark:text-white">
                      Surface contrast
                    </span>
                    <div
                      className="grid grid-cols-3 gap-1 p-1 ui-segmented ui-segmented-box"
                      role="radiogroup"
                      aria-label="Material You surface contrast"
                    >
                      {(
                        [
                          { id: 'standard', label: 'Standard' },
                          { id: 'medium', label: 'Medium' },
                          { id: 'high', label: 'High' },
                        ] as { id: MaterialContrastMode; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={materialYou.contrast === opt.id}
                          data-active={materialYou.contrast === opt.id}
                          data-tone="primary"
                          onClick={() =>
                            onChangeMaterialYou({ ...materialYou, contrast: opt.id })
                          }
                          className="min-h-[32px] px-2 py-1 text-[11px] ui-segment whitespace-nowrap cursor-pointer"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl liquid-glass-inset p-3 space-y-2">
                    <span className="block text-xs font-bold text-slate-900 dark:text-white">
                      Button &amp; nav shape
                    </span>
                    <div
                      className="grid grid-cols-2 gap-1 p-1 ui-segmented ui-segmented-box"
                      role="radiogroup"
                      aria-label="Material You control shape"
                    >
                      {(
                        [
                          { id: 'rounded', label: 'Crisp Rounded' },
                          { id: 'pill', label: 'M3 Pill' },
                        ] as { id: MaterialControlShape; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={materialYou.controlShape === opt.id}
                          data-active={materialYou.controlShape === opt.id}
                          data-tone="primary"
                          onClick={() =>
                            onChangeMaterialYou({ ...materialYou, controlShape: opt.id })
                          }
                          className="min-h-[32px] px-2 py-1 text-[11px] ui-segment whitespace-nowrap cursor-pointer"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Live M3 Token Readout */}
              <div className="rounded-xl liquid-glass-inset px-3.5 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-200 overflow-x-auto lab-scroll whitespace-nowrap tabular-nums">
                <span className="text-slate-500 dark:text-slate-400">m3-tokens: </span>
                surface={activeM3Tone.surface} · container={activeM3Tone.surfaceContainer} · primary={activeM3Tone.primary} · contrast={materialYou.contrast} · shape={materialYou.controlShape}
              </div>
            </div>
          </div>
        </div>
      ) : !isLiquidGlass ? (
        /* Curated Studio Theme Preview (Editorial Paper, Nordic Slate, Obsidian Focus) */
        <div className="pt-4 border-t border-slate-900/10 dark:border-white/12">
          <div className="rounded-xl liquid-glass-inset p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {activeThemeDef.name} active ({isDark ? 'Dark' : 'Light'})
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {activeThemeDef.tagline}. Switch between Light and Dark mode in the sidebar to preview both studio palettes.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {(isDark ? activeThemeDef.darkPreview : activeThemeDef.lightPreview).map(
                (hex, idx) => (
                  <div key={idx} className="text-center">
                    <div
                      className="w-9 h-9 rounded-lg border border-black/15 dark:border-white/20"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="mt-1 block font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {hex}
                    </span>
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Vitra Lab Liquid Glass Optical Studio */
        <div className="space-y-6 pt-2 border-t border-slate-900/10 dark:border-white/12">
          {/* Optical Medium Presets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 dark:text-white">
                Optical medium presets
              </span>
              <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                Active:{' '}
                <span className="font-bold capitalize ui-accent-text">
                  {config.preset}
                </span>
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {GLASS_PRESETS.map((preset) => {
                const active = config.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChange({ ...preset.config })}
                    className={`min-h-[56px] rounded-xl px-3 py-2 text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-sm shadow-indigo-600/25'
                        : 'liquid-glass-inset text-slate-900 hover:bg-white/75 dark:text-slate-100 dark:hover:bg-white/12'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{preset.name}</div>
                    <div
                      className={`mt-0.5 text-[11px] tabular-nums ${
                        active ? 'text-white/85' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {preset.ior} · {preset.fresnel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Interactive Optical Bench + Controls Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Draggable Optical Specimen Stage */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  Live optical specimen
                </span>
                <button
                  type="button"
                  onClick={() => setLensOffset({ x: 0, y: 0 })}
                  className="text-xs font-semibold ui-accent-text hover:opacity-80 transition-opacity cursor-pointer"
                >
                  Center lens
                </button>
              </div>

              <div
                ref={stageRef}
                className="relative flex-1 min-h-[240px] rounded-2xl overflow-hidden border border-slate-900/15 dark:border-white/15 flex items-center justify-center select-none"
                style={{
                  background: isDark
                    ? 'radial-gradient(circle at 20% 25%, #312e81 0%, #0f172a 55%, #4c1d95 100%)'
                    : 'radial-gradient(circle at 20% 25%, #a5b4fc 0%, #f0f9ff 52%, #f0abfc 100%)',
                }}
              >
                {/* High-contrast calibration grid & optical bars beneath the lens */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    backgroundImage: isDark
                      ? 'linear-gradient(rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.22) 1px, transparent 1px)'
                      : 'linear-gradient(rgba(15,23,42,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.22) 1px, transparent 1px)',
                    backgroundSize: '24px 24px',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute -left-8 top-1/2 -translate-y-1/2 w-[130%] h-10 -rotate-12 bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 opacity-85"
                />
                <div
                  aria-hidden="true"
                  className="absolute right-6 top-5 w-16 h-16 rounded-full border-4 border-amber-400/90"
                />
                <div
                  aria-hidden="true"
                  className="absolute left-6 bottom-5 text-xs font-mono font-bold tracking-widest text-slate-950/75 dark:text-white/75"
                >
                  CALIBRATION · 24PX
                </div>

                {/* Draggable Real .liquid-glass Lens Card */}
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{
                    transform: `translate3d(${lensOffset.x}px, ${lensOffset.y}px, 0)`,
                    touchAction: 'none',
                  }}
                  className="liquid-glass w-52 px-4 py-4 cursor-grab active:cursor-grabbing text-left"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                    <span>Drag specimen</span>
                    <Move className="w-3.5 h-3.5 shrink-0" />
                  </div>
                  <div className="mt-1.5 text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                    Scale {config.useRefraction ? config.refractionScale : 0} · Blur{' '}
                    {config.blur.toFixed(1)}px
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-700 dark:text-slate-200 tabular-nums">
                    Sat {config.saturation}% · Tint {Math.round(config.tintOpacity * 100)}%
                  </div>
                </div>
              </div>

              {/* Refraction A/B Toggle */}
              <div className="flex items-center justify-between gap-3 rounded-xl liquid-glass-inset px-4 py-3">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    SVG edge refraction
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    Toggle <code className="font-mono">#vitra-refraction</code> to A/B compare
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.useRefraction}
                  onClick={() => updateField('useRefraction', !config.useRefraction)}
                  className="inline-flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <span
                    className="ui-switch-track"
                    data-checked={config.useRefraction}
                  >
                    <span className="ui-switch-thumb" />
                  </span>
                  <span
                    className={`text-xs font-bold w-6 text-left ${
                      config.useRefraction
                        ? 'ui-accent-text'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {config.useRefraction ? 'On' : 'Off'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right: Precision Laboratory Parameter Console */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  Optical parameter console
                </span>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                  {config.useRefraction
                    ? `feDisplacement scale=${config.refractionScale}`
                    : 'refraction bypassed'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[360px] overflow-y-auto lab-scroll pr-1 content-start">
                {/* Refraction Scale */}
                <div className="rounded-xl liquid-glass-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor="glass-scale"
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      Refraction scale
                    </label>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                      {config.refractionScale}
                    </span>
                  </div>
                  <input
                    id="glass-scale"
                    type="range"
                    min={0}
                    max={24}
                    step={1}
                    value={config.refractionScale}
                    onChange={(e) => updateField('refractionScale', Number(e.target.value))}
                    className="lab-slider"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>0</span>
                    <span>Diamond: 8</span>
                    <span>24</span>
                  </div>
                </div>

                {/* Optical Blur */}
                <div className="rounded-xl liquid-glass-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor="glass-blur"
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      Optical blur
                    </label>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                      {config.blur.toFixed(1)}px
                    </span>
                  </div>
                  <input
                    id="glass-blur"
                    type="range"
                    min={0}
                    max={20}
                    step={0.5}
                    value={config.blur}
                    onChange={(e) => updateField('blur', Number(e.target.value))}
                    className="lab-slider"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>0.0px</span>
                    <span>Diamond: 0.0px</span>
                    <span>20.0px</span>
                  </div>
                </div>

                {/* Saturation */}
                <div className="rounded-xl liquid-glass-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor="glass-sat"
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      Chromatic saturation
                    </label>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                      {config.saturation}%
                    </span>
                  </div>
                  <input
                    id="glass-sat"
                    type="range"
                    min={100}
                    max={220}
                    step={2}
                    value={config.saturation}
                    onChange={(e) => updateField('saturation', Number(e.target.value))}
                    className="lab-slider"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>100%</span>
                    <span>Diamond: 134%</span>
                    <span>220%</span>
                  </div>
                </div>

                {/* Surface Tint Opacity */}
                <div className="rounded-xl liquid-glass-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor="glass-tint"
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      Surface tint opacity
                    </label>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                      {Math.round(config.tintOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="glass-tint"
                    type="range"
                    min={8}
                    max={85}
                    step={1}
                    value={Math.round(config.tintOpacity * 100)}
                    onChange={(e) =>
                      updateField('tintOpacity', Number(e.target.value) / 100)
                    }
                    className="lab-slider"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>8%</span>
                    <span>Diamond: 35%</span>
                    <span>85%</span>
                  </div>
                </div>

                {/* Specular Border Opacity */}
                <div className="rounded-xl liquid-glass-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor="glass-border"
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      Edge specular border
                    </label>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                      {Math.round(config.borderOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="glass-border"
                    type="range"
                    min={5}
                    max={75}
                    step={1}
                    value={Math.round(config.borderOpacity * 100)}
                    onChange={(e) =>
                      updateField('borderOpacity', Number(e.target.value) / 100)
                    }
                    className="lab-slider"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>5%</span>
                    <span>Diamond: 28%</span>
                    <span>75%</span>
                  </div>
                </div>

                {/* Corner Radius */}
                <div className="rounded-xl liquid-glass-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor="glass-radius"
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      Corner bevel radius
                    </label>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                      {config.radius}px
                    </span>
                  </div>
                  <input
                    id="glass-radius"
                    type="range"
                    min={10}
                    max={32}
                    step={1}
                    value={config.radius}
                    onChange={(e) => updateField('radius', Number(e.target.value))}
                    className="lab-slider"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>10px</span>
                    <span>Diamond: 22px</span>
                    <span>32px</span>
                  </div>
                </div>

                {/* Backdrop Grid Visibility */}
                <div className="sm:col-span-2 rounded-xl liquid-glass-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <label
                      htmlFor="glass-grid"
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      Backdrop optical grid intensity
                    </label>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                      {Math.round(config.gridOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="glass-grid"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(config.gridOpacity * 100)}
                    onChange={(e) =>
                      updateField('gridOpacity', Number(e.target.value) / 100)
                    }
                    className="lab-slider"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>0%</span>
                    <span>Default: 100%</span>
                    <span>100%</span>
                  </div>
                </div>
              </div>

              {/* Live Computed Optical Filter String */}
              <div className="rounded-xl liquid-glass-inset px-3.5 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-200 overflow-x-auto lab-scroll whitespace-nowrap tabular-nums">
                <span className="text-slate-500 dark:text-slate-400">backdrop-filter: </span>
                {config.useRefraction ? 'url(#vitra-refraction) ' : ''}
                blur({config.blur.toFixed(1)}px) saturate({config.saturation}%);
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
