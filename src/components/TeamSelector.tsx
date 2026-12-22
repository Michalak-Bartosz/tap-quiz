import { type Team } from '../domain';
import { Select } from '../ui/Select';
import type { Locale } from '../i18n';
import { teamLabel } from '../i18n/teamNames';

/** Picks a team wherever one is picked: joining, the Player's lobby and the Host's between-round controls. */
export function TeamSelector({ teams, value, label, locale, disabled = false, required, labelledBy, counts, maxMembers = Infinity, onChange }: {
  teams: Team[];
  locale: Locale;
  value?: string;
  /** Accessible name and placeholder; `labelledBy` replaces the name when the label is visible. */
  label: string;
  disabled?: boolean;
  required?: boolean;
  labelledBy?: string;
  /** Members per team, shown after the name; a team with more than `maxMembers` cannot be picked. */
  counts?: Record<string, number>;
  maxMembers?: number;
  onChange: (teamId: string) => void;
}) {
  const current = teams.find((team) => team.id === value);
  return (
    <div className="team-picker">
      <Select labelledBy={labelledBy} ariaLabel={current ? `${label}: ${teamLabel(current, locale)}` : label} placeholder={label}
        value={value ?? ''} required={required} disabled={disabled || teams.length === 0} onChange={onChange}
        options={teams.map((team) => {
          const count = counts?.[team.id] ?? 0;
          const name = teamLabel(team, locale) ?? team.name;
          return { value: team.id, label: counts ? `${name} (${count})` : name, swatch: team.color, disabled: count > maxMembers };
        })} />
    </div>
  );
}
