import { useEffect, useMemo, useState } from 'react';
import { Maximize2, Pencil, X } from 'lucide-react';
import { formatKb, parseDiagram, utf8Bytes } from '../utils/diagram';
import { DiagramSvg } from './DiagramRenderer';

interface ConceptDiagramProps {
  diagram?: string;
  conceptTitle: string;
  isDark?: boolean;
  label?: string;
  canEdit?: boolean;
  onEdit?: () => void;
}

/**
 * Compact inline vector diagram preview sized to match the concept formula box.
 * Tapping opens a full-size viewer with an optional Re-edit action for JEE accounts.
 */
export function ConceptDiagram({
  diagram,
  conceptTitle,
  isDark = false,
  label = 'Diagram',
  canEdit = false,
  onEdit,
}: ConceptDiagramProps) {
  const [viewerOpen, setViewerOpen] = useState(false);

  const parsed = useMemo(() => parseDiagram(diagram), [diagram]);
  const bytes = useMemo(() => (diagram ? utf8Bytes(diagram) : 0), [diagram]);

  useEffect(() => {
    if (!viewerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewerOpen]);

  if (!parsed || parsed.els.length === 0) {
    return null;
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {label}
        </p>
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

      {/* Formula-box-sized interactive preview */}
      <button
        type="button"
        onClick={() => setViewerOpen(true)}
        aria-label={`Expand diagram for ${conceptTitle}`}
        className="group relative w-full rounded-xl liquid-glass-inset p-2.5 h-[112px] sm:h-[124px] flex items-center justify-center overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer"
      >
        <DiagramSvg
          elements={parsed.els}
          width={parsed.w}
          height={parsed.h}
          isDark={isDark}
          className="w-full h-full max-h-[104px] object-contain"
        />
        <span className="absolute right-2 bottom-2 flex items-center justify-center w-7 h-7 rounded-lg bg-slate-900/65 text-white opacity-75 group-hover:opacity-100 transition-opacity">
          <Maximize2 className="w-3.5 h-3.5" />
        </span>
      </button>

      {viewerOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          onClick={() => setViewerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Diagram viewer for ${conceptTitle}`}
        >
          <div
            className="w-full max-w-2xl liquid-glass-strong ui-modal-sheet p-5 space-y-4"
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

            <div className="rounded-xl liquid-glass-inset p-4 aspect-[9/4] w-full flex items-center justify-center">
              <DiagramSvg
                elements={parsed.els}
                width={parsed.w}
                height={parsed.h}
                isDark={isDark}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5">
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
      )}
    </div>
  );
}
