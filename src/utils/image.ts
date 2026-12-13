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
