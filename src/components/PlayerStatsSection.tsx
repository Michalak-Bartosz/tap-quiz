import { useMemo } from 'react';
import type { RoomSnapshot } from '../domain';
import { formatPlayerCount, translate, type Locale, type TranslationKey } from '../i18n';
import { teamLabel } from '../i18n/teamNames';
import { buildPlayerStats, type PlayerSummary } from '../quiz/playerStats';

/** Host-only post-game summary of every Player (and Team): accuracy, speed, streak, plus a few singled-out names. */
export function PlayerStatsSection({ snapshot, locale }: { snapshot: RoomSnapshot; locale: Locale }) {
  const stats = useMemo(() => buildPlayerStats(snapshot), [snapshot]);
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  const percent = (rate: number) => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(rate);
  const seconds = (value: number | null) => (value === null ? '–' : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} s`);
  const points = (value: number) => new Intl.NumberFormat(locale).format(value);
  if (!stats.players.some((person) => person.played > 0)) return null;

  const { fastest, mostAccurate, longestStreak } = stats.highlights;
  const highlights: Array<[string, PlayerSummary | null, string]> = [
    [t('statsHighlightFastest'), fastest, seconds(fastest?.avgCorrectTimeSec ?? null)],
    [t('statsHighlightAccurate'), mostAccurate, percent(mostAccurate?.accuracy ?? 0)],
    [t('statsHighlightStreak'), longestStreak, t('statsHighlightStreakValue', { count: longestStreak?.bestStreak ?? 0 })],
  ];
  const shown = highlights.filter(([, person]) => person);
  const teamName = (id: string) => {
    const team = snapshot.teams.find((item) => item.id === id);
    return (team && teamLabel(team, locale)) ?? id;
  };

  return (
    <details className="stats-section">
      <summary className="disclosure"><span>{t('statsPlayersSection')}</span><span className="stats-section-hint">{formatPlayerCount(stats.players.length, locale)}</span></summary>
      {shown.length > 0 && (
        <ul className="player-stats-highlights">
          {shown.map(([label, person, value]) => (
            <li key={label}><span>{label}</span><strong>{person!.nickname}</strong><em>{value}</em></li>
          ))}
        </ul>
      )}
      {stats.teams.length > 0 && (
        <>
          <h3 className="quiz-stats-subtitle">{t('statsTeamsTitle')}</h3>
          <div className="player-stats-scroll" role="region" tabIndex={0} aria-label={t('statsTeamsTitle')}>
            <table className="player-stats-table">
              <thead><tr><th>#</th><th>{t('statsColTeam')}</th><th>{t('statsColMembers')}</th><th>{t('statsColAccuracy')}</th><th>{t('statsColAvgTime')}</th><th>{t('resultsColScore')}</th></tr></thead>
              <tbody>
                {stats.teams.map((team) => (
                  <tr key={team.id}><td>{team.rank}</td><th scope="row">{teamName(team.id)}</th><td>{team.members}</td><td>{percent(team.accuracy)}</td><td>{seconds(team.avgCorrectTimeSec)}</td><td>{points(team.score)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <h3 className="quiz-stats-subtitle">{t('statsPlayersTitle')}</h3>
      <div className="player-stats-scroll" role="region" tabIndex={0} aria-label={t('statsPlayersTitle')}>
        <table className="player-stats-table">
          <thead><tr><th>#</th><th>{t('statsColPlayer')}</th><th>{t('statsColAccuracy')}</th><th>{t('statsColAvgTime')}</th><th>{t('statsColStreak')}</th><th>{t('resultsColScore')}</th></tr></thead>
          <tbody>
            {stats.players.map((person) => (
              <tr key={person.id}>
                <td>{person.rank}</td><th scope="row">{person.nickname}</th>
                <td>{person.correct}/{person.played} · {percent(person.accuracy)}</td>
                <td>{seconds(person.avgCorrectTimeSec)}</td><td>{person.bestStreak}</td><td>{points(person.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="player-stats-note">{t('statsTimeBasis')}</p>
    </details>
  );
}
