import { describe, expect, it } from 'vitest';
import { duplicateTitle } from './library/quizDuplicate';

describe('duplicateTitle', () => {
  it('appends the suffix to a short title', () => {
    expect(duplicateTitle('Quiz', 'copy')).toBe('Quiz (copy)');
  });
  it('keeps the suffix and the 70-character limit for a long title', () => {
    const result = duplicateTitle('x'.repeat(70), 'copy');
    expect([...result]).toHaveLength(70);
    expect(result.endsWith('… (copy)')).toBe(true);
  });
  it('never cuts an emoji in half', () => {
    const result = duplicateTitle('😀'.repeat(70), 'kopia');
    expect(result).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/);
    expect(result.endsWith(' (kopia)')).toBe(true);
  });
});
