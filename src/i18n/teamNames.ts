import type { Team } from '../domain';
import type { Locale } from './index';

/**
 * Team names are stored as stable keys (the colour of the palette entry) and turned into "colour and animal" only when shown,
 * so a Room, a saved session or a Player on the other language always sees the name in their own language.
 */
const TEAM_NAMES: Record<Locale, Record<string, string>> = {
  en: { teal: 'Teal Dolphins', red: 'Red Foxes', blue: 'Blue Sharks', gold: 'Gold Lions', purple: 'Purple Owls', green: 'Green Frogs' },
  pl: { teal: 'Turkusowe Delfiny', red: 'Czerwone Lisy', blue: 'Niebieskie Rekiny', gold: 'Złote Lwy', purple: 'Fioletowe Sowy', green: 'Zielone Żaby' },
};

export function teamLabel(team: Pick<Team, 'name'> | null | undefined, locale: Locale): string | undefined {
  if (!team) return undefined;
  return TEAM_NAMES[locale][team.name] ?? team.name;
}
