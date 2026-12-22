import { lazy, Suspense } from 'react';
import { formatQuestionCount } from '../i18n';
import { Podium } from '../components/Podium';
import { type RoomSnapshot } from '../domain';
import type { AppModel } from '../app/useAppModel';
// The report (statistics and export) is only used after the game, so it loads on demand.
const ResultsExport = lazy(() => import('../components/ResultsExport').then((module) => ({ default: module.ResultsExport })));
const QuizStats = lazy(() => import('../components/QuizStats').then((module) => ({ default: module.QuizStats })));
import { SharePodiumButton } from '../components/SharePodiumButton';
import { ReactionLayer } from '../components/ReactionLayer';
import { Icon } from '../ui/Icon';

export function HostPodiumScreen({ app, snapshot }: { app: AppModel; snapshot: RoomSnapshot }) {
  const { endHostRoom, exportQuiz, playAgain, locale, orderedPlayers, reactions, t, setNotice } = app;
  return (
    <main className="page podium-page">
      <div className="podium-heading"><p className="eyebrow">{t('thatIsAWrap')}</p><h1>{t('whatAFinish')}</h1><p>{snapshot.quiz.title} · {formatQuestionCount(snapshot.quiz.questions.length, locale)}</p></div>
      <Podium players={orderedPlayers} teams={snapshot.teams} teamMode={snapshot.teamMode} locale={locale}
        totalQuestions={snapshot.quiz.questions.length} finalPodium={snapshot.finalPodium} />
      <div className="podium-actions"><button className="button button-quiet" onClick={() => exportQuiz(snapshot.quiz)}>{t('exportThisQuiz')}</button><SharePodiumButton snapshot={snapshot} locale={locale} notify={setNotice} /><button className="button button-quiet" onClick={() => endHostRoom(false)}>{t('exitToLibrary')}</button><button className="button button-primary" onClick={playAgain}><Icon name="replay" /> {t('playAgain')}</button></div>
      <Suspense fallback={null}>
        <ResultsExport snapshot={snapshot} locale={locale} />
        <QuizStats snapshot={snapshot} locale={locale} />
      </Suspense>
      <ReactionLayer reactions={reactions} />
    </main>
  );
}
