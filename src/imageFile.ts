import { MAX_EMBEDDED_MEDIA_BYTES } from './domain';

export type ImageFileErrorCode = 'type' | 'tooLarge' | 'read';

export class ImageFileError extends Error {
  constructor(readonly code: ImageFileErrorCode) {
    super(code);
    this.name = 'ImageFileError';
  }
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const EXTENSION_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

/** The picture's MIME type; some systems hand over drag-and-dropped files with an empty type, so fall back to the extension. */
export function imageMimeType(file: Pick<File, 'name' | 'type'>): string {
  const declared = file.type.toLowerCase();
  if (IMAGE_TYPES.includes(declared)) return declared;
  if (declared) return '';
  return EXTENSION_TYPES[file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase()] ?? '';
}

/** True when any pixel of RGBA `data` is not fully opaque. */
export function hasTransparentPixels(data: ArrayLike<number>): boolean {
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

/**
 * Encodes a canvas: pictures with transparency stay lossless-alpha (WebP, else PNG) instead of
 * being flattened onto white; opaque ones become JPEG. Returns the smallest encoding within `limit` bytes.
 */
export function encodeCanvas(canvas: HTMLCanvasElement, qualities: number[], limit: number): string {
  const context = canvas.getContext('2d');
  const alpha = context ? hasTransparentPixels(context.getImageData(0, 0, canvas.width, canvas.height).data) : false;
  const candidates: string[] = [];
  if (alpha) {
    for (const quality of qualities) candidates.push(canvas.toDataURL('image/webp', quality));
    candidates.push(canvas.toDataURL('image/png'));
  } else {
    for (const quality of qualities) candidates.push(canvas.toDataURL('image/jpeg', quality));
  }
  const fits = candidates.filter((url) => dataUrlBytes(url) <= limit && (!alpha || /^data:image\/(png|webp)/.test(url)));
  if (!fits.length) throw new ImageFileError('tooLarge');
  return fits[0];
}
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
  const type = imageMimeType(file);
  if (!type) throw new ImageFileError('type');
  if (file.size === 0) throw new ImageFileError('read');
  const original = await readAsDataUrl(file.type ? file : file.slice(0, file.size, type));
  const animated = type === 'image/gif';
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
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let shrunk: string;
  try { shrunk = encodeCanvas(canvas, [0.82], MAX_EMBEDDED_MEDIA_BYTES); } catch (error) {
    if (dataUrlBytes(original) <= MAX_EMBEDDED_MEDIA_BYTES) return original;
    throw error;
  }
  return dataUrlBytes(shrunk) < dataUrlBytes(original) ? shrunk : original;
}

export interface CropRect { x: number; y: number; width: number; height: number }

/** The crop window never gets more extreme than this (width / height or its inverse), so it stays big enough to grab. */
export const MAX_CROP_RATIO = 4;

/** The ratio of the crop window: the chosen one, or the picture's own clamped to 1:4 .. 4:1 (a 1x4000 strip would be an unusable sliver). */
export function effectiveRatio(naturalWidth: number, naturalHeight: number, ratio: number | null): number {
  if (ratio) return ratio;
  const own = naturalHeight > 0 ? naturalWidth / naturalHeight : 1;
  return Math.min(MAX_CROP_RATIO, Math.max(1 / MAX_CROP_RATIO, own));
}

/**
 * The visible window for a crop: the largest `ratio` (width / height) rectangle that fits the
 * image, shrunk by `zoom` and centred on (cx, cy) in image pixels, never leaving the image.
 */
export function cropRect(naturalWidth: number, naturalHeight: number, ratio: number | null, zoom: number, cx: number, cy: number): CropRect {
  const r = effectiveRatio(naturalWidth, naturalHeight, ratio);
  const baseWidth = naturalWidth / naturalHeight > r ? naturalHeight * r : naturalWidth;
  const baseHeight = baseWidth / r;
  const z = Math.max(1, zoom);
  const width = baseWidth / z;
  const height = baseHeight / z;
  const x = Math.min(Math.max(cx - width / 2, 0), naturalWidth - width);
  const y = Math.min(Math.max(cy - height / 2, 0), naturalHeight - height);
  return { x, y, width, height };
}

/** Crops a Data URL image to `rect`, scaling it down to at most MAX_EDGE_PX, as a JPEG (WebP/PNG when the picture has transparency) Data URL within the embed limit. */
export async function cropImageDataUrl(dataUrl: string, rect: CropRect): Promise<string> {
  const image = await loadImage(dataUrl);
  const scale = Math.min(1, MAX_EDGE_PX / Math.max(rect.width, rect.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(rect.width * scale));
  canvas.height = Math.max(1, Math.round(rect.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new ImageFileError('read');
  context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
  return encodeCanvas(canvas, [0.88, 0.78, 0.65], MAX_EMBEDDED_MEDIA_BYTES);
}
