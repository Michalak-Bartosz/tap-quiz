import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { fakeSerial, type FakeMaster } from './helpers/serial';
import { stubYouTube } from './helpers/youtube';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';

// A game with a Player who is only a physical button, next to a phone Player, against a fake Master.
type MasterWindow = { __master: FakeMaster };

const press = (host: Page, number: number, reactionMs?: number) =>
  host.evaluate(([n, ms]) => (window as unknown as MasterWindow).__master.press(n!, ms), [number, reactionMs] as const);
const commands = (host: Page) => host.evaluate(() => (window as unknown as MasterWindow).__master.commands);
/** The latest command that opens, locks or resets the Master's round. */
const roundCommand = async (host: Page) => (await commands(host)).filter((command) => ['arm', 'lock', 'reset'].includes(command.cmd as string)).at(-1);

/** Seeds the quiz, opens a Room, adds `buttons` Players by button and one phone Player, and starts the game. */
async function play(context: BrowserContext, questions: Array<Record<string, unknown>>, buttons: number, inLobby?: (host: Page) => Promise<void>) {
  const base = { options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 20 };
  await seedQuiz(context, questions.map((extra, index) => ({ id: `q${index}`, ...base, ...extra })), { title: 'Button quiz', rules: null });
  await context.addInitScript(fakeSerial);
  const host = await openQuiz(context, 'Button quiz', (page) => page.setViewportSize({ width: 1280, height: 720 }));
  const link = await createRoom(host);
  await host.getByRole('button', { name: 'Connect buttons' }).click();
  await host.getByRole('button', { name: 'Add players by button' }).click();
  for (let number = 1; number <= buttons; number += 1) await press(host, number);
  await expect(host.locator('.roster-player')).toHaveCount(buttons);
  await host.getByRole('button', { name: 'Done adding' }).click();
  const phone = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await expect(host.locator('.roster-player')).toHaveCount(buttons + 1);
  await inLobby?.(host);
  await host.getByRole('button', { name: /Start game/ }).click();
  return { host, phone };
}

const next = (host: Page) => host.getByRole('button', { name: /Next question|See final podium/ }).click();

test('a button takes the floor, the Host taps the named tile, and questions for everybody pass the button by', async ({ context }) => {
  const { host, phone } = await play(context, [
    { text: 'Fruit?', delivery: 'buzzer' },
    { text: 'Which one do you sit on?', correctOptionIndex: 1 },
  ], 2);

  // Pressed while the question is still read: a false start, and the button stays closed for a moment.
  await press(host, 1);
  await expect.poll(() => roundCommand(host)).toEqual({ cmd: 'arm', host: 1, skip: 1 });
  await expect.poll(() => roundCommand(host)).toEqual({ cmd: 'arm', host: 1, skip: 0 });

  await press(host, 1);
  await expect(host.locator('.buzzer-holder')).toContainText('Button 1 has the floor');
  await expect(host.locator('.buzzer-hint')).toHaveText('Answering out loud. Tap the option they name.');
  await expect.poll(() => roundCommand(host)).toEqual({ cmd: 'lock', player: 1 });
  await expect(phone.locator('.buzzer-status')).toContainText('Button 1 has the floor');

  // A wrong tile shuts the button out and opens the buzzer for the others.
  await host.getByRole('button', { name: /Chair/ }).click();
  await expect(host.locator('.buzzer-shut-out')).toContainText('Button 1');
  await expect.poll(() => roundCommand(host)).toEqual({ cmd: 'arm', host: 1, skip: 1 });
  await phone.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  await expect(host.locator('.is-spoken-pick')).toHaveCount(0);
  // The buttons close quietly: a lock that names nobody would show them that time ran out.
  await expect.poll(() => roundCommand(host)).toEqual({ cmd: 'reset' });
  await phone.locator('.answer-option').filter({ hasText: 'Apple' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Ola took the round');

  await next(host);
  await expect(host.locator('.stage-progress')).toHaveText(/0 (of|\/) ?1/);
  await phone.locator('.answer-option').filter({ hasText: 'Chair' }).click();
  await expect(host.locator('.correct-reveal')).toBeVisible({ timeout: 15_000 });
});

test('two buttons: the earlier press wins, even when it arrives second', async ({ context }) => {
  const { host } = await play(context, [{ text: 'Name this song', kind: 'ORAL', options: [], delivery: 'buzzer' }], 2);
  await expect.poll(() => roundCommand(host)).toEqual({ cmd: 'arm', host: 1, skip: 0 });
  await host.waitForTimeout(600);
  await host.evaluate(() => {
    const master = (window as unknown as MasterWindow).__master;
    master.press(2, 500);
    master.press(1, 450);
  });
  await expect(host.locator('.buzzer-holder')).toContainText('Button 1 has the floor');
  await host.getByRole('button', { name: 'Correct' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Button 1 took the round');
});

test('asked alone, a button answers aloud: the question waits for the Host and the Host judges', async ({ context }) => {
  const { host } = await play(context, [
    { text: 'Which is a fruit?', delivery: 'single', single: { pick: 'host' } },
    { text: 'Capital of Poland?', kind: 'TEXT', options: [], acceptedAnswers: ['Warsaw'], delivery: 'single', single: { pick: 'host' }, timeLimit: 5 },
  ], 1);
  const asked = async () => {
    await expect(host.locator('.single-target')).toBeVisible();
    const pick = host.locator('.single-host .chip').filter({ hasText: 'Button 1' });
    if (await pick.count()) await pick.click();
    await expect(host.locator('.single-target')).toContainText('Button 1 answers');
  };

  await asked();
  await host.getByRole('button', { name: /Apple/ }).click();
  await expect(host.locator('.stage-scores > div').filter({ hasText: 'Button 1' }).locator('.round-delta')).toContainText('+1,000');

  await next(host);
  await asked();
  // Past its time the question stays open: the answer is being said, not typed.
  await host.waitForTimeout(6000);
  await expect(host.locator('.single-target')).toBeVisible();
  await expect(host.locator('.stage-question .eyebrow')).toHaveText('Time to answer is up');
  await host.getByRole('button', { name: 'Correct' }).click();
  await expect(host.locator('.stage-scores > div').filter({ hasText: 'Button 1' }).locator('.total-score')).toContainText('2,000');
});

// A Player without a phone has only the Host screen: what they read and what the Host taps must be on it.
test('a button asked alone keeps the answers on screen, also next to a clip', async ({ context }) => {
  await stubYouTube(context);
  const options = ['The Eiffel Tower in Paris, France', 'The Colosseum in Rome, Italy', 'The Opera House in Sydney, Australia', 'Big Ben in London, United Kingdom'];
  const text = 'Which of these famous landmarks is the song in this clip about, and in which city is it located?';
  const clip = { audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 10 };
  const { host } = await play(context, [{ text, options, delivery: 'single', single: { pick: 'host' }, ...clip }], 1);
  const pick = host.locator('.single-host .chip').filter({ hasText: 'Button 1' });
  await expect(host.locator('.single-target')).toBeVisible();
  if (await pick.count()) await pick.click();
  await expect(host.locator('.single-target')).toContainText('Button 1 answers');
  // Cinema mode, the default while a clip plays, would hide the answers.
  await expect(host.locator('.host-question-body')).not.toHaveClass(/is-cinema/);
  for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080]] as const) {
    await host.setViewportSize({ width, height });
    await expect(host.locator('.is-spoken-pick').last(), `${width}x${height}`).toBeInViewport({ ratio: 1 });
  }
});

test('on a 1024x600 Host the floor panel still says to tap the named option', async ({ context }) => {
  const { host } = await play(context, [{ text: 'Fruit?', delivery: 'buzzer' }], 1);
  await host.setViewportSize({ width: 1024, height: 600 });
  await expect.poll(() => roundCommand(host)).toEqual({ cmd: 'arm', host: 1, skip: 0 });
  await press(host, 1);
  await expect(host.locator('.buzzer-hint')).toBeVisible();
  await expect(host.locator('.buzzer-hint')).toBeInViewport({ ratio: 1 });
});

test('the buttons count down with the screen, and a lost cable is reported during the game', async ({ context }) => {
  await context.addInitScript(() => localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ getReady: true })));
  const { host } = await play(context, [{ text: 'Fruit?', delivery: 'buzzer' }], 1);
  const counted = async () => (await commands(host)).filter((command) => ['count', 'arm', 'reset'].includes(command.cmd as string));
  await expect.poll(counted, { timeout: 10_000 }).toEqual([
    // Sent on connecting: whatever an earlier game left on the buttons is cleared.
    { cmd: 'reset' },
    { cmd: 'count', n: 3 }, { cmd: 'count', n: 2 }, { cmd: 'count', n: 1 }, { cmd: 'reset' }, { cmd: 'arm', host: 1, skip: 0 },
  ]);

  await host.evaluate(() => (window as unknown as MasterWindow).__master.unplug());
  const toast = host.locator('.toast-item').filter({ hasText: 'Buttons disconnected.' });
  await expect(toast).toContainText('Players without one cannot buzz in until the buttons are back.');
  await host.evaluate(() => (window as unknown as MasterWindow).__master.plug());
  await expect(toast).toHaveCount(0);
});

// The Host screen must not show the answer, so without the judge only somebody who knows the quiz could decide.
test('the judge sees the answer and decides when a button is asked alone', async ({ context }) => {
  const judge = await context.newPage();
  const { host } = await play(context, [
    { text: 'Put these in order', kind: 'ORDERING', options: ['Egg', 'Larva', 'Adult'], delivery: 'single', single: { pick: 'host' } },
  ], 1, async (lobby) => {
    await judge.goto(await lobby.getByRole('textbox', { name: 'Judge on a phone' }).inputValue());
    await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live');
  });
  const pick = host.locator('.single-host .chip').filter({ hasText: 'Button 1' });
  await expect(host.locator('.single-target')).toBeVisible();
  if (await pick.count()) await pick.click();
  await expect(judge.locator('.judge-holder')).toContainText('Button 1 answers');
  await expect(judge.locator('.judge-answers li')).toHaveText(['1.Egg', '2.Larva', '3.Adult']);
  await judge.getByRole('button', { name: 'Correct' }).click();
  await expect(host.locator('.stage-scores > div').filter({ hasText: 'Button 1' }).locator('.round-delta')).toContainText('+1,000');
  await expect(judge.locator('.judge-note')).toContainText('Nothing to judge');
});

test('the judge is asked for a verdict only once the "get ready" countdown is over', async ({ context }) => {
  await context.addInitScript(() => localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ getReady: true })));
  const judge = await context.newPage();
  const { host } = await play(context, [
    { text: 'Put these in order', kind: 'ORDERING', options: ['Egg', 'Larva', 'Adult'], delivery: 'single' },
  ], 1, async (lobby) => {
    await judge.goto(await lobby.getByRole('textbox', { name: 'Judge on a phone' }).inputValue());
    await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live');
  });
  await expect(host.locator('.get-ready')).toBeVisible();
  await expect(judge.getByRole('button', { name: 'Correct' })).toHaveCount(0);
  // Told at once when the countdown ends, not at the Host's next heartbeat.
  await expect(host.locator('.get-ready')).toHaveCount(0, { timeout: 10_000 });
  await expect(judge.getByRole('button', { name: 'Correct' })).toBeVisible({ timeout: 2_000 });
});

test('what is pressed on the Master itself does not leave the buttons closed or missing', async ({ context }) => {
  const { host } = await play(context, [{ text: 'Name this song', kind: 'ORAL', options: [], delivery: 'buzzer' }], 2);
  const arm = { cmd: 'arm', host: 1, skip: 0 };
  await expect.poll(() => roundCommand(host)).toEqual(arm);
  const arms = async () => (await commands(host)).filter((command) => command.cmd === 'arm').length;

  // RESET on the Master.
  let before = await arms();
  await host.evaluate(() => (window as unknown as MasterWindow).__master.sendRaw('{"event":"reset","status":"ok"}\n'));
  await expect.poll(arms).toBe(before + 1);

  // START on the Master.
  before = await arms();
  await host.evaluate(() => (window as unknown as MasterWindow).__master.sendRaw('{"event":"armed","round":90,"players":2,"timestamp_us":1}\n'));
  await expect.poll(arms).toBe(before + 1);

  // "Clear the roster" on the Master: the Players' buttons are assigned again and armed.
  before = await arms();
  await host.evaluate(() => (window as unknown as MasterWindow).__master.clearRoster());
  await expect.poll(arms).toBe(before + 1);
  expect((await commands(host)).filter((command) => command.cmd === 'assign')).toHaveLength(2);
  await press(host, 1);
  await expect(host.locator('.buzzer-holder')).toContainText('has the floor');
});

test('after a correct answer said aloud the Host taps who is asked next', async ({ context }) => {
  await context.addInitScript(() => localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ nominate: true })));
  const { host } = await play(context, [
    { text: 'Fruit?', delivery: 'single', single: { pick: 'host' } },
    { text: 'Another fruit?', delivery: 'single', single: { pick: 'host' } },
  ], 2);
  // "Host picks": hand the question to a button unless it already has it.
  await expect(host.locator('.single-target')).toBeVisible();
  const first = host.locator('.single-host .chip').filter({ hasText: 'Button 1' });
  if (await first.count()) await first.click();
  await expect(host.locator('.single-target')).toContainText('Button 1 answers');
  await host.getByRole('button', { name: /Apple/ }).click();
  const nomination = host.locator('.spoken-nomination');
  await expect(nomination).toContainText('Button 1');
  const picked = nomination.locator('.chip').filter({ hasText: 'Ola' });
  await picked.click();
  await expect(picked).toHaveAttribute('aria-pressed', 'true');
  await expect(host.getByText('Ola was picked to be asked next')).toBeVisible();
  await next(host);
  await expect(host.locator('.single-target')).toContainText('Ola answers');
});
