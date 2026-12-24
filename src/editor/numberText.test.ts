import { describe, expect, it } from 'vitest';
import { formatNumberText } from '../i18n/format';
import { parseNumberText, stepNumber } from './numberText';

describe('numbers in form fields', () => {
  it('reads a decimal comma and a decimal point in both languages', () => {
    for (const locale of ['pl', 'en']) {
      expect(parseNumberText('1,5', locale)).toBe(1.5);
      expect(parseNumberText('0.75', locale)).toBe(0.75);
      expect(parseNumberText('-12,5', locale)).toBe(-12.5);
      expect(parseNumberText(' 12 500 ', locale)).toBe(12500);
      expect(parseNumberText('1,', locale)).toBe(1);
    }
  });
  it('reads grouped thousands only where commas group them', () => {
    expect(parseNumberText('1,000', 'en')).toBe(1000);
    expect(parseNumberText('1,250,000.5', 'en')).toBe(1250000.5);
    expect(parseNumberText('1,000', 'pl')).toBe(1);
  });
  it('leaves unfinished and wrong text out', () => {
    for (const text of ['', '-', ',', 'abc', '1,2,3', '1.2.3', '--1']) expect(parseNumberText(text, 'pl')).toBeUndefined();
  });
  it('writes numbers the way the interface does', () => {
    expect(formatNumberText(1.5, 'pl')).toBe('1,5');
    expect(formatNumberText(1.5, 'en')).toBe('1.5');
    expect(formatNumberText(undefined, 'en')).toBe('');
    for (const value of [0, -2500, 0.1, 1e21]) expect(parseNumberText(formatNumberText(value, 'pl'), 'pl')).toBe(value);
  });
  it('steps inside the limits without rounding noise', () => {
    expect(stepNumber(0.2, 1, { step: 0.1 })).toBe(0.3);
    expect(stepNumber(120, 1, { max: 120 })).toBe(120);
    expect(stepNumber(undefined, -1, { min: 0 })).toBe(0);
  });
});
