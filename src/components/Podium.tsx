import { EmptyState } from '../ui/Skeleton';
import { useEffect } from 'react';
import { playSound } from '../audio/sfx';
import { Confetti } from './Confetti';
import { Icon } from '../ui/Icon';
import { formatPlayerCount, translate, type Locale, type TranslationKey } from '../i18n';
import { teamLabel } from '../i18n/teamNames';
import { nobodyScored, rankLabel } from '../game/standings';
import { rankTeams, rankPlayers, type Player, type PublicPlayer, type RoomSnapshot, type Team } from '../domain';


type PodiumProps = {
  players: Array<Player | PublicPlayer>;
  teams: Team[];
  teamMode: boolean;
  totalQuestions: number;
  locale: Locale;
  finalPodium?: RoomSnapshot['finalPodium'];
  /** The viewing Player (phone): their row, or their team's in team mode, is marked in the standings. */
  selfId?: string;
  selfTeamId?: string;
};

export function Podium(props: PodiumProps) {
  if (!props.players.length) return <EmptyState className="podium-empty" icon="trophy" title={translate(props.locale, 'noPlayersPodium')} />;
  return <PodiumStage {...props} />;
}

function PodiumStage({ players, teams, teamMode, totalQuestions, finalPodium, locale, selfId, selfTeamId }: PodiumProps) {
  const t = (key: TranslationKey) => translate(locale, key);
  // A team nobody joined has nothing to celebrate (or a 0-point 'winner'): leave it off the podium and the standings.
  const playedTeams = teams.filter((team) => players.some((person) => person.teamId === team.id));
  const standings = teamMode
    ? rankTeams(playedTeams.length ? playedTeams : teams, players).map(({ team, averageScore, membersCount, rank }) => ({
      id: team.id,
      name: teamLabel(team, locale) ?? team.name,
      score: averageScore,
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
  // A podium place is earned with points: 0 points never gets a medal, even when everyone ties for it.
  const scoreless = nobodyScored(standings);
  const places = [...byRank(2), ...byRank(1), ...byRank(3)].filter((entry) => entry.score > 0).slice(0, 6);
  // Mirrors the CSS reveal delays in effects.css: 3rd place, 2nd place, drumroll, then the winner.
  const hasWinner = places.some((entry) => entry.rank === 1);
  useEffect(() => {
    if (!hasWinner) return;
    const ranks = new Set(places.map((entry) => entry.rank));
    // Reduced motion shows the whole podium at once (effects.css), so the sounds must not trail behind it.
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = (seconds: number) => (still ? 0 : seconds);
    if (ranks.has(3)) playSound('place', at(0.2));
    if (ranks.has(2)) playSound('place', at(0.9));
    playSound('drumroll', at(1.2));
    playSound('fanfare', at(2.2));
  }, [hasWinner]);
  return (
    <div className="podium-stage">
      {hasWinner && <Confetti count={48} delayMs={2200} />}
      {teamMode && <div className="mvp-callout"><strong>{t('teamMvp')}</strong><span>{finalPodium?.mvp ? finalPodium.mvp.nickname : t('noMvp')}</span></div>}
      {scoreless && <div className="podium-nobody" role="status"><Icon name="info" /><strong>{t('nobodyScored')}</strong><span>{t('nobodyScoredHint')}</span></div>}
      {!scoreless && <div className="podium-cards" style={{ gridTemplateColumns: `repeat(${places.length}, 1fr)` }}>{places.map((entry) => {
        return <article className={`podium-card place-${entry.rank}`} key={entry.id}><span className="podium-medal"><Icon name={entry.rank === 1 ? 'trophy' : 'medal'} /></span><small>{entry.rank === 1 ? t('firstPlace') : entry.rank === 2 ? t('secondPlace') : t('thirdPlace')}</small><h2>{entry.name}</h2><strong>{new Intl.NumberFormat(locale).format(entry.score)} <small>{t(teamMode ? 'averagePerPlayerUnit' : 'pointsUnit')}</small></strong>{entry.members !== entry.name && <p>{entry.members}</p>}{entry.rank === 1 && <span className="champion-ribbon">{t('champions')}</span>}</article>;
      })}</div>}
      {!scoreless && <div className="podium-base" style={{ gridTemplateColumns: `repeat(${places.length}, 1fr)` }}>{places.map((entry) => <span key={entry.id} className={`step-${entry.rank}`}>{entry.rank}</span>)}</div>}
      <section className="final-standings">
        <h2>{t('finalStandings')}</h2>
        {standings.map((standing) => <div className={`final-standing-row ${standing.id === (teamMode ? selfTeamId : selfId) ? 'is-you' : ''}`} key={standing.id}>
          <span className="rank-number">{rankLabel(standing.rank, scoreless)}</span>
          <strong>{standing.name}{standing.id === (teamMode ? selfTeamId : selfId) && <span className="you-tag">{t('youTag')}</span>}</strong>
          <span>{new Intl.NumberFormat(locale).format(standing.score)} {t(teamMode ? 'averagePerPlayerUnit' : 'pointsUnit')}</span>
          <small>{teamMode ? formatPlayerCount(standing.membersCount, locale) : `${standing.correctAnswers ?? 0}/${totalQuestions} ${t('correctCount')}`}</small>
        </div>)}
      </section>
    </div>
  );
}
