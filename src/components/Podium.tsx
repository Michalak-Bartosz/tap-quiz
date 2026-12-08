import { Icon } from '../ui/Icon';
import { formatPlayerCount, translate, type Locale, type TranslationKey } from '../i18n';
import { rankTeams, rankPlayers, type Player, type PublicPlayer, type RoomSnapshot, type Team } from '../domain';


export function Podium({ players, teams, teamMode, totalQuestions, finalPodium, locale }: {
  players: Array<Player | PublicPlayer>;
  teams: Team[];
  teamMode: boolean;
  totalQuestions: number;
  locale: Locale;
  finalPodium?: RoomSnapshot['finalPodium'];
}) {
  const t = (key: TranslationKey) => translate(locale, key);
  if (!players.length) return <div className="empty-roster podium-empty">{t('noPlayersPodium')}</div>;
  const standings = teamMode
    ? rankTeams(teams, players).map(({ team, totalScore, membersCount, rank }) => ({
      id: team.id,
      name: team.name,
      score: totalScore,
      rank,
      correctAnswers: undefined,
      members: players.filter((person) => person.teamId === team.id).map((person) => person.nickname).join(' · ') || t('noPlayersYet'),
      membersCount,
    }))
    : rankPlayers(players).map((person) => ({
      id: person.id,
      name: person.nickname,
      score: person.score,
      rank: person.rank,
      correctAnswers: person.correctAnswers,
      members: person.nickname,
      membersCount: 1,
    }));
  // Tied entries share a step, so every entry ranked 1-3 is shown, with rank 1 in the middle.
  const byRank = (rank: number) => standings.filter((item) => item.rank === rank);
  const places = [...byRank(2), ...byRank(1), ...byRank(3)].slice(0, 6);
  return (
    <div className="podium-stage">
      {teamMode && <div className="mvp-callout"><strong>{t('teamMvp')}</strong><span>{finalPodium?.mvp ? finalPodium.mvp.nickname : t('noMvp')}</span></div>}
      <div className="podium-cards" style={{ gridTemplateColumns: `repeat(${places.length}, 1fr)` }}>{places.map((entry, visualIndex) => {
        return <article className={`podium-card place-${entry.rank}`} key={entry.id}><span className="podium-medal"><Icon name={entry.rank === 1 ? 'trophy' : 'medal'} /></span><small>{entry.rank === 1 ? t('firstPlace') : entry.rank === 2 ? t('secondPlace') : t('thirdPlace')}</small><h2>{entry.name}</h2><strong>{new Intl.NumberFormat(locale).format(entry.score)} <small>{t('pointsUnit')}</small></strong>{entry.members !== entry.name && <p>{entry.members}</p>}{entry.rank === 1 && <span className="champion-ribbon">{t('champions')}</span>}</article>;
      })}</div>
      <div className="podium-base" style={{ gridTemplateColumns: `repeat(${places.length}, 1fr)` }}>{places.map((entry) => <span key={entry.id} className={`step-${entry.rank}`}>{entry.rank}</span>)}</div>
      <section className="final-standings">
        <h2>{t('finalStandings')}</h2>
        {standings.map((standing) => <div className="final-standing-row" key={standing.id}>
          <span className="rank-number">{standing.rank}</span>
          <strong>{standing.name}</strong>
          <span>{new Intl.NumberFormat(locale).format(standing.score)} {t('pointsUnit')}</span>
          <small>{teamMode ? formatPlayerCount(standing.membersCount, locale) : `${standing.correctAnswers ?? 0}/${totalQuestions} ${t('correctCount')}`}</small>
        </div>)}
      </section>
    </div>
  );
}
