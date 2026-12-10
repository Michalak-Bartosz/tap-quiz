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

/** The focus point (0..1 of the picture) as a pixel position inside the box; zoom keys aim there. */
export function focusPixel(focus: { x: number; y: number } | undefined, width: number, height: number) {
  return { px: (focus?.x ?? 0.5) * width, py: (focus?.y ?? 0.5) * height };
}

/** CSS object-position for the focus point (thumbnails that crop the picture keep the subject in view). */
export function focusPosition(focus: { x: number; y: number } | undefined): string {
  return focus ? `${Math.round(focus.x * 100)}% ${Math.round(focus.y * 100)}%` : '50% 50%';
}

/** Zooms to `nextScale` with the focus point (0..1) landing in the middle of the box, so repeated zooming keeps the subject in view. */
export function zoomToFocus(nextScale: number, focus: { x: number; y: number }, width: number, height: number): ImageView {
  const scale = clamp(nextScale, IMAGE_MIN_SCALE, IMAGE_MAX_SCALE);
  return clampView({ scale, x: width / 2 - focus.x * width * scale, y: height / 2 - focus.y * height * scale }, width, height);
}
