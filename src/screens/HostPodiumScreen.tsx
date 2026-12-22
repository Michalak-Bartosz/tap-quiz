import { Suspense } from 'react';
import { lazyScreen } from '../chunks/lazyScreen';
import { ChunkErrorBoundary } from '../chunks/ChunkErrorBoundary';
import { formatQuestionCount } from '../i18n';
import { Podium } from '../components/Podium';
import { type RoomSnapshot } from '../domain';
import type { AppModel } from '../app/useAppModel';
// The report (statistics and export) is only used after the game, so it loads on demand.
const ResultsExport = lazyScreen(() => import('../components/ResultsExport'), 'ResultsExport');
const QuizStats = lazyScreen(() => import('../components/QuizStats'), 'QuizStats');
import { ReactionLayer } from '../components/ReactionLayer';
import { Icon } from '../ui/Icon';

export function HostPodiumScreen({ app, snapshot }: { app: AppModel; snapshot: RoomSnapshot }) {
  const { endHostRoom, exportQuiz, playAgain, locale, orderedPlayers, reactions, t, setNotice } = app;
  return (
    <main className="page podium-page">
      <div className="podium-heading"><p className="eyebrow">{t('thatIsAWrap')}</p><h1>{t('whatAFinish')}</h1><p>{snapshot.quiz.title} · {formatQuestionCount(snapshot.quiz.questions.length, locale)}</p></div>
      <Podium players={orderedPlayers} teams={snapshot.teams} teamMode={snapshot.teamMode} locale={locale}
        totalQuestions={snapshot.quiz.questions.length} finalPodium={snapshot.finalPodium} />
      <div className="podium-actions"><button className="button button-quiet" onClick={() => exportQuiz(snapshot.quiz)}>{t('exportThisQuiz')}</button><button className="button button-quiet" onClick={() => endHostRoom(false)}>{t('exitToLibrary')}</button><button className="button button-primary" onClick={playAgain}><Icon name="replay" /> {t('playAgain')}</button></div>
      <ChunkErrorBoundary quiet>
        <Suspense fallback={null}>
          <ResultsExport snapshot={snapshot} locale={locale} notify={setNotice} />
          <QuizStats snapshot={snapshot} locale={locale} />
        </Suspense>
      </ChunkErrorBoundary>
      <ReactionLayer reactions={reactions} />
    </main>
  );
}
