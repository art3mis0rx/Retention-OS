import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  KeyRound,
  Layers,
  RotateCcw,
  Settings,
  Sparkles,
} from 'lucide-react';
import type {
  Concept,
  DrillSession,
  ExamTarget,
  Mistake,
  QuizQuestion,
  StreamId,
} from '../types';
import {
  formatExamLabel,
  getExamMarkingMeta,
  getSubjectsForStream,
} from '../utils/streams';
import {
  GEMINI_API_KEY_PORTAL_URL,
  getStudentApiKey,
  maskApiKey,
} from '../utils/userApiKey';
import { ConceptImages } from './ConceptImages';
import { ConceptDiagram } from './ConceptDiagram';
import { DiagramEditorModal } from './DiagramEditorModal';
import { MathText } from './MathText';

interface DrillViewProps {
  concepts: Concept[];
  mistakes: Mistake[];
  deck: DrillSession | null;
  stream: StreamId;
  examTarget: ExamTarget;
  userUid: string | null;
  isDark?: boolean;
  canEditDiagrams?: boolean;
  onUpdateConceptDiagram?: (id: string, diagram: string) => void;
  onToast?: (msg: string) => void;
  onStartDeck: (mode: 'mixed' | 'traps') => void;
  onRevealDeckCard: () => void;
  onGradeDeckCard: (remembered: boolean) => void;
  onCloseDeck: () => void;
  onSaveQuizTrap: (q: QuizQuestion) => void;
  onOpenSettings: () => void;
}

interface QuizSession {
  questions: QuizQuestion[];
  index: number;
  selectedOption: number | null;
  score: number;
  savedIndices: Record<number, boolean>;
}

function formatScore(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '');
}

export function DrillView({
  concepts,
  mistakes,
  deck,
  stream,
  examTarget,
  userUid,
  isDark = false,
  canEditDiagrams = false,
  onUpdateConceptDiagram,
  onToast,
  onStartDeck,
  onRevealDeckCard,
  onGradeDeckCard,
  onCloseDeck,
  onSaveQuizTrap,
  onOpenSettings,
}: DrillViewProps) {
  const [mode, setMode] = useState<'fc' | 'ai'>('fc');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [quizErrorCode, setQuizErrorCode] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<QuizSession | null>(null);
  const [editingDiagramConcept, setEditingDiagramConcept] = useState<Concept | null>(null);

  const activeMode = deck ? 'fc' : mode;
  const examLabel = formatExamLabel(examTarget);
  const marking = getExamMarkingMeta(stream, examTarget);
  const studentApiKey = getStudentApiKey(userUid);

  async function generateQuiz() {
    const apiKey = getStudentApiKey(userUid);
    if (!apiKey) {
      setQuizErrorCode('MISSING_USER_API_KEY');
      setQuizError(
        'Add your personal Gemini API key in Settings first to generate AI quizzes.',
      );
      return;
    }

    setQuizLoading(true);
    setQuizError(null);
    setQuizErrorCode(null);
    try {
      const res = await fetch('/api/quiz', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gemini-Api-Key': apiKey,
        },
        body: JSON.stringify({
          stream,
          examTarget,
          subjects: getSubjectsForStream(stream),
          concepts: concepts.slice(0, 12).map((c) => ({
            sub: c.sub,
            ch: c.ch,
            t: c.t,
          })),
          traps: mistakes
            .filter((m) => m.sev !== 'FIXED')
            .slice(0, 8)
            .map((m) => ({
              ch: m.ch,
              trap: m.what,
            })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuizErrorCode(typeof data.code === 'string' ? data.code : null);
        throw new Error(data.error || 'Could not generate quiz.');
      }
      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error('Quiz returned no questions.');
      }
      setQuiz({
        questions: data.questions,
        index: 0,
        selectedOption: null,
        score: 0,
        savedIndices: {},
      });
    } catch (err: unknown) {
      setQuizError(
        err instanceof Error ? err.message : 'Unable to reach quiz service.',
      );
    } finally {
      setQuizLoading(false);
    }
  }

  function selectQuizOption(optIdx: number) {
    if (!quiz || quiz.selectedOption !== null) return;
    const isCorrect = optIdx === quiz.questions[quiz.index].ans;
    const delta = isCorrect ? marking.positive : -marking.negative;
    setQuiz({
      ...quiz,
      selectedOption: optIdx,
      score: Math.round((quiz.score + delta) * 100) / 100,
    });
  }

  function nextQuizQuestion() {
    if (!quiz) return;
    setQuiz({
      ...quiz,
      index: quiz.index + 1,
      selectedOption: null,
    });
  }

  function handleSaveTrapFromQuiz() {
    if (!quiz) return;
    const q = quiz.questions[quiz.index];
    onSaveQuizTrap(q);
    setQuiz({
      ...quiz,
      savedIndices: { ...quiz.savedIndices, [quiz.index]: true },
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {deck?.origin === 'mist' ? 'Trap Flashcard Drill' : 'Interleaved Drill'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Train topic recognition by switching chapters on every single card.
          </p>
        </div>

        {!deck && (
          <div
            className="inline-flex items-center gap-1 p-1 ui-segmented"
            role="tablist"
            aria-label="Drill mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'fc'}
              data-active={activeMode === 'fc'}
              onClick={() => setMode('fc')}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs ui-segment whitespace-nowrap cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              Mixed cards
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'ai'}
              data-active={activeMode === 'ai'}
              onClick={() => setMode('ai')}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs ui-segment whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI mixed quiz
            </button>
          </div>
        )}
      </div>

      {/* Mode 1: Mixed Flashcard Deck */}
      {activeMode === 'fc' && (
        <>
          {!deck ? (
            <div className="max-w-2xl liquid-glass p-6 sm:p-8 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Interleaved recall deck
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  5 cards drawn from your concepts and unresolved traps, shuffled across chapters so each question forces you to identify the topic cold—just like the {examLabel} exam.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onStartDeck('mixed')}
                  className="min-h-[44px] inline-flex items-center gap-2 ui-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
                >
                  Start 5-card drill
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartDeck('traps')}
                  className="min-h-[44px] inline-flex items-center gap-2 ui-btn-amber px-4 py-2.5 text-sm font-bold cursor-pointer"
                >
                  Traps only
                </button>
              </div>
            </div>
          ) : deck.i >= deck.it.length ? (
            <div className="max-w-2xl mx-auto liquid-glass p-8 text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-600/30 dark:bg-emerald-500/20 dark:border-emerald-400/35 flex items-center justify-center text-emerald-700 dark:text-emerald-300 mb-4">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {deck.ok} / {deck.it.length} remembered
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Anything you missed is queued as high-priority for your next session.
              </p>
              <button
                type="button"
                onClick={onCloseDeck}
                className="mt-6 min-h-[44px] ui-btn-primary px-6 py-2.5 text-sm font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            (() => {
              const item = deck.it[deck.i];
              const isMistake = item.k === 'm';

              return (
                <div className="max-w-3xl mx-auto space-y-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      Card {deck.i + 1} of {deck.it.length}
                    </span>
                    <button
                      type="button"
                      onClick={onCloseDeck}
                      className="text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white cursor-pointer"
                    >
                      Exit drill
                    </button>
                  </div>

                  <section className="liquid-glass p-6 sm:p-8 space-y-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <span className="ui-accent-text">{item.x.sub}</span>
                      <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                      <span>{item.x.ch}</span>
                      <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                      <span
                        className={
                          isMistake
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }
                      >
                        {isMistake ? 'Trap card' : 'Concept card'}
                      </span>
                    </div>

                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">
                      {isMistake
                        ? `Trap in ${item.x.cn || item.x.ch}`
                        : item.x.t}
                    </h2>

                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {isMistake
                        ? 'What was the trap, and what is your golden rule to avoid it?'
                        : 'Write the core formula and derivation from memory before revealing.'}
                    </p>

                    {!deck.s ? (
                      <button
                        type="button"
                        onClick={onRevealDeckCard}
                        className="min-h-[44px] inline-flex items-center gap-2 ui-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        Reveal answer
                      </button>
                    ) : (
                      <div className="space-y-4">
                        {isMistake ? (
                          <>
                            <div className="rounded-xl liquid-glass-inset p-4 text-sm text-slate-800 dark:text-slate-100">
                              <MathText text={item.x.what} mode="prose" />
                            </div>
                            {item.x.rule && (
                              <div className="rounded-xl border border-emerald-600/25 bg-emerald-500/10 p-4 text-sm font-medium text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/18 dark:text-emerald-100">
                                <span className="font-bold text-emerald-800 dark:text-emerald-200">
                                  Golden rule:{' '}
                                </span>
                                <MathText
                                  text={item.x.rule}
                                  mode="prose"
                                  className="inline"
                                />
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <div className="rounded-xl liquid-glass-inset p-4 font-mono text-sm text-slate-900 dark:text-slate-100 leading-relaxed overflow-x-auto">
                              {item.x.f ? (
                                <MathText text={item.x.f} mode="formula" />
                              ) : (
                                '—'
                              )}
                            </div>
                            {(concepts.find((c) => c.id === item.x.id)?.diagram ?? item.x.diagram) && (
                              <ConceptDiagram
                                diagram={
                                  concepts.find((c) => c.id === item.x.id)?.diagram ?? item.x.diagram
                                }
                                conceptTitle={item.x.t}
                                isDark={isDark}
                                canEdit={canEditDiagrams && Boolean(onUpdateConceptDiagram)}
                                onEdit={() => {
                                  const live = concepts.find((c) => c.id === item.x.id) || item.x;
                                  setEditingDiagramConcept(live);
                                }}
                                onResize={
                                  onUpdateConceptDiagram
                                    ? (serialized) => onUpdateConceptDiagram(item.x.id, serialized)
                                    : undefined
                                }
                              />
                            )}
                            {item.x.h && (
                              <div className="rounded-xl liquid-glass-inset p-4 text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                                <MathText text={item.x.h} mode="prose" />
                              </div>
                            )}
                            <ConceptImages
                              images={item.x.imgs}
                              conceptTitle={item.x.t}
                            />
                          </>
                        )}

                        <div className="grid grid-cols-2 gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => onGradeDeckCard(false)}
                            className="min-h-[48px] ui-btn-danger px-4 py-2.5 text-sm font-bold cursor-pointer"
                          >
                            {isMistake ? 'Still tricky' : 'Missed'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onGradeDeckCard(true)}
                            className="min-h-[48px] ui-btn-emerald px-4 py-2.5 text-sm font-bold cursor-pointer"
                          >
                            {isMistake ? 'Fixed' : 'Got it'}
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                </div>
              );
            })()
          )}
        </>
      )}

      {/* Mode 2: Server-Side Gemini Mixed Quiz (Per-Student Personal API Key) */}
      {activeMode === 'ai' && (
        <div className="max-w-3xl">
          {!quiz && !quizLoading && !quizError && (
            !studentApiKey ? (
              <section className="liquid-glass p-6 sm:p-8 space-y-5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl liquid-glass-inset flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5 ui-accent-text" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Add your personal Gemini API key to generate quizzes
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Each student uses their own Gemini API key for {marking.title} ({marking.schemeLabel}). Generate a free key from Google AI Studio, or paste one you already have in Settings. Your key stays strictly in this browser.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl liquid-glass-inset p-4 space-y-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  <p className="font-bold text-slate-900 dark:text-white">
                    Quick 2-step setup
                  </p>
                  <p>
                    1. Open Google AI Studio to create a personal Gemini API key (skip this step if you already have one).
                  </p>
                  <p>
                    2. Open Settings → <span className="font-semibold">Personal Gemini API key</span> and paste your key to unlock AI quiz generation.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={GEMINI_API_KEY_PORTAL_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] inline-flex items-center gap-2 ui-btn-tonal px-4 py-2.5 text-sm font-bold"
                  >
                    Generate Gemini API key
                    <ExternalLink className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="min-h-[44px] inline-flex items-center gap-2 ui-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                    Paste key in Settings
                  </button>
                </div>
              </section>
            ) : (
              <section className="liquid-glass p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {marking.title}
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {marking.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl liquid-glass-inset px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium">
                    <KeyRound className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    Using your personal API key (
                    <span className="font-mono font-semibold">{maskApiKey(studentApiKey)}</span>)
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="font-bold ui-accent-text hover:opacity-80 transition-opacity cursor-pointer"
                  >
                    Manage in Settings
                  </button>
                </div>

                <button
                  type="button"
                  onClick={generateQuiz}
                  className="min-h-[44px] inline-flex items-center gap-2 ui-btn-tonal px-5 py-2.5 text-sm font-bold cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Generate 5-question quiz
                </button>
              </section>
            )
          )}

          {quizLoading && (
            <section className="liquid-glass p-10 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full ui-breathe-orb animate-breathe" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Crafting interleaved {examLabel} questions from your weak spots...
              </p>
            </section>
          )}

          {quizError && (
            <section className="liquid-glass ring-1 ring-rose-600/30 dark:ring-rose-400/35 p-6 space-y-4">
              <div className="flex items-start gap-3 text-rose-700 dark:text-rose-300">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-bold">Could not generate quiz</h3>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{quizError}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {(quizErrorCode === 'MISSING_USER_API_KEY' ||
                  quizErrorCode === 'INVALID_USER_API_KEY') && (
                  <>
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="min-h-[44px] inline-flex items-center gap-1.5 ui-btn-primary px-4 py-2 text-sm font-bold cursor-pointer"
                    >
                      <Settings className="w-4 h-4" />
                      Open Settings
                    </button>
                    <a
                      href={GEMINI_API_KEY_PORTAL_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center gap-1.5 ui-btn-tonal px-4 py-2 text-sm font-semibold"
                    >
                      Get Gemini API key
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={generateQuiz}
                  className="min-h-[44px] inline-flex items-center gap-1.5 ui-btn-tonal px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuizError(null);
                    setQuizErrorCode(null);
                  }}
                  className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  Back
                </button>
              </div>
            </section>
          )}

          {quiz && quiz.index >= quiz.questions.length && (
            <section className="liquid-glass p-8 text-center space-y-4">
              <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {formatScore(quiz.score)} / {formatScore(quiz.questions.length * marking.positive)}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Scored with {examLabel} marking ({marking.schemeLabel}).
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={generateQuiz}
                  className="min-h-[44px] ui-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
                >
                  Generate another set
                </button>
                <button
                  type="button"
                  onClick={() => setQuiz(null)}
                  className="min-h-[44px] ui-btn-secondary px-5 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </section>
          )}

          {quiz && quiz.index < quiz.questions.length && (() => {
            const q = quiz.questions[quiz.index];
            const answered = quiz.selectedOption !== null;
            const isSaved = !!quiz.savedIndices[quiz.index];

            return (
              <section className="liquid-glass p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>
                    <span className="ui-accent-text font-bold">{q.subject}</span> · {q.chapter}
                  </span>
                  <span>
                    Q{quiz.index + 1}/{quiz.questions.length} · Score: {formatScore(quiz.score)}
                  </span>
                </div>

                <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-relaxed">
                  <MathText text={q.q} mode="prose" />
                </h2>

                <div className="space-y-2.5">
                  {q.opts.map((opt, idx) => {
                    const isCorrect = idx === q.ans;
                    const isChosen = idx === quiz.selectedOption;

                    let btnStyle =
                      'border-slate-900/12 bg-white/60 text-slate-900 hover:bg-white/90 dark:border-white/15 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/18';
                    if (answered) {
                      if (isCorrect) {
                        btnStyle =
                          'border-emerald-600/50 bg-emerald-500/15 text-emerald-900 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-100';
                      } else if (isChosen) {
                        btnStyle =
                          'border-rose-600/50 bg-rose-500/15 text-rose-900 dark:border-rose-400/50 dark:bg-rose-500/20 dark:text-rose-100';
                      } else {
                        btnStyle =
                          'border-slate-900/8 bg-white/30 text-slate-400 dark:border-white/8 dark:bg-white/4 dark:text-slate-500';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={answered}
                        onClick={() => selectQuizOption(idx)}
                        className={`min-h-[48px] w-full text-left rounded-xl border px-4 py-3 text-sm font-medium transition-colors flex items-start gap-3 ${
                          answered ? 'cursor-default' : 'cursor-pointer'
                        } ${btnStyle}`}
                      >
                        <span className="font-bold shrink-0">{'ABCD'[idx]}.</span>
                        <MathText text={opt} mode="prose" className="min-w-0 flex-1" />
                      </button>
                    );
                  })}
                </div>

                {answered && (
                  <div className="space-y-3 pt-2">
                    <div className="rounded-xl liquid-glass-inset p-4 text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                      <div className="text-xs font-bold ui-accent-text mb-1">
                        Step-by-step solution
                      </div>
                      <MathText text={q.sol} mode="prose" />
                    </div>

                    <div className="rounded-xl border border-amber-600/25 bg-amber-500/12 p-4 text-sm text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/18 dark:text-amber-100 leading-relaxed">
                      <div className="text-xs font-bold text-amber-800 dark:text-amber-200 mb-1">
                        Trap warning
                      </div>
                      <MathText text={q.trap} mode="prose" />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={handleSaveTrapFromQuiz}
                        className={`min-h-[44px] px-4 py-2 text-sm font-semibold ${
                          isSaved
                            ? 'ui-btn-emerald cursor-default'
                            : 'ui-btn-amber cursor-pointer'
                        }`}
                      >
                        {isSaved ? 'Saved to Trap Diary' : 'Log this trap'}
                      </button>

                      <button
                        type="button"
                        onClick={nextQuizQuestion}
                        className="min-h-[44px] inline-flex items-center gap-1.5 ui-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
                      >
                        {quiz.index + 1 >= quiz.questions.length ? 'See score' : 'Next question'}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            );
          })()}
        </div>
      )}

      {editingDiagramConcept && onUpdateConceptDiagram && (
        <DiagramEditorModal
          initialDiagram={
            concepts.find((c) => c.id === editingDiagramConcept.id)?.diagram ??
            editingDiagramConcept.diagram
          }
          conceptTitle={editingDiagramConcept.t}
          isDark={isDark}
          onSave={(serialized) => {
            onUpdateConceptDiagram(editingDiagramConcept.id, serialized);
            setEditingDiagramConcept(null);
          }}
          onClose={() => setEditingDiagramConcept(null)}
          onToast={onToast || (() => {})}
        />
      )}
    </div>
  );
}
