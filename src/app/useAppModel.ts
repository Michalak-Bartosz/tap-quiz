import { useAppState } from './useAppState';
import { useHostRoom } from '../host/useHostRoom';
import { usePlayerRoom } from '../player/usePlayerRoom';
import { useQuizLibrary } from './library/useQuizLibrary';

/** Composes the app's state and its Host, Player and library controllers into one view model. */
export function useAppModel() {
  const state = useAppState();
  const host = useHostRoom(state);
  const player = usePlayerRoom(state);
  const library = useQuizLibrary(state, host.returnToRoom);
  return { ...state, ...host, ...player, ...library };
}

export type AppModel = ReturnType<typeof useAppModel>;
