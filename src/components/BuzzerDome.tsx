import { Icon } from '../ui/Icon';

/** What a `.buzzer-button` draws: the round dome, on the phone and in the editor's preview of it. Without it the label is invisible. */
export function BuzzerDome({ label }: { label: string }) {
  return (
    <span className="buzzer-stage">
      <span className="buzzer-dome">
        <Icon name="bolt" size="2.75em" />
        <span>{label}</span>
      </span>
    </span>
  );
}
