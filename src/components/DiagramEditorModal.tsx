import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Eraser,
  Grid,
  Hand,
  Minus,
  MoreHorizontal,
  MousePointer2,
  MoveHorizontal,
  PenTool,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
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
  MAX_LABEL_LENGTH,
  QUICK_LABEL_TOKENS,
  QUICK_LATEX_SNIPPETS,
  STAMP_CATEGORIES,
  applyEraserToDoc,
  clamp,
  createEmptyDiagramDoc,
  formatKb,
  getStampDefinition,
  isLatexDiagramLabel,
  makeElementId,
  parseDiagram,
  pruneFullyErasedElements,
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
  type DiagramStrokeStyle,
  type EraseShield,
  type LineElement,
  type PathElement,
  type StampCategory,
  type StampClip,
  type StampDefinition,
  type StampElement,
  type TextElement,
} from '../utils/diagram';
import { DiagramLatexSpan, DiagramSvg, StampThumbnail } from './DiagramRenderer';

type ToolMode = 'select' | 'line' | 'dotted' | 'arrow' | 'dim' | 'pen' | 'eraser' | 'text';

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
      lastX2: number;
      lastY2: number;
      rulerEdge?: -1 | 1;
      snapshot: DiagramDoc;
    }
  | {
      kind: 'new-pen';
      id: string;
      points: number[];
      rulerEdge?: -1 | 1;
      snapshot: DiagramDoc;
    }
  | {
      kind: 'new-erase';
      points: number[];
      sz: number;
      sh?: EraseShield;
      snapshot: DiagramDoc;
    }
  | {
      kind: 'ruler-move';
      startX: number;
      startY: number;
      originCx: number;
      originCy: number;
    }
  | {
      kind: 'ruler-rotate';
      cx: number;
      cy: number;
      startAngle: number;
      startPointerAngle: number;
    };

interface RulerState {
  cx: number;
  cy: number;
  angle: number; // normalized to (-90, 90]
}

const RULER_HALF_LEN = 120;
const RULER_HALF_THICK = 13;
const RULER_PRESET_ANGLES = [0, 30, 45, 60, 90] as const;

function normalizeRulerAngle(deg: number): number {
  let a = ((deg % 180) + 180) % 180;
  if (a > 90) a -= 180;
  return Math.round(a);
}

function projectToRulerEdge(
  pt: { x: number; y: number },
  r: RulerState,
  threshold: number,
): { x: number; y: number; edge: -1 | 1 } | null {
  const rad = (r.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - r.cx;
  const dy = pt.y - r.cy;
  const u = dx * cos + dy * sin;
  const v = -dx * sin + dy * cos;
  if (Math.abs(u) > RULER_HALF_LEN + threshold) return null;
  const clampedU = clamp(u, -RULER_HALF_LEN, RULER_HALF_LEN);
  const dTop = Math.abs(v + RULER_HALF_THICK);
  const dBot = Math.abs(v - RULER_HALF_THICK);
  const edge: -1 | 1 = dTop <= dBot ? -1 : 1;
  if (Math.min(dTop, dBot) > threshold) return null;
  const edgeV = edge * RULER_HALF_THICK;
  return {
    x: clamp(r.cx + clampedU * cos - edgeV * sin, 0, DIAGRAM_WIDTH),
    y: clamp(r.cy + clampedU * sin + edgeV * cos, 0, DIAGRAM_HEIGHT),
    edge,
  };
}

function projectAlongRulerEdge(
  pt: { x: number; y: number },
  r: RulerState,
  edge: -1 | 1,
  snapAlong: boolean,
): { x: number; y: number } {
  const rad = (r.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - r.cx;
  const dy = pt.y - r.cy;
  let u = dx * cos + dy * sin;
  if (snapAlong) {
    u = Math.round(u / 6) * 6;
  }
  const clampedU = clamp(u, -RULER_HALF_LEN, RULER_HALF_LEN);
  const edgeV = edge * RULER_HALF_THICK;
  return {
    x: clamp(r.cx + clampedU * cos - edgeV * sin, 0, DIAGRAM_WIDTH),
    y: clamp(r.cy + clampedU * sin + edgeV * cos, 0, DIAGRAM_HEIGHT),
  };
}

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
    ...(doc.vh !== undefined ? { vh: doc.vh } : {}),
    els: doc.els.map((el) =>
      el.t === 'p'
        ? { ...el, p: el.p.slice() }
        : el.t === 'e'
          ? { ...el, p: el.p.slice(), ...(el.sh ? { sh: [...el.sh] as EraseShield } : {}) }
          : el.t === 's'
            ? {
                ...el,
                ...(el.cp ? { cp: el.cp.map((c) => [...c] as StampClip) } : {}),
                ...(el.er
                  ? {
                      er: el.er.map((cut) => ({
                        p: cut.p.slice(),
                        sz: cut.sz,
                        ...(cut.sh ? { sh: [...cut.sh] as EraseShield } : {}),
                      })),
                    }
                  : {}),
              }
            : { ...el },
    ),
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
  const [dashedMode] = useState<DiagramStrokeStyle>(0);
  const [eraserSize, setEraserSize] = useState<6 | 12 | 22>(12);
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null);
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

  // Precision zoom & pan state (1.0 = 100%, up to 4.0 = 400%)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);

  // Interactive drafting ruler (editor-only aid, never saved to cloud JSON)
  const [rulerOpen, setRulerOpen] = useState(false);
  const [ruler, setRuler] = useState<RulerState>({
    cx: DIAGRAM_WIDTH / 2,
    cy: DIAGRAM_HEIGHT / 2 + 12,
    angle: 0,
  });
  const [activeRulerEdge, setActiveRulerEdge] = useState<-1 | 1 | null>(null);

  const stageRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const activeDrawPointerIdRef = useRef<number | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    originPanX: number;
    originPanY: number;
  } | null>(null);

  const clampPan = useCallback((x: number, y: number, z: number): { x: number; y: number } => {
    if (z <= 1) return { x: 0, y: 0 };
    const stage = stageRef.current;
    const maxPanX = Math.max(180, ((stage?.clientWidth || 380) * (z - 1)) * 0.65);
    const maxPanY = Math.max(120, ((stage?.clientHeight || 260) * (z - 1)) * 0.65);
    return {
      x: clamp(x, -maxPanX, maxPanX),
      y: clamp(y, -maxPanY, maxPanY),
    };
  }, []);

  const applyZoom = useCallback(
    (nextZoom: number) => {
      const clampedZ = Math.round(clamp(nextZoom, 1, 4) * 100) / 100;
      setZoom(clampedZ);
      setPan((prev) => clampPan(prev.x, prev.y, clampedZ));
      if (clampedZ <= 1) setPanMode(false);
    },
    [clampPan],
  );

  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setPanMode(false);
  }, []);

  const selectedEl = useMemo(
    () => doc.els.find((el) => el.id === selectedId) || null,
    [doc.els, selectedId],
  );

  const serialized = useMemo(() => serializeDiagram(doc), [doc]);
  const byteSize = useMemo(() => utf8Bytes(serialized), [serialized]);
  const isOverLimit = byteSize > MAX_DIAGRAM_BYTES;
  const isNearLimit = !isOverLimit && byteSize > MAX_DIAGRAM_BYTES * 0.78;
  const hasPenPaths = useMemo(
    () => doc.els.some((el) => el.t === 'p' || el.t === 'e'),
    [doc.els],
  );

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
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setFuture((prev) => [cloneDoc(doc), ...prev.slice(0, 39)]);
    setDoc(cloneDoc(last));
    setSelectedId(null);
  }, [doc, history]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((prev) => prev.slice(1));
    setHistory((prev) => [...prev.slice(-39), cloneDoc(doc)]);
    setDoc(cloneDoc(next));
    setSelectedId(null);
  }, [doc, future]);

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

  const commitTextLabel = () => {
    const trimmed = textDraft.trim().slice(0, MAX_LABEL_LENGTH);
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
    setDoc((prev) =>
      pruneFullyErasedElements({
        ...prev,
        els: prev.els.filter((el) => el.id !== selectedId),
      }),
    );
    setSelectedId(null);
  };

  const duplicateSelected = () => {
    if (!selectedEl || selectedEl.t === 'e' || doc.els.length >= MAX_DIAGRAM_ELEMENTS) return;
    pushHistory(doc);
    let copy: DiagramElement;
    if (selectedEl.t === 's') {
      copy = {
        ...selectedEl,
        id: makeElementId(),
        x: clamp(selectedEl.x + 14, 16, DIAGRAM_WIDTH - 16),
        y: clamp(selectedEl.y + 12, 16, DIAGRAM_HEIGHT - 16),
        ...(selectedEl.cp ? { cp: selectedEl.cp.map((c) => [...c] as StampClip) } : {}),
        ...(selectedEl.er
          ? {
              er: selectedEl.er.map((cut) => ({
                p: cut.p.slice(),
                sz: cut.sz,
                ...(cut.sh ? { sh: [...cut.sh] as EraseShield } : {}),
              })),
            }
          : {}),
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
    if (panMode || e.button !== 0 || activePointersRef.current.size >= 2) return;
    if (activeDrawPointerIdRef.current !== null) return;
    if (tool !== 'select' || el.t === 'e') return;
    e.stopPropagation();
    e.preventDefault();
    activeDrawPointerIdRef.current = e.pointerId;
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

  const handleStagePointerDownCapture = (e: React.PointerEvent<HTMLElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch-to-zoom / pan anywhere on stage (even starting on a shape/handle)
    if (activePointersRef.current.size === 2) {
      const activeDrag = dragRef.current;
      if (activeDrag) {
        if (activeDrag.kind !== 'ruler-move' && activeDrag.kind !== 'ruler-rotate') {
          setDoc(activeDrag.snapshot);
        }
        setActiveRulerEdge(null);
        dragRef.current = null;
      }
      activeDrawPointerIdRef.current = null;
      panDragRef.current = null;
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = {
        startDist: Math.max(10, dist),
        startZoom: zoom,
        startMidX: (pts[0].x + pts[1].x) / 2,
        startMidY: (pts[0].y + pts[1].y) / 2,
        originPanX: pan.x,
        originPanY: pan.y,
      };
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (activePointersRef.current.size >= 2) return;
    // Single-finger / mouse pan when Pan mode is active or middle button pressed
    if (panMode || e.button === 1) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      panDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        originX: pan.x,
        originY: pan.y,
      };
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pinchRef.current && activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = clamp(pinchRef.current.startZoom * (dist / pinchRef.current.startDist), 1, 4);
      const dx = midX - pinchRef.current.startMidX;
      const dy = midY - pinchRef.current.startMidY;
      setZoom(Math.round(nextZoom * 100) / 100);
      setPan(clampPan(pinchRef.current.originPanX + dx, pinchRef.current.originPanY + dy, nextZoom));
      return;
    }

    if (panDragRef.current) {
      const dx = e.clientX - panDragRef.current.startX;
      const dy = e.clientY - panDragRef.current.startY;
      setPan(clampPan(panDragRef.current.originX + dx, panDragRef.current.originY + dy, zoom));
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (panDragRef.current) {
      panDragRef.current = null;
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = -e.deltaY * 0.003;
      applyZoom(zoom + delta);
    } else if (zoom > 1) {
      setPan((prev) => clampPan(prev.x - e.deltaX, prev.y - e.deltaY, zoom));
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (panMode || e.button !== 0 || activePointersRef.current.size >= 2) return;
    if (activeDrawPointerIdRef.current !== null) return;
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

    if (tool !== 'eraser' && doc.els.length >= MAX_DIAGRAM_ELEMENTS) {
      onToast(`Max ${MAX_DIAGRAM_ELEMENTS} elements per diagram`);
      return;
    }

    e.preventDefault();
    activeDrawPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const sx = snapCoord(pt.x, snapEnabled);
    const sy = snapCoord(pt.y, snapEnabled);
    const snapshot = cloneDoc(doc);

    const edgeThreshold = Math.max(9, 13 / zoom);
    const snappedToRuler = rulerOpen ? projectToRulerEdge(pt, ruler, edgeThreshold) : null;

    if (tool === 'line' || tool === 'dotted' || tool === 'arrow' || tool === 'dim') {
      const id = makeElementId();
      const arrowHead: 0 | 1 | 2 = tool === 'arrow' ? 1 : tool === 'dim' ? 2 : 0;
      const lineStyle: DiagramStrokeStyle =
        tool === 'dotted' ? 2 : tool === 'dim' ? 1 : dashedMode;
      const startX = snappedToRuler ? Math.round(snappedToRuler.x) : sx;
      const startY = snappedToRuler ? Math.round(snappedToRuler.y) : sy;
      if (snappedToRuler) setActiveRulerEdge(snappedToRuler.edge);
      const lineEl: LineElement = {
        id,
        t: 'l',
        x1: startX,
        y1: startY,
        x2: startX,
        y2: startY,
        a: arrowHead,
        d: lineStyle,
        c: activeColor,
      };
      setDoc((prev) => ({ ...prev, els: [...prev.els, lineEl] }));
      dragRef.current = {
        kind: 'new-line',
        id,
        x1: startX,
        y1: startY,
        lastX2: startX,
        lastY2: startY,
        rulerEdge: snappedToRuler?.edge,
        snapshot,
      };
      return;
    }

    if (tool === 'pen') {
      const id = makeElementId();
      const rx = Math.round(snappedToRuler ? snappedToRuler.x : pt.x);
      const ry = Math.round(snappedToRuler ? snappedToRuler.y : pt.y);
      if (snappedToRuler) setActiveRulerEdge(snappedToRuler.edge);
      const pathEl: PathElement = {
        id,
        t: 'p',
        p: [rx, ry, rx, ry],
        c: activeColor,
        d: dashedMode,
      };
      setDoc((prev) => ({ ...prev, els: [...prev.els, pathEl] }));
      dragRef.current = {
        kind: 'new-pen',
        id,
        points: [rx, ry],
        rulerEdge: snappedToRuler?.edge,
        snapshot,
      };
      return;
    }

    if (tool === 'eraser') {
      if (!doc.els.some((el) => el.t !== 'e')) {
        activeDrawPointerIdRef.current = null;
        return;
      }
      const rx = Math.round(pt.x);
      const ry = Math.round(pt.y);
      setEraserCursor({ x: rx, y: ry });
      const sh: EraseShield | undefined = rulerOpen
        ? [
            Math.round(ruler.cx),
            Math.round(ruler.cy),
            RULER_HALF_LEN,
            RULER_HALF_THICK,
            ruler.angle,
          ]
        : undefined;
      const pts = [rx, ry];
      dragRef.current = { kind: 'new-erase', points: pts, sz: eraserSize, sh, snapshot };
      setDoc(applyEraserToDoc(snapshot, pts, eraserSize, sh, false));
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = toCanvasPoint(e.clientX, e.clientY);
    if (tool === 'eraser' && !panMode) {
      setEraserCursor({ x: pt.x, y: pt.y });
    }
    const drag = dragRef.current;
    if (!drag) return;
    if (activeDrawPointerIdRef.current !== null && e.pointerId !== activeDrawPointerIdRef.current) {
      return;
    }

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
          if (orig.t === 'e') return orig;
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

    if (drag.kind === 'ruler-move') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      setRuler((prev) => ({
        ...prev,
        cx: clamp(drag.originCx + dx, 12, DIAGRAM_WIDTH - 12),
        cy: clamp(drag.originCy + dy, 8, DIAGRAM_HEIGHT - 8),
      }));
      return;
    }

    if (drag.kind === 'ruler-rotate') {
      const curPointerAngle = (Math.atan2(pt.y - drag.cy, pt.x - drag.cx) * 180) / Math.PI;
      const rawAngle = drag.startAngle + (curPointerAngle - drag.startPointerAngle);
      const snappedAngle = snapEnabled ? Math.round(rawAngle / 15) * 15 : Math.round(rawAngle);
      setRuler((prev) => ({ ...prev, angle: normalizeRulerAngle(snappedAngle) }));
      return;
    }

    if (drag.kind === 'line-end') {
      const rulerHit = rulerOpen ? projectToRulerEdge(pt, ruler, Math.max(9, 13 / zoom)) : null;
      const sx = rulerHit ? Math.round(rulerHit.x) : snapCoord(pt.x, snapEnabled);
      const sy = rulerHit ? Math.round(rulerHit.y) : snapCoord(pt.y, snapEnabled);
      setActiveRulerEdge(rulerHit?.edge ?? null);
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
      let sx: number;
      let sy: number;
      if (drag.rulerEdge !== undefined && rulerOpen) {
        const projected = projectAlongRulerEdge(pt, ruler, drag.rulerEdge, snapEnabled);
        sx = Math.round(projected.x);
        sy = Math.round(projected.y);
      } else {
        sx = snapCoord(pt.x, snapEnabled);
        sy = snapCoord(pt.y, snapEnabled);
      }
      drag.lastX2 = sx;
      drag.lastY2 = sy;
      setDoc((prev) => ({
        ...prev,
        els: prev.els.map((el) =>
          el.id === drag.id && el.t === 'l' ? { ...el, x2: sx, y2: sy } : el,
        ),
      }));
      return;
    }

    if (drag.kind === 'new-pen' || drag.kind === 'new-erase') {
      if (drag.kind === 'new-pen' && drag.rulerEdge !== undefined && rulerOpen) {
        const projected = projectAlongRulerEdge(pt, ruler, drag.rulerEdge, false);
        const rx = Math.round(projected.x);
        const ry = Math.round(projected.y);
        const straight = [drag.points[0], drag.points[1], rx, ry];
        drag.points = straight;
        setDoc((prev) => ({
          ...prev,
          els: prev.els.map((el) =>
            el.id === drag.id && el.t === 'p' ? { ...el, p: straight.slice() } : el,
          ),
        }));
        return;
      }
      const rx = Math.round(pt.x);
      const ry = Math.round(pt.y);
      const lastX = drag.points[drag.points.length - 2];
      const lastY = drag.points[drag.points.length - 1];
      const minStep = Math.max(1.2, 2.4 / zoom);
      if (Math.hypot(rx - lastX, ry - lastY) < minStep) return;
      drag.points.push(rx, ry);
      if (drag.kind === 'new-erase') {
        setDoc(applyEraserToDoc(drag.snapshot, drag.points, drag.sz, drag.sh, false));
        return;
      }
      const ptsCopy = drag.points.slice();
      setDoc((prev) => ({
        ...prev,
        els: prev.els.map((el) =>
          el.id === drag.id && el.t === 'p' ? { ...el, p: ptsCopy } : el,
        ),
      }));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === 'eraser') {
      setEraserCursor(null);
    }
    if (activeDrawPointerIdRef.current !== null && e.pointerId !== activeDrawPointerIdRef.current) {
      return;
    }
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
    activeDrawPointerIdRef.current = null;

    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setActiveRulerEdge(null);

    if (drag.kind === 'ruler-move' || drag.kind === 'ruler-rotate') {
      return;
    }

    if (drag.kind === 'new-line') {
      if (Math.hypot(drag.lastX2 - drag.x1, drag.lastY2 - drag.y1) < 6) {
        // Ignore accidental tap without drag
        setDoc(drag.snapshot);
        setSelectedId(null);
        return;
      }
      pushHistory(drag.snapshot);
      setSelectedId(drag.id);
      return;
    }

    if (drag.kind === 'new-pen' || drag.kind === 'new-erase') {
      if (drag.kind === 'new-pen' && drag.rulerEdge !== undefined && rulerOpen) {
        const endPt = projectAlongRulerEdge(
          toCanvasPoint(e.clientX, e.clientY),
          ruler,
          drag.rulerEdge,
          false,
        );
        const ex = Math.round(endPt.x);
        const ey = Math.round(endPt.y);
        if (Math.hypot(ex - drag.points[0], ey - drag.points[1]) < 4) {
          setDoc(drag.snapshot);
          setSelectedId(null);
          return;
        }
        const straight = [drag.points[0], drag.points[1], ex, ey];
        setDoc((prev) => ({
          ...prev,
          els: prev.els.map((el) =>
            el.id === drag.id && el.t === 'p' ? { ...el, p: straight } : el,
          ),
        }));
        pushHistory(drag.snapshot);
        return;
      }
      const endPt = toCanvasPoint(e.clientX, e.clientY);
      const ex = Math.round(endPt.x);
      const ey = Math.round(endPt.y);
      const lastX = drag.points[drag.points.length - 2];
      const lastY = drag.points[drag.points.length - 1];
      if (ex !== lastX || ey !== lastY) {
        drag.points.push(ex, ey);
      }
      if (drag.kind === 'new-erase') {
        const simplifiedPts =
          drag.points.length >= 4
            ? simplifyFlatPoints(drag.points, 1.5, 36)
            : drag.points;
        const result = applyEraserToDoc(drag.snapshot, simplifiedPts, drag.sz, drag.sh, true);
        setDoc(result);
        // Only record undo history if erasing actually changed something
        if (result !== drag.snapshot) {
          pushHistory(drag.snapshot);
        }
        return;
      }
      if (drag.points.length < 4) {
        setDoc(drag.snapshot);
        setSelectedId(null);
        return;
      }
      const simplified = simplifyFlatPoints(drag.points, 1.1, 48);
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
    const compacted = pruneFullyErasedElements(doc);
    const out = serializeDiagram(compacted);
    const outBytes = utf8Bytes(out);
    if (outBytes > MAX_DIAGRAM_BYTES) {
      onToast(`Diagram is ${formatKb(outBytes)} (max ${formatKb(MAX_DIAGRAM_BYTES)}). Simplify strokes to save.`);
      return;
    }
    onSave(out);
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

        {/* Right Workspace Column: Top Zoom Bar + Unobstructed Canvas + Docked Bottom Inspector */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {/* Dedicated Slim Top Utility Bar (never overlays the canvas) */}
          <div className="shrink-0 px-3 py-1.5 border-b border-slate-900/8 dark:border-white/10 bg-white/75 dark:bg-slate-900/65 flex flex-wrap items-center justify-between gap-2">
            {/* Precision Zoom Controls */}
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-900/12 dark:border-white/15 bg-white dark:bg-slate-900 px-1 py-0.5">
              <button
                type="button"
                onClick={() => applyZoom(zoom - 0.25)}
                disabled={zoom <= 1}
                aria-label="Zoom out"
                title="Zoom out"
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-900/6 dark:text-slate-200 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={resetZoom}
                title="Reset zoom to 100%"
                className="min-h-[30px] min-w-[46px] px-1.5 rounded-lg text-xs font-bold tabular-nums text-slate-800 hover:bg-slate-900/6 dark:text-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => applyZoom(zoom + 0.25)}
                disabled={zoom >= 4}
                aria-label="Zoom in"
                title="Zoom in"
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-900/6 dark:text-slate-200 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {zoom > 1 && (
                <>
                  <span aria-hidden="true" className="w-px h-4 bg-slate-900/12 dark:bg-white/15 mx-0.5" />
                  <button
                    type="button"
                    onClick={() => setPanMode((p) => !p)}
                    aria-label="Toggle pan mode"
                    title="Pan canvas"
                    className={`min-h-[30px] px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      panMode
                        ? 'bg-indigo-600/14 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200'
                        : 'text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10'
                    }`}
                  >
                    <Hand className="w-3.5 h-3.5" />
                    Pan
                  </button>
                </>
              )}
            </div>

            {/* Canvas Actions (Simplify / Clear) */}
            {doc.els.length > 0 && (
              <div className="flex items-center gap-1.5 ml-auto">
                {hasPenPaths && (
                  <button
                    type="button"
                    onClick={handleSimplifyStrokes}
                    className="min-h-[32px] inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white px-2 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Simplify
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearCanvas}
                  className="min-h-[32px] inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 px-2 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>
            )}
          </div>

          {isOverLimit && (
            <div className="shrink-0 border-b border-rose-600/35 bg-rose-500/12 dark:border-rose-400/35 dark:bg-rose-950/90 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200">
              <span className="font-semibold">
                Exceeds {formatKb(MAX_DIAGRAM_BYTES)} cloud cap ({formatKb(byteSize)}). Simplify strokes or delete a shape.
              </span>
              {hasPenPaths && (
                <button
                  type="button"
                  onClick={handleSimplifyStrokes}
                  className="min-h-[30px] inline-flex items-center gap-1.5 ui-btn-secondary px-2.5 text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Simplify strokes
                </button>
              )}
            </div>
          )}

          {/* Center Stage: Pure Unobstructed Zoomable Snap-Grid Canvas */}
          <main
            ref={stageRef}
            onPointerDownCapture={handleStagePointerDownCapture}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUpCapture={handleStagePointerUp}
            onPointerCancelCapture={handleStagePointerUp}
            onWheel={handleStageWheel}
            className={`relative flex-1 min-h-0 flex flex-col items-center justify-center p-3 sm:p-5 gap-2 overflow-hidden touch-none ${
              panMode ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >

          {/* Zoomable & Pannable Transform Wrapper */}
          <div
            className="w-full max-w-3xl flex flex-col items-center gap-2 will-change-transform"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
          {/* Formula-box-proportioned Canvas Container */}
          <div className="relative w-full aspect-[9/4] rounded-2xl border border-slate-900/14 dark:border-white/18 bg-white dark:bg-slate-900 shadow-sm overflow-hidden select-none">
            {/* Interactive SVG Surface */}
            <svg
              ref={svgRef}
              viewBox={`0 0 ${DIAGRAM_WIDTH} ${DIAGRAM_HEIGHT}`}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              onPointerLeave={() => setEraserCursor(null)}
              className={`w-full h-full touch-none ${
                panMode
                  ? 'cursor-grab active:cursor-grabbing'
                  : tool === 'eraser'
                    ? 'cursor-none'
                    : tool === 'pen'
                      ? 'cursor-crosshair'
                      : tool === 'text'
                        ? 'cursor-text'
                        : tool === 'line' || tool === 'dotted' || tool === 'arrow' || tool === 'dim'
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
                    r={Math.max(2.8, 6 / zoom)}
                    fill={isDark ? '#1e1b4b' : '#eef2ff'}
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={Math.max(0.75, 1.6 / zoom)}
                    className="cursor-grab"
                    onPointerDown={(e) => {
                      if (panMode || e.button !== 0 || activePointersRef.current.size >= 2) return;
                      if (activeDrawPointerIdRef.current !== null) return;
                      e.stopPropagation();
                      activeDrawPointerIdRef.current = e.pointerId;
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
                    r={Math.max(2.8, 6 / zoom)}
                    fill={isDark ? '#1e1b4b' : '#eef2ff'}
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={Math.max(0.75, 1.6 / zoom)}
                    className="cursor-nwse-resize"
                    onPointerDown={(e) => {
                      if (panMode || e.button !== 0 || activePointersRef.current.size >= 2) return;
                      if (activeDrawPointerIdRef.current !== null) return;
                      e.stopPropagation();
                      activeDrawPointerIdRef.current = e.pointerId;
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
                    r={Math.max(2.8, 6 / zoom)}
                    fill={isDark ? '#1e1b4b' : '#eef2ff'}
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={Math.max(0.75, 1.6 / zoom)}
                    className="cursor-grab"
                    onPointerDown={(e) => {
                      if (panMode || e.button !== 0 || activePointersRef.current.size >= 2) return;
                      if (activeDrawPointerIdRef.current !== null) return;
                      e.stopPropagation();
                      activeDrawPointerIdRef.current = e.pointerId;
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
                    r={Math.max(2.8, 6 / zoom)}
                    fill={isDark ? '#1e1b4b' : '#eef2ff'}
                    stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                    strokeWidth={Math.max(0.75, 1.6 / zoom)}
                    className="cursor-grab"
                    onPointerDown={(e) => {
                      if (panMode || e.button !== 0 || activePointersRef.current.size >= 2) return;
                      if (activeDrawPointerIdRef.current !== null) return;
                      e.stopPropagation();
                      activeDrawPointerIdRef.current = e.pointerId;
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
              {/* Interactive Drafting Ruler Overlay (editor-only, never saved) */}
              {rulerOpen && (
                <g
                  transform={`translate(${ruler.cx}, ${ruler.cy}) rotate(${ruler.angle})`}
                  className="select-none"
                >
                  {/* Translucent frosted ruler body (inset vertically so outer edges stay drawable) */}
                  <rect
                    x={-RULER_HALF_LEN}
                    y={-RULER_HALF_THICK}
                    width={RULER_HALF_LEN * 2}
                    height={RULER_HALF_THICK * 2}
                    rx={2.5}
                    fill={isDark ? 'rgba(30, 41, 59, 0.72)' : 'rgba(248, 250, 252, 0.8)'}
                    stroke={isDark ? 'rgba(148, 163, 184, 0.55)' : 'rgba(71, 85, 105, 0.45)'}
                    strokeWidth={Math.max(0.6, 0.9 / zoom)}
                    pointerEvents="none"
                  />
                  {/* Active straight-edge magnetic highlight */}
                  <line
                    x1={-RULER_HALF_LEN + 2}
                    y1={-RULER_HALF_THICK}
                    x2={RULER_HALF_LEN - 2}
                    y2={-RULER_HALF_THICK}
                    stroke={
                      activeRulerEdge === -1
                        ? isDark
                          ? '#818cf8'
                          : '#4f46e5'
                        : 'transparent'
                    }
                    strokeWidth={Math.max(1.1, 1.8 / zoom)}
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                  <line
                    x1={-RULER_HALF_LEN + 2}
                    y1={RULER_HALF_THICK}
                    x2={RULER_HALF_LEN - 2}
                    y2={RULER_HALF_THICK}
                    stroke={
                      activeRulerEdge === 1
                        ? isDark
                          ? '#818cf8'
                          : '#4f46e5'
                        : 'transparent'
                    }
                    strokeWidth={Math.max(1.1, 1.8 / zoom)}
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                  {/* Tick marks (every 6px = ½ grid unit, numbered every 60px = 5 units) */}
                  {Array.from({ length: 41 }, (_, i) => {
                    const x = -RULER_HALF_LEN + i * 6;
                    const isMajor = i % 10 === 0;
                    const isGrid = i % 2 === 0;
                    const tickLen = isMajor ? 5.6 : isGrid ? 3.8 : 2.2;
                    const tickColor = isDark
                      ? isMajor
                        ? 'rgba(226, 232, 240, 0.85)'
                        : 'rgba(148, 163, 184, 0.6)'
                      : isMajor
                        ? 'rgba(15, 23, 42, 0.78)'
                        : 'rgba(71, 85, 105, 0.5)';
                    return (
                      <g key={i} pointerEvents="none">
                        <line
                          x1={x}
                          y1={-RULER_HALF_THICK}
                          x2={x}
                          y2={-RULER_HALF_THICK + tickLen}
                          stroke={tickColor}
                          strokeWidth={isMajor ? 0.8 : 0.55}
                        />
                        <line
                          x1={x}
                          y1={RULER_HALF_THICK}
                          x2={x}
                          y2={RULER_HALF_THICK - tickLen * 0.72}
                          stroke={tickColor}
                          strokeWidth={isMajor ? 0.7 : 0.5}
                          opacity={0.7}
                        />
                        {isMajor && i > 0 && i < 40 && (
                          <text
                            x={x}
                            y={-RULER_HALF_THICK + 9.2}
                            fontSize={5.2}
                            fontWeight={700}
                            textAnchor="middle"
                            fill={isDark ? '#cbd5e1' : '#334155'}
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {i / 2}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  {/* Draggable center strip to reposition ruler (inset so outer edges snap drawing strokes) */}
                  <rect
                    x={-RULER_HALF_LEN + 20}
                    y={-RULER_HALF_THICK + 3.5}
                    width={(RULER_HALF_LEN - 20) * 2}
                    height={RULER_HALF_THICK * 2 - 7}
                    fill="transparent"
                    className={panMode ? 'cursor-grab' : 'cursor-move'}
                    onPointerDown={(e) => {
                      if (panMode || e.button !== 0 || activePointersRef.current.size >= 2) return;
                      if (activeDrawPointerIdRef.current !== null) return;
                      e.stopPropagation();
                      e.preventDefault();
                      activeDrawPointerIdRef.current = e.pointerId;
                      svgRef.current?.setPointerCapture?.(e.pointerId);
                      const pt = toCanvasPoint(e.clientX, e.clientY);
                      dragRef.current = {
                        kind: 'ruler-move',
                        startX: pt.x,
                        startY: pt.y,
                        originCx: ruler.cx,
                        originCy: ruler.cy,
                      };
                    }}
                  />
                  {/* Angle readout at ruler center */}
                  <rect
                    x={-16}
                    y={-4.8}
                    width={32}
                    height={10.5}
                    rx={3}
                    fill={isDark ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.85)'}
                    pointerEvents="none"
                  />
                  <text
                    x={0}
                    y={0.6}
                    fontSize={6.8}
                    fontWeight={800}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isDark ? '#a5b4fc' : '#4338ca'}
                    pointerEvents="none"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {ruler.angle}°
                  </text>
                  {/* Left & Right Rotate Knobs */}
                  {([-1, 1] as const).map((side) => (
                    <g key={side}>
                      <circle
                        cx={side * (RULER_HALF_LEN - 10)}
                        cy={0}
                        r={Math.max(3.2, 5.2 / zoom)}
                        fill={isDark ? 'rgba(30, 27, 75, 0.9)' : 'rgba(238, 242, 255, 0.95)'}
                        stroke={isDark ? '#a5b4fc' : '#4f46e5'}
                        strokeWidth={Math.max(0.65, 1.1 / zoom)}
                        className="cursor-grab"
                        onPointerDown={(e) => {
                          if (panMode || e.button !== 0 || activePointersRef.current.size >= 2) return;
                          if (activeDrawPointerIdRef.current !== null) return;
                          e.stopPropagation();
                          e.preventDefault();
                          activeDrawPointerIdRef.current = e.pointerId;
                          svgRef.current?.setPointerCapture?.(e.pointerId);
                          const pt = toCanvasPoint(e.clientX, e.clientY);
                          const startPointerAngle =
                            (Math.atan2(pt.y - ruler.cy, pt.x - ruler.cx) * 180) / Math.PI;
                          dragRef.current = {
                            kind: 'ruler-rotate',
                            cx: ruler.cx,
                            cy: ruler.cy,
                            startAngle: ruler.angle,
                            startPointerAngle,
                          };
                        }}
                      />
                      <circle
                        cx={side * (RULER_HALF_LEN - 10)}
                        cy={0}
                        r={Math.max(1.1, 1.6 / zoom)}
                        fill={isDark ? '#a5b4fc' : '#4f46e5'}
                        pointerEvents="none"
                      />
                    </g>
                  ))}
                </g>
              )}

              {tool === 'eraser' && !panMode && eraserCursor && (
                <circle
                  cx={eraserCursor.x}
                  cy={eraserCursor.y}
                  r={eraserSize / 2}
                  fill={isDark ? 'rgba(248,113,113,0.18)' : 'rgba(244,63,94,0.14)'}
                  stroke={isDark ? '#fda4af' : '#e11d48'}
                  strokeWidth={Math.max(0.6, 1.1 / zoom)}
                  pointerEvents="none"
                />
              )}
            </svg>
          </div>
          </div>

          {/* Caption below canvas */}
          <p className="pointer-events-none text-[11px] text-slate-500 dark:text-slate-400 text-center">
            {rulerOpen
              ? 'Drag ruler to move, knobs to rotate. Draw along either edge to snap straight.'
              : `Canvas matches the concept formula box size. ${snapEnabled ? 'Snap grid on (12px).' : 'Free placement.'} ${zoom > 1 ? 'Pinch or use Pan to move.' : 'Pinch or tap + to zoom.'}`}
          </p>

          </main>

          {/* Dedicated Docked Inspector Bar BELOW the canvas (never overlaps the diagram) */}
          <div className="shrink-0 min-h-[54px] border-t border-slate-900/10 dark:border-white/12 bg-white/95 dark:bg-slate-900/95 px-3 py-2 flex items-center justify-center">
          {/* Ruler Quick Angle Strip (when Ruler is visible and nothing selected) */}
          {rulerOpen && !selectedEl && tool !== 'eraser' && (
            <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 px-1 inline-flex items-center gap-1">
                <Ruler className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                {ruler.angle}°
              </span>
              <div className="inline-flex items-center gap-0.5 p-0.5 ui-segmented" role="group" aria-label="Ruler angle presets">
                {RULER_PRESET_ANGLES.map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    data-active={ruler.angle === deg}
                    onClick={() => setRuler((prev) => ({ ...prev, angle: deg }))}
                    className="min-h-[28px] px-2 text-[11px] tabular-nums ui-segment cursor-pointer"
                  >
                    {deg}°
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setRuler({
                    cx: DIAGRAM_WIDTH / 2,
                    cy: DIAGRAM_HEIGHT / 2 + 12,
                    angle: 0,
                  })
                }
                className="min-h-[28px] px-2 text-[11px] font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setRulerOpen(false)}
                className="min-h-[28px] px-2 text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 cursor-pointer"
              >
                Hide
              </button>
            </div>
          )}

          {/* Eraser Size Strip (when Eraser tool is active) */}
          {tool === 'eraser' && !selectedEl && (
            <div className="inline-flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Eraser size
              </span>
              <div className="inline-flex items-center gap-0.5 p-0.5 ui-segmented" role="group" aria-label="Eraser size">
                {(
                  [
                    { sz: 6, label: 'Fine' },
                    { sz: 12, label: 'Med' },
                    { sz: 22, label: 'Wide' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.sz}
                    type="button"
                    data-active={eraserSize === opt.sz}
                    onClick={() => setEraserSize(opt.sz)}
                    className="min-h-[30px] px-2.5 text-[11px] ui-segment cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {rulerOpen && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  <Ruler className="w-3.5 h-3.5" />
                  Ruler shields behind
                </span>
              )}
            </div>
          )}

          {/* Default quiet hint row when nothing is selected and no tool strip is active */}
          {!selectedEl && tool !== 'eraser' && !rulerOpen && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
              Tap an element with Select to change color or style.
            </p>
          )}

          {/* Context Style Strip (only when an element is selected) */}
          {selectedEl && selectedEl.t !== 'e' && (
            <div className="w-full max-w-3xl flex flex-wrap items-center justify-between gap-2.5">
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
                        updateSelected((el) => (el.t === 'e' ? el : { ...el, c: c.id }));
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

              {/* Stroke Style Selector (stamps, lines, paths) */}
              {selectedEl.t !== 'x' && (
                <div className="inline-flex items-center gap-0.5 p-0.5 ui-segmented" role="group" aria-label="Stroke style">
                  {(
                    [
                      { d: 0, label: 'Solid' },
                      { d: 1, label: 'Dashed' },
                      { d: 2, label: 'Dotted' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.d}
                      type="button"
                      data-active={selectedEl.d === opt.d}
                      onClick={() =>
                        updateSelected((el) =>
                          el.t === 'x' || el.t === 'e' ? el : { ...el, d: opt.d },
                        )
                      }
                      className="min-h-[30px] px-2 text-[11px] ui-segment cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Text Edit Controls */}
              {selectedEl.t === 'x' && (
                <div className="flex items-center gap-1.5 flex-1 min-w-[160px]">
                  <input
                    type="text"
                    value={selectedEl.s}
                    maxLength={MAX_LABEL_LENGTH}
                    onChange={(e) =>
                      updateSelected(
                        (el) => (el.t === 'x' ? { ...el, s: e.target.value } : el),
                        false,
                      )
                    }
                    className={`flex-1 min-w-0 min-h-[34px] ui-input px-2.5 text-xs ${
                      isLatexDiagramLabel(selectedEl.s) ? 'font-mono font-medium' : 'font-semibold'
                    }`}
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

          </div>
        </div>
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
            icon={MoreHorizontal}
            label="Dotted"
            active={tool === 'dotted'}
            onClick={() => {
              setSelectedId(null);
              setTool('dotted');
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
            icon={Eraser}
            label="Erase"
            active={tool === 'eraser'}
            onClick={() => {
              setSelectedId(null);
              setTool('eraser');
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
            icon={Ruler}
            label="Ruler"
            active={rulerOpen}
            onClick={() => {
              setSelectedId(null);
              setRulerOpen((o) => !o);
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

            <div className="space-y-1.5">
              <input
                type="text"
                autoFocus
                maxLength={MAX_LABEL_LENGTH}
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitTextLabel();
                  }
                }}
                placeholder="e.g. \frac{3R}{8}, v_0, \theta, COM"
                className={`w-full min-h-[44px] ui-input px-3 text-sm ${
                  isLatexDiagramLabel(textDraft) ? 'font-mono font-medium' : 'font-semibold'
                }`}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Supports LaTeX directly (like \frac&#123;3R&#125;&#123;8&#125;, \theta, v_0) or wrapped in $...$
              </p>
            </div>

            {textDraft.trim() && (
              <div className="rounded-xl border border-indigo-600/20 bg-indigo-500/6 dark:border-indigo-400/25 dark:bg-indigo-500/14 px-3 py-2.5 min-h-[46px] flex items-center justify-center overflow-x-auto">
                {isLatexDiagramLabel(textDraft) ? (
                  <DiagramLatexSpan
                    text={textDraft}
                    color={isDark ? '#f1f5f9' : '#0f172a'}
                    fontSize={15}
                  />
                ) : (
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {textDraft}
                  </span>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_LATEX_SNIPPETS.map((snip) => (
                  <button
                    key={snip.label}
                    type="button"
                    onClick={() =>
                      setTextDraft((prev) => (prev ? `${prev}${snip.insert}` : snip.insert).slice(0, MAX_LABEL_LENGTH))
                    }
                    className="min-h-[32px] px-2.5 ui-btn-tonal text-xs font-bold cursor-pointer"
                  >
                    {snip.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_LABEL_TOKENS.map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => setTextDraft((prev) => (prev ? `${prev}${tok}` : tok).slice(0, MAX_LABEL_LENGTH))}
                    className="min-h-[32px] px-2.5 ui-btn-secondary text-xs font-semibold cursor-pointer"
                  >
                    {tok}
                  </button>
                ))}
              </div>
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
