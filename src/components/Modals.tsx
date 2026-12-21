import { useEffect, useRef, useState } from 'react';
import { Calendar, Download, ImagePlus, Minus, PenTool, Plus, Trash2, Upload, X } from 'lucide-react';
import type {
  AppState,
  BacklogEntry,
  Concept,
  MistakeCategory,
  StreamId,
  Subject,
  TrapPrefill,
} from '../types';
import {
  SUBJECTS,
  emptySubjectCounts,
  formatTimer,
  normalizeBacklogEntries,
  normalizePrefs,
  playChime,
  sumSubjectCounts,
  todayISO,
} from '../utils/scheduler';
import { getStreamConfig, getSubjectsForStream } from '../utils/streams';
import {
  MAX_CONCEPT_IMAGES,
  compressConceptImage,
  type BackupPhotoConceptLike,
} from '../utils/image';
import { hasMathMarkup } from '../utils/math';
import { MathText } from './MathText';
import { ConceptDiagram } from './ConceptDiagram';
import { DiagramEditorModal } from './DiagramEditorModal';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, subtitle, onClose, children }: ModalShellProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto liquid-glass-strong ui-modal-sheet p-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface CaptureConceptModalProps {
  stream: StreamId;
  isDark?: boolean;
  canUseDiagrams?: boolean;
  defaultSubject?: Subject;
  defaultChapter?: string;
  onOpenFormulaGuide?: () => void;
  onClose: () => void;
  onSave: (payload: {
    sub: Subject;
    ch: string;
    t: string;
    f: string;
    h: string;
    imgs?: string[];
    diagram?: string;
  }) => void;
  onToast: (msg: string) => void;
}

export function CaptureConceptModal({
  stream,
  isDark = false,
  canUseDiagrams = false,
  defaultSubject,
  defaultChapter = '',
  onOpenFormulaGuide,
  onClose,
  onSave,
  onToast,
}: CaptureConceptModalProps) {
  const streamConfig = getStreamConfig(stream);
  const availableSubjects = streamConfig.subjects;
  const initialSub: Subject =
    defaultSubject && availableSubjects.includes(defaultSubject)
      ? defaultSubject
      : availableSubjects[0];
  const [sub, setSub] = useState<Subject>(initialSub);
  const [ch, setCh] = useState(defaultChapter);
  const [t, setT] = useState('');
  const [f, setF] = useState('');
  const [h, setH] = useState('');
  const [imgs, setImgs] = useState<string[]>([]);
  const [diagram, setDiagram] = useState('');
  const [diagramEditorOpen, setDiagramEditorOpen] = useState(false);
  const [processingImgs, setProcessingImgs] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const imgInputRef = useRef<HTMLInputElement>(null);

  const addImageFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter((file) =>
      file.type.startsWith('image/'),
    );
    if (!fileArray.length) {
      onToast('Please choose an image file');
      return;
    }

    const remaining = MAX_CONCEPT_IMAGES - imgs.length;
    if (remaining <= 0) {
      onToast(`You can attach up to ${MAX_CONCEPT_IMAGES} images`);
      return;
    }

    const toProcess = fileArray.slice(0, remaining);
    if (fileArray.length > remaining) {
      onToast(`Attached first ${remaining} image${remaining === 1 ? '' : 's'} (max ${MAX_CONCEPT_IMAGES})`);
    }

    setProcessingImgs(true);
    try {
      const compressed = await Promise.all(
        toProcess.map((file) => compressConceptImage(file)),
      );
      setImgs((prev) => [...prev, ...compressed].slice(0, MAX_CONCEPT_IMAGES));
    } catch {
      onToast('Could not process one of the images');
    } finally {
      setProcessingImgs(false);
      if (imgInputRef.current) {
        imgInputRef.current.value = '';
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLFormElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const pastedImages = items
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
    if (pastedImages.length > 0) {
      e.preventDefault();
      void addImageFiles(pastedImages);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!t.trim()) {
      onToast('Name the concept first');
      return;
    }
    onSave({
      sub,
      ch: ch.trim() || 'General',
      t: t.trim(),
      f,
      h,
      imgs: imgs.length > 0 ? imgs : undefined,
      diagram: diagram || undefined,
    });
  };

  return (
    <ModalShell
      title="Capture while it is fresh"
      subtitle="Under 30 seconds. Your own words beat copied lecture notes."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} onPaste={handlePaste} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Subject
            </label>
            <select
              value={sub}
              onChange={(e) => setSub(e.target.value as Subject)}
              className="w-full min-h-[44px] ui-input px-3 text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              {availableSubjects.map((s) => (
                <option
                  key={s}
                  value={s}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Chapter
            </label>
            <input
              list="stream-chapters-datalist"
              value={ch}
              onChange={(e) => setCh(e.target.value)}
              placeholder={`e.g. ${streamConfig.chapters[0] || 'Core chapter'}`}
              className="w-full min-h-[44px] ui-input px-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
            <datalist id="stream-chapters-datalist">
              {streamConfig.chapters.map((chapter) => (
                <option key={chapter} value={chapter} />
              ))}
            </datalist>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Concept
          </label>
          <input
            value={t}
            onChange={(e) => setT(e.target.value)}
            placeholder={`e.g. ${streamConfig.sampleConcepts[0]?.t || 'Key topic or rule'}`}
            autoFocus
            className="w-full min-h-[44px] ui-input px-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {streamConfig.formulaLabel} · supports LaTeX
            </label>
            <div className="flex items-center gap-3">
              {canUseDiagrams && (
                <button
                  type="button"
                  onClick={() => setDiagramEditorOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold ui-accent-text hover:opacity-80 transition-opacity whitespace-nowrap cursor-pointer"
                >
                  <PenTool className="w-3 h-3" />
                  {diagram ? 'Edit diagram' : 'Draw diagram'}
                </button>
              )}
              {onOpenFormulaGuide && (
                <button
                  type="button"
                  onClick={onOpenFormulaGuide}
                  className="text-[11px] font-bold ui-accent-text hover:opacity-80 transition-opacity whitespace-nowrap cursor-pointer"
                >
                  Symbol dictionary
                </button>
              )}
            </div>
          </div>
          <textarea
            value={f}
            onChange={(e) => setF(e.target.value)}
            placeholder={streamConfig.formulaPlaceholder}
            className="w-full min-h-[80px] ui-input p-3 font-mono text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
          {hasMathMarkup(f, true) && (
            <div className="mt-2 rounded-xl border border-indigo-600/25 bg-indigo-500/8 dark:border-indigo-400/30 dark:bg-indigo-500/18 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100">
              <div className="text-[11px] font-bold ui-accent-text mb-1">
                Formula preview
              </div>
              <MathText text={f} mode="formula" />
            </div>
          )}
          {diagram && (
            <div className="mt-2.5 space-y-1.5">
              <ConceptDiagram
                diagram={diagram}
                conceptTitle={t.trim() || 'Concept diagram'}
                isDark={isDark}
                label="JEE vector diagram"
                canEdit={canUseDiagrams}
                onEdit={() => setDiagramEditorOpen(true)}
                onResize={(serialized) => setDiagram(serialized)}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setDiagram('')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:text-rose-800 dark:text-rose-300 dark:hover:text-rose-200 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove diagram
                </button>
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            {streamConfig.hintLabel} · use $...$ for inline LaTeX
          </label>
          <textarea
            value={h}
            onChange={(e) => setH(e.target.value)}
            placeholder={streamConfig.hintPlaceholder}
            className="w-full min-h-[64px] ui-input p-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
          {hasMathMarkup(h, false) && (
            <div className="mt-2 rounded-xl liquid-glass-inset px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100">
              <MathText text={h} mode="prose" />
            </div>
          )}
        </div>

        {/* Optional Image Attachment */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Diagrams or note photos · optional
            </label>
            {imgs.length > 0 && (
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                {imgs.length} / {MAX_CONCEPT_IMAGES}
              </span>
            )}
          </div>

          <input
            ref={imgInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              if (e.target.files?.length) {
                void addImageFiles(e.target.files);
              }
            }}
            className="hidden"
          />

          {imgs.length < MAX_CONCEPT_IMAGES && (
            <button
              type="button"
              disabled={processingImgs}
              onClick={() => imgInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  void addImageFiles(e.dataTransfer.files);
                }
              }}
              className={`w-full min-h-[56px] rounded-xl border border-dashed px-4 py-3 flex items-center justify-center gap-2.5 text-sm font-medium transition-colors cursor-pointer ${
                isDragging
                  ? 'border-indigo-600 bg-indigo-500/12 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-100'
                  : 'border-slate-900/20 bg-white/45 text-slate-600 hover:border-indigo-500/60 hover:text-slate-950 hover:bg-white/75 dark:border-white/20 dark:bg-white/6 dark:text-slate-300 dark:hover:border-indigo-400/60 dark:hover:text-white dark:hover:bg-white/12'
              }`}
            >
              <ImagePlus className="w-4 h-4 ui-accent-text shrink-0" />
              <span>
                {processingImgs
                  ? 'Optimizing image...'
                  : 'Add image, drop here, or paste screenshot'}
              </span>
            </button>
          )}

          {imgs.length > 0 && (
            <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {imgs.map((src, idx) => (
                <div
                  key={idx}
                  className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-900/12 bg-white/60 dark:border-white/15 dark:bg-white/10"
                >
                  <img
                    src={src}
                    alt={`Attached preview ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setImgs((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove image ${idx + 1}`}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-slate-900/80 border border-white/20 flex items-center justify-center text-white hover:bg-rose-600 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={processingImgs}
            className="min-h-[44px] ui-btn-primary px-5 py-2 text-sm font-bold disabled:opacity-60 cursor-pointer"
          >
            Save · start 1-3-7-21 schedule
          </button>
        </div>
      </form>
      {diagramEditorOpen && (
        <DiagramEditorModal
          initialDiagram={diagram || undefined}
          conceptTitle={t.trim() || undefined}
          isDark={isDark}
          onSave={(serialized) => {
            setDiagram(serialized);
            setDiagramEditorOpen(false);
            onToast(serialized ? 'Diagram attached' : 'Diagram cleared');
          }}
          onClose={() => setDiagramEditorOpen(false)}
          onToast={onToast}
        />
      )}
    </ModalShell>
  );
}

interface ReplayModalProps {
  concept: Concept;
  reminderTime: string;
  replaySound?: boolean;
  onUpdateReminderTime: (time: string) => void;
  onExportConceptCalendar: (id: string) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function ReplayModal({
  concept,
  reminderTime,
  replaySound = true,
  onUpdateReminderTime,
  onExportConceptCalendar,
  onClose,
  onToast,
}: ReplayModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(120);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          if (replaySound) playChime();
          onToast('2-minute mental replay complete');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, replaySound, onToast]);

  return (
    <ModalShell
      title="Now lock it in"
      subtitle="Close your eyes and replay the concept slowly. Breathe with the circle."
      onClose={onClose}
    >
      <div className="space-y-5 text-center">
        <p className="text-sm font-bold ui-accent-text">
          {concept.t}
        </p>

        <div className="py-3">
          <div className="w-28 h-28 mx-auto rounded-full ui-breathe-orb animate-breathe" />
        </div>

        <div className="text-4xl font-extrabold tabular-nums ui-timer-text">
          {formatTimer(secondsLeft)}
        </div>

        <div className="text-left space-y-2 pt-1">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Remind me at
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="time"
              value={reminderTime}
              onChange={(e) => onUpdateReminderTime(e.target.value)}
              className="min-h-[44px] flex-1 ui-input px-3 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
            />
            <button
              type="button"
              onClick={() => onExportConceptCalendar(concept.id)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 ui-btn-tonal px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Calendar className="w-4 h-4" />
              Add 1-3-7-21 to Google Calendar
            </button>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            Done
          </button>
          <button
            type="button"
            onClick={() => {
              if (secondsLeft === 0) setSecondsLeft(120);
              setRunning((r) => !r);
            }}
            className="min-h-[44px] ui-btn-primary px-5 py-2 text-sm font-bold cursor-pointer"
          >
            {running ? 'Pause replay' : 'Start 2-minute replay'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

interface LogTrapModalProps {
  stream: StreamId;
  prefill?: TrapPrefill;
  defaultSubject?: Subject;
  onClose: () => void;
  onSave: (payload: {
    sub: Subject;
    ch: string;
    cn: string;
    cat: MistakeCategory;
    what: string;
    rule: string;
  }) => void;
  onToast: (msg: string) => void;
}

export function LogTrapModal({
  stream,
  prefill,
  defaultSubject,
  onClose,
  onSave,
  onToast,
}: LogTrapModalProps) {
  const streamConfig = getStreamConfig(stream);
  const availableSubjects = streamConfig.subjects;
  const availableCategories = streamConfig.mistakeCategories;
  const initialSub: Subject =
    prefill?.sub && availableSubjects.includes(prefill.sub)
      ? prefill.sub
      : defaultSubject && availableSubjects.includes(defaultSubject)
        ? defaultSubject
        : availableSubjects[0];
  const initialCat: MistakeCategory =
    prefill?.cat && availableCategories.includes(prefill.cat)
      ? prefill.cat
      : availableCategories[0];

  const [sub, setSub] = useState<Subject>(initialSub);
  const [ch, setCh] = useState(prefill?.ch || '');
  const [cn, setCn] = useState(prefill?.cn || '');
  const [cat, setCat] = useState<MistakeCategory>(initialCat);
  const [what, setWhat] = useState('');
  const [rule, setRule] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!what.trim()) {
      onToast('Describe what went wrong');
      return;
    }
    onSave({
      sub,
      ch: ch.trim() || 'General',
      cn: cn.trim(),
      cat,
      what: what.trim(),
      rule: rule.trim(),
    });
  };

  return (
    <ModalShell
      title="Log a trap"
      subtitle="Turn every wrong answer into an explicit rule you will not repeat."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Subject
            </label>
            <select
              value={sub}
              onChange={(e) => setSub(e.target.value as Subject)}
              className="w-full min-h-[44px] ui-input px-3 text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              {availableSubjects.map((s) => (
                <option
                  key={s}
                  value={s}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Chapter
            </label>
            <input
              list="stream-chapters-datalist-trap"
              value={ch}
              onChange={(e) => setCh(e.target.value)}
              placeholder={`e.g. ${streamConfig.chapters[0] || 'Core chapter'}`}
              className="w-full min-h-[44px] ui-input px-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
            <datalist id="stream-chapters-datalist-trap">
              {streamConfig.chapters.map((chapter) => (
                <option key={chapter} value={chapter} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Concept
            </label>
            <input
              value={cn}
              onChange={(e) => setCn(e.target.value)}
              placeholder={`e.g. ${streamConfig.sampleMistake.cn}`}
              className="w-full min-h-[44px] ui-input px-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Trap type
            </label>
            <select
              value={cat}
              onChange={(e) => setCat(e.target.value as MistakeCategory)}
              className="w-full min-h-[44px] ui-input px-3 text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              {availableCategories.map((c) => (
                <option
                  key={c}
                  value={c}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            What went wrong · supports $LaTeX$ &amp; MathML
          </label>
          <textarea
            value={what}
            onChange={(e) => setWhat(e.target.value)}
            autoFocus
            placeholder={`e.g. ${streamConfig.sampleMistake.what}`}
            className="w-full min-h-[84px] ui-input p-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
          {hasMathMarkup(what, false) && (
            <div className="mt-2 rounded-xl liquid-glass-inset px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100">
              <MathText text={what} mode="prose" />
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Golden rule
          </label>
          <textarea
            value={rule}
            onChange={(e) => setRule(e.target.value)}
            placeholder="What check prevents this next time?"
            className="w-full min-h-[64px] ui-input p-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
          {hasMathMarkup(rule, false) && (
            <div className="mt-2 rounded-xl border border-emerald-600/25 bg-emerald-500/10 dark:border-emerald-400/30 dark:bg-emerald-500/18 px-3.5 py-2.5 text-sm text-emerald-900 dark:text-emerald-100">
              <MathText text={rule} mode="prose" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] ui-btn-primary px-5 py-2 text-sm font-bold cursor-pointer"
          >
            Save trap
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface ForgotPromptModalProps {
  concept: Concept;
  onLogTrap: () => void;
  onSkip: () => void;
}

export function ForgotPromptModal({
  concept,
  onLogTrap,
  onSkip,
}: ForgotPromptModalProps) {
  return (
    <ModalShell
      title="Log what you forgot?"
      subtitle={`A one-line trap note on "${concept.t}" makes it far less likely to repeat.`}
      onClose={onSkip}
    >
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onSkip}
          className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer"
        >
          Skip
        </button>
        <button
          type="button"
          onClick={onLogTrap}
          className="min-h-[44px] ui-btn-amber px-5 py-2 text-sm font-bold cursor-pointer"
        >
          Log trap note
        </button>
      </div>
    </ModalShell>
  );
}

interface DataBackupModalProps {
  state: AppState;
  onExportJSON: () => void;
  onImportJSON: (data: AppState) => void;
  onImportPhotosOnly: (backupConcepts: BackupPhotoConceptLike[]) => void;
  onClearAll: () => void;
  onLoadSample: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function DataBackupModal({
  state,
  onExportJSON,
  onImportJSON,
  onImportPhotosOnly,
  onClearAll,
  onLoadSample,
  onClose,
  onToast,
}: DataBackupModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const photoFileRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.c) || !Array.isArray(parsed.m)) {
          throw new Error('Invalid format');
        }
        onImportJSON({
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
            ...(SUBJECTS.includes(parsed.st?.lastSub)
              ? { lastSub: parsed.st.lastSub as Subject }
              : {}),
            ...(typeof parsed.st?.lastCh === 'string' && parsed.st.lastCh.trim()
              ? { lastCh: parsed.st.lastCh.trim() }
              : {}),
          },
          rt: parsed.rt || '20:00',
          prefs: normalizePrefs(parsed.prefs),
        });
        onClose();
      } catch {
        onToast('Invalid backup file');
      }
    };
    reader.readAsText(file);
  };

  const handlePhotosOnlyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.c)) {
          throw new Error('Invalid format');
        }
        onImportPhotosOnly(parsed.c as BackupPhotoConceptLike[]);
      } catch {
        onToast('Invalid backup file');
      } finally {
        if (photoFileRef.current) photoFileRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <ModalShell
      title="Data & Backup"
      subtitle="Your concepts, review history, traps, and backlog logs are saved locally in this browser."
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="rounded-xl liquid-glass-inset p-4 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums flex flex-wrap items-center justify-between gap-2">
          <span>{state.c.length} concepts</span>
          <span>{state.m.length} traps</span>
          <span>{state.bl.length} backlog logs</span>
          <span>{Object.keys(state.log).length} active days</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onExportJSON}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-primary px-4 py-2 text-sm font-bold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-secondary px-4 py-2 text-sm font-bold cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => photoFileRef.current?.click()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-tonal px-4 py-2 text-sm font-bold cursor-pointer"
          >
            <ImagePlus className="w-4 h-4" />
            Import photos only from JSON
          </button>
          <input
            ref={photoFileRef}
            type="file"
            accept=".json,application/json"
            onChange={handlePhotosOnlyChange}
            className="hidden"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Adds only matching Vault diagram photos onto this device—leaves all other data untouched.
          </p>
        </div>

        <div className="pt-2 border-t border-slate-900/10 dark:border-white/12 flex flex-wrap items-center justify-between gap-3">
          {state.c.length === 0 && state.m.length === 0 && (
            <button
              type="button"
              onClick={() => {
                onLoadSample();
                onClose();
              }}
              className="min-h-[40px] ui-btn-tonal px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Restore sample data
            </button>
          )}

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[40px] ui-btn-danger px-4 py-2 text-xs font-semibold cursor-pointer ml-auto"
            >
              Clear all data
            </button>
          ) : (
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                  onClose();
                }}
                className="min-h-[40px] ui-btn-danger-solid px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Confirm erase
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] ui-btn-secondary px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

interface BacklogCheckinModalProps {
  entries: BacklogEntry[];
  stream: StreamId;
  isDailyAuto: boolean;
  onSave: (bySub: Partial<Record<Subject, number>>, note: string) => void;
  onSkip: () => void;
}

export function BacklogCheckinModal({
  entries,
  stream,
  isDailyAuto,
  onSave,
  onSkip,
}: BacklogCheckinModalProps) {
  const today = todayISO();
  const streamSubjects = getSubjectsForStream(stream);
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const todayEntry = sorted.find((e) => e.date === today);
  const previousEntry = sorted
    .filter((e) => e.date < today)
    .slice(-1)[0];

  const baseCounts = emptySubjectCounts(streamSubjects);
  const sourceEntry = todayEntry || previousEntry;
  const initialCounts: Partial<Record<Subject, number>> = { ...baseCounts };
  if (sourceEntry?.bySub) {
    for (const sub of streamSubjects) {
      if (typeof sourceEntry.bySub[sub] === 'number') {
        initialCounts[sub] = sourceEntry.bySub[sub];
      }
    }
  }

  const [counts, setCounts] = useState<Partial<Record<Subject, number>>>(initialCounts);
  const [note, setNote] = useState(todayEntry?.note || '');

  const total = sumSubjectCounts(counts);
  const delta = previousEntry ? total - previousEntry.total : null;

  const updateCount = (sub: Subject, nextVal: number) => {
    const safe = Number.isFinite(nextVal) ? Math.max(0, Math.min(999, Math.round(nextVal))) : 0;
    setCounts((prev) => ({ ...prev, [sub]: safe }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(counts, note.trim());
  };

  return (
    <ModalShell
      title={isDailyAuto ? 'Daily backlog check-in' : 'Update today’s backlog'}
      subtitle="How much backlog do you have today, and in which subjects? Counts are pre-filled from your last check-in."
      onClose={onSkip}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Live total summary */}
        <div className="rounded-xl liquid-glass-inset px-4 py-3 flex flex-wrap items-center justify-between gap-2 tabular-nums">
          <div>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Today’s total backlog
            </span>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              {total}{' '}
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                topics / lectures
              </span>
            </div>
          </div>
          {delta !== null && (
            <div
              className={`text-xs font-bold ${
                delta < 0
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : delta > 0
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {delta < 0
                ? `↓ ${Math.abs(delta)} less than last check-in`
                : delta > 0
                  ? `↑ +${delta} more than last check-in`
                  : 'Same as last check-in'}
            </div>
          )}
        </div>

        {/* Per-subject inputs */}
        <div className="space-y-2.5">
          {streamSubjects.map((sub) => {
            const val = counts[sub] || 0;
            return (
              <div
                key={sub}
                className="flex items-center justify-between gap-3 rounded-xl liquid-glass-inset px-3.5 py-2.5"
              >
                <label
                  htmlFor={`backlog-input-${sub}`}
                  className="text-sm font-bold text-slate-900 dark:text-white"
                >
                  {sub}
                </label>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={val <= 0}
                    onClick={() => updateCount(sub, val - 1)}
                    aria-label={`Decrease ${sub} backlog`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    id={`backlog-input-${sub}`}
                    type="number"
                    min={0}
                    max={999}
                    inputMode="numeric"
                    value={val}
                    onChange={(e) => updateCount(sub, parseInt(e.target.value || '0', 10))}
                    className="w-16 min-h-[40px] ui-input text-center text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => updateCount(sub, val + 1)}
                    aria-label={`Increase ${sub} backlog`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional Note */}
        <div>
          <label
            htmlFor="backlog-note-input"
            className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
          >
            Quick note · optional
          </label>
          <input
            id="backlog-note-input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Cleared 2 chapters, added 1 revision topic"
            className="w-full min-h-[44px] ui-input px-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onSkip}
            className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            {isDailyAuto ? 'Skip for today' : 'Cancel'}
          </button>
          <button
            type="submit"
            className="min-h-[44px] ui-btn-primary px-5 py-2 text-sm font-bold cursor-pointer"
          >
            Save backlog check-in
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
