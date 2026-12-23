import type { Team } from '../domain';
import type { Locale } from '../i18n';
import { teamLabel } from '../i18n/teamNames';

/**
 * Which team a Player named on screen plays for: its color and name. `compact` keeps only the color in sight (the name stays
 * for screen readers), for chips and tiles that have no room for both. Nothing outside a team game.
 */
export function TeamMark({ teams, teamId, locale, compact }: { teams: Team[]; teamId?: string; locale: Locale; compact?: boolean }) {
  const team = teams.find((candidate) => candidate.id === teamId);
  if (!team) return null;
  return (
    <span className="team-mark" style={{ ['--team-color' as string]: team.color }} data-compact={compact || undefined}>
      <span className="team-mark-swatch" aria-hidden="true" />
      <span className={compact ? 'sr-only' : 'team-mark-name'}>{teamLabel(team, locale)}</span>
    </span>
  );
}
