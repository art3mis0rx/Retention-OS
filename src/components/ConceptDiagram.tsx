import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Pencil, Plus, X } from 'lucide-react';
import {
  DEFAULT_DIAGRAM_VIEW_HEIGHT,
  MAX_DIAGRAM_VIEW_HEIGHT,
  MIN_DIAGRAM_VIEW_HEIGHT,
  clamp,
  formatKb,
  parseDiagram,
  serializeDiagram,
  utf8Bytes,
} from '../utils/diagram';
import { DiagramSvg } from './DiagramRenderer';

const SIZE_PRESETS = [
  { id: 'S', label: 'Small', height: 96 },
  { id: 'M', label: 'Medium', height: 148 },
  { id: 'L', label: 'Large', height: 240 },
] as const;

interface ConceptDiagramProps {
  diagram?: string;
  conceptTitle: string;
  isDark?: boolean;
  label?: string;
  canEdit?: boolean;
  onEdit?: () => void;
  onResize?: (serialized: string) => void;
}

/**
 * Resizable inline vector diagram preview (defaults to formula-box height).
 * Supports dragging the bottom edge handle or S/M/L quick presets to resize,
 * plus tapping to open a zoomable full-size viewer.
 */
export function ConceptDiagram({
  diagram,
  conceptTitle,
  isDark = false,
  label = 'Diagram',
  canEdit = false,
  onEdit,
  onResize,
}: ConceptDiagramProps) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerZoom, setViewerZoom] = useState(100);

  const parsed = useMemo(() => parseDiagram(diagram), [diagram]);
  const bytes = useMemo(() => (diagram ? utf8Bytes(diagram) : 0), [diagram]);

  const savedHeight = parsed?.vh ?? DEFAULT_DIAGRAM_VIEW_HEIGHT;
  const [boxHeight, setBoxHeight] = useState<number>(savedHeight);
  const [isResizing, setIsResizing] = useState(false);
  const resizeStateRef = useRef<{ startY: number; startHeight: number; currentHeight: number } | null>(null);

  useEffect(() => {
    setBoxHeight(savedHeight);
  }, [savedHeight]);

  useEffect(() => {
    if (!viewerOpen) {
      setViewerZoom(100);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewerOpen]);

  if (!parsed || !parsed.els.some((el) => el.t !== 'e')) {
    return null;
  }

  const commitHeight = (nextHeight: number) => {
    const clamped = clamp(Math.round(nextHeight), MIN_DIAGRAM_VIEW_HEIGHT, MAX_DIAGRAM_VIEW_HEIGHT);
    setBoxHeight(clamped);
    if (onResize && clamped !== savedHeight) {
      const nextSerialized = serializeDiagram({ ...parsed, vh: clamped });
      if (nextSerialized) {
        onResize(nextSerialized);
      }
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsResizing(true);
    resizeStateRef.current = {
      startY: e.clientY,
      startHeight: boxHeight,
      currentHeight: boxHeight,
    };
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = resizeStateRef.current;
    if (!state) return;
    const next = clamp(
      Math.round(state.startHeight + (e.clientY - state.startY)),
      MIN_DIAGRAM_VIEW_HEIGHT,
      MAX_DIAGRAM_VIEW_HEIGHT,
    );
    state.currentHeight = next;
    setBoxHeight(next);
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = resizeStateRef.current;
    if (!state) return;
    resizeStateRef.current = null;
    setIsResizing(false);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if capture was already released
    }
    commitHeight(state.currentHeight);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {label}
        </p>

        <div className="flex items-center gap-3">
          {/* Quick inline box height presets */}
          <div className="inline-flex items-center gap-1" role="group" aria-label="Diagram box size">
            {SIZE_PRESETS.map((preset) => {
              const active = Math.abs(boxHeight - preset.height) <= 12;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => commitHeight(preset.height)}
                  title={`${preset.label} diagram box`}
                  aria-label={`${preset.label} diagram box`}
                  className={`min-w-[24px] h-6 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-indigo-600/14 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {preset.id}
                </button>
              );
            })}
          </div>

          {canEdit && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1 text-[11px] font-bold ui-accent-text hover:opacity-80 transition-opacity cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              Edit
            </button>
          )}
        </div>
      </div>

      {/* Resizable inline preview box */}
      <div
        className={`relative w-full rounded-xl liquid-glass-inset overflow-hidden ${
          isResizing ? 'ring-2 ring-indigo-500/50 select-none' : ''
        }`}
        style={{ height: `${boxHeight}px` }}
      >
        <button
          type="button"
          onClick={() => setViewerOpen(true)}
          aria-label={`Expand diagram for ${conceptTitle}`}
          className="group w-full h-full p-2.5 pb-4 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer"
        >
          <DiagramSvg
            elements={parsed.els}
            width={parsed.w}
            height={parsed.h}
            isDark={isDark}
            className="w-full h-full object-contain"
          />
          <span className="absolute right-2 bottom-2.5 flex items-center justify-center w-7 h-7 rounded-lg bg-slate-900/65 text-white opacity-70 group-hover:opacity-100 transition-opacity">
            <Maximize2 className="w-3.5 h-3.5" />
          </span>
        </button>

        {/* Bottom drag-to-resize handle */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Drag to resize diagram box"
          aria-valuemin={MIN_DIAGRAM_VIEW_HEIGHT}
          aria-valuemax={MAX_DIAGRAM_VIEW_HEIGHT}
          aria-valuenow={boxHeight}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              commitHeight(boxHeight + 20);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              commitHeight(boxHeight - 20);
            }
          }}
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerUp}
          onPointerCancel={handleResizePointerUp}
          title="Drag vertically to resize"
          className="absolute inset-x-0 bottom-0 h-4 flex items-end justify-center pb-1 cursor-ns-resize touch-none group"
        >
          <span
            className={`w-10 h-1 rounded-full transition-colors ${
              isResizing
                ? 'bg-indigo-600 dark:bg-indigo-400'
                : 'bg-slate-400/55 group-hover:bg-indigo-500/80 dark:bg-slate-500/60 dark:group-hover:bg-indigo-400/80'
            }`}
          />
        </div>
      </div>

      {viewerOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          onClick={() => setViewerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Diagram viewer for ${conceptTitle}`}
        >
          <div
            className="w-full max-w-3xl liquid-glass-strong ui-modal-sheet p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                  {conceptTitle}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  Vector diagram · {parsed.els.length} element{parsed.els.length === 1 ? '' : 's'} · {formatKb(bytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewerOpen(false)}
                aria-label="Close diagram preview"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl liquid-glass-inset p-3 overflow-auto max-h-[65dvh] flex items-center justify-center">
              <div
                className="aspect-[9/4] shrink-0 transition-all duration-150"
                style={{ width: `${viewerZoom}%`, minWidth: '240px' }}
              >
                <DiagramSvg
                  elements={parsed.els}
                  width={parsed.w}
                  height={parsed.h}
                  isDark={isDark}
                  className="w-full h-full object-contain"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5" role="group" aria-label="Zoom diagram">
                <button
                  type="button"
                  onClick={() => setViewerZoom((z) => clamp(z - 25, 50, 250))}
                  disabled={viewerZoom <= 50}
                  aria-label="Zoom out"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center ui-btn-secondary disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewerZoom(100)}
                  className="min-h-[38px] min-w-[56px] px-2 ui-btn-secondary text-xs font-bold tabular-nums cursor-pointer"
                  title="Reset zoom"
                >
                  {viewerZoom}%
                </button>
                <button
                  type="button"
                  onClick={() => setViewerZoom((z) => clamp(z + 25, 50, 250))}
                  disabled={viewerZoom >= 250}
                  aria-label="Zoom in"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center ui-btn-secondary disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2.5 ml-auto">
                {canEdit && onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewerOpen(false);
                      onEdit();
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 ui-btn-primary px-4 py-2 text-sm font-bold cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                    Re-edit diagram
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewerOpen(false)}
                  className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
