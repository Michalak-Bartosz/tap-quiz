import { Icon } from '../ui/Icon';
import { PlayerConnectionBanner } from '../components/PlayerConnectionBanner';
import { OPTION_ICONS, OPTION_CLASSES } from '../app/constants';
import { decodeSequence, encodeSequence, type PlayerRoomSnapshot, type PublicQuestion } from '../domain';
import { useState } from 'react';
import { useCountdownSound } from '../audio/useCountdownSound';
import { SliderAnswer, TextAnswer } from '../components/FreeAnswerInputs';
import { sliderValueAt } from '../questionTypes';
import type { AppModel } from '../app/useAppModel';

export function AnsweringScreen({ app, snapshot, currentQuestion }: { app: AppModel; snapshot: PlayerRoomSnapshot; currentQuestion: PublicQuestion }) {
  const { countdown, locale, player, selectedOption, selectedText, submitAnswer, t } = app;
  const isOrdering = currentQuestion.kind === 'ORDERING';
  const isTrueFalse = currentQuestion.kind === 'TRUE_FALSE';
  const slider = currentQuestion.kind === 'SLIDER' ? currentQuestion.slider : undefined;
  const isText = currentQuestion.kind === 'TEXT';
  // A sent order stays editable until time runs out, and survives a remount after reconnecting.
  const [picked, setPicked] = useState<number[]>(() =>
    isOrdering && selectedOption !== null ? decodeSequence(selectedOption, currentQuestion.options.length) : []);
  const orderSent = isOrdering && selectedOption !== null && picked.length === currentQuestion.options.length &&
    encodeSequence(picked) === selectedOption;
  const locked = snapshot.clipPending || (snapshot.endsAt !== undefined && countdown <= 0 && !snapshot.audioClipActive);
  useCountdownSound(countdown, snapshot.endsAt !== undefined && !snapshot.audioClipActive && !snapshot.clipPending);
  return (
    <main className="player-page answering-page">
      <div className="player-topline"><span><span className="brand-mark small">T</span> <b>{snapshot.questionIndex + 1} / {snapshot.quiz.questions.length}</b></span><span role="timer" aria-label={`${countdown}s`} className={`player-clock ${countdown <= 5 && snapshot.endsAt !== undefined ? 'urgent' : ''}`}>{snapshot.audioClipActive ? <Icon name="musicNote" /> : snapshot.endsAt === undefined ? '…' : `${countdown}s`}</span></div>
      <PlayerConnectionBanner app={app} />
      <div className="player-progress"><span className={countdown <= 5 && snapshot.endsAt !== undefined ? 'urgent' : undefined} style={{ width: `${Math.max(0, Math.min(100, countdown / currentQuestion.timeLimit * 100))}%` }} /></div>
      <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
      <h1 className="player-question-text">{currentQuestion.text}</h1>
      <div className="answer-status" role="status">{snapshot.clipPending ? t('listenClip') : selectedOption === null ? (isOrdering ? t('tapInOrder') : slider ? t('tapSlider') : isText ? t('typeAnswer') : t('tapAnswer')) : `${isOrdering ? '' : slider ? `${sliderValueAt(slider, selectedOption)} · ` : isText ? `${selectedText} · ` : `${String.fromCharCode(65 + selectedOption)} · `}${t('answerSent')}`}</div>
      {slider ? (
        <SliderAnswer key={currentQuestion.id} slider={slider} sentIndex={selectedOption} locked={locked} onSubmit={(index) => submitAnswer(index)} t={t} />
      ) : isText ? (
        <TextAnswer key={currentQuestion.id} sentText={selectedOption === null ? null : selectedText} locked={locked} onSubmit={(text) => submitAnswer(0, text)} t={t} />
      ) : isOrdering ? (
        <div className="order-answer">
          <ol className="order-slots">{currentQuestion.options.map((_, position) => (
            <li key={position} className={`order-slot ${picked[position] !== undefined ? 'filled' : ''}`}>
              <b>{position + 1}</b>
              {picked[position] !== undefined
                ? <button type="button" className="order-slot-item" disabled={locked} aria-label={`${t('orderRemoveItem')}: ${currentQuestion.options[picked[position]]}`}
                  onClick={() => setPicked(picked.slice(0, position))}>{currentQuestion.options[picked[position]]}<Icon name="close" size="1em" /></button>
                : null}
            </li>
          ))}</ol>
          <>
            <ul className="order-pool">{currentQuestion.options.map((option, index) => (
              <li key={index}><button type="button" disabled={locked || picked.includes(index)} onClick={() => setPicked([...picked, index])}>{option}</button></li>
            ))}</ul>
            <div className="order-actions">
              <button type="button" className="button button-quiet" disabled={locked || picked.length === 0} onClick={() => setPicked([])}>{t('orderResetAnswer')}</button>
              <button type="button" className="button button-primary" disabled={locked || orderSent || picked.length !== currentQuestion.options.length} onClick={() => submitAnswer(encodeSequence(picked))}>{orderSent ? t('orderAnswerSent') : selectedOption !== null ? t('orderUpdateAnswer') : t('orderSendAnswer')}</button>
            </div>
          </>
        </div>
      ) : (
      <div className={`answer-grid ${isTrueFalse ? 'tf-grid ' : ''} ${selectedOption !== null ? 'has-selection' : ''}`}>
        {currentQuestion.options.map((option, index) => (
          <button key={index} disabled={locked} aria-pressed={selectedOption === index} className={`answer-tile ${OPTION_CLASSES[index]} ${selectedOption === index ? 'answer-selected' : ''}`} onClick={() => submitAnswer(index)}>
            <span><Icon name={OPTION_ICONS[index]} size="1em" /> <b>{String.fromCharCode(65 + index)}</b></span><strong>{option}</strong>{selectedOption === index && <i className="answer-check"><Icon name="check" size="1.2em" /></i>}
          </button>
        ))}
      </div>
      )}
      <div className="player-score-line"><span>{player?.nickname}{player?.teamId ? ` · ${snapshot.teams.find((team) => team.id === player.teamId)?.name}` : ''}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong></div>
    </main>
  );
}
