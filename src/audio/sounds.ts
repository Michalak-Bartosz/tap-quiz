/** Sound effects are synthesized from these note lists, so no audio files are shipped (offline-safe, CSP-safe, no licensing). */
export type Note = {
  /** Frequency in Hz. */
  freq: number;
  /** Start offset in seconds from the moment the sound is triggered. */
  at: number;
  /** Duration in seconds. */
  dur: number;
  /** Peak gain, 0..1. */
  gain?: number;
  type?: OscillatorType;
  /** Optional glide target in Hz. */
  slideTo?: number;
};

export type SoundName = 'start' | 'tick' | 'timeUp' | 'reveal' | 'correct' | 'wrong' | 'drumroll' | 'place' | 'fanfare';

const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, A4 = 440, G4 = 392;

export const SOUNDS: Record<SoundName, Note[]> = {
  start: [{ freq: A4, at: 0, dur: 0.1, gain: 0.5 }, { freq: C6, at: 0.1, dur: 0.18, gain: 0.5 }],
  tick: [{ freq: 880, at: 0, dur: 0.05, gain: 0.35, type: 'square' }],
  timeUp: [{ freq: 330, at: 0, dur: 0.18, gain: 0.45, type: 'sawtooth' }, { freq: 220, at: 0.16, dur: 0.3, gain: 0.45, type: 'sawtooth' }],
  reveal: [{ freq: G4, at: 0, dur: 0.1, gain: 0.4 }, { freq: C5, at: 0.09, dur: 0.22, gain: 0.4 }],
  correct: [{ freq: C5, at: 0, dur: 0.12, gain: 0.5 }, { freq: E5, at: 0.1, dur: 0.12, gain: 0.5 }, { freq: G5, at: 0.2, dur: 0.3, gain: 0.5 }],
  wrong: [{ freq: 300, at: 0, dur: 0.3, gain: 0.45, type: 'triangle', slideTo: 180 }],
  drumroll: Array.from({ length: 14 }, (_, i) => ({ freq: 140, at: i * 0.07, dur: 0.06, gain: 0.1 + i * 0.02, type: 'triangle' as const })),
  place: [{ freq: C5, at: 0, dur: 0.15, gain: 0.5, type: 'triangle' }, { freq: G5, at: 0.08, dur: 0.2, gain: 0.4, type: 'triangle' }],
  fanfare: [
    { freq: C5, at: 0, dur: 0.14, gain: 0.5 }, { freq: C5, at: 0.16, dur: 0.14, gain: 0.5 },
    { freq: G5, at: 0.32, dur: 0.14, gain: 0.5 }, { freq: C6, at: 0.5, dur: 0.6, gain: 0.55 },
    { freq: E5, at: 0.5, dur: 0.6, gain: 0.3 }, { freq: G5, at: 0.5, dur: 0.6, gain: 0.3 },
  ],
};

/** Total length of a sound in seconds. */
export function soundDuration(name: SoundName): number {
  return Math.max(...SOUNDS[name].map((note) => note.at + note.dur));
}
