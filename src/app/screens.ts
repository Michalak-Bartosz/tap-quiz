import { type Phase } from '../domain';
import { Screen } from './types';

export function screenForPlayerPhase(phase: Phase, lastAnswer?: number): Screen {
  if (phase === 'LOBBY') return 'playerLobby';
  if (phase === 'QUESTION_ACTIVE') return 'answering';
  if (phase === 'ROUND_SUMMARY') return 'playerResult';
  return 'playerPodium';
}
