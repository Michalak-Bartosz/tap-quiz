import { EmptyState } from '../ui/Skeleton';
import { useEffect, type CSSProperties } from 'react';
import { playSound } from '../audio/sfx';
import { Confetti } from './Confetti';
import { CountUp } from './CountUp';
import { prefersStillness } from '../ui/motion';
import { Icon } from '../ui/Icon';
import { formatPlayerCount, translate, type Locale, type TranslationKey } from '../i18n';
import { LivesLeft } from './Lives';
import { teamLives } from '../round/lives';
import { teamLabel } from '../i18n/teamNames';
import { earnsPlace, nobodyScored, podiumOrder, rankLabel } from '../game/standings';
import { nicknameInitial } from '../game/nicknameFilter';
import { playedTeams, rankTeams, rankPlayers, type Player, type PublicPlayer, type RoomSnapshot, type Team } from '../domain';


/** When each place appears, in milliseconds; the same moments as `--reveal-delay` in podium.css. */
const REVEAL_MS = { 3: 200, 2: 900, 1: 2200 } as const;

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
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  // How many questions a Player took part in: with lives, or one Player asked at a time, it is not the whole quiz.
  const played = new Map(finalPodium?.finalStandings.map((standing) => [standing.playerId, standing.totalQuestions]));
  const standings = teamMode
    ? rankTeams(playedTeams(teams, players), players).map(({ team, score, membersCount, rank }) => ({
      id: team.id,
      name: teamLabel(team, locale) ?? team.name,
      score,
      rank,
      lives: teamLives(players, team.id),
      correctAnswers: undefined,
      members: players.filter((person) => person.teamId === team.id).map((person) => person.nickname).join(' · ') || t('noPlayersYet'),
      membersCount,
      color: team.color,
    }))
    : rankPlayers(players).map((person) => ({
      id: person.id,
      name: person.nickname,
      score: person.score,
      rank: person.rank,
      lives: person.lives,
      correctAnswers: person.correctAnswers,
      members: person.nickname,
      membersCount: 1,
      color: undefined,
    }));
  // Tied entries share a step, so every entry ranked 1-3 is shown, with rank 1 in the middle.
  // A podium place is earned with points or by surviving: 0 points alone never gets a medal, even when everyone ties for it.
  const scoreless = nobodyScored(standings);
  const places = podiumOrder(standings.filter((entry) => entry.rank <= 3 && earnsPlace(entry)).slice(0, 6));
  // Mirrors the CSS reveal delays in podium.css: 3rd place, 2nd place, drumroll, then the winner.
  const winners = places.filter((entry) => entry.rank === 1).length;
  const hasWinner = winners > 0;
  // One or two places keep the width a place has on a full podium instead of stretching across the page.
  const columns = { '--places': places.length } as CSSProperties;
  useEffect(() => {
    if (!hasWinner) return;
    const ranks = new Set(places.map((entry) => entry.rank));
    // Reduced motion shows the whole podium at once (effects.css), so the sounds must not trail behind it.
    const still = prefersStillness();
    const at = (milliseconds: number) => (still ? 0 : milliseconds / 1000);
    if (ranks.has(3)) playSound('place', at(REVEAL_MS[3]));
    if (ranks.has(2)) playSound('place', at(REVEAL_MS[2]));
    playSound('drumroll', at(REVEAL_MS[1] - 1000));
    playSound('fanfare', at(REVEAL_MS[1]));
  }, [hasWinner]);
  return (
    <div className="podium-stage">
      {hasWinner && <Confetti count={48} burst={40} delayMs={REVEAL_MS[1]} />}
      {teamMode && <div className="mvp-callout"><strong>{t('teamMvp')}</strong><span>{finalPodium?.mvp ? finalPodium.mvp.nickname : t('noMvp')}</span></div>}
      {scoreless && <div className="podium-nobody" role="status"><Icon name="info" /><strong>{t('nobodyScored')}</strong><span>{t('nobodyScoredHint')}</span></div>}
      {!scoreless && <div className="podium-cards" data-crowded={places.length > 3 || undefined} style={columns}>{places.map((entry) => (
        <article className={`podium-card place-${entry.rank}`} key={entry.id}>
          <div className="podium-figure">
            {entry.rank === 1 && <span className="champion-ribbon">{t(teamMode || winners > 1 ? 'champions' : 'champion')}</span>}
            <span className="podium-avatar" style={entry.color ? { '--avatar-color': entry.color } as CSSProperties : undefined}>
              <span aria-hidden="true">{nicknameInitial(entry.name)}</span>
              <span className="podium-medal"><Icon name={entry.rank === 1 ? 'trophy' : 'medal'} /></span>
            </span>
            <span className="sr-only">{t(entry.rank === 1 ? 'firstPlace' : entry.rank === 2 ? 'secondPlace' : 'thirdPlace')}</span>
            <h2>{entry.name}</h2>
            <strong><CountUp value={entry.score} delayMs={REVEAL_MS[entry.rank as 1 | 2 | 3]} locale={locale} /> <small>{t('pointsUnit')}</small></strong>
            <LivesLeft lives={entry.lives} t={t} />
            {entry.members !== entry.name && <p>{entry.members}</p>}
          </div>
          <div className="podium-step" aria-hidden="true">{entry.rank}</div>
        </article>
      ))}</div>}
      <section className="final-standings">
        <h2>{t('finalStandings')}</h2>
        {standings.map((standing) => <div className={`final-standing-row ${standing.id === (teamMode ? selfTeamId : selfId) ? 'is-you' : ''}`} key={standing.id}>
          <span className="rank-number">{rankLabel(standing.rank, scoreless)}</span>
          <strong>{standing.name}{standing.id === (teamMode ? selfTeamId : selfId) && <span className="you-tag">{t('youTag')}</span>}<LivesLeft lives={standing.lives} t={t} /></strong>
          <span>{new Intl.NumberFormat(locale).format(standing.score)} {t('pointsUnit')}</span>
          <small>{teamMode ? formatPlayerCount(standing.membersCount, locale) : `${standing.correctAnswers ?? 0}/${played.get(standing.id) ?? totalQuestions} ${t('correctCount')}`}</small>
        </div>)}
      </section>
    </div>
  );
}
