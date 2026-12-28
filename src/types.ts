export type StreamId =
  | 'class-9'
  | 'class-10'
  | 'science-pcm'
  | 'science-pcb'
  | 'science-pcmb'
  | 'commerce'
  | 'humanities'
  | 'general';

export type Subject =
  | 'Physics'
  | 'Physical Chem'
  | 'Organic Chem'
  | 'Inorganic Chem'
  | 'Chemistry'
  | 'Science'
  | 'Maths'
  | 'Biology'
  | 'Social Science'
  | 'Hindi'
  | 'Accountancy'
  | 'Economics'
  | 'Business Studies'
  | 'Commercial Law'
  | 'Applied Maths'
  | 'History'
  | 'Political Science'
  | 'Geography'
  | 'English'
  | 'Quantitative Aptitude'
  | 'Logical Reasoning'
  | 'Verbal & English'
  | 'General Awareness'
  | 'Core Domain';

export type ExamTarget =
  | 'JEE Main'
  | 'JEE Advanced'
  | 'Both'
  | 'BITSAT / Engineering'
  | 'NEET UG'
  | 'IAT / IISER'
  | 'CA Foundation'
  | 'CA Intermediate'
  | 'CS / CMA'
  | 'IPM / BBA'
  | 'CLAT / Law'
  | 'CUET (Science)'
  | 'CUET (Biology)'
  | 'CUET (Commerce)'
  | 'CUET (Humanities)'
  | 'UPSC / Civil Services'
  | 'NDA / Defence'
  | 'SSC / Banking'
  | 'CAT / MBA'
  | 'Class 9 Finals'
  | 'Class 10 Boards'
  | 'Foundation (JEE/NEET)'
  | 'Olympiad / NTSE'
  | 'Class 11 Finals'
  | 'Class 12 Boards'
  | 'Other Exam';

export type MistakeCategory =
  | 'Formula forgotten'
  | 'Sign / unit trap'
  | 'Calculation slip'
  | 'Misread question'
  | 'No derivation clarity'
  | 'Rule / section forgotten'
  | 'Format / journal trap'
  | 'Concept / date mix-up';

export type Severity = 'HIGH' | 'MED' | 'FIXED';

export type ViewId =
  | 'home'
  | 'vault'
  | 'chapters'
  | 'mist'
  | 'backlog'
  | 'drill'
  | 'play'
  | 'formulas'
  | 'developer'
  | 'about'
  | 'settings';

export type AccessStatus = 'pending' | 'approved' | 'rejected' | 'blocked';

export interface AccessControlRecord {
  uid: string;
  email: string;
  displayName: string;
  stream: StreamId;
  examTarget: ExamTarget;
  overrideVersion: number;
  storageQuotaKb: number; // Developer-controlled cloud storage cap in KB (0 = local-only / paused, default 5120 = 5 MB)
  note: string;
  status: AccessStatus;
  blockReason: string;
  reviewedBy: string;
  createdAtMs: number | null;
  updatedAtMs: number | null;
}

export type DeveloperMessageType = 'message' | 'bug' | 'suggestion';
export type DeveloperMessageStatus = 'OPEN' | 'REVIEWED' | 'RESOLVED';

export interface DeveloperMessageRecord {
  id: string;
  ownerId: string;
  senderEmail: string;
  senderName: string;
  type: DeveloperMessageType;
  title: string;
  body: string;
  status: DeveloperMessageStatus;
  adminReply: string;
  createdAtMs: number | null;
  updatedAtMs: number | null;
}

export type DeveloperAnnouncementScope = 'all' | 'stream' | 'user';
export type DeveloperAnnouncementPriority = 'info' | 'important' | 'urgent';

export interface DeveloperAnnouncementRecord {
  id: string;
  senderUid: string;
  senderName: string;
  targetScope: DeveloperAnnouncementScope;
  targetStream: StreamId | '';
  targetUid: string;
  targetName: string;
  targetEmail: string;
  priority: DeveloperAnnouncementPriority;
  title: string;
  body: string;
  active: boolean;
  createdAtMs: number | null;
  updatedAtMs: number | null;
}

export interface AnnouncementReadRecord {
  uid: string;
  displayName: string;
  email: string;
  stream: StreamId;
  readAtMs: number | null;
}

export interface WidgetFeedRecord {
  token: string;
  ownerId: string;
  total: number;
  date: string;
  streamLabel: string;
  bySub: Partial<Record<Subject, number>>;
  topSubject: Subject | '';
  topCount: number;
  history: Array<{ date: string; total: number }>;
  subHistory?: Array<{ date: string; bySub: Partial<Record<Subject, number>> }>;
  createdAtMs: number | null;
  updatedAtMs: number | null;
}

export type ThemeMode = 'light' | 'dark';
export type UiStyle =
  | 'material-you'
  | 'liquid-glass'
  | 'paper-editorial'
  | 'nordic-slate'
  | 'obsidian-focus'
  | 'crimson-atelier';

export type MaterialSeedId =
  | 'terracotta'
  | 'indigo'
  | 'sage'
  | 'ocean'
  | 'plum'
  | 'amber'
  | 'crimson'
  | 'cobalt'
  | 'forest'
  | 'monochrome';

export type MaterialContrastMode = 'standard' | 'medium' | 'high';
export type MaterialControlShape = 'rounded' | 'pill';

export interface MaterialYouConfig {
  seed: MaterialSeedId;
  cornerRadius: number; // 10 to 28 px (default: 20)
  tonalElevation: number; // 0 to 100 % (default: 60)
  contrast: MaterialContrastMode; // default: 'standard'
  controlShape: MaterialControlShape; // default: 'rounded'
}

export type GlassPresetId =
  | 'diamond'
  | 'sapphire'
  | 'quartz'
  | 'frosted'
  | 'prism'
  | 'custom';

export interface GlassConfig {
  preset: GlassPresetId;
  refractionScale: number; // 0 to 24 (Diamond default: 8)
  blur: number; // 0 to 20 px (Diamond default: 0)
  saturation: number; // 100 to 220 % (Diamond default: 134)
  tintOpacity: number; // 0.08 to 0.85 (Diamond default: 0.35)
  borderOpacity: number; // 0.05 to 0.75 (Diamond default: 0.28)
  radius: number; // 10 to 32 px (Diamond default: 22)
  gridOpacity: number; // 0 to 1 (default: 1)
  useRefraction: boolean; // default: true
}

export interface UserPreferences {
  dailyGoal: number;
  stream: StreamId;
  defaultSubject: Subject;
  backlogAutoPrompt: boolean;
  replaySound: boolean;
  examTarget: ExamTarget;
  examDate: string; // YYYY-MM-DD or ''
  theme: ThemeMode;
  uiStyle: UiStyle;
  glass: GlassConfig;
  materialYou: MaterialYouConfig;
}

export interface Concept {
  id: string;
  sub: Subject;
  ch: string;
  t: string;
  f: string;
  h: string;
  k: number; // 0: Day 1, 1: Day 3, 2: Day 7, 3: Day 21, 4: Mastered
  lr: string; // last reviewed YYYY-MM-DD
  due: string; // next due YYYY-MM-DD or '' if mastered
  rc: number; // forgot count
  doneAt?: string; // YYYY-MM-DD date when 1-3-7-21 cycle was completed
  diagram?: string; // optional compact vector diagram JSON (<= 8192 UTF-8 bytes, cloud-synced)
  imgs?: string[]; // optional attached diagram/note image data URLs
}

export interface Mistake {
  id: string;
  sub: Subject;
  ch: string;
  cn: string;
  cat: MistakeCategory;
  what: string;
  rule: string;
  sev: Severity;
}

export interface BacklogEntry {
  date: string; // YYYY-MM-DD
  bySub: Partial<Record<Subject, number>>;
  total: number;
  note?: string;
}

export interface AppState {
  sample: number;
  c: Concept[];
  m: Mistake[];
  bl: BacklogEntry[];
  log: Record<string, number>;
  st: {
    streak: number;
    last: string;
    lm: string;
    lb?: string; // last daily backlog check-in or skip YYYY-MM-DD
    lastSub?: Subject; // last captured concept subject
    lastCh?: string; // last captured concept chapter
  };
  rt: string; // reminder time HH:mm
  prefs: UserPreferences;
}

export interface QuizQuestion {
  subject: string;
  chapter: string;
  q: string;
  opts: string[];
  ans: number;
  sol: string;
  trap: string;
}

export interface ReviewSession {
  q: string[];
  i: number;
  ph: 0 | 1;
  n: number;
}

export type DrillItem =
  | { k: 'c'; x: Concept }
  | { k: 'm'; x: Mistake };

export interface DrillSession {
  it: DrillItem[];
  i: number;
  s: boolean;
  ok: number;
  origin: 'mist' | 'drill';
}

export interface TrapPrefill {
  sub?: Subject;
  ch?: string;
  cn?: string;
  cat?: MistakeCategory;
}
