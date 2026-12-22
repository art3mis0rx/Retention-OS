export type ChangelogTag = 'New' | 'Improved' | 'Fixed';

export interface ChangelogItem {
  tag: ChangelogTag;
  text: string;
}

export interface ChangelogRelease {
  version: string;
  title: string;
  summary: string;
  items: ChangelogItem[];
}

/**
 * Single source of truth for the About page "What's New" section.
 * Keep the newest release first and add an entry whenever a new update ships.
 */
export const CHANGELOG: ChangelogRelease[] = [
  {
    version: '2.4',
    title: 'Chapter-wise Revision & Automatic Versioning',
    summary:
      'Focused exam-time revision sheets grouped by chapter, a calmer About page, and content-hashed build numbering.',
    items: [
      {
        tag: 'New',
        text: 'Added Chapters in the sidebar to group concepts and traps automatically by chapter with retention scores, priority sorting, and subject filters.',
      },
      {
        tag: 'New',
        text: 'Added exam-ready Chapter Revision Sheets with hide-to-self-test formulas, editable diagrams, copy-to-clipboard export, and prefilled Add Concept / Log Trap actions.',
      },
      {
        tag: 'New',
        text: 'Added a shuffled, chapter-only Recall Cards deck that keeps your 1-3-7-21 review schedule untouched.',
      },
      {
        tag: 'New',
        text: "Added this What's New release history section inside About, with developer-only controls to delete or restore previous releases globally.",
      },
      {
        tag: 'New',
        text: 'Added opt-in device push notifications (Web Push with VAPID keys) with a 1-tap test push button, plus cloud-synced "Seen by" read receipts for developer announcements and personal messages.',
      },
      {
        tag: 'Improved',
        text: 'Push notifications now display clear topic and priority headers, readable multi-line messages, an Open Recall OS action button, and a live lock-screen preview inside Developer Broadcasts.',
      },
      {
        tag: 'Improved',
        text: 'Restored the calm, structured About page layout to match the rest of the app.',
      },
      {
        tag: 'Improved',
        text: 'Added automatic build-number tracking via content hashing so every update increments the version without relying on Git history.',
      },
    ],
  },
  {
    version: '2.3',
    title: 'Smooth Transitions & Security Hardening',
    summary:
      'Fluid navigation motion across the workspace and tightened API error handling.',
    items: [
      {
        tag: 'Improved',
        text: 'Added smooth view cross-fades, gliding active sidebar indicator, animated mobile drawer, and subtle card hover lifts with reduced-motion support.',
      },
      {
        tag: 'Fixed',
        text: 'Removed raw internal exception details from backlog widget error responses and audited Firestore access rules.',
      },
    ],
  },
  {
    version: '2.2',
    title: '111-Shape JEE Vector Diagram Studio',
    summary:
      'A major expansion of 2D/3D vector diagrams and a true destructive eraser.',
    items: [
      {
        tag: 'New',
        text: 'Expanded the vector stamp library to 111 2D and 3D diagram shapes across Solids, Mechanics, Optics & EM, Waves & Thermo, Maths, Chemistry, and Basics.',
      },
      {
        tag: 'Fixed',
        text: 'Fixed the diagram eraser so erased strokes permanently remove geometry instead of hiding it, keeping compact storage sizes low.',
      },
      {
        tag: 'Fixed',
        text: 'Improved dark-mode rendering for solid/cavity stamps and removed an unused text placeholder in pyramid geometry.',
      },
    ],
  },
  {
    version: '2.1',
    title: 'Five Themes, Calendar Sync & Backlog Widget',
    summary:
      'Customizable visual systems paired with Google Calendar export and home-screen backlog tracking.',
    items: [
      {
        tag: 'New',
        text: 'Added 5 themes (Liquid Glass, Material You, Paper Editorial, Nordic Slate, and Obsidian Focus) with full light/dark mode support.',
      },
      {
        tag: 'New',
        text: 'Added Google Calendar sync, universal .ics export, and the read-only Backlog widget chart feed.',
      },
    ],
  },
  {
    version: '2.0',
    title: 'Multi-Stream Cloud Platform',
    summary:
      'Upgraded from a single-stream local tracker into a synced, multi-stream study OS.',
    items: [
      {
        tag: 'New',
        text: 'Added multi-stream curriculum adaptation (Science PCM/PCB/PCMB, Commerce, Humanities, and General).',
      },
      {
        tag: 'New',
        text: 'Added Google sign-in, private Firestore cloud sync, student approval controls, developer announcements, and installable offline PWA support.',
      },
    ],
  },
];
