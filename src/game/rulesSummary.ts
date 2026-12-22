import type { TranslationKey } from '../i18n';
import type { RoomOptions } from './roomOptions';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const TURN_SUMMARY: Record<RoomOptions['turn'], TranslationKey> = { quiz: 'sumTurnQuiz', all: 'sumTurnAll', single: 'sumTurnSingle', buzzer: 'sumTurnBuzzer' };

/** The rules about who answers and what a mistake costs, as one short sentence for the Host to read before starting. */
export function describeRules(options: RoomOptions, t: Translate): string {
  const parts: string[] = [t(TURN_SUMMARY[options.turn])];
  if (options.lives > 0) parts.push(t('sumLives', { count: options.lives }));
  if (options.turn === 'single' && options.nominate) parts.push(t('sumNominate'));
  if (options.turn === 'single' && options.lives > 0 && options.buzzerFrom >= 2) parts.push(t('sumFinale', { count: options.buzzerFrom }));
  if (options.turn === 'buzzer') {
    if (options.buzzerPenalty > 0) parts.push(t('sumPenalty', { percent: Math.round(options.buzzerPenalty * 100) }));
  } else if (options.wrongPenalty > 0) parts.push(t('sumPenalty', { percent: Math.round(options.wrongPenalty * 100) }));
  if (options.targetScore > 0) parts.push(t('sumTarget', { points: options.targetScore }));
  return `${parts.join('; ')}.`;
}
