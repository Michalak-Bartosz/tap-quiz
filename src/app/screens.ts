import { type Phase } from '../domain';
import { Screen } from './types';

/** The podium, or the last result that already carries it: a game may end before the last question (lives, point goal). */
export function gameIsOver(state: { phase: Phase; finalPodium?: unknown }): boolean {
  return state.phase === 'FINAL_PODIUM' || (state.phase === 'ROUND_SUMMARY' && Boolean(state.finalPodium));
}

export function screenForPlayerPhase(phase: Phase): Screen {
  if (phase === 'LOBBY') return 'playerLobby';
  if (phase === 'QUESTION_ACTIVE') return 'answering';
  if (phase === 'ROUND_SUMMARY') return 'playerResult';
  return 'playerPodium';
}
