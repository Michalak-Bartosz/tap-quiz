import { useEffect, useRef } from 'react';
import type { TranslationKey } from '../i18n';
import { dismissTopOverlay } from '../ui/overlayStack';
import { clearRoomAccessFromUrl } from './roomUrl';
import type { Screen } from './types';

/** Screens where a stray Back must not drop the Room or unsaved work: the button is absorbed and a hint is shown. */
export const GUARDED: ReadonlySet<Screen> = new Set(['lobby', 'question', 'summary', 'podium', 'playerLobby', 'answering', 'playerResult', 'playerPodium', 'editor']);

/**
 * The label of the button that really leaves each guarded screen, so the hint names the control the person can see.
 * `null` means the screen has none (a question is open); the hint then says when leaving becomes possible.
 */
export const BACK_EXIT_BUTTON: Partial<Record<Screen, TranslationKey | null>> = {
  lobby: 'closeRoom', question: 'closeRoom', summary: 'closeRoom', podium: 'exitToLibrary',
  playerLobby: 'leaveRoom', playerResult: 'leaveRoom', playerPodium: 'backToJoin', answering: null
};

type Options = {
  screen: Screen;
  setScreen: (screen: Screen) => void;
  /** The editor's own "back" action (asks before discarding changes). */
  leaveEditor: () => void;
  /** Shown when Back is absorbed on a live Room screen. */
  onBlocked: () => void;
};

/**
 * The app is a single page without routes, so the browser Back button (and the Android back gesture) used to leave
 * it. One history entry is kept while any screen other than the library is open: Back closes an open dialog first,
 * then returns to the library, and on live Room screens it is absorbed instead of dropping the Room.
 */
export function useBackButton({ screen, setScreen, leaveEditor, onBlocked }: Options) {
  const latest = useRef({ screen, setScreen, leaveEditor, onBlocked });
  latest.current = { screen, setScreen, leaveEditor, onBlocked };
  const guarded = useRef(false);
  const ignorePop = useRef(false);

  useEffect(() => {
    const inLibrary = screen === 'library';
    // The library belongs to no Room: an invitation left in the address would make the next join offer that old Room.
    if (inLibrary) clearRoomAccessFromUrl();
    if (!inLibrary && !guarded.current) {
      window.history.pushState({ tapquizGuard: true }, '');
      guarded.current = true;
    } else if (inLibrary && guarded.current) {
      guarded.current = false;
      if ((window.history.state as { tapquizGuard?: boolean } | null)?.tapquizGuard) {
        ignorePop.current = true;
        window.history.back();
      }
    }
  }, [screen]);

  useEffect(() => {
    const onPop = () => {
      // Stepping back off the guard lands on an older entry, which may still carry an invitation.
      if (latest.current.screen === 'library') clearRoomAccessFromUrl();
      if (ignorePop.current) { ignorePop.current = false; return; }
      const current = latest.current;
      if (!guarded.current) return;
      // An open dialog takes Back for itself; the screen behind it stays as it was.
      if (dismissTopOverlay()) { window.history.pushState({ tapquizGuard: true }, ''); return; }
      if (current.screen === 'editor') {
        window.history.pushState({ tapquizGuard: true }, '');
        current.leaveEditor();
      } else if (GUARDED.has(current.screen)) {
        window.history.pushState({ tapquizGuard: true }, '');
        current.onBlocked();
      } else {
        guarded.current = false;
        current.setScreen('library');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
}
