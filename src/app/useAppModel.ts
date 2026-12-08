import { useAppState } from './useAppState';
import { useHostRoom } from './useHostRoom';
import { usePlayerRoom } from './usePlayerRoom';
import { useQuizLibrary } from './useQuizLibrary';

/** Composes the app's state and its Host, Player and library controllers into one view model. */
export function useAppModel() {
  const state = useAppState();
  const host = useHostRoom(state);
  const player = usePlayerRoom(state, host);
  const library = useQuizLibrary(state);
  return { ...state, ...host, ...player, ...library };
}

export type AppModel = ReturnType<typeof useAppModel>;
