import { useEffect, useSyncExternalStore } from 'react';

/**
 * True while a Practice question waits for an answer. The App keeps the "new version" toast away then (it would sit over
 * the answer tiles and swallow taps); the feedback, summary and library screens are free for it.
 */
let open = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const set = (value: boolean) => { if (open !== value) { open = value; listeners.forEach((listener) => listener()); } };

export function usePracticeQuestionOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open);
}

/** Mark a Practice question as open for as long as the calling component is mounted. */
export function useMarkPracticeQuestionOpen() {
  useEffect(() => { set(true); return () => set(false); }, []);
}
