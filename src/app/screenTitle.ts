import type { TranslationKey } from '../i18n';
import type { Screen } from './types';

/** The copy key of the browser tab title for each screen (WCAG 2.4.2: the title says where the Room is). */
export const SCREEN_TITLE_KEY: Record<Screen, TranslationKey> = {
  library: 'pageTitle_library',
  editor: 'pageTitle_editor',
  setup: 'pageTitle_setup',
  lobby: 'pageTitle_lobby',
  question: 'pageTitle_question',
  summary: 'pageTitle_summary',
  podium: 'pageTitle_podium',
  join: 'pageTitle_join',
  playerLobby: 'pageTitle_playerLobby',
  answering: 'pageTitle_answering',
  playerResult: 'pageTitle_playerResult',
  playerPodium: 'pageTitle_playerPodium',
  practice: 'pageTitle_practice',
};

/**
 * The title key for the screen in its current phase. The Host keeps the `question` screen while a round
 * ends, so the round result is told apart by the Room phase, not by the screen.
 */
export function titleKeyFor(screen: Screen, phase: string | undefined): TranslationKey {
  return phase === 'ROUND_SUMMARY' && screen === 'question' ? SCREEN_TITLE_KEY.summary : SCREEN_TITLE_KEY[screen];
}
