/** One-click starting points for the prompt builder: the kinds, rules and way of answering that suit each way of playing. */
import type { RoomPresetId } from '../game/rulePresetIds';
import type { PromptDelivery, PromptKind, PromptRules } from './promptHints';
import type { PromptAnswering } from './promptSettings';

export type PromptScenario = {
  id: RoomPresetId;
  count: number;
  kinds: PromptKind[];
  rules: PromptRules;
  deliveries: PromptDelivery[];
  answering: PromptAnswering;
  musicClips: boolean;
};

export const PROMPT_SCENARIOS: readonly PromptScenario[] = [
  { id: 'LESSON', count: 15, kinds: ['CHOICE', 'MULTI', 'TRUE_FALSE', 'ORDERING', 'TEXT'], rules: 'LESSON', deliveries: [], answering: 'everyone', musicClips: false },
  { id: 'PARTY', count: 12, kinds: ['CHOICE', 'MULTI', 'TRUE_FALSE', 'SLIDER'], rules: 'PARTY', deliveries: [], answering: 'everyone', musicClips: false },
  { id: 'MELODY', count: 10, kinds: ['ORAL'], rules: 'MELODY', deliveries: [], answering: 'everyone', musicClips: true },
  { id: 'ELIMINATION', count: 20, kinds: ['CHOICE', 'TRUE_FALSE', 'TEXT'], rules: 'ELIMINATION', deliveries: [], answering: 'everyone', musicClips: false },
  { id: 'DUEL', count: 12, kinds: ['CHOICE', 'TRUE_FALSE', 'TEXT'], rules: 'DUEL', deliveries: [], answering: 'everyone', musicClips: false },
  { id: 'SPRINT', count: 20, kinds: ['TRUE_FALSE', 'CHOICE'], rules: 'SPRINT', deliveries: [], answering: 'everyone', musicClips: false },
];

const sameSet = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((item) => b.includes(item));

/** The scenario the current choices still match (the person can tweak the count freely), or undefined once they differ. */
export function matchingScenario(state: { kinds: PromptKind[]; rules: PromptRules; deliveries: PromptDelivery[]; answering: PromptAnswering; musicClips: boolean }): PromptScenario | undefined {
  return PROMPT_SCENARIOS.find((scenario) => scenario.rules === state.rules && scenario.musicClips === state.musicClips && scenario.answering === state.answering
    && sameSet(scenario.kinds, state.kinds) && sameSet(scenario.deliveries, state.deliveries));
}
