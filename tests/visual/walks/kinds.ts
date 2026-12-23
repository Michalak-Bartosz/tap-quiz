import { expect, type Page } from '@playwright/test';
import type { Stage, Walk } from '../stage';
import { quizOf } from './quizzes';

const kindsQuiz = (stage: Stage) => {
  const base = { correctOptionIndex: 0, timeLimit: 120 };
  return quizOf(stage, 'kinds', 'Każdy rodzaj pytania', [
    { ...base, id: 'tf', kind: 'TRUE_FALSE', text: stage.text('Niebo jest niebieskie?'), options: ['Prawda', 'Fałsz'] },
    { ...base, id: 'multi', kind: 'MULTI', text: stage.text('Które liczby są parzyste?'), options: ['Dwa', 'Trzy', 'Cztery'].map((option) => stage.text(option)), correctOptionIndexes: [0, 2] },
    { ...base, id: 'order', kind: 'ORDERING', text: stage.text('Ułóż liczby od najmniejszej'), options: ['Jeden', 'Dwa', 'Trzy'].map((option) => stage.text(option)) },
    { ...base, id: 'slider', kind: 'SLIDER', text: stage.text('W którym roku człowiek stanął na Księżycu?'), options: [], slider: { min: 1900, max: 2000, step: 1, correct: 1969, tolerance: 0, closeRange: 40 } },
    { ...base, id: 'text', kind: 'TEXT', text: stage.text('Stolica Polski?'), options: [], acceptedAnswers: ['Warszawa'] },
  ]);
};

const endQuestion = (stage: Stage, host: Page) => host.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') }).click();

export const kinds: Walk = async (stage) => {
  const quiz = kindsQuiz(stage);
  await stage.seed([quiz]);
  const host = await stage.openSetup(quiz);
  const link = await stage.createRoom(host);
  const phone = await stage.join(link, 'Ola');
  await host.locator('.lobby-start .button-primary').click();

  const next = () => host.getByRole('button', { name: stage.exact('nextQuestion') }).click();
  const result = async () => expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });

  await expect(phone.locator('.is-true-false .answer-option')).toHaveCount(2);
  await stage.visit(host, 'host-true-false');
  await stage.visit(phone, 'player-true-false');
  await phone.locator('.answer-option').nth(0).click();
  await endQuestion(stage, host);
  await result();
  await stage.visit(host, 'host-true-false-results');

  await next();
  await expect(phone.locator('.multi-answer')).toBeVisible();
  await stage.visit(host, 'host-multi');
  await phone.locator('.answer-option').nth(0).click();
  await stage.visit(phone, 'player-multi');
  await phone.locator('.multi-send').click();
  await endQuestion(stage, host);
  await result();
  await stage.visit(host, 'host-multi-results');
  await stage.visit(phone, 'player-multi-result');

  await next();
  await expect(phone.locator('.order-answer')).toBeVisible();
  await stage.visit(host, 'host-ordering');
  await phone.locator('.order-pool button').first().click();
  await stage.visit(phone, 'player-ordering');
  for (let left = 2; left > 0; left -= 1) await phone.locator('.order-pool button:not([aria-disabled="true"])').first().click();
  await phone.getByRole('button', { name: stage.exact('orderSendAnswer') }).click();
  await endQuestion(stage, host);
  await result();
  await stage.visit(host, 'host-ordering-results');
  await stage.visit(phone, 'player-ordering-result');

  await next();
  await expect(phone.locator('.slider-input')).toBeVisible();
  await stage.visit(host, 'host-slider');
  await stage.visit(phone, 'player-slider');
  await phone.locator('.slider-input').fill('1960');
  await phone.getByRole('button', { name: stage.exact('sliderSend') }).click();
  await endQuestion(stage, host);
  await result();
  await stage.visit(host, 'host-slider-results');
  await stage.visit(phone, 'player-slider-result');

  await next();
  await expect(phone.locator('.text-answer-input')).toBeVisible();
  await stage.visit(host, 'host-text');
  await phone.locator('.text-answer-input').fill(stage.text('Warszawa'));
  await stage.visit(phone, 'player-text');
  await phone.getByRole('button', { name: stage.exact('textSend') }).click();
  await endQuestion(stage, host);
  await result();
  await stage.visit(host, 'host-text-results');
};
