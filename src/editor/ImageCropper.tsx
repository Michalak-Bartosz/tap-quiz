import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { cropImageDataUrl, cropRect, effectiveRatio } from '../media/imageFile';
import type { EditorText } from './editorText';
import './crop.css';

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
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const image = new Image();
    image.onload = () => { setSize({ w: image.naturalWidth, h: image.naturalHeight }); setCenter({ x: image.naturalWidth / 2, y: image.naturalHeight / 2 }); };
    image.onerror = () => setFailed(true);
    image.src = src;
  }, [src]);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, []);

  const ratio = ASPECTS.find((item) => item.id === aspect)?.ratio ?? null;
  const rect = size && center ? cropRect(size.w, size.h, ratio, zoom, center.x, center.y) : null;
  const viewportRatio = size ? effectiveRatio(size.w, size.h, ratio) : 1;

  const onPointerDown = (event: PointerEvent) => {
    if (!center) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, cx: center.x, cy: center.y };
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!drag.current || !rect || !viewport.current) return;
    const scale = rect.width / viewport.current.clientWidth;
    setCenter({ x: drag.current.cx - (event.clientX - drag.current.x) * scale, y: drag.current.cy - (event.clientY - drag.current.y) * scale });
  };
  const onViewportKey = (event: KeyboardEvent) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!move || !rect || !center) return;
    event.preventDefault();
    const step = rect.width * (event.shiftKey ? 0.25 : 0.05);
    setCenter({ x: center.x + move[0] * step, y: center.y + move[1] * (step * rect.height / rect.width) });
  };
  const trapTab = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || !dialog.current) return;
    const items = Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, [tabindex="0"]'));
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  const apply = async () => {
    if (!rect) return;
    try { onApply(await cropImageDataUrl(src, rect)); } catch { setFailed(true); }
  };

  return (
    <div className="crop-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <div className="crop-dialog" role="dialog" aria-modal="true" aria-label={tx('cropTitle')} tabIndex={-1} ref={dialog} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onCancel(); } else trapTab(event); }}>
        <h2>{tx('cropTitle')}</h2>
        <p className="crop-hint">{tx('cropHint')}</p>
        <div className="crop-aspects" role="group" aria-label={tx('cropTitle')}>
          {ASPECTS.map((item) => <button key={item.id} type="button" aria-pressed={aspect === item.id} onClick={() => setAspect(item.id)}>{item.label ?? tx('cropOriginal')}</button>)}
        </div>
        <div className="crop-viewport" ref={viewport} role="group" tabIndex={0} aria-label={tx('cropHint')} onKeyDown={onViewportKey} style={{ aspectRatio: String(viewportRatio), '--crop-ratio': String(viewportRatio) } as CSSProperties} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          {size && rect && <img src={src} alt="" draggable={false} style={{ width: `${size.w / rect.width * 100}%`, left: `${-rect.x / rect.width * 100}%`, top: `${-rect.y / rect.height * 100}%` }} />}
        </div>
        <label className="crop-zoom">{tx('cropZoom')}<input type="range" min={1} max={4} step={0.05} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
        {failed && <p className="form-error" role="alert">{tx('cropFailed')}</p>}
        <div className="crop-actions">
          <button type="button" className="button button-quiet" onClick={onCancel}>{tx('cropCancel')}</button>
          <button type="button" className="button button-primary" disabled={!rect} onClick={() => void apply()}>{tx('cropApply')}</button>
        </div>
      </div>
    </div>
  );
}
