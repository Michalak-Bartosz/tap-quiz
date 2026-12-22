import { describe, expect, it } from 'vitest';
import { collectQuizIssues, newQuestion, type Question } from '../domain';
import { ISSUE_SECTION, issueCodesOf } from './issueSections';

const quiz = (question: Question) => ({ title: 'T', questions: [question] });
const codes = (question: Question) => collectQuizIssues(quiz(question)).map((issue) => issue.code);

describe('issue sections', () => {
  const base = { ...newQuestion(), text: 'A question', options: ['a', 'b'], correctOptionIndex: 0 };

  it('names the code of every rule written in the schema, not by its wording', () => {
    expect(codes({ ...base, kind: 'ORAL', options: [], parts: [{ id: 'p', label: 'x', value: 'y', visibility: 'hidden' }] } as Question)).toContain('oralNeedsBuzzer');
    expect(codes({ ...base, buzzer: { penalty: 0 } } as Question)).toContain('buzzerSettings');
    expect(codes({ ...base, single: { pick: 'host' } })).toContain('singleSettings');
    expect(codes({ ...base, options: ['a'] })).toContain('answerCount');
  });

  it('puts every question-level problem in exactly one section of the editor', () => {
    for (const code of [...new Set(Object.keys(ISSUE_SECTION))]) {
      const section = ISSUE_SECTION[code as keyof typeof ISSUE_SECTION];
      expect(section && issueCodesOf(section)).toContain(code);
    }
    expect(ISSUE_SECTION.oralNeedsBuzzer).toBe('delivery');
    expect(ISSUE_SECTION.pointsWeightType).toBe('settings');
  });
});
