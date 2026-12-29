import type { RoomSnapshot } from '../domain';
import type { TranslationKey } from '../i18n';
import type { HostButtons } from '../host/useHostButtons';
import { deliveryAt } from '../round/rules';
import { Icon } from '../ui/Icon';
import { InfoTip } from '../ui/InfoTip';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const PROBLEMS = { outdated: 'buttonsOutdated', unresponsive: 'buttonsUnresponsive', busy: 'buttonsBusy', lost: 'buttonsLost' } as const;

/** The quiet lobby row for the physical buttons; absent where the browser cannot reach them and no Player holds one. */
export function LobbyButtons({ buttons, snapshot, t }: { buttons: HostButtons; snapshot: RoomSnapshot; t: Translate }) {
  const { status, pairing } = buttons;
  const buttonOnly = snapshot.players.some((person) => person.noPhone);
  // A question everybody answers on their phone passes by a button alone.
  const needsPhone = buttonOnly && snapshot.quiz.questions.some((_, index) => deliveryAt(snapshot, index) === 'all');
  const target = pairing?.kind === 'assign' ? snapshot.players.find((person) => person.id === pairing.playerId) : undefined;
  if (!buttons.supported && !buttonOnly) return null;
  const troubled = (['silent', 'low'] as const).flatMap((trouble) => {
    const names = snapshot.players.filter((person) => person.button && buttons.troubles.get(person.button) === trouble).map((person) => person.nickname);
    return names.length ? [{ trouble, names: names.join(', ') }] : [];
  });
  const problem = status in PROBLEMS ? PROBLEMS[status as keyof typeof PROBLEMS] : undefined;
  return (
    <div className="lobby-buttons">
      {buttons.supported && <div className="lobby-buttons-row">
        {status === 'idle' && <span className="lobby-buttons-connect"><button className="text-button" onClick={buttons.connect}><Icon name="buzzer" /> {t('connectButtons')}</button><InfoTip text={t('tipConnectButtons')} /></span>}
        {status === 'connecting' && <p role="status">{t('buttonsConnecting')}</p>}
        {problem && <>
          <p role="status"><Icon name="warning" /> {t(problem)}</p>
          <button className="text-button" onClick={buttons.connect}>{t('connectButtons')}</button>
        </>}
        {status === 'ready' && <>
          <p role="status"><Icon name="buzzer" /> {!pairing ? t('buttonsReady')
            : target ? t('buttonsAssignHint', { name: target.nickname }) : t('buttonsJoinHint')}</p>
          {pairing
            ? <button className="text-button" onClick={buttons.stopPairing}>{t(pairing.kind === 'join' ? 'buttonsJoinDone' : 'confirmCancel')}</button>
            : <>
              <button className="text-button" onClick={() => buttons.startPairing({ kind: 'join' })}><Icon name="add" /> {t('buttonsJoin')}</button>
              <button className="text-button" onClick={buttons.disconnect}>{t('buttonsDisconnect')}</button>
            </>}
        </>}
      </div>}
      {troubled.map(({ trouble, names }) => <p key={trouble} className="lobby-buttons-trouble" role="status">
        <Icon name="warning" /> {t(trouble === 'low' ? 'buttonsLowBattery' : 'buttonsSilent', { names })}
      </p>)}
      {needsPhone && <p className="small-note">{t('buttonsOnlyNote')}</p>}
    </div>
  );
}
