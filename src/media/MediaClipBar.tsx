import type { ReactNode } from 'react';
import { Icon } from '../ui/Icon';

/**
 * The one row under a clip: replay pill (audio and video only; YouTube has its own in-player bar), extra buttons, and one
 * line of status. It keeps its height in every state, so the answers below never move while a clip loads, starts, ends or fails.
 */
export function MediaClipBar({ ended, onReplay, replayLabel, finishedLabel, loadingLabel, hint, children }: {
  ended: boolean;
  onReplay?: () => void;
  replayLabel: string;
  finishedLabel: string;
  loadingLabel?: string;
  hint: string;
  children?: ReactNode;
}) {
  return (
    <div className="media-clip-actions">
      {onReplay && (
        <button type="button" className="media-clip-replay" onClick={onReplay}>
          <Icon name="replay" size="1.1em" /> {replayLabel}
        </button>
      )}
      {children}
      <span className={`media-clip-status${loadingLabel ? ' is-loading' : ''}`} role="status">{loadingLabel ?? (ended ? finishedLabel : '')}</span>
      {!loadingLabel && !ended && hint && <span className="media-clip-hint" aria-hidden="true">{hint}</span>}
    </div>
  );
}

/** Stands where a clip would be (same size) while its file is read or after it failed. */
type FrameAction = { label: string; run: () => void };

export function MediaFrame({ video, failed = false, text, retry, other }: { video: boolean; failed?: boolean; text: string; retry?: FrameAction; other?: FrameAction }) {
  return (
    <div className={`media-frame${video ? '' : ' is-audio'}`}>
      <p className={failed ? 'media-error' : 'media-loading'} role="status">{text}</p>
      {[retry, other].map((action) => action && <button key={action.label} type="button" className="button button-quiet" onClick={action.run}>{action.label}</button>)}
    </div>
  );
}
