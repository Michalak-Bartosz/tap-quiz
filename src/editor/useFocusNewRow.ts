import { useCallback, useEffect, useRef } from 'react';

/**
 * After "add answer" the author types into the new row, so the focus goes there; it would otherwise stay on the button, or
 * be lost with a button that disappears. Call `rowAdded` in the click, and put `rowsRef` around the rows.
 */
export function useFocusNewRow<E extends HTMLElement>(count: number) {
  const rowsRef = useRef<E>(null);
  const waiting = useRef(false);
  useEffect(() => {
    if (!waiting.current) return;
    waiting.current = false;
    const rows = Array.from(rowsRef.current?.querySelectorAll('[data-answer-row]') ?? []);
    const fields = Array.from(rows[rows.length - 1]?.querySelectorAll<HTMLInputElement>('input:not([type=radio])') ?? []);
    (fields.find((field) => !field.value) ?? fields[0])?.focus();
  }, [count]);
  return { rowsRef, rowAdded: useCallback(() => { waiting.current = true; }, []) };
}
