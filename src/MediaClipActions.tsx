import { Icon } from './ui/Icon';

export type ClipExtras = {
  muted: boolean;
  volume: number;
  rate: number;
  captions: boolean;
  onToggleMute: () => void;
  onVolume: (volume: number) => void;
  onCycleRate: () => void;
  onToggleCaptions: () => void;
  labels: { mute: string; unmute: string; volume: string; speed: string; captions: string };
};

/** Replay button, finished state, optional YouTube settings (volume, speed, captions) and shortcut hint under every clip. */
export function MediaClipActions({ ended, onReplay, replayLabel, finishedLabel, hint, extras }: {
  ended: boolean;
  onReplay: () => void;
  replayLabel: string;
  finishedLabel: string;
  hint: string;
  extras?: ClipExtras;
}) {
  return (
    <div className="media-clip-actions">
      <button type="button" className="button button-quiet media-clip-replay" onClick={onReplay}>
        <Icon name="replay" /> {replayLabel}
      </button>
      {extras && (
        <div className="media-clip-settings">
          <button type="button" className="media-clip-icon" onClick={extras.onToggleMute} aria-pressed={extras.muted}
            aria-label={extras.muted ? extras.labels.unmute : extras.labels.mute} title={extras.muted ? extras.labels.unmute : extras.labels.mute}>
            <Icon name={extras.muted || extras.volume === 0 ? 'volumeOff' : 'volumeUp'} size="1.4em" />
          </button>
          <input type="range" className="media-clip-volume" min={0} max={100} step={5} value={extras.muted ? 0 : extras.volume}
            aria-label={extras.labels.volume} onChange={(event) => extras.onVolume(Number(event.currentTarget.value))} />
          <button type="button" className="media-clip-icon media-clip-text" onClick={extras.onCycleRate}
            aria-label={`${extras.labels.speed}: ${extras.rate}×`} title={extras.labels.speed}>{extras.rate}×</button>
          <button type="button" className="media-clip-icon media-clip-text" onClick={extras.onToggleCaptions} aria-pressed={extras.captions}
            aria-label={extras.labels.captions} title={extras.labels.captions}>CC</button>
        </div>
      )}
      <span className="media-clip-status" role="status">{ended ? finishedLabel : ''}</span>
      <span className="media-clip-hint" aria-hidden="true">{hint}</span>
    </div>
  );
}
