/** Pure zoom and pan maths for the question image (Host and Practice). The picture is scaled from its top-left corner. */
export type ImageView = { scale: number; x: number; y: number };
export const IMAGE_VIEW_RESET: ImageView = { scale: 1, x: 0, y: 0 };
export const IMAGE_MIN_SCALE = 1;
export const IMAGE_MAX_SCALE = 6;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Keeps the picture covering its box: it can never be dragged away from the edges. */
export function clampView(view: ImageView, width: number, height: number): ImageView {
  const scale = clamp(view.scale, IMAGE_MIN_SCALE, IMAGE_MAX_SCALE);
  if (scale <= IMAGE_MIN_SCALE) return IMAGE_VIEW_RESET;
  return { scale, x: clamp(view.x, width - width * scale, 0), y: clamp(view.y, height - height * scale, 0) };
}

/** Zooms to `nextScale` keeping the point (px, py) of the box under the pointer. */
export function zoomAt(view: ImageView, nextScale: number, px: number, py: number, width: number, height: number): ImageView {
  const scale = clamp(nextScale, IMAGE_MIN_SCALE, IMAGE_MAX_SCALE);
  const ratio = scale / view.scale;
  return clampView({ scale, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio }, width, height);
}

export function panBy(view: ImageView, dx: number, dy: number, width: number, height: number): ImageView {
  return clampView({ ...view, x: view.x + dx, y: view.y + dy }, width, height);
}

/**
 * Where the picture itself sits inside its box. A box that has the picture's proportions (the Host stage, Practice and the editor
 * previews) is filled by it; a wider or taller box (cinema mode) shows it "contained", shifted towards the focus point like
 * `object-position` does. All zoom maths goes through this rectangle, so a focus point lands on the same detail either way.
 */
export function pictureRect(width: number, height: number, aspect: number | undefined, focus: { x: number; y: number } | undefined) {
  if (!aspect || !width || !height) return { x: 0, y: 0, w: width, h: height };
  const w = Math.min(width, height * aspect);
  const h = w / aspect;
  return { x: (width - w) * (focus?.x ?? 0.5), y: (height - h) * (focus?.y ?? 0.5), w, h };
}

/** The focus point (0..1 of the picture) as a pixel position inside the box; zoom keys aim there. */
export function focusPixel(focus: { x: number; y: number } | undefined, width: number, height: number, aspect?: number) {
  const rect = pictureRect(width, height, aspect, focus);
  return { px: rect.x + (focus?.x ?? 0.5) * rect.w, py: rect.y + (focus?.y ?? 0.5) * rect.h };
}

/** CSS object-position for the focus point (thumbnails that crop the picture keep the subject in view). */
export function focusPosition(focus: { x: number; y: number } | undefined): string {
  return focus ? `${Math.round(focus.x * 100)}% ${Math.round(focus.y * 100)}%` : '50% 50%';
}

/** Zooms to `nextScale` with the focus point (0..1) landing in the middle of the box, so repeated zooming keeps the subject in view. */
export function zoomToFocus(nextScale: number, focus: { x: number; y: number }, width: number, height: number, aspect?: number): ImageView {
  const scale = clamp(nextScale, IMAGE_MIN_SCALE, IMAGE_MAX_SCALE);
  const { px, py } = focusPixel(focus, width, height, aspect);
  return clampView({ scale, x: width / 2 - px * scale, y: height / 2 - py * scale }, width, height);
}

/** Initial zoom a question may start with (1 = the whole picture). The Host shows it from the first moment; the keys zoom out. */
export const IMAGE_START_ZOOM_MIN = 1.5;
export const IMAGE_START_ZOOM_STEP = 0.5;

/** The starting view as fractions of the box (translate in percent, then scale from the top-left corner): identical in the Host and in the editor preview. */
export function startViewFractions(zoom: number | undefined, focus: { x: number; y: number } | undefined): { scale: number; x: number; y: number } {
  const scale = clamp(zoom ?? 1, IMAGE_MIN_SCALE, IMAGE_MAX_SCALE);
  if (scale <= IMAGE_MIN_SCALE) return { scale: 1, x: 0, y: 0 };
  const at = focus ?? { x: 0.5, y: 0.5 };
  return { scale, x: clamp(0.5 - at.x * scale, 1 - scale, 0), y: clamp(0.5 - at.y * scale, 1 - scale, 0) };
}

export function startView(zoom: number | undefined, focus: { x: number; y: number } | undefined, width: number, height: number, aspect?: number): ImageView {
  const scale = clamp(zoom ?? 1, IMAGE_MIN_SCALE, IMAGE_MAX_SCALE);
  if (scale <= IMAGE_MIN_SCALE) return IMAGE_VIEW_RESET;
  const { px, py } = focusPixel(focus, width, height, aspect);
  return clampView({ scale, x: width / 2 - px * scale, y: height / 2 - py * scale }, width, height);
}
