import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase';
import type { Concept } from '../types';
import { STAGE_NAMES, addDays } from './scheduler';

export const SCOPES = ['https://www.googleapis.com/auth/calendar.events'];

const basicProvider = new GoogleAuthProvider();
basicProvider.setCustomParameters({ prompt: 'select_account' });

// In-memory auth session state (access token is NEVER persisted in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthChange?: (user: User | null, hasCalendarToken: boolean) => void,
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthChange?.(user, true);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthChange?.(user, false);
      }
    } else {
      cachedAccessToken = null;
      onAuthChange?.(null, false);
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
} | null> => {
  const result = await signInWithPopup(auth, basicProvider);
  return { user: result.user };
};

export interface GoogleAuthErrorInfo {
  code: string;
  title: string;
  detail: string;
  isCancelled: boolean;
}

export function describeGoogleAuthError(err: unknown): GoogleAuthErrorInfo {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const host =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'this domain';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      title: 'Sign-in popup closed',
      detail:
        'If Google showed "Access blocked (Error 403)" inside the popup, the developer needs to publish the Google OAuth consent screen or add your email under Test Users.',
      isCancelled: true,
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      title: 'Domain not authorized for Google Sign-In',
      detail: `Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains, then retry.`,
      isCancelled: false,
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      code,
      title: 'Sign-in popup was blocked',
      detail:
        'Your browser blocked the Google sign-in window. Allow popups for this site or open the app in Chrome/Safari directly, then tap Sign in again.',
      isCancelled: false,
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      title: 'Google Sign-In is not enabled',
      detail:
        'Enable the Google provider in Firebase Console → Authentication → Sign-in method.',
      isCancelled: false,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      title: 'Network error during sign-in',
      detail:
        'Could not reach Google authentication servers. Check your connection or disable strict tracking/ad blockers for this site.',
      isCancelled: false,
    };
  }

  if (code === 'auth/web-storage-unsupported') {
    return {
      code,
      title: 'Browser cookies or storage blocked',
      detail:
        'Enable cookies/site data or open the app in a standard browser tab instead of an embedded or restricted view.',
      isCancelled: false,
    };
  }

  return {
    code: code || 'auth/unknown',
    title: 'Could not complete Google Sign-In',
    detail:
      rawMessage ||
      'An unexpected authentication error occurred. Try opening the app in a new tab and signing in again.',
    isCancelled: false,
  };
}

export const connectGoogleCalendar = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const calendarProvider = new GoogleAuthProvider();
    SCOPES.forEach((scope) => calendarProvider.addScope(scope));
    if (auth.currentUser?.email) {
      calendarProvider.setCustomParameters({ login_hint: auth.currentUser.email });
    }
    const result = await signInWithPopup(auth, calendarProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Calendar access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

export interface PlannedCalendarEvent {
  key: string;
  conceptId: string;
  conceptTitle: string;
  subject: string;
  chapter: string;
  stageIndex: number;
  stageLabel: string;
  dateISO: string;
  timeHHMM: string;
  summary: string;
  description: string;
}

const STAGE_TIPS = [
  'Close your notes. Write the formula and derivation from memory, then check.',
  'Solve 10-15 fresh questions on this topic.',
  'Mix it with 2 other chapters in a timed set.',
  'Teach it aloud for 2 minutes, then do 5 PYQs.',
];

export function buildPlannedCalendarEvents(
  concepts: Concept[],
  timeHHMM: string,
): PlannedCalendarEvent[] {
  const safeTime = /^\d{2}:\d{2}$/.test(timeHHMM) ? timeHHMM : '20:00';
  const planned: PlannedCalendarEvent[] = [];

  concepts.forEach((c) => {
    if (!c || c.k >= 4 || !c.due) return;
    let d = c.due;
    for (let i = c.k; i < 4; i++) {
      const stageLabel = STAGE_NAMES[i] || `Stage ${i + 1}`;
      const details = [
        `${c.sub} · ${c.ch}`,
        STAGE_TIPS[i],
        c.f ? `Formula: ${c.f}` : '',
        c.h ? `Key insight: ${c.h}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      planned.push({
        key: `${c.id}-${i}`,
        conceptId: c.id,
        conceptTitle: c.t,
        subject: c.sub,
        chapter: c.ch,
        stageIndex: i,
        stageLabel,
        dateISO: d,
        timeHHMM: safeTime,
        summary: `Recall (${stageLabel}): ${c.t}`,
        description: details,
      });

      if (i < 3) {
        d = addDays(d, [2, 4, 14][i]);
      }
    }
  });

  planned.sort(
    (a, b) =>
      a.dateISO.localeCompare(b.dateISO) ||
      a.stageIndex - b.stageIndex ||
      a.conceptTitle.localeCompare(b.conceptTitle),
  );

  return planned;
}

function toLocalOffsetISO(dateISO: string, timeHHMM: string, addMinutes = 0): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mm] = timeHHMM.split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh, mm + addMinutes, 0, 0);

  const pad = (n: number) => String(n).padStart(2, '0');
  const year = dt.getFullYear();
  const month = pad(dt.getMonth() + 1);
  const day = pad(dt.getDate());
  const hours = pad(dt.getHours());
  const minutes = pad(dt.getMinutes());
  const seconds = pad(dt.getSeconds());

  const tzOffsetMin = -dt.getTimezoneOffset();
  const sign = tzOffsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(tzOffsetMin);
  const offH = pad(Math.floor(absMin / 60));
  const offM = pad(absMin % 60);

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${offH}:${offM}`;
}

export interface CalendarSyncResult {
  created: number;
  updated: number;
  unchanged: number;
  failed: number;
  firstEventUrl?: string;
}

interface ExistingCalendarEvent {
  id: string;
  status?: string;
  summary?: string;
  htmlLink?: string;
  start?: { dateTime?: string };
  extendedProperties?: {
    private?: Record<string, string>;
  };
}

export class CalendarAuthExpiredError extends Error {
  constructor() {
    super('Your Google Calendar session expired. Please sign in again.');
    this.name = 'CalendarAuthExpiredError';
  }
}

export async function syncEventsToGoogleCalendar(
  events: PlannedCalendarEvent[],
  onProgress?: (completed: number, total: number) => void,
): Promise<CalendarSyncResult> {
  const token = await getAccessToken();
  if (!token) {
    throw new CalendarAuthExpiredError();
  }

  const timeZone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  // Fetch existing JEE Recall OS events to prevent duplicates and update rescheduled dates
  const existingByKey = new Map<string, ExistingCalendarEvent>();
  const listUrl =
    'https://www.googleapis.com/calendar/v3/calendars/primary/events' +
    '?privateExtendedProperty=jeeRecallApp%3Djee-recall-os&maxResults=250';

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (listRes.status === 401) {
    clearAccessToken();
    throw new CalendarAuthExpiredError();
  }

  if (listRes.ok) {
    const listData = (await listRes.json()) as { items?: ExistingCalendarEvent[] };
    for (const item of listData.items || []) {
      if (item.status === 'cancelled') continue;
      const key = item.extendedProperties?.private?.jeeRecallKey;
      if (key) {
        existingByKey.set(key, item);
      }
    }
  }

  let created = 0;
  let updated = 0;
  let unchanged = 0;
  let failed = 0;
  let firstEventUrl: string | undefined;

  for (let idx = 0; idx < events.length; idx++) {
    const ev = events[idx];
    const startISO = toLocalOffsetISO(ev.dateISO, ev.timeHHMM, 0);
    const endISO = toLocalOffsetISO(ev.dateISO, ev.timeHHMM, 15);

    const body = {
      summary: ev.summary,
      description: ev.description,
      start: { dateTime: startISO, timeZone },
      end: { dateTime: endISO, timeZone },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'popup', minutes: 10 },
          { method: 'popup', minutes: 0 },
        ],
      },
      extendedProperties: {
        private: {
          jeeRecallApp: 'jee-recall-os',
          jeeRecallKey: ev.key,
        },
      },
    };

    const existing = existingByKey.get(ev.key);

    if (existing) {
      const sameStart =
        existing.start?.dateTime &&
        new Date(existing.start.dateTime).getTime() === new Date(startISO).getTime();
      const sameSummary = existing.summary === ev.summary;

      if (sameStart && sameSummary) {
        unchanged += 1;
        if (!firstEventUrl && existing.htmlLink) {
          firstEventUrl = existing.htmlLink;
        }
        onProgress?.(idx + 1, events.length);
        continue;
      }

      const patchRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(existing.id)}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      );

      if (patchRes.status === 401) {
        clearAccessToken();
        throw new CalendarAuthExpiredError();
      }

      if (patchRes.ok) {
        const data = (await patchRes.json()) as { htmlLink?: string };
        updated += 1;
        if (!firstEventUrl && data.htmlLink) firstEventUrl = data.htmlLink;
      } else {
        failed += 1;
      }
    } else {
      const postRes = await fetch(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      );

      if (postRes.status === 401) {
        clearAccessToken();
        throw new CalendarAuthExpiredError();
      }

      if (postRes.ok) {
        const data = (await postRes.json()) as { htmlLink?: string };
        created += 1;
        if (!firstEventUrl && data.htmlLink) firstEventUrl = data.htmlLink;
      } else {
        failed += 1;
      }
    }

    onProgress?.(idx + 1, events.length);
  }

  return { created, updated, unchanged, failed, firstEventUrl };
}
