import { useEffect, useState } from 'react';
import { ImageOff, X, ZoomIn } from 'lucide-react';

interface ConceptImagesProps {
  images?: string[];
  conceptTitle: string;
  label?: string;
}

export function ConceptImages({
  images,
  conceptTitle,
  label = 'Attached diagrams / notes',
}: ConceptImagesProps) {
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [brokenIndices, setBrokenIndices] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!zoomSrc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomSrc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomSrc]);

  if (!images || images.length === 0) {
    return null;
  }

  return (
    <div>
      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
        {label}
      </p>
      <div
        className={`grid gap-2.5 ${
          images.length === 1 ? 'grid-cols-1 max-w-sm' : 'grid-cols-2'
        }`}
      >
        {images.map((src, idx) => {
          const isBroken = !!brokenIndices[idx];
          if (isBroken) {
            return (
              <div
                key={idx}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl liquid-glass-inset h-32 p-3 text-xs text-slate-600 dark:text-slate-300"
              >
                <ImageOff className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                <span>Image unavailable</span>
              </div>
            );
          }

          return (
            <button
              key={idx}
              type="button"
              onClick={() => setZoomSrc(src)}
              aria-label={`View image ${idx + 1} for ${conceptTitle}`}
              className="group relative overflow-hidden rounded-xl border border-slate-900/12 bg-white/60 dark:border-white/15 dark:bg-slate-900/60 aspect-[4/3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer"
            >
              <img
                src={src}
                alt={`${conceptTitle} diagram ${idx + 1}`}
                referrerPolicy="no-referrer"
                onError={() =>
                  setBrokenIndices((prev) => ({ ...prev, [idx]: true }))
                }
                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
              />
              <span className="absolute right-2 bottom-2 flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900/75 text-white opacity-90 group-hover:opacity-100 transition-opacity">
                <ZoomIn className="w-4 h-4" />
              </span>
            </button>
          );
        })}
      </div>

      {zoomSrc && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
          onClick={() => setZoomSrc(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Full-size image for ${conceptTitle}`}
        >
          <button
            type="button"
            onClick={() => setZoomSrc(null)}
            aria-label="Close image preview"
            className="fixed top-4 right-4 min-h-[44px] min-w-[44px] flex items-center justify-center ui-icon-btn shadow-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomSrc}
            alt={`${conceptTitle} full preview`}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88dvh] rounded-2xl border border-white/40 object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
