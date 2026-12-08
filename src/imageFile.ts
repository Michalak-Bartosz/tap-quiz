import { MAX_EMBEDDED_MEDIA_BYTES } from './domain';

export type ImageFileErrorCode = 'type' | 'tooLarge' | 'read';

export class ImageFileError extends Error {
  constructor(readonly code: ImageFileErrorCode) {
    super(code);
    this.name = 'ImageFileError';
  }
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
/** Photos above this size are re-encoded smaller, which also keeps the browser's storage quota usable. */
const SHRINK_ABOVE_BYTES = 400 * 1024;
const MAX_EDGE_PX = 1280;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new ImageFileError('read'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new ImageFileError('read'));
    image.src = url;
  });
}

function dataUrlBytes(dataUrl: string): number {
  const payload = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Math.floor((payload.length * 3) / 4) - (payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0);
}

/** Turns a picked image file into a Data URL the quiz schema accepts (<= 2 MiB), shrinking big photos. */
export async function imageFileToDataUrl(file: File): Promise<string> {
  if (!IMAGE_TYPES.includes(file.type.toLowerCase())) throw new ImageFileError('type');
  const original = await readAsDataUrl(file);
  const animated = file.type.toLowerCase() === 'image/gif';
  if (animated || file.size <= SHRINK_ABOVE_BYTES) {
    if (dataUrlBytes(original) > MAX_EMBEDDED_MEDIA_BYTES) throw new ImageFileError('tooLarge');
    return original;
  }
  const image = await loadImage(original);
  const scale = Math.min(1, MAX_EDGE_PX / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new ImageFileError('read');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const shrunk = canvas.toDataURL('image/jpeg', 0.82);
  if (dataUrlBytes(shrunk) > MAX_EMBEDDED_MEDIA_BYTES) throw new ImageFileError('tooLarge');
  return dataUrlBytes(shrunk) < dataUrlBytes(original) ? shrunk : original;
}
