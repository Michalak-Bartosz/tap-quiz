import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { clampView, focusPixel, focusPosition, IMAGE_MAX_SCALE, IMAGE_VIEW_RESET, panBy, startView, zoomAt, zoomToFocus, type ImageView } from './imageZoom';
import { eventBelongsToOtherControl } from './mediaClip';
import { Icon } from './ui/Icon';
import './styles/image-stage.css';

/** The pause before the summary picture starts zooming out, so the room sees the framed detail first. */
const REVEAL_PAUSE_MS = 700;

export type ImageStageLabels = { error: string; retry: string; reset: string };

/**
 * The question picture on the Host display and in Practice: pinch, wheel (Ctrl, or plain wheel in cinema mode),
 * drag, keys (+ - 0 and arrows) zoom and pan it; a click or tap hands over to `onActivate` (cinema mode). A picture that
 * cannot load shows a short notice with a retry instead of an empty hole.
 */
export function ImageStage({ src, alt, focus, startZoom, labels, onActivate, wheelZoom = false, zoomOutOnReveal = false, fitted = true, interactive = true }: {
  src: string;
  alt: string;
  focus?: { x: number; y: number };
  /** The picture opens zoomed in on the focus point; the zoom keys and the reset button show the whole picture. */
  startZoom?: number;
  labels: ImageStageLabels;
  onActivate?: () => void;
  wheelZoom?: boolean;
  /** Answer summary: the picture shows the starting zoom for a beat, then glides out to the whole frame (unless the Host already touched it). */
  zoomOutOnReveal?: boolean;
  /** The box takes the picture's own proportions, so the visible detail is the same on every screen and in the editor preview. Cinema mode keeps it too (the box is just larger), so the framed detail is the same there. */
  fitted?: boolean;
  /** Editor previews only show the starting view. */
  interactive?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<ImageView>(IMAGE_VIEW_RESET);
  const viewRef = useRef(view);
  viewRef.current = view;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: 0, pinchDistance: 0 });
  const onActivateRef = useRef(onActivate);
  onActivateRef.current = onActivate;

  const touched = useRef(false);
  const lastSize = useRef({ width: 0, height: 0 });
  const [easing, setEasing] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const [aspect, setAspect] = useState<number | undefined>(undefined);
  const aspectRef = useRef(aspect);
  aspectRef.current = aspect;
  const measure = (img: HTMLImageElement | null) => { if (img && img.naturalWidth > 0 && img.naturalHeight > 0) setAspect(img.naturalWidth / img.naturalHeight); };
  const easingTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(easingTimer.current), []);
  /** Keys and the reset button glide; wheel, pinch and drag follow the fingers without delay. */
  const glide = () => {
    setEasing(true);
    window.clearTimeout(easingTimer.current);
    easingTimer.current = window.setTimeout(() => setEasing(false), 320);
  };
  // The slow zoom-out starts once the picture is on screen at its starting zoom.
  useEffect(() => {
    if (!zoomOutOnReveal || !loaded || (startZoom ?? 1) <= 1) return undefined;
    const timer = window.setTimeout(() => {
      if (touched.current) return;
      touched.current = true;
      setRevealing(true);
      setView(IMAGE_VIEW_RESET);
    }, REVEAL_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [zoomOutOnReveal, loaded, startZoom, src]);
  const resetView = () => { touched.current = true; glide(); setView(IMAGE_VIEW_RESET); };

  useEffect(() => { setFailed(false); setRevealing(false); setAspect(undefined);
    // A cached picture can finish loading before React has committed the element, and that load event is dropped: look at the element too.
    setLoaded(Boolean(imgRef.current?.complete && imgRef.current.naturalWidth > 0));
    measure(imgRef.current);
    touched.current = false; setView(IMAGE_VIEW_RESET); }, [src, startZoom, focus?.x, focus?.y]);

  /**
   * The box in the units the picture's transform uses (layout pixels, `offsetWidth`), plus `scale`: how many screen pixels one layout pixel is.
   * The TV and 4K Host zoom the page with CSS `zoom`, so `getBoundingClientRect` (screen pixels) and `translate()` (layout pixels) differ there;
   * mixing them shifted the framed detail away from the editor preview.
   */
  const size = () => {
    const box = boxRef.current;
    const rect = box?.getBoundingClientRect();
    const width = box?.offsetWidth ?? 0;
    const height = box?.offsetHeight ?? 0;
    return { width, height, left: rect?.left ?? 0, top: rect?.top ?? 0, scale: width && rect ? rect.width / width : 1 };
  };
  const apply = useCallback((next: (current: ImageView, width: number, height: number) => ImageView) => {
    const { width, height } = size();
    if (!width || !height) return;
    touched.current = true;
    setView((current) => next(current, width, height));
  }, []);

  // The starting zoom is laid out once the box has its size (the picture may still be loading) and again when the layout changes
  // (cinema mode, window size) until the Host touches the picture; after that the view keeps its proportions.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || failed || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      const { width, height } = size();
      if (!width || !height) return;
      const before = lastSize.current;
      lastSize.current = { width, height };
      if (!touched.current) setView(startView(startZoom, focus, width, height, aspectRef.current));
      else if (before.width && (before.width !== width || before.height !== height)) {
        setView((current) => clampView({ scale: current.scale, x: current.x * width / before.width, y: current.y * height / before.height }, width, height));
      }
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [src, startZoom, focus?.x, focus?.y, failed, aspect]);

  // A plain wheel scrolls the page; it zooms only with Ctrl/⌘ or when the picture owns the screen (cinema mode).
  useEffect(() => {
    const box = boxRef.current;
    if (!box || failed || !interactive) return undefined;
    const onWheel = (event: WheelEvent) => {
      if (!wheelZoom && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const { left, top, scale } = size();
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002));
      apply((current, width, height) => zoomAt(current, current.scale * factor, (event.clientX - left) / scale, (event.clientY - top) / scale, width, height));
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, [wheelZoom, failed, apply, interactive]);

  useEffect(() => {
    if (failed || !interactive) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || eventBelongsToOtherControl(event, true)) return;
      const zoomed = viewRef.current.scale > 1;
      const step = 1.4;
      const aim = (factor: number) => { glide(); apply((current, width, height) => {
        const scale = factor < 1 && current.scale * factor < 1.25 ? 1 : current.scale * factor; // the last small step shows the whole picture
        if (focus && factor > 1) return zoomToFocus(scale, focus, width, height, aspectRef.current);
        const { px, py } = zoomed ? { px: width / 2, py: height / 2 } : focusPixel(focus, width, height, aspectRef.current);
        return zoomAt(current, scale, px, py, width, height);
      }); };
      if (event.key === '+' || event.key === '=') { event.preventDefault(); aim(step); }
      else if (event.key === '-' || event.key === '_') { event.preventDefault(); aim(1 / step); }
      else if (event.key === '0') { event.preventDefault(); resetView(); }
      else if (zoomed && event.key.startsWith('Arrow')) {
        event.preventDefault();
        const move = 80;
        const dx = event.key === 'ArrowLeft' ? move : event.key === 'ArrowRight' ? -move : 0;
        const dy = event.key === 'ArrowUp' ? move : event.key === 'ArrowDown' ? -move : 0;
        apply((current, width, height) => panBy(current, dx, dy, width, height));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus, failed, apply, interactive]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    setRevealing(false); // a touch hands the picture back to the fingers
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) gesture.current = { moved: 0, pinchDistance: 0 };
    else { const [a, b] = [...pointers.current.values()]; gesture.current.pinchDistance = Math.hypot(a.x - b.x, a.y - b.y); gesture.current.moved = 99; }
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const before = gesture.current.pinchDistance;
      gesture.current.pinchDistance = distance;
      if (!before || !distance) return;
      const { left, top, scale } = size();
      const cx = ((a.x + b.x) / 2 - left) / scale;
      const cy = ((a.y + b.y) / 2 - top) / scale;
      apply((current, width, height) => zoomAt(current, current.scale * distance / before, cx, cy, width, height));
      return;
    }
    const screenDx = point.x - previous.x;
    const screenDy = point.y - previous.y;
    gesture.current.moved += Math.abs(screenDx) + Math.abs(screenDy);
    const { scale } = size();
    if (viewRef.current.scale > 1) apply((current, width, height) => panBy(current, screenDx / scale, screenDy / scale, width, height));
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    const tap = pointers.current.size === 0 && gesture.current.moved < 8 && event.type === 'pointerup';
    if (pointers.current.size === 1) gesture.current.pinchDistance = 0;
    if (tap) onActivateRef.current?.();
  };

  if (failed) {
    return (
      <div className="image-stage-error" role="status">
        <Icon name="brokenImage" size="1.6em" />
        <span>{labels.error}</span>
        <button type="button" className="button button-quiet" onClick={() => { setFailed(false); setAttempt((value) => value + 1); }}>{labels.retry}</button>
      </div>
    );
  }
  const zoomed = view.scale > 1;
  return (
    <div
      ref={boxRef}
      className={`image-stage ${zoomed ? 'is-zoomed' : ''} ${easing ? 'is-easing' : ''} ${revealing ? 'is-revealing' : ''} ${onActivate ? 'is-clickable' : ''} ${fitted && aspect ? 'is-fitted' : ''}`}
      style={aspect ? ({ '--image-aspect': aspect } as CSSProperties) : undefined}
      onPointerDown={interactive ? onPointerDown : undefined}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerUp={interactive ? onPointerUp : undefined}
      onPointerCancel={interactive ? onPointerUp : undefined}
    >
      <img
        key={attempt}
        ref={imgRef}
        className="host-question-image"
        src={src}
        alt={alt}
        draggable={false}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, objectPosition: focusPosition(focus) }}
        onLoad={(event) => { setLoaded(true); measure(event.currentTarget); }}
        onTransitionEnd={() => setRevealing(false)}
        onError={() => setFailed(true)}
      />
      {zoomed && interactive && (
        <button type="button" className="image-stage-reset" aria-label={labels.reset} title={`${labels.reset} (0)`}
          onPointerDown={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()}
          onClick={resetView}>
          <Icon name="zoomOut" /> {Math.round(view.scale * 100)}%
        </button>
      )}
    </div>
  );
}
export { IMAGE_MAX_SCALE, clampView };
