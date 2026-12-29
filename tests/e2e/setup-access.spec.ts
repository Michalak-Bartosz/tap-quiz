import { expect, test } from '@playwright/test';
import { createRoom, openQuiz, question } from './helpers/room';

const stored = () => JSON.parse(localStorage.getItem('tapquiz_room_options_v1')!);

test('rules suggested by a quiz and ready-made sets leave the Player limit and join approval as the Host set them', async ({ context }) => {
  await context.addInitScript((quiz) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ manualApproval: true, maxPlayers: 20 }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'seeded', quiz }]));
  }, { title: 'Room quiz', description: '', questions: [question('2 + 2?')], suggestedRules: 'LESSON' });
  const host = await openQuiz(context, 'Room quiz');

  const lesson = host.getByRole('button', { name: 'Lesson', exact: true });
  await expect(lesson).toHaveAttribute('aria-pressed', 'true');
  await expect(host.getByText('The quiz suggests the “Lesson” rules.')).toBeVisible();

  await host.getByRole('button', { name: 'Party', exact: true }).click();
  await expect(host.getByRole('button', { name: 'Party', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // The set plus the Host's own limit can still be kept under a name.
  await expect(host.getByRole('button', { name: /Save these rules/ })).toBeVisible();
  // The rules are stored when the Room opens.
  await createRoom(host);
  await expect.poll(() => host.evaluate(stored)).toMatchObject({ manualApproval: true, maxPlayers: 20, shuffleQuestions: true });
});
