import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, useId } from 'react';
import { cropImageDataUrl, cropRect, effectiveRatio } from '../media/imageFile';
import { Modal } from '../ui/notify/Modal';
import type { EditorText } from './editorText';

const ASPECTS = [
  { id: 'orig', ratio: null, label: null },
  { id: '16:9', ratio: 16 / 9, label: '16:9' },
  { id: '4:3', ratio: 4 / 3, label: '4:3' },
  { id: '1:1', ratio: 1, label: '1:1' },
] as const;

export function ImageCropper({ src, tx, onApply, onCancel }: { src: string; tx: EditorText; onApply: (dataUrl: string) => void; onCancel: () => void }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [aspect, setAspect] = useState<typeof ASPECTS[number]['id']>('orig');
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState<{ x: number; y: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const image = new Image();
    image.onload = () => { setSize({ w: image.naturalWidth, h: image.naturalHeight }); setCenter({ x: image.naturalWidth / 2, y: image.naturalHeight / 2 }); };
    image.onerror = () => setFailed(true);
    image.src = src;
  }, [src]);
  const ratio = ASPECTS.find((item) => item.id === aspect)?.ratio ?? null;
  const rect = size && center ? cropRect(size.w, size.h, ratio, zoom, center.x, center.y) : null;
  const viewportRatio = size ? effectiveRatio(size.w, size.h, ratio) : 1;

  // The window stops at the edges of the picture, and so does its centre: a push past an edge is not saved up, to jump
  // there on the next zoom or to be undone press by press.
  const moveTo = (x: number, y: number) => {
    if (!size) return;
    const next = cropRect(size.w, size.h, ratio, zoom, x, y);
    setCenter({ x: next.x + next.width / 2, y: next.y + next.height / 2 });
  };

  const onPointerDown = (event: PointerEvent) => {
    if (!rect) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, cx: rect.x + rect.width / 2, cy: rect.y + rect.height / 2 };
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!drag.current || !rect || !viewport.current) return;
    const scale = rect.width / viewport.current.clientWidth;
    moveTo(drag.current.cx - (event.clientX - drag.current.x) * scale, drag.current.cy - (event.clientY - drag.current.y) * scale);
  };
  const onViewportKey = (event: KeyboardEvent) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!move || !rect) return;
    event.preventDefault();
    const step = rect.width * (event.shiftKey ? 0.25 : 0.05);
    moveTo(rect.x + rect.width / 2 + move[0] * step, rect.y + rect.height / 2 + move[1] * (step * rect.height / rect.width));
  };
  // Cropping a large picture takes a moment, in which the dialog can still be closed: nothing is applied then.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  const apply = async () => {
    if (!rect || !size) return;
    // The whole picture is no crop: encoding it again would only lose quality, its focus point and its starting zoom.
    if (rect.width >= size.w - 0.5 && rect.height >= size.h - 0.5) { onCancel(); return; }
    try {
      const cropped = await cropImageDataUrl(src, rect);
      if (open.current) onApply(cropped);
    } catch { setFailed(true); }
  };

  return (
    <Modal labelledBy={titleId} className="crop-dialog" initialFocus={cancelRef} onDismiss={onCancel}>
      <h2 id={titleId}>{tx('cropTitle')}</h2>
      <p className="crop-hint">{tx('cropHint')}</p>
      <div className="chip-row" role="group" aria-label={tx('cropTitle')}>
        {ASPECTS.map((item) => <button key={item.id} type="button" aria-pressed={aspect === item.id} onClick={() => setAspect(item.id)}>{item.label ?? tx('cropOriginal')}</button>)}
      </div>
      <div className="crop-viewport" ref={viewport} role="group" tabIndex={0} aria-label={tx('cropHint')} onKeyDown={onViewportKey} style={{ aspectRatio: String(viewportRatio), '--crop-ratio': String(viewportRatio) } as CSSProperties} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        {size && rect && <img src={src} alt="" draggable={false} style={{ width: `${size.w / rect.width * 100}%`, left: `${-rect.x / rect.width * 100}%`, top: `${-rect.y / rect.height * 100}%` }} />}
      </div>
      <label className="crop-zoom">{tx('cropZoom')}<input type="range" min={1} max={4} step={0.05} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
      {failed && <p className="form-error" role="alert">{tx('cropFailed')}</p>}
      <div className="dialog-actions">
        <button ref={cancelRef} type="button" className="button button-quiet" onClick={onCancel}>{tx('cropCancel')}</button>
        <button type="button" className="button button-primary" disabled={!rect} onClick={() => void apply()}>{tx('cropApply')}</button>
      </div>
    </Modal>
  );
}
