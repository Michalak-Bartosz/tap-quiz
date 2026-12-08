import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_STEPS = 100;
const GROUP_MS = 700;

/**
 * Undo/redo for a value held elsewhere. Rapid successive edits (typing, dragging a slider) merge
 * into one step; call `breakGroup()` before a structural change so it gets a step of its own.
 */
export function useEditHistory<T>(value: T, setValue: (next: T) => void) {
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const previous = useRef(value);
  const skip = useRef(false);
  const lastEdit = useRef(0);
  const [, rerender] = useState(0);

  useEffect(() => {
    if (value === previous.current) return;
    if (skip.current) {
      skip.current = false;
      previous.current = value;
      return;
    }
    const now = Date.now();
    if (now - lastEdit.current > GROUP_MS || past.current.length === 0) {
      past.current.push(previous.current);
      if (past.current.length > MAX_STEPS) past.current.shift();
    }
    lastEdit.current = now;
    future.current = [];
    previous.current = value;
    rerender((n) => n + 1);
  }, [value]);

  const undo = useCallback(() => {
    const target = past.current.pop();
    if (target === undefined) return;
    future.current.push(previous.current);
    skip.current = true;
    lastEdit.current = 0;
    setValue(target);
    rerender((n) => n + 1);
  }, [setValue]);

  const redo = useCallback(() => {
    const target = future.current.pop();
    if (target === undefined) return;
    past.current.push(previous.current);
    skip.current = true;
    lastEdit.current = 0;
    setValue(target);
    rerender((n) => n + 1);
  }, [setValue]);

  const breakGroup = useCallback(() => { lastEdit.current = 0; }, []);

  return { undo, redo, breakGroup, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}
