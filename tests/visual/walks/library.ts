import { expect } from '@playwright/test';
import type { Walk } from '../stage';
import { basicQuiz, choice, quizOf } from './quizzes';

/** The library with its menus and dialogs, the AI sheet and the two error pages. */
export const library: Walk = async (stage) => {
  const quiz = basicQuiz(stage);
  await stage.seed([quiz, quizOf(stage, 'second', 'Muzyka lat 90.', [choice(stage, 'm1', 'Kto to śpiewa?')])]);
  const page = await stage.open('host');
  await stage.visit(page, 'library');

  await page.getByRole('button', { name: stage.exact('moreWaysToAdd') }).click();
  await stage.visit(page, 'library-add-menu');
  await page.keyboard.press('Escape');

  const card = page.locator('.quiz-card').filter({ hasText: quiz.quiz.title });
  await card.locator('.quiz-more, [aria-haspopup="menu"]').last().click();
  await stage.visit(page, 'library-card-menu');
  await page.getByRole('menuitem', { name: stage.exact('deleteQuizLabel', { name: quiz.quiz.title }) }).click();
  await stage.visit(page, 'library-delete');
  await page.getByRole('alertdialog').getByRole('button').first().click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);

  await stage.button(page, 'aiGenerate').click();
  await stage.visit(page, 'ai-build');
  await page.locator('.ai-sheet [role="tab"]').nth(1).click();
  await stage.visit(page, 'ai-paste');
  // YouTube is played by a stub: one video that works and one that does not exist.
  await page.route('https://www.youtube.com/oembed**', (route) => route.request().url().includes('gonegonego1')
    ? route.fulfill({ status: 400, body: 'Bad Request' })
    : route.fulfill({ json: { title: 'Queen - Bohemian Rhapsody (Official Video Remastered)' } }));
  const clip = (id: string, video: string) => ({ ...choice(stage, id, 'Kto to śpiewa?'), audioSourceType: 'youtube', youtubeVideoId: video });
  await page.locator('textarea.ai-paste').fill(JSON.stringify({ title: 'Muzyka', questions: [clip('q1', 'fJ9rUzIMcZQ'), clip('q2', 'gonegonego1')] }));
  await stage.visit(page, 'ai-paste-links');

  const lost = await stage.open('host', './404.html');
  await stage.visit(lost, 'not-found');

  const broken = await stage.open('host');
  await broken.route('**/assets/EditorScreen*', (route) => route.abort());
  await broken.locator('.library-page').waitFor();
  await stage.button(broken, 'createQuiz').click();
  await stage.visit(broken, 'chunk-error');
};
