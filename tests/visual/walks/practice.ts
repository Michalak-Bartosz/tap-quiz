import type { Walk } from '../stage';
import { basicQuiz } from './quizzes';

/** Playing a quiz alone, from its rules to the result. */
export const practice: Walk = async (stage) => {
  const quiz = basicQuiz(stage);
  await stage.seed([quiz]);
  const page = await stage.open('player');
  await page.getByRole('button', { name: stage.exact('practiceSoloLabel', { name: quiz.quiz.title }) }).click();
  await page.mouse.move(0, 0);
  await stage.visit(page, 'practice-setup');
  await stage.button(page, 'practiceStart').click();
  await stage.visit(page, 'practice-question');

  await page.locator('.answer-option').first().click();
  await stage.visit(page, 'practice-feedback');
  await stage.button(page, 'practiceNext').click();
  await page.locator('.practice-quit').click();
  await stage.visit(page, 'practice-exit');
  await page.getByRole('alertdialog').getByRole('button', { name: stage.exact('practiceKeepGoing') }).click();
  await page.locator('.answer-option').nth(1).click();
  await stage.button(page, 'practiceSeeResults').click();
  await stage.visit(page, 'practice-result');
};
