import { Icon } from '../ui/Icon';

/** Replay pill (audio and video only; YouTube has its own in-player bar), finished status and shortcut hint under a clip. */
export function MediaClipActions({ ended, onReplay, replayLabel, finishedLabel, hint }: {
  ended: boolean;
  onReplay?: () => void;
  replayLabel: string;
  finishedLabel: string;
  hint: string;
}) {
  return (
    <div className="media-clip-actions">
      {onReplay && (
        <button type="button" className="media-clip-replay" onClick={onReplay}>
          <Icon name="replay" size="1.1em" /> {replayLabel}
        </button>
      )}
      <span className="media-clip-status" role="status">{ended ? finishedLabel : ''}</span>
      <span className="media-clip-hint" aria-hidden="true">{hint}</span>
    </div>
  );
}
