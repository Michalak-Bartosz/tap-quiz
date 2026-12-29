import { zipSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ImportError, readQuizFile } from './quizImport';

const t = (key: string, values?: Record<string, string | number>) => values ? `${key}:${JSON.stringify(values)}` : key;
const question = { id: 'q1', text: 'Capital of France?', options: ['Paris', 'Rome'], correctOptionIndex: 0, timeLimit: 20 };
const quiz = (title: string) => ({ title, description: '', questions: [question] });
const file = (content: string | Uint8Array, name = 'quiz.json') => new File([content as BlobPart], name);
const read = (f: File) => readQuizFile(f, t as never, []);

describe('readQuizFile', () => {
  it('reads one quiz and gives it a fresh id', async () => {
    const result = await read(file(JSON.stringify({ ...quiz('One'), id: 'old' })));
    expect(result.skipped).toBe(0);
    expect(result.valid).toHaveLength(1);
    expect(result.valid[0].title).toBe('One');
    expect(result.valid[0].id).not.toBe('old');
  });

  it('reads a list and counts the entries it skipped', async () => {
    const result = await read(file(JSON.stringify([quiz('A'), { title: 'Broken', questions: [] }, 5])));
    expect(result.valid.map((entry) => entry.title)).toEqual(['A']);
    expect(result.skipped).toBe(2);
    expect(result.firstProblem).toContain('importErrQuiz');
  });

  it('keeps the quiz of a ZIP whose list of clips is broken', async () => {
    const zip = zipSync({ 'quiz.json': strToU8(JSON.stringify(quiz('Zipped'))), 'manifest.json': strToU8('{"version":1,') });
    expect((await read(file(zip, 'quiz.zip'))).valid[0].title).toBe('Zipped');
  });

  it('reads a ZIP package', async () => {
    const zip = zipSync({ 'quiz.json': strToU8(JSON.stringify(quiz('Zipped'))) });
    expect((await read(file(zip, 'quiz.zip'))).valid[0].title).toBe('Zipped');
  });

  it('reads a ZIP whose quiz, with its pictures inside, is bigger than any one clip may be', async () => {
    const zip = zipSync({ 'quiz.json': strToU8(JSON.stringify(quiz('Many pictures')) + ' '.repeat(17 * 1024 * 1024)) });
    expect((await read(file(zip, 'quiz.zip'))).valid[0].title).toBe('Many pictures');
  });

  it('explains a ZIP without a quiz and a file that is not JSON', async () => {
    await expect(read(file(zipSync({ 'readme.txt': strToU8('hi') }), 'x.zip'))).rejects.toMatchObject({ key: 'importErrZipNoQuiz' });
    await expect(read(file('not json at all'))).rejects.toBeInstanceOf(ImportError);
  });

  it('refuses an empty list and a file with no valid quiz', async () => {
    await expect(read(file('[]'))).rejects.toThrow('importErrNoQuizzes');
    await expect(read(file(JSON.stringify([7, null])))).rejects.toThrow('importErrNoQuizzes');
  });
});
