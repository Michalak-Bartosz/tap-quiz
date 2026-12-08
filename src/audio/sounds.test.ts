import { describe, expect, it } from 'vitest';
import { SOUNDS, soundDuration, type SoundName } from './sounds';

describe('synthesized sounds', () => {
  it('keeps every sound short, audible and within a sane frequency range', () => {
    for (const name of Object.keys(SOUNDS) as SoundName[]) {
      expect(SOUNDS[name].length).toBeGreaterThan(0);
      expect(soundDuration(name)).toBeLessThan(2);
      for (const note of SOUNDS[name]) {
        expect(note.freq).toBeGreaterThan(50);
        expect(note.freq).toBeLessThan(5000);
        expect(note.gain ?? 0).toBeLessThanOrEqual(1);
      }
    }
  });
});
