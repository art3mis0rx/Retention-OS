export const MAX_CONCEPT_IMAGES = 4;

const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.78;

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unsupported or corrupted image'));
    img.src = src;
  });
}

/**
 * Resizes and compresses an uploaded image into a compact data URL
 * so multiple diagrams fit comfortably inside localStorage.
 */
export async function compressConceptImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files can be attached');
  }

  const rawDataUrl = await readFileAsDataURL(file);
  const img = await loadImage(rawDataUrl);

  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
  );
  const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return rawDataUrl;
  }

  // Paint a clean dark surface behind transparent PNGs so white/dark ink diagrams remain legible
  ctx.fillStyle = '#0e101a';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

export interface BackupPhotoConceptLike {
  id?: unknown;
  sub?: unknown;
  ch?: unknown;
  t?: unknown;
  imgs?: unknown;
}

export interface PhotoMergeResult<T> {
  nextConcepts: T[];
  totalSourcePhotos: number;
  photosAdded: number;
  conceptsUpdated: number;
  duplicatePhotos: number;
  unmatchedConcepts: number;
  skippedAtLimit: number;
}

function normalizeMatchKey(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function extractValidImageUrls(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is string =>
      typeof item === 'string' && /^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(item.trim()),
  );
}

/**
 * Merges ONLY attached diagram photos (`imgs`) from a parsed JSON backup into
 * existing Vault concepts. Leaves every other field, unmatched concept, trap,
 * backlog log, activity log, streak, and preference completely untouched.
 */
export function mergeConceptPhotosFromBackup<
  T extends { id: string; sub: string; ch: string; t: string; imgs?: string[] },
>(currentConcepts: T[], backupConcepts: BackupPhotoConceptLike[]): PhotoMergeResult<T> {
  const byId = new Map<string, number>();
  const byComposite = new Map<string, number>();
  const titleMatches = new Map<string, number[]>();

  currentConcepts.forEach((c, idx) => {
    byId.set(c.id, idx);
    const comp = `${normalizeMatchKey(c.sub)}|${normalizeMatchKey(c.ch)}|${normalizeMatchKey(c.t)}`;
    if (!byComposite.has(comp)) byComposite.set(comp, idx);
    const titleKey = normalizeMatchKey(c.t);
    if (titleKey) {
      const list = titleMatches.get(titleKey) || [];
      list.push(idx);
      titleMatches.set(titleKey, list);
    }
  });

  const nextConcepts = currentConcepts.slice();
  const updatedIndices = new Set<number>();

  let totalSourcePhotos = 0;
  let photosAdded = 0;
  let duplicatePhotos = 0;
  let unmatchedConcepts = 0;
  let skippedAtLimit = 0;

  for (const src of backupConcepts) {
    const validImgs = extractValidImageUrls(src?.imgs);
    if (validImgs.length === 0) continue;
    totalSourcePhotos += validImgs.length;

    let targetIdx: number | undefined;
    if (typeof src.id === 'string' && byId.has(src.id)) {
      targetIdx = byId.get(src.id);
    }
    if (targetIdx === undefined) {
      const comp = `${normalizeMatchKey(src.sub)}|${normalizeMatchKey(src.ch)}|${normalizeMatchKey(src.t)}`;
      if (byComposite.has(comp)) {
        targetIdx = byComposite.get(comp);
      }
    }
    if (targetIdx === undefined) {
      const titleKey = normalizeMatchKey(src.t);
      const matches = titleKey ? titleMatches.get(titleKey) : undefined;
      if (matches && matches.length === 1) {
        targetIdx = matches[0];
      }
    }

    if (targetIdx === undefined) {
      unmatchedConcepts += 1;
      continue;
    }

    const existingConcept = nextConcepts[targetIdx];
    const existingImgs = Array.isArray(existingConcept.imgs)
      ? existingConcept.imgs.slice()
      : [];
    const seen = new Set(existingImgs);
    let addedHere = 0;

    for (const imgUrl of validImgs) {
      if (seen.has(imgUrl)) {
        duplicatePhotos += 1;
        continue;
      }
      if (existingImgs.length >= MAX_CONCEPT_IMAGES) {
        skippedAtLimit += 1;
        continue;
      }
      existingImgs.push(imgUrl);
      seen.add(imgUrl);
      addedHere += 1;
      photosAdded += 1;
    }

    if (addedHere > 0) {
      nextConcepts[targetIdx] = {
        ...existingConcept,
        imgs: existingImgs,
      };
      updatedIndices.add(targetIdx);
    }
  }

  return {
    nextConcepts,
    totalSourcePhotos,
    photosAdded,
    conceptsUpdated: updatedIndices.size,
    duplicatePhotos,
    unmatchedConcepts,
    skippedAtLimit,
  };
}
