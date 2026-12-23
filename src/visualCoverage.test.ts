import { describe, expect, it } from 'vitest';
import { DIALOGS, KIND_STATES, NOT_SCREENS, RETIRED_NUMBERS, SCREEN_STATES, STATES, type State, type StateId } from '../tests/visual/registry';

/**
 * The visual suite walks the states listed in tests/visual/registry.ts. These checks fail when the app grows something the
 * list does not name: a component, a dialog (screens and question kinds are caught by the registry's types).
 */
const sources = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./**/*.tsx', { query: '?raw', import: 'default', eager: true }))
    .map(([path, code]) => [path.replace(/^\.\//, '').replace(/\.tsx$/, ''), code]),
);
const states = Object.entries(STATES) as Array<[StateId, State]>;
const shown = new Set(states.flatMap(([, state]) => state.shows));

/** The shared dialog shells: what counts is who opens them. */
const SHELLS = new Set(['ui/notify/ConfirmDialog', 'ui/notify/Modal']);
const DIALOG = /<(?:ConfirmDialog|Modal)\b|role="(?:alert)?dialog"/g;

describe('the visual suite covers the whole app', () => {
  it('every component is put on screen by some state (add one to tests/visual/registry.ts and walk it)', () => {
    expect(Object.keys(sources).filter((path) => !shown.has(path) && !(path in NOT_SCREENS))).toEqual([]);
  });

  it('the registry names only components that exist', () => {
    expect([...shown, ...Object.keys(NOT_SCREENS)].filter((path) => !(path in sources))).toEqual([]);
  });

  it('every dialog has a state that opens it (list it in DIALOGS in tests/visual/registry.ts)', () => {
    const opened = Object.fromEntries(Object.entries(sources)
      .filter(([path]) => !SHELLS.has(path))
      .map(([path, code]) => [path, code.match(DIALOG)?.length ?? 0] as const)
      .filter(([, count]) => count > 0));
    expect(opened).toEqual(Object.fromEntries(Object.entries(DIALOGS).map(([path, ids]) => [path, ids.length])));
  });

  it('every state keeps its number: a new one takes the next free, a removed one goes to RETIRED_NUMBERS', () => {
    const used = [...states.map(([, state]) => state.no), ...RETIRED_NUMBERS].sort((a, b) => a - b);
    expect(used).toEqual(used.map((_, index) => index + 1));
  });

  it('screens and question kinds point at states that exist', () => {
    const ids = [...Object.values(SCREEN_STATES).flat(), ...Object.values(KIND_STATES).flatMap(Object.values), ...Object.values(DIALOGS).flat()];
    expect(ids.filter((id) => !(id in STATES))).toEqual([]);
  });
});
