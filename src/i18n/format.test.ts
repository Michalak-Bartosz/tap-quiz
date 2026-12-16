import { describe, expect, it } from 'vitest';
import { formatRoundPoints, formatSeconds } from './format';

describe('formatSeconds', () => {
  it('uses the locale decimal separator with one decimal', () => {
    expect(formatSeconds(1234, 'en')).toBe('1.2');
    expect(formatSeconds(1234, 'pl')).toBe('1,2');
  });
  it('pads whole seconds and zero', () => {
    expect(formatSeconds(2000, 'en')).toBe('2.0');
    expect(formatSeconds(0, 'en')).toBe('0.0');
  });
});

describe('formatRoundPoints', () => {
  it('signs gains and losses and leaves zero bare', () => {
    expect(formatRoundPoints(500, 'en')).toBe('+500');
    expect(formatRoundPoints(-500, 'en')).toBe('−500');
    expect(formatRoundPoints(0, 'en')).toBe('0');
    expect(formatRoundPoints(-1200, 'pl')).toBe('\u22121200');
  });
  it('never prints negative zero', () => {
    expect(formatRoundPoints(-0, 'en')).toBe('0');
  });
});
