import { useEffect, useRef, useState } from 'react';
import { readIncoming, type Incoming, type IntakeResult } from './mediaIntake';

const incomingFrom = (data: DataTransfer): Incoming => ({
  files: Array.from(data.files),
  html: data.getData('text/html'),
  uriList: data.getData('text/uri-list'),
  text: data.getData('text/plain'),
});

const inTextField = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest('textarea, input:not([type="file"], [type="range"], [type="checkbox"]), [contenteditable="true"]') !== null;

/** A dialog on top keeps drops and pastes to itself. */
const behindDialog = (): boolean => document.querySelector('[aria-modal="true"], dialog[open]') !== null;

/**
 * Takes files and links dropped or pasted anywhere on the page, so a drop never makes the browser open the file instead.
 * Drags that started on the page (reordering) and pasting text into a field are left alone. Returns whether something
 * from outside is being dragged over the page.
 */
export function useMediaDrop(onIncoming: (result: IntakeResult) => void): boolean {
  const handler = useRef(onIncoming);
  handler.current = onIncoming;
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    let internal = false;
    let timer = 0;
    const carries = (event: DragEvent): boolean => {
      if (internal || !event.dataTransfer) return false;
      const { types } = event.dataTransfer;
      return types.includes('Files') || (types.includes('text/uri-list') && !inTextField(event.target));
    };
    const dragStart = () => { internal = true; };
    // A reordered row can leave the page before its drag ends, so the next press clears the mark too.
    const release = () => { internal = false; };
    const dragOver = (event: DragEvent) => {
      if (!carries(event)) return;
      event.preventDefault();
      event.dataTransfer!.dropEffect = 'copy';
      setDragging(!behindDialog());
      // `dragover` repeats for as long as the pointer stays on the page, unlike a pairing of `dragleave` events.
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setDragging(false), 300);
    };
    const drop = (event: DragEvent) => {
      const take = carries(event);
      internal = false;
      if (!take) return;
      event.preventDefault();
      window.clearTimeout(timer);
      setDragging(false);
      if (!behindDialog()) handler.current(readIncoming(incomingFrom(event.dataTransfer!)));
    };
    const paste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || !event.clipboardData || behindDialog()) return;
      const incoming = incomingFrom(event.clipboardData);
      const typing = inTextField(event.target);
      // Text belongs to the field being typed in; a screenshot comes with no text.
      if (typing && (incoming.text || !incoming.files.length)) return;
      const result = readIncoming(incoming);
      if ((result === false && !incoming.files.length) || (result && !result.length)) return;
      event.preventDefault();
      handler.current(result);
    };
    const listeners = [['dragstart', dragStart], ['dragend', release], ['pointerdown', release], ['dragover', dragOver], ['drop', drop], ['paste', paste]] as const;
    for (const [type, listener] of listeners) document.addEventListener(type, listener as EventListener);
    return () => {
      window.clearTimeout(timer);
      for (const [type, listener] of listeners) document.removeEventListener(type, listener as EventListener);
    };
  }, []);
  return dragging;
}
