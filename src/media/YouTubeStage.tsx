import type { CSSProperties } from 'react';
import { Icon } from '../ui/Icon';

/** Bar heights of the sound art, as parts of its height. */
const WAVE = [0.35, 0.6, 0.45, 0.85, 0.55, 1, 0.7, 0.9, 0.5, 0.75, 0.4, 0.65, 0.95, 0.55, 0.8, 0.45];

const Wave = () => (
  <span className="youtube-wave">
    {WAVE.map((height, index) => <i key={index} style={{ '--level': height, '--i': index } as CSSProperties} />)}
  </span>
);

/**
 * What TapQuiz draws between a chromeless YouTube embed and its own controls. The solid cover hides everything (loading, a
 * sound-only clip, a clip waiting for the auction). The masks hide only the places where YouTube paints its title, buttons and
 * links for a few seconds after every start, so the picture around them is already visible.
 */
export function YouTubeStage({ covered, soundOnly, masked, loadingLabel, art }: {
  covered: boolean;
  /** The picture never shows: sound-only clips and the auction. */
  soundOnly: boolean;
  masked: boolean;
  /** Set while the clip has not begun; the cover says so. */
  loadingLabel?: string;
  /** The note and the wave of a sound-only clip; left out where a button takes their place. */
  art: boolean;
}) {
  return (
    <div className="youtube-stage" aria-hidden="true">
      <div className={`youtube-masks${masked && !covered ? ' is-on' : ''}`}>
        <i className="youtube-mask-top" />
        <i className="youtube-mask-center"><Wave /></i>
        <i className="youtube-mask-bottom" />
      </div>
      <div className={`youtube-cover${covered ? ' is-on' : ''}${covered && soundOnly ? ' youtube-audio-cover' : ''}`}>
        {loadingLabel ? (
          <>
            <span className="youtube-spinner" />
            <span className="youtube-cover-label">{loadingLabel}</span>
          </>
        ) : soundOnly && art && (
          <>
            <span className="youtube-note"><Icon name="musicNote" size="2.2em" /></span>
            <Wave />
          </>
        )}
      </div>
    </div>
  );
}
