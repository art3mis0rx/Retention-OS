import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Grid,
  Minus,
  MousePointer2,
  MoveHorizontal,
  PenTool,
  Plus,
  Redo2,
  RotateCw,
  Search,
  Shapes,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import {
  DIAGRAM_COLORS,
  DIAGRAM_HEIGHT,
  DIAGRAM_SNAP_STEP,
  DIAGRAM_WIDTH,
  MAX_DIAGRAM_BYTES,
  MAX_DIAGRAM_ELEMENTS,
  QUICK_LABEL_TOKENS,
  STAMP_CATEGORIES,
  clamp,
  createEmptyDiagramDoc,
  formatKb,
  getStampDefinition,
  makeElementId,
  parseDiagram,
  searchJeeStamps,
  serializeDiagram,
  simplifyDiagramDoc,
  simplifyFlatPoints,
  snapCoord,
  utf8Bytes,
  type DiagramColor,
  type DiagramDoc,
  type DiagramElement,
  type DiagramFill,
  type LineElement,
  type PathElement,
  type StampCategory,
  type StampDefinition,
  type StampElement,
  type StampKey,
  type TextElement,
} from '../utils/diagram';
import { DiagramSvg, StampThumbnail } from './DiagramRenderer';

type ToolMode = 'select' | 'line' | 'arrow' | 'dim' | 'pen' | 'text';

type DragState =
  | {
      kind: 'move';
      id: string;
      startX: number;
      startY: number;
      originEl: DiagramElement;
      snapshot: DiagramDoc;
    }
  | {
      kind: 'resize';
      id: string;
      startX: number;
      startY: number;
      originEl: StampElement;
      snapshot: DiagramDoc;
    }
  | {
      kind: 'rotate';
      id: string;
      cx: number;
      cy: number;
      snapshot: DiagramDoc;
    }
  | {
      kind: 'line-end';
      id: string;
      which: 1 | 2;
      snapshot: DiagramDoc;
    }
  | {
      kind: 'new-line';
      id: string;
      x1: number;
      y1: number;
      snapshot: DiagramDoc;
    }
  | {
      kind: 'new-pen';
      id: string;
      points: number[];
      snapshot: DiagramDoc;
    };

interface DiagramEditorModalProps {
  initialDiagram?: string;
  conceptTitle?: string;
  isDark?: boolean;
  onSave: (serialized: string) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

function cloneDoc(doc: DiagramDoc): DiagramDoc {
  return {
    v: 1,
    w: doc.w,
    h: doc.h,
    els: doc.els.map((el) => (el.t === 'p' ? { ...el, p: el.p.slice() } : { ...el })),
  };
}

export function DiagramEditorModal({
  initialDiagram,
  conceptTitle,
  isDark = false,
  onSave,
  onClose,
  onToast,
}: DiagramEditorModalProps) {
  const [doc, setDoc] = useState<DiagramDoc>(() => parseDiagram(initialDiagram) || createEmptyDiagramDoc());
  const [history, setHistory] = useState<DiagramDoc[]>([]);
  const [future, setFuture] = useState<DiagramDoc[]>([]);

  const [tool, setTool] = useState<ToolMode>('select');
  const [activeColor, setActiveColor] = useState<DiagramColor>('ink');
  const [dashedMode, setDashedMode] = useState<0 | 1>(0);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Searchable JEE Stamp Library state
  const [shapesOpen, setShapesOpen] = useState(false);
  const [shapeQuery, setShapeQuery] = useState('');
  const [shapeCategory, setShapeCategory] = useState<StampCategory>('All');

  // Text popover state (for adding new text labels quickly)
  const [textDraft, setTextDraft] = useState('');
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [pendingTextPos, setPendingTextPos] = useState<{ x: number; y: number }>({
    x: DIAGRAM_WIDTH / 2,
    y: DIAGRAM_HEIGHT / 2,
  });

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragState | null>(null);

  const selectedEl = useMemo(
    () => doc.els.find((el) => el.id === selectedId) || null,
    [doc.els, selectedId],
  );

  const serialized = useMemo(() => serializeDiagram(doc), [doc]);
  const byteSize = useMemo(() => utf8Bytes(serialized), [serialized]);
  const isOverLimit = byteSize > MAX_DIAGRAM_BYTES;
  const isNearLimit = !isOverLimit && byteSize > MAX_DIAGRAM_BYTES * 0.78;
  const hasPenPaths = useMemo(() => doc.els.some((el) => el.t === 'p'), [doc.els]);

  const filteredStamps = useMemo(
    () => searchJeeStamps(shapeQuery, shapeCategory),
    [shapeQuery, shapeCategory],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (textModalOpen) {
          setTextModalOpen(false);
        } else if (shapesOpen) {
          setShapesOpen(false);
        } else {
          onClose();
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !textModalOpen) {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pushHistory = useCallback((snapshot: DiagramDoc) => {
    setHistory((prev) => [...prev.slice(-39), cloneDoc(snapshot)]);
    setFuture([]);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setFuture((f) => [cloneDoc(doc), ...f.slice(0, 39)]);
      setDoc(cloneDoc(last));
      setSelectedId(null);
      return prev.slice(0, -1);
    });
  }, [doc]);

  const handleRedo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setHistory((h) => [...h.slice(-39), cloneDoc(doc)]);
      setDoc(cloneDoc(next));
      setSelectedId(null);
      return prev.slice(1);
    });
  }, [doc]);

  const toCanvasPoint = useCallback((clientX: number, clientY: number): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: DIAGRAM_WIDTH / 2, y: DIAGRAM_HEIGHT / 2 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * DIAGRAM_WIDTH;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * DIAGRAM_HEIGHT;
    return {
      x: clamp(x, 0, DIAGRAM_WIDTH),
      y: clamp(y, 0, DIAGRAM_HEIGHT),
    };
  }, []);

  const addStamp = useCallback(
    (stamp: StampDefinition) => {
      if (doc.els.length >= MAX_DIAGRAM_ELEMENTS) {
        onToast(`Max ${MAX_DIAGRAM_ELEMENTS} elements per diagram`);
        return;
      }
      pushHistory(doc);
      // Slight offset per existing stamp count so consecutive drops don't stack invisibly
      const offset = (doc.els.length % 4) * 10 - 12;
      const el: StampElement = {
        id: makeElementId(),
        t: 's',
        k: stamp.key,
        x: snapCoord(clamp(DIAGRAM_WIDTH / 2 + offset, 36, DIAGRAM_WIDTH - 36), snapEnabled),
        y: snapCoord(clamp(DIAGRAM_HEIGHT / 2 + offset * 0.5, 32, DIAGRAM_HEIGHT - 32), snapEnabled),
        w: stamp.defaultW,
        h: stamp.defaultH,
        r: 0,
        c: stamp.defaultColor,
        f: stamp.defaultFill,
        d: dashedMode,
      };
      setDoc((prev) => ({ ...prev, els: [...prev.els, el] }));
      setSelectedId(el.id);
      setTool('select');
      setShapesOpen(false);
    },
    [doc, dashedMode, onToast, pushHistory, snapEnabled],
  );

  const addQuickStampByKey = useCallback(
    (key: StampKey) => {
      const def = getStampDefinition(key);
      if (def) addStamp(def);
    },
    [addStamp],
  );

  const commitTextLabel = () => {
    const trimmed = textDraft.trim().slice(0, 48);
    if (!trimmed) {
      setTextModalOpen(false);
      return;
    }
    if (doc.els.length >= MAX_DIAGRAM_ELEMENTS) {
      onToast(`Max ${MAX_DIAGRAM_ELEMENTS} elements per diagram`);
      setTextModalOpen(false);
      return;
    }
    pushHistory(doc);
    const el: TextElement = {
      id: makeElementId(),
      t: 'x',
      x: snapCoord(clamp(pendingTextPos.x, 18, DIAGRAM_WIDTH - 18), snapEnabled),
      y: snapCoord(clamp(pendingTextPos.y, 14, DIAGRAM_HEIGHT - 14), snapEnabled),
      s: trimmed,
      sz: 12,
      c: activeColor,
    };
    setDoc((prev) => ({ ...prev, els: [...prev.els, el] }));
    setSelectedId(el.id);
    setTextDraft('');
    setTextModalOpen(false);
    setTool('select');
  };

  const updateSelected = (updater: (el: DiagramElement) => DiagramElement, recordHistory = true) => {
    if (!selectedId) return;
    if (recordHistory) pushHistory(doc);
    setDoc((prev) => ({
      ...prev,
      els: prev.els.map((el) => (el.id === selectedId ? updater(el) : el)),
    }));
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    pushHistory(doc);
    setDoc((prev) => ({
      ...prev,
      els: prev.els.filter((el) => el.id !== selectedId),
    }));
    setSelectedId(null);
  };

  const duplicateSelected = () => {
    if (!selectedEl || doc.els.length >= MAX_DIAGRAM_ELEMENTS) return;
    pushHistory(doc);
    let copy: DiagramElement;
    if (selectedEl.t === 's') {
      copy = {
        ...selectedEl,
        id: makeElementId(),
        x: clamp(selectedEl.x + 14, 16, DIAGRAM_WIDTH - 16),
        y: clamp(selectedEl.y + 12, 16, DIAGRAM_HEIGHT - 16),
      };
    } else if (selectedEl.t === 'l') {
      copy = {
        ...selectedEl,
        id: makeElementId(),
        x1: clamp(selectedEl.x1 + 14, 4, DIAGRAM_WIDTH - 4),
        y1: clamp(selectedEl.y1 + 12, 4, DIAGRAM_HEIGHT - 4),
        x2: clamp(selectedEl.x2 + 14, 4, DIAGRAM_WIDTH - 4),
        y2: clamp(selectedEl.y2 + 12, 4, DIAGRAM_HEIGHT - 4),
      };
    } else if (selectedEl.t === 'p') {
      copy = {
        ...selectedEl,
        id: makeElementId(),
        p: selectedEl.p.map((v, i) =>
          i % 2 === 0 ? clamp(v + 12, 2, DIAGRAM_WIDTH - 2) : clamp(v + 10, 2, DIAGRAM_HEIGHT - 2),
        ),
      };
    } else {
      copy = {
        ...selectedEl,
        id: makeElementId(),
        x: clamp(selectedEl.x + 16, 16, DIAGRAM_WIDTH - 16),
        y: clamp(selectedEl.y + 12, 12, DIAGRAM_HEIGHT - 12),
      };
    }
    setDoc((prev) => ({ ...prev, els: [...prev.els, copy] }));
    setSelectedId(copy.id);
  };

  const handleSimplifyStrokes = () => {
    pushHistory(doc);
    const next = simplifyDiagramDoc(doc);
    setDoc(next);
    const nextBytes = utf8Bytes(serializeDiagram(next));
    onToast(`Simplified strokes (${formatKb(nextBytes)} / ${formatKb(MAX_DIAGRAM_BYTES)})`);
  };

  const handleClearCanvas = () => {
    if (doc.els.length === 0) return;
    pushHistory(doc);
    setDoc(createEmptyDiagramDoc());
    setSelectedId(null);
  };

  const handleElementPointerDown = (el: DiagramElement, e: React.PointerEvent<SVGGElement>) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture?.(e.pointerId);
    const pt = toCanvasPoint(e.clientX, e.clientY);
    setSelectedId(el.id);
    dragRef.current = {
      kind: 'move',
      id: el.id,
      startX: pt.x,
      startY: pt.y,
      originEl: el.t === 'p' ? { ...el, p: el.p.slice() } : { ...el },
      snapshot: cloneDoc(doc),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = toCanvasPoint(e.clientX, e.clientY);

    if (tool === 'select') {
      setSelectedId(null);
      return;
    }

    if (tool === 'text') {
      setPendingTextPos({ x: pt.x, y: pt.y });
      setTextDraft('');
      setTextModalOpen(true);
      return;
    }

    if (doc.els.length >= MAX_DIAGRAM_ELEMENTS) {
      onToast(`Max ${MAX_DIAGRAM_ELEMENTS} elements per diagram`);
      return;
    }

    e.currentTarget.setPointerCapture?.(e.pointerId);
    const sx = snapCoord(pt.x, snapEnabled);
    const sy = snapCoord(pt.y, snapEnabled);
    const snapshot = cloneDoc(doc);

    if (tool === 'line' || tool === 'arrow' || tool === 'dim') {
      const id = makeElementId();
      const arrowHead: 0 | 1 | 2 = tool === 'arrow' ? 1 : tool === 'dim' ? 2 : 0;
      const lineEl: LineElement = {
        id,
        t: 'l',
        x1: sx,
        y1: sy,
        x2: sx,
        y2: sy,
        a: arrowHead,
        d: tool === 'dim' ? 1 : dashedMode,
        c: activeColor,
      };
      setDoc((prev) => ({ ...prev, els: [...prev.els, lineEl] }));
      setSelectedId(id);
      dragRef.current = { kind: 'new-line', id, x1: sx, y1: sy, snapshot };
      return;
    }

    if (tool === 'pen') {
      const id = makeElementId();
      const rx = Math.round(pt.x);
      const ry = Math.round(pt.y);
      const pathEl: PathElement = {
        id,
        t: 'p',
        p: [rx, ry, rx, ry],
        c: activeColor,
        d: dashedMode,
      };
      setDoc((prev) => ({ ...prev, els: [...prev.els, pathEl] }));
      setSelectedId(id);
      dragRef.current = { kind: 'new-pen', id, points: [rx, ry], snapshot };
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pt = toCanvasPoint(e.clientX, e.clientY);

    if (drag.kind === 'move') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      setDoc((prev) => ({
        ...prev,
        els: prev.els.map((el) => {
          if (el.id !== drag.id) return el;
          const orig = drag.originEl;
          if (orig.t === 's') {
            return {
              ...orig,
              x: snapCoord(clamp(orig.x + dx, 10, DIAGRAM_WIDTH - 10), snapEnabled),
              y: snapCoord(clamp(orig.y + dy, 10, DIAGRAM_HEIGHT - 10), snapEnabled),
            };
          }
          if (orig.t === 'l') {
            return {
              ...orig,
              x1: snapCoord(clamp(orig.x1 + dx, 2, DIAGRAM_WIDTH - 2), snapEnabled),
              y1: snapCoord(clamp(orig.y1 + dy, 2, DIAGRAM_HEIGHT - 2), snapEnabled),
              x2: snapCoord(clamp(orig.x2 + dx, 2, DIAGRAM_WIDTH - 2), snapEnabled),
              y2: snapCoord(clamp(orig.y2 + dy, 2, DIAGRAM_HEIGHT - 2), snapEnabled),
            };
          }
          if (orig.t === 'p') {
            return {
              ...orig,
              p: orig.p.map((v, idx) =>
                idx % 2 === 0
                  ? Math.round(clamp(v + dx, 2, DIAGRAM_WIDTH - 2))
                  : Math.round(clamp(v + dy, 2, DIAGRAM_HEIGHT - 2)),
              ),
            };
          }
          return {
            ...orig,
            x: snapCoord(clamp(orig.x + dx, 12, DIAGRAM_WIDTH - 12), snapEnabled),
            y: snapCoord(clamp(orig.y + dy, 10, DIAGRAM_HEIGHT - 10), snapEnabled),
          };
        }),
      }));
      return;
    }

    if (drag.kind === 'resize') {
      const dx = pt.x - drag.originEl.x;
      const dy = pt.y - drag.originEl.y;
      const nextW = snapCoord(clamp(Math.abs(dx) * 2, 16, DIAGRAM_WIDTH - 16), snapEnabled);
      const nextH = snapCoord(clamp(Math.abs(dy) * 2, 12, DIAGRAM_HEIGHT - 12), snapEnabled);
      setDoc((prev) => ({
        ...prev,
        els: prev.els.map((el) =>
          el.id === drag.id && el.t === 's' ? { ...el, w: nextW, h: nextH } : el,
        ),
      }));
      return;
    }

    if (drag.kind === 'rotate') {
      const rawDeg = (Math.atan2(pt.y - drag.cy, pt.x - drag.cx) * 180) / Math.PI + 90;
      const snappedDeg = snapEnabled ? Math.round(rawDeg / 15) * 15 : Math.round(rawDeg);
      const normDeg = ((snappedDeg % 360) + 360) % 360;
      setDoc((prev) => ({
        ...prev,
        els: prev.els.map((el) =>
          el.id === drag.id && el.t === 's' ? { ...el, r: normDeg } : el,
        ),
      }));
      return;
    }

    if (drag.kind === 'line-end') {
      const sx = snapCoord(pt.x, snapEnabled);
      const sy = snapCoord(pt.y, snapEnabled);
      setDoc((prev) => ({
        ...prev,
        els: prev.els.map((el) => {
          if (el.id !== drag.id || el.t !== 'l') return el;
          return drag.which === 1 ? { ...el, x1: sx, y1: sy } : { ...el, x2: sx, y2: sy };
        }),
      }));
      return;
    }

    if (drag.kind === 'new-line') {
      const sx = snapCoord(pt.x, snapEnabled);
      const sy = snapCoord(pt.y, snapEnabled);
      setDoc((prev) => ({
        ...prev,
        els: prev.els.map((el) =>
          el.id === drag.id && el.t === 'l' ? { ...el, x2: sx, y2: sy } : el,
        ),
      }));
      return;
    }

    if (drag.kind === 'new-pen') {
      const rx = Math.round(pt.x);
      const ry = Math.round(pt.y);
      const lastX = drag.points[drag.points.length - 2];
      const lastY = drag.points[drag.points.length - 1];
      if (Math.hypot(rx - lastX, ry - lastY) < 3) return;
      drag.points.push(rx, ry);
      const ptsCopy = drag.points.slice();
      setDoc((prev) => ({
        ...prev,
        els: prev.els.map((el) =>
          el.id === drag.id && el.t === 'p' ? { ...el, p: ptsCopy } : el,
        ),
      }));
    }
  };

  const handleCanvasPointerUp = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;

    if (drag.kind === 'new-line') {
      const created = doc.els.find((el) => el.id === drag.id);
      if (created && created.t === 'l' && Math.hypot(created.x2 - created.x1, created.y2 - created.y1) < 6) {
        // Ignore accidental tap without drag
        setDoc(drag.snapshot);
        setSelectedId(null);
        return;
      }
      pushHistory(drag.snapshot);
      return;
    }

    if (drag.kind === 'new-pen') {
      if (drag.points.length < 4) {
        setDoc(drag.snapshot);
        setSelectedId(null);
        return;
      }
      const simplified = simplifyFlatPoints(drag.points, 2.2, 36);
      setDoc((prev) => ({
        ...prev,
        els: prev.els.map((el) =>
          el.id === drag.id && el.t === 'p' ? { ...el, p: simplified } : el,
        ),
      }));
      pushHistory(drag.snapshot);
      return;
    }

    pushHistory(drag.snapshot);
  };

  const handleSave = () => {
    if (isOverLimit) {
      onToast(`Diagram is ${formatKb(byteSize)} (max ${formatKb(MAX_DIAGRAM_BYTES)}). Simplify strokes to save.`);
      return;
    }
    onSave(serialized);
  };

  const stampDef = selectedEl?.t === 's' ? getStampDefinition(selectedEl.k) : undefined;

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label="JEE Diagram Studio"
    >
      {/* Top Bar (Compact 1-row, thumb-safe height) */}
      <header className="shrink-0 h-14 px-3 sm:px-5 border-b border-slate-900/10 dark:border-white/12 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] px-3 text-sm font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          Cancel
        </button>

        <div className="min-w-0 text-center">
          <p className="text-sm font-extrabold leading-tight truncate">
            {conceptTitle ? `Diagram · ${conceptTitle}` : 'Diagram Studio'}
          </p>
          <p
            className={`text-[11px] font-semibold tabular-nums leading-tight ${
              isOverLimit
                ? 'text-rose-600 dark:text-rose-400'
                : isNearLimit
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {formatKb(byteSize)} / {formatKb(MAX_DIAGRAM_BYTES)} cloud
          </p>
        </div>

        <button
          type="button"
          disabled={isOverLimit}
          onClick={handleSave}
          className="min-h-[40px] ui-btn-primary px-4 py-1.5 text-sm font-bold whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
        >
          Save
        </button>
      </header>

      {/* Main Workspace (Canvas + Desktop Stamp Sidebar) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Desktop Left Panel: Searchable JEE Stamps */}
        <aside className="hidden lg:flex lg:flex-col w-72 shrink-0 border-r border-slate-900/10 dark:border-white/12 bg-white/70 dark:bg-slate-900/55">
          <StampLibraryPanel
            query={shapeQuery}
            category={shapeCategory}
            stamps={filteredStamps}
            isDark={isDark}
            onQueryChange={setShapeQuery}
            onCategoryChange={setShapeCategory}
            onSelectStamp={addStamp}
          />
        </aside>

        {/* Center Stage: Snap-Grid Canvas */}
        <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-3 sm:p-6 gap-3 overflow-y-auto">
          {/* Over-Limit Warning Bar */}
          {isOverLimit && (
            <div className="w-full max-w-3xl rounded-xl border border-rose-600/35 bg-rose-500/10 dark:border-rose-400/35 dark:bg-rose-500/18 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200">
              <span className="font-semibold">
                Exceeds {formatKb(MAX_DIAGRAM_BYTES)} cloud cap ({formatKb(byteSize)}). Simplify strokes or delete a shape.
              </span>
              {hasPenPaths && (
                <button
                  type="button"
                  onClick={handleSimplifyStrokes}
                  className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Simplify strokes
                </button>
              )}
            </div>
          )}

          {/* Formula-box-proportioned Canvas Container */}
          <div className="relative w-full max-w-3xl aspect-[9/4] rounded-2xl border border-slate-900/14 dark:border-white/18 bg-white dark:bg-slate-900 shadow-sm overflow-hidden select-none">
            {/* Interactive SVG Surface */}
            <svg
              ref={svgRef}
              viewBox={`0 0 ${DIAGRAM_WIDTH} ${DIAGRAM_HEIGHT}`}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className={`w-full h-full touch-none ${
                tool === 'pen'
                  ? 'cursor-crosshair'
                  : tool === 'text'
                    ? 'cursor-text'
                    : tool === 'line' || tool === 'arrow' || tool === 'dim'
                      ? 'cursor-crosshair'
                      : 'cursor-default'
              }`}
            >
              {/* Snap Grid Background */}
              {snapEnabled && (
                <>
                  <defs>
                    <pattern
                      id="studio-snap-grid"
                      width={DIAGRAM_SNAP_STEP}
                      height={DIAGRAM_SNAP_STEP}
                      patternUnits="userSpaceOnUse"
                    >
                      <circle
                        cx={DIAGRAM_SNAP_STEP / 2}
                        cy={DIAGRAM_SNAP_STEP / 2}
                        r={0.85}
                        fill={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.13)'}
                      />
                    </pattern>
                  </defs>
                  <rect width={DIAGRAM_WIDTH} height={DIAGRAM_HEIGHT} fill="url(#studio-snap-grid)" />
                </>
              )}

              {/* Diagram Elements */}
              <DiagramSvg
                elements={doc.els}
                width={DIAGRAM_WIDTH}
                height={DIAGRAM_HEIGHT}
                isDark={isDark}
                selectedId={selectedId}
                interactive={tool === 'select'}
                standalone={false}
                onElementPointerDown={handleElementPointerDown}
              />

              {/* Selection Handles Overlay */}
              {tool === 'select' && selectedEl && selectedEl.t === 's' && (
                <g transform={`translate(${selectedEl.x}, ${selectedEl.y}) rotate(${selectedEl.r || 0})`}>
                  <rect
                    x={-selectedEl.w / 2 - 3}
                    y={-selectedEl.h / 2 - 3}
                    width={selectedEl.w + 6}
                    height={selectedEl.h + 6}
                    fill="none"
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={1.1}
                    strokeDasharray="3 2"
                    pointerEvents="none"
                  />
                  {/* Rotate handle (top center) */}
                  <line
                    x1={0}
                    y1={-selectedEl.h / 2 - 3}
                    x2={0}
                    y2={-selectedEl.h / 2 - 14}
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={1.1}
                    pointerEvents="none"
                  />
                  <circle
                    cx={0}
                    cy={-selectedEl.h / 2 - 15}
                    r={6}
                    fill={isDark ? '#1e1b4b' : '#eef2ff'}
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={1.6}
                    className="cursor-grab"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      svgRef.current?.setPointerCapture?.(e.pointerId);
                      dragRef.current = {
                        kind: 'rotate',
                        id: selectedEl.id,
                        cx: selectedEl.x,
                        cy: selectedEl.y,
                        snapshot: cloneDoc(doc),
                      };
                    }}
                  />
                  {/* Resize handle (bottom-right corner) */}
                  <circle
                    cx={selectedEl.w / 2 + 3}
                    cy={selectedEl.h / 2 + 3}
                    r={6}
                    fill={isDark ? '#1e1b4b' : '#eef2ff'}
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={1.6}
                    className="cursor-nwse-resize"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      svgRef.current?.setPointerCapture?.(e.pointerId);
                      dragRef.current = {
                        kind: 'resize',
                        id: selectedEl.id,
                        startX: selectedEl.x,
                        startY: selectedEl.y,
                        originEl: { ...selectedEl },
                        snapshot: cloneDoc(doc),
                      };
                    }}
                  />
                </g>
              )}

              {tool === 'select' && selectedEl && selectedEl.t === 'l' && (
                <g>
                  <circle
                    cx={selectedEl.x1}
                    cy={selectedEl.y1}
                    r={6}
                    fill={isDark ? '#1e1b4b' : '#eef2ff'}
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={1.6}
                    className="cursor-grab"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      svgRef.current?.setPointerCapture?.(e.pointerId);
                      dragRef.current = {
                        kind: 'line-end',
                        id: selectedEl.id,
                        which: 1,
                        snapshot: cloneDoc(doc),
                      };
                    }}
                  />
                  <circle
                    cx={selectedEl.x2}
                    cy={selectedEl.y2}
                    r={6}
                    fill={isDark ? '#1e1b4b' : '#eef2ff'}
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={1.6}
                    className="cursor-grab"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      svgRef.current?.setPointerCapture?.(e.pointerId);
                      dragRef.current = {
                        kind: 'line-end',
                        id: selectedEl.id,
                        which: 2,
                        snapshot: cloneDoc(doc),
                      };
                    }}
                  />
                </g>
              )}
            </svg>

            {/* Empty-Canvas Quick Start Hint */}
            {doc.els.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 max-w-sm">
                  Search JEE shapes to stamp, or pick Arrow / Pen below to sketch directly.
                </p>
                <div className="pointer-events-auto mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => addQuickStampByKey('hollow_sphere')}
                    className="min-h-[34px] ui-btn-secondary px-3 py-1 text-xs font-semibold cursor-pointer"
                  >
                    Hollow Sphere
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuickStampByKey('solid_hemi')}
                    className="min-h-[34px] ui-btn-secondary px-3 py-1 text-xs font-semibold cursor-pointer"
                  >
                    Solid Hemisphere
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuickStampByKey('com_dot')}
                    className="min-h-[34px] ui-btn-secondary px-3 py-1 text-xs font-semibold cursor-pointer"
                  >
                    COM Marker
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Caption below canvas */}
          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
            Canvas matches the concept formula box size. {snapEnabled ? 'Snap grid on (12px).' : 'Free placement.'}
          </p>

          {/* Context Style Strip (only when an element is selected) */}
          {selectedEl && (
            <div className="w-full max-w-3xl rounded-2xl border border-slate-900/10 dark:border-white/12 bg-white/90 dark:bg-slate-900/90 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
              {/* Color Picker */}
              <div className="flex items-center gap-1.5" role="group" aria-label="Element color">
                {DIAGRAM_COLORS.map((c) => {
                  const active = selectedEl.c === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      aria-label={`Color ${c.label}`}
                      onClick={() => {
                        setActiveColor(c.id);
                        updateSelected((el) => ({ ...el, c: c.id }));
                      }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        active ? 'scale-110 border-slate-900 dark:border-white' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: isDark ? c.dark : c.light }}
                    />
                  );
                })}
              </div>

              {/* Stamp-Specific Fill & Rotate */}
              {selectedEl.t === 's' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {stampDef?.supportsFill && (
                    <div className="inline-flex items-center gap-0.5 p-0.5 ui-segmented">
                      {(['none', 'tint', 'hatch'] as DiagramFill[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          data-active={selectedEl.f === f}
                          onClick={() =>
                            updateSelected((el) => (el.t === 's' ? { ...el, f } : el))
                          }
                          className="min-h-[30px] px-2 text-[11px] ui-segment capitalize cursor-pointer"
                        >
                          {f === 'none' ? 'Hollow' : f === 'hatch' ? 'Solid' : 'Tint'}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      updateSelected((el) =>
                        el.t === 's' ? { ...el, r: (el.r + 45) % 360 } : el,
                      )
                    }
                    title="Rotate 45°"
                    aria-label="Rotate 45 degrees"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-btn-secondary cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Line-Specific Arrow Head Toggle */}
              {selectedEl.t === 'l' && (
                <div className="inline-flex items-center gap-0.5 p-0.5 ui-segmented">
                  {(
                    [
                      { a: 0, label: 'Line' },
                      { a: 1, label: 'Arrow' },
                      { a: 2, label: 'Double' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.a}
                      type="button"
                      data-active={selectedEl.a === opt.a}
                      onClick={() =>
                        updateSelected((el) => (el.t === 'l' ? { ...el, a: opt.a } : el))
                      }
                      className="min-h-[30px] px-2 text-[11px] ui-segment cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Dashed Toggle (stamps, lines, paths) */}
              {selectedEl.t !== 'x' && (
                <button
                  type="button"
                  onClick={() =>
                    updateSelected((el) =>
                      el.t === 'x' ? el : { ...el, d: el.d === 1 ? 0 : 1 },
                    )
                  }
                  className={`min-h-[34px] px-2.5 text-[11px] font-bold cursor-pointer ${
                    selectedEl.d === 1 ? 'ui-btn-tonal' : 'ui-btn-secondary'
                  }`}
                >
                  {selectedEl.d === 1 ? 'Dashed' : 'Solid'}
                </button>
              )}

              {/* Text Edit Controls */}
              {selectedEl.t === 'x' && (
                <div className="flex items-center gap-1.5 flex-1 min-w-[160px]">
                  <input
                    type="text"
                    value={selectedEl.s}
                    maxLength={48}
                    onChange={(e) =>
                      updateSelected(
                        (el) => (el.t === 'x' ? { ...el, s: e.target.value } : el),
                        false,
                      )
                    }
                    className="flex-1 min-w-0 min-h-[34px] ui-input px-2.5 text-xs font-semibold"
                    aria-label="Edit label text"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateSelected((el) =>
                        el.t === 'x' ? { ...el, sz: clamp(el.sz - 2, 8, 28) } : el,
                      )
                    }
                    aria-label="Smaller text"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-btn-secondary cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelected((el) =>
                        el.t === 'x' ? { ...el, sz: clamp(el.sz + 2, 8, 28) } : el,
                      )
                    }
                    aria-label="Larger text"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-btn-secondary cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Duplicate & Delete */}
              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={duplicateSelected}
                  aria-label="Duplicate element"
                  title="Duplicate"
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-btn-secondary cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={deleteSelected}
                  aria-label="Delete element"
                  title="Delete"
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-btn-danger cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Secondary Compact Actions Row */}
          {doc.els.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hasPenPaths && (
                <button
                  type="button"
                  onClick={handleSimplifyStrokes}
                  className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white px-2.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Simplify strokes
                </button>
              )}
              <button
                type="button"
                onClick={handleClearCanvas}
                className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 px-2.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear canvas
              </button>
            </div>
          )}
        </main>
      </div>

      {/* Bottom Thumb-Zone Tool Rail */}
      <nav
        aria-label="Diagram tools"
        className="shrink-0 border-t border-slate-900/10 dark:border-white/12 bg-white/92 dark:bg-slate-900/92 backdrop-blur-md px-2 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]"
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-1 overflow-x-auto">
          <ToolButton
            icon={MousePointer2}
            label="Select"
            active={tool === 'select'}
            onClick={() => setTool('select')}
          />
          <ToolButton
            icon={Shapes}
            label="Shapes"
            active={shapesOpen}
            onClick={() => setShapesOpen((o) => !o)}
            className="lg:hidden"
          />
          <ToolButton
            icon={Minus}
            label="Line"
            active={tool === 'line'}
            onClick={() => {
              setSelectedId(null);
              setTool('line');
            }}
          />
          <ToolButton
            icon={ArrowRight}
            label="Arrow"
            active={tool === 'arrow'}
            onClick={() => {
              setSelectedId(null);
              setTool('arrow');
            }}
          />
          <ToolButton
            icon={MoveHorizontal}
            label="Dim"
            active={tool === 'dim'}
            onClick={() => {
              setSelectedId(null);
              setTool('dim');
            }}
          />
          <ToolButton
            icon={PenTool}
            label="Draw"
            active={tool === 'pen'}
            onClick={() => {
              setSelectedId(null);
              setTool('pen');
            }}
          />
          <ToolButton
            icon={Type}
            label="Label"
            active={tool === 'text'}
            onClick={() => {
              setSelectedId(null);
              setTool('text');
            }}
          />
          <ToolButton
            icon={Grid}
            label="Snap"
            active={snapEnabled}
            onClick={() => setSnapEnabled((s) => !s)}
          />
          <ToolButton
            icon={Undo2}
            label="Undo"
            disabled={history.length === 0}
            onClick={handleUndo}
          />
          <ToolButton
            icon={Redo2}
            label="Redo"
            disabled={future.length === 0}
            onClick={handleRedo}
          />
        </div>
      </nav>

      {/* Mobile Searchable JEE Stamp Library Bottom Sheet */}
      {shapesOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[85] bg-slate-950/45 flex items-end"
          onClick={() => setShapesOpen(false)}
        >
          <div
            className="w-full max-h-[72dvh] flex flex-col rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-900/10 dark:border-white/15 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 mb-1 shrink-0" />
            <div className="px-4 py-2 flex items-center justify-between border-b border-slate-900/10 dark:border-white/10">
              <span className="text-sm font-extrabold">Search JEE Shapes &amp; Stamps</span>
              <button
                type="button"
                onClick={() => setShapesOpen(false)}
                aria-label="Close shape library"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center ui-icon-btn cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <StampLibraryPanel
                query={shapeQuery}
                category={shapeCategory}
                stamps={filteredStamps}
                isDark={isDark}
                onQueryChange={setShapeQuery}
                onCategoryChange={setShapeCategory}
                onSelectStamp={addStamp}
              />
            </div>
          </div>
        </div>
      )}

      {/* Label Input Modal (fast tokens + custom math text) */}
      {textModalOpen && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setTextModalOpen(false)}
        >
          <div
            className="w-full max-w-md liquid-glass-strong ui-modal-sheet p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Add Diagram Label</h3>
              <button
                type="button"
                onClick={() => setTextModalOpen(false)}
                aria-label="Close label dialog"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center ui-icon-btn cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              autoFocus
              maxLength={48}
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitTextLabel();
                }
              }}
              placeholder="e.g. 3R/8, COM, R/2, θ"
              className="w-full min-h-[44px] ui-input px-3 text-sm font-semibold"
            />

            <div className="flex flex-wrap gap-1.5">
              {QUICK_LABEL_TOKENS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => setTextDraft((prev) => (prev ? `${prev}${tok}` : tok).slice(0, 48))}
                  className="min-h-[32px] px-2.5 ui-btn-secondary text-xs font-semibold cursor-pointer"
                >
                  {tok}
                </button>
              ))}
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setTextModalOpen(false)}
                className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={commitTextLabel}
                className="min-h-[44px] ui-btn-primary px-5 py-2 text-sm font-bold cursor-pointer"
              >
                Add label
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolButton({
  icon: Icon,
  label,
  active = false,
  disabled = false,
  className = '',
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[46px] min-w-[46px] px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-35 ${
        active
          ? 'bg-indigo-600/14 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200'
          : 'text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10'
      } ${className}`}
    >
      <Icon className="w-4 h-4" />
      <span>{label}</span>
    </button>
  );
}

function StampLibraryPanel({
  query,
  category,
  stamps,
  isDark,
  onQueryChange,
  onCategoryChange,
  onSelectStamp,
}: {
  query: string;
  category: StampCategory;
  stamps: StampDefinition[];
  isDark: boolean;
  onQueryChange: (q: string) => void;
  onCategoryChange: (c: StampCategory) => void;
  onSelectStamp: (stamp: StampDefinition) => void;
}) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Search Bar */}
      <div className="p-3 pb-2 space-y-2 shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search sphere, hemisphere, pulley..."
            aria-label="Search JEE shapes"
            className="w-full min-h-[40px] ui-input pl-9 pr-3 text-xs font-medium"
          />
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {STAMP_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              data-active={category === cat}
              onClick={() => onCategoryChange(cat)}
              className="min-h-[30px] px-2.5 text-[11px] ui-segment whitespace-nowrap shrink-0 cursor-pointer"
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Results Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-4">
        {stamps.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No matching JEE shapes. Try &ldquo;hollow&rdquo;, &ldquo;hemisphere&rdquo;, &ldquo;lens&rdquo;, or &ldquo;circle&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-3 lg:grid-cols-2 gap-2">
            {stamps.map((stamp) => (
              <button
                key={stamp.key}
                type="button"
                onClick={() => onSelectStamp(stamp)}
                className="min-h-[76px] rounded-xl border border-slate-900/10 dark:border-white/12 bg-slate-50/80 dark:bg-slate-800/55 hover:border-indigo-500/60 hover:bg-indigo-500/6 dark:hover:bg-indigo-400/12 p-2 flex flex-col items-center justify-between gap-1 text-center transition-colors cursor-pointer"
              >
                <StampThumbnail
                  stampKey={stamp.key}
                  color={stamp.defaultColor}
                  fill={stamp.defaultFill}
                  isDark={isDark}
                />
                <span className="text-[11px] font-semibold leading-tight text-slate-700 dark:text-slate-200 line-clamp-2">
                  {stamp.label}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
