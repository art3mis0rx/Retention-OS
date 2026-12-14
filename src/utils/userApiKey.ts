export const GEMINI_API_KEY_PORTAL_URL = 'https://aistudio.google.com/apikey';

const KEY_PREFIX = 'recall_os_student_gemini_key_v1_';

function storageKeyFor(uid: string | null | undefined): string {
  const safeUid = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'guest';
  return `${KEY_PREFIX}${safeUid}`;
}

export function isPlausibleGeminiApiKey(rawKey: string): boolean {
  const trimmed = rawKey.trim();
  if (trimmed.length < 20 || trimmed.length > 200) return false;
  if (/\s/.test(trimmed)) return false;
  return /^[A-Za-z0-9_-]+$/.test(trimmed);
}

export function getStudentApiKey(uid: string | null | undefined): string {
  try {
    const val = window.localStorage.getItem(storageKeyFor(uid));
    return val ? val.trim() : '';
  } catch {
    return '';
  }
}

export function saveStudentApiKey(
  uid: string | null | undefined,
  rawKey: string,
): boolean {
  const trimmed = rawKey.trim();
  if (!isPlausibleGeminiApiKey(trimmed)) return false;
  try {
    window.localStorage.setItem(storageKeyFor(uid), trimmed);
    return true;
  } catch {
    return false;
  }
}

export function clearStudentApiKey(uid: string | null | undefined): void {
  try {
    window.localStorage.removeItem(storageKeyFor(uid));
  } catch {
    // Ignore storage errors
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
}
