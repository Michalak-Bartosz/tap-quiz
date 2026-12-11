import type { Team } from '../domain';
import type { Locale } from './index';

/**
 * Team names are stored as stable English keys (the palette name) and translated only when shown,
 * so a Room, a saved session or a Player on the other language always sees the name in their own language.
 */
const TEAM_NAMES: Record<Locale, Record<string, string>> = {
  en: { Jade: 'Jade', Coral: 'Coral', Cobalt: 'Cobalt', Gold: 'Gold', Orchid: 'Orchid', Fern: 'Fern' },
  pl: { Jade: 'Jadeit', Coral: 'Koral', Cobalt: 'Kobalt', Gold: 'Złoto', Orchid: 'Orchidea', Fern: 'Paproć' },
};

export function teamLabel(team: Pick<Team, 'name'> | null | undefined, locale: Locale): string | undefined {
  if (!team) return undefined;
  return TEAM_NAMES[locale][team.name] ?? team.name;
}
