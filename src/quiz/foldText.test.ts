import { describe, expect, it } from 'vitest';
import { foldText } from './foldText';

describe('foldText', () => {
  it('ignores case and diacritics', () => {
    expect(foldText('Żółw')).toBe('zolw');
    expect(foldText('ŁÓDŹ')).toBe('lodz');
    expect(foldText('Café Ñandú')).toBe('cafe nandu');
    expect(foldText('Żółw').includes(foldText('ZOL'))).toBe(true);
  });
});
