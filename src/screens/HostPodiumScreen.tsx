import { formatQuestionCount } from '../i18n';
import { Podium } from '../components/Podium';
import { type RoomSnapshot } from '../domain';
import type { AppModel } from '../app/useAppModel';
import { ResultsExport } from '../components/ResultsExport';
import { SharePodiumButton } from '../components/SharePodiumButton';
import { QuizStats } from '../components/QuizStats';
import { Icon } from '../ui/Icon';

export function HostPodiumScreen({ app, snapshot }: { app: AppModel; snapshot: RoomSnapshot }) {
  const { endHostRoom, exportQuiz, playAgain, locale, orderedPlayers, t, setNotice } = app;
  return (
    <main className="page podium-page">
      <div className="podium-heading"><p className="eyebrow">{t('thatIsAWrap')}</p><h1>{t('whatAFinish')}</h1><p>{snapshot.quiz.title} · {formatQuestionCount(snapshot.quiz.questions.length, locale)}</p></div>
      <Podium players={orderedPlayers} teams={snapshot.teams} teamMode={snapshot.teamMode} locale={locale}
        totalQuestions={snapshot.quiz.questions.length} finalPodium={snapshot.finalPodium} />
      <div className="podium-actions"><button className="button button-quiet" onClick={() => exportQuiz(snapshot.quiz)}>{t('exportThisQuiz')}</button><button className="button button-quiet" onClick={() => endHostRoom(false)}>{t('exitToLibrary')}</button><button className="button button-primary" onClick={playAgain}><Icon name="replay" /> {t('playAgain')}</button></div>
      <ResultsExport snapshot={snapshot} locale={locale}><SharePodiumButton snapshot={snapshot} locale={locale} notify={setNotice} /></ResultsExport>
      <QuizStats snapshot={snapshot} locale={locale} />
    </main>
  );
}
