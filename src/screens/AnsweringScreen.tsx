import { Icon } from '../ui/Icon';
import { OPTION_SYMBOLS, OPTION_CLASSES } from '../app/constants';
import { type PlayerRoomSnapshot, type PublicQuestion } from '../domain';
import type { AppModel } from '../app/useAppModel';

export function AnsweringScreen({ app, snapshot, currentQuestion }: { app: AppModel; snapshot: PlayerRoomSnapshot; currentQuestion: PublicQuestion }) {
  const { countdown, locale, player, selectedOption, submitAnswer, t } = app;
  return (
    <main className="player-page answering-page">
      <div className="player-topline"><span><span className="brand-mark small">T</span> <b>{snapshot.questionIndex + 1} / {snapshot.quiz.questions.length}</b></span><span className={`player-clock ${countdown <= 5 && snapshot.endsAt !== undefined ? 'urgent' : ''}`}>{snapshot.audioClipActive ? '♪' : snapshot.endsAt === undefined ? '…' : `${countdown}s`}</span></div>
      <div className="player-progress"><span style={{ width: `${Math.max(0, Math.min(100, countdown / currentQuestion.timeLimit * 100))}%` }} /></div>
      <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
      <div className="answer-status">{snapshot.clipPending ? t('listenClip') : selectedOption === null ? t('tapAnswer') : `${String.fromCharCode(65 + selectedOption)} · ${t('answerSent')}`}</div>
      <div className={`answer-grid ${selectedOption !== null ? 'has-selection' : ''}`}>
        {currentQuestion.options.map((option, index) => (
          <button key={index} disabled={snapshot.clipPending || (snapshot.endsAt !== undefined && countdown <= 0 && !snapshot.audioClipActive)} className={`answer-tile ${OPTION_CLASSES[index]} ${selectedOption === index ? 'answer-selected' : ''}`} onClick={() => submitAnswer(index)}>
            <span>{OPTION_SYMBOLS[index]} <b>{String.fromCharCode(65 + index)}</b></span><strong>{option}</strong>{selectedOption === index && <i className="answer-check"><Icon name="check" size="1.2em" /></i>}
          </button>
        ))}
      </div>
      <div className="player-score-line"><span>{player?.nickname}{player?.teamId ? ` · ${snapshot.teams.find((team) => team.id === player.teamId)?.name}` : ''}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong></div>
    </main>
  );
}
