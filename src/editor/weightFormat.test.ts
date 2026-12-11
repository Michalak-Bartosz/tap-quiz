import { describe, expect, it } from 'vitest';
import { formatWeight } from './weightFormat';

describe('formatWeight', () => {
  it('uses the decimal separator of the interface language', () => {
    expect(formatWeight(0.5, 'en')).toBe('×0.5');
    expect(formatWeight(1.5, 'pl')).toBe('×1,5');
    expect(formatWeight(2, 'pl')).toBe('×2');
  });
});
