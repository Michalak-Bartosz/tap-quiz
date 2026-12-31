import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { OPTION_CLASSES, OPTION_ICONS } from '../app/constants';

type AnswerOptionState = 'selected' | 'correct' | 'wrong' | 'dim';

type Props = {
  index: number;
  text: string;
  /** `button` on the phone and in practice, `div` on the Host display. */
  as?: 'button' | 'div';
  state?: AnswerOptionState;
  badge?: ReactNode;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>;

/** One answer tile, shared by the Host display, the player's phone, practice and the editor preview. */
export function AnswerOption({ index, text, as = 'button', state, badge, className = '', ...buttonProps }: Props) {
  const cls = `answer-option ${OPTION_CLASSES[index] ?? ''}${state ? ` is-${state}` : ''}${className ? ` ${className}` : ''}`;
  const body = (
    <>
      <span className="answer-option-badge"><Icon name={OPTION_ICONS[index] ?? 'dot'} size="1em" /><b>{String.fromCharCode(65 + index)}</b></span>
      <strong className="answer-option-text" data-long={text.length > 45 || undefined} data-wraps={text.length > 24 || undefined}>{text}</strong>
      {state === 'selected' && <i className="answer-option-mark"><Icon name="check" size="1.2em" /></i>}
      {state === 'correct' && <i className="answer-option-mark"><Icon name="checkCircle" size="1.2em" /></i>}
      {state === 'wrong' && <i className="answer-option-mark"><Icon name="close" size="1.2em" /></i>}
      {badge}
    </>
  );
  if (as === 'div') return <div className={cls}>{body}</div>;
  return <button type="button" {...buttonProps} aria-pressed={state === 'selected' ? true : buttonProps['aria-pressed']} className={cls}>{body}</button>;
}
