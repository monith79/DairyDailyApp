import { LIMITS } from '../types/diary';

const MAX_DIMENSION = 960;
const TARGET_MAX_CHARS = LIMITS.PHOTO_DATAURL_MAX - 8000; // Leave headroom for blueprint limit

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode selected image.'));
    img.src = src;
  });
}

function renderCompressed(img: HTMLImageElement, maxDim: number, quality: number): string {
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    let maxDim = MAX_DIMENSION;
    let quality = 0.78;
    let result = renderCompressed(img, maxDim, quality);

    while (result.length > TARGET_MAX_CHARS && quality > 0.35) {
      quality -= 0.1;
      maxDim = Math.round(maxDim * 0.85);
      result = renderCompressed(img, maxDim, quality);
    }
    return result;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageUrl(url: string): Promise<string> {
  const img = await loadImage(url);
  let maxDim = 820;
  let quality = 0.72;
  let result = renderCompressed(img, maxDim, quality);
  while (result.length > TARGET_MAX_CHARS && quality > 0.35) {
    quality -= 0.1;
    maxDim = Math.round(maxDim * 0.85);
    result = renderCompressed(img, maxDim, quality);
  }
  return result;
}
