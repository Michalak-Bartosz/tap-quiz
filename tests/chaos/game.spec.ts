/**
 * Chaos games: a Host and a crowd of phones on the in-browser transport stub play whole games with rules, quiz and behaviour
 * drawn from one seed. After every question the Room is checked: nobody is stuck, the points add up, every screen agrees and
 * no page raised an error. `CHAOS_SEED=123 npm run test:chaos` plays one game again.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { en } from '../../src/i18n/dictionaries.en';
import { rankTeams, playedTeams } from '../../src/game/scoring';
import { choose } from '../e2e/helpers/app';
import { fakeSerial, type FakeMaster } from '../e2e/helpers/serial';
import { act, hostWeight, phoneWeight } from './bots';
import { roomProblems, type Session } from './checks';
import { screenOf } from './dom';
import { random, type Random } from './random';
import { makeWorld, type World } from './world';

const HOST_SESSION = 'tapquiz_host_session_v1';
type MockNet = { __tapquizMockNet?: Array<{ drop: () => void; restore: () => void }> };

const games = Number(process.env.CHAOS_GAMES ?? 8);
const from = Number(process.env.CHAOS_FROM ?? 1);
const seeds = process.env.CHAOS_SEED ? process.env.CHAOS_SEED.split(',').map(Number) : Array.from({ length: games }, (_, index) => from + index);

type Phone = { index: number; name: string; page: Page | null; cut: boolean; joined: boolean };

class Game {
  readonly log: string[] = [];
  readonly problems: string[] = [];
  private host!: Page;
  private hostCut = false;
  private link = '';
  private judge: Page | null = null;
  private judgeCut = false;
  private readonly phones: Phone[];
  private readonly rng: Random;
  readonly world: World;

  constructor(private readonly context: BrowserContext, private readonly seed: number) {
    this.rng = random(seed);
    this.world = makeWorld(random(seed ^ 0x5eed));
    this.phones = this.world.names.map((name, index) => ({ index, name, page: null, cut: false, joined: false }));
  }

  private readonly began = Date.now();
  private note(line: string) { this.log.push(`${((Date.now() - this.began) / 1000).toFixed(1)}s ${line}`); }
  private fail(problem: string) { this.problems.push(problem); this.note(`PROBLEM: ${problem}`); }

  private watch(page: Page, who: string) {
    page.on('pageerror', (error) => this.fail(`${who} page error: ${error.message}`));
    page.on('console', (message) => {
      const text = message.text();
      if (message.type() === 'error' || (message.type() === 'warning' && /invalid (?!option)|could not (save|restore)|Warning:/i.test(text))) this.fail(`${who} console ${message.type()}: ${text.slice(0, 300)}`);
    });
    page.on('dialog', (dialog) => void dialog.dismiss());
  }

  /**
   * A phone has its own storage, as a separate device does. Only the Host's `Math.random` is seeded (it shuffles): phones use
   * theirs to tell tabs apart, which must differ after a reload.
   */
  private async prepare(page: Page, device: number) {
    await page.addInitScript(({ device, seed }) => {
      // A blank page between two visits has no storage to set up.
      if (location.protocol === 'about:') return;
      if (device) {
        const own = (key: string) => key.startsWith('tapquiz_') ? `phone${device}:${key}` : key;
        // The app later puts its own wrapper in front of `window.localStorage`, so hold on to the real one.
        const real = window.localStorage;
        const storage = Storage.prototype;
        const { getItem, setItem, removeItem } = storage;
        storage.getItem = function (key) { return getItem.call(this, this === real ? own(key) : key); };
        storage.setItem = function (key, value) { setItem.call(this, this === real ? own(key) : key, value); };
        storage.removeItem = function (key) { removeItem.call(this, this === real ? own(key) : key); };
      } else {
        let state = seed >>> 0;
        Math.random = () => {
          state = (state + 0x6d2b79f5) >>> 0;
          let value = Math.imul(state ^ (state >>> 15), state | 1);
          value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
          return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
        };
      }
      if (!localStorage.getItem('tapquiz_settings_v1')) localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    }, { device, seed: this.seed });
  }

  private session(): Promise<Session> {
    return this.host.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as never, HOST_SESSION);
  }

  private async setUp() {
    const { quiz, options, teams, fixedScoring } = this.world;
    this.host = await this.context.newPage();
    this.watch(this.host, 'Host');
    if (this.world.buttons) await this.host.addInitScript(fakeSerial, true);
    await this.prepare(this.host, 0);
    await this.host.addInitScript(({ quiz, options }) => {
      if (localStorage.getItem('chaos_seeded')) return;
      localStorage.setItem('chaos_seeded', '1');
      localStorage.setItem('tapquiz_room_options_v1', JSON.stringify(options));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'chaos-quiz', quiz }]));
    }, { quiz, options });
    const host = this.host;
    await host.goto('./');
    await host.locator('.quiz-card').filter({ hasText: quiz.title }).locator('.quiz-select').click();
    await host.locator('.quiz-card.selected .quiz-launch').click();
    if (teams) {
      await host.getByRole('radio', { name: new RegExp(en.teamMode) }).click();
      await choose(host, en.numberOfTeams, new RegExp(`^${teams.count} `));
      if (teams.manual) await choose(host, en.teamAssignment, en.manualTeams);
    }
    if (fixedScoring) await choose(host, en.scoringMode, en.fixedMode);
    await host.getByRole('button', { name: new RegExp(en.createRoom) }).click();
    this.link = await host.locator('.share-link input').inputValue();
    if (this.world.buttons) await this.addButtons();
    if (this.world.judge) await this.openJudge();
  }

  private async addButtons() {
    const host = this.host;
    await host.getByRole('button', { name: en.connectButtons }).click();
    await host.getByRole('button', { name: en.buttonsJoin }).click();
    for (let number = 1; number <= this.world.buttons; number += 1) await this.press(number);
    await host.getByRole('button', { name: en.buttonsJoinDone }).click();
    this.note(`${this.world.buttons} buttons join`);
  }

  private press(number: number, reactionMs?: number) {
    return this.host.evaluate(([n, ms]) => (window as unknown as { __master?: FakeMaster }).__master?.press(n!, ms), [number, reactionMs] as const);
  }

  /** The judge's phone, when the Room offers a link for one. */
  private async openJudge() {
    const field = this.host.getByRole('textbox', { name: en.judgeLinkTitle });
    if (!await field.count()) return;
    const link = await field.inputValue();
    const page = await this.context.newPage();
    this.watch(page, 'Judge');
    await this.prepare(page, 99);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(link);
    await expect(page.locator('.judge-page')).toHaveAttribute('data-status', 'live', { timeout: 15_000 });
    this.judge = page;
    this.note('the judge opens the link');
  }

  private async judgeStep() {
    const judge = this.judge!;
    if (this.rng.chance(0.04)) { this.note('Judge reloads'); await judge.reload(); this.judgeCut = false; return; }
    if (this.rng.chance(0.04)) {
      this.note(`Judge ${this.judgeCut ? 'back online' : 'offline'}`);
      await this.network(judge, this.judgeCut);
      this.judgeCut = !this.judgeCut;
      return;
    }
    const did = await act(judge, this.rng, () => 1, (problem) => this.fail(`Judge: ${problem}`));
    if (did) this.note(`Judge: ${did}`);
  }

  /** The judge's phone is back with the Room: connected, and never left holding verdict buttons for a question that is over. */
  private async judgeProblems(): Promise<string[]> {
    const judge = this.judge;
    if (!judge) return [];
    const problems: string[] = [];
    const status = await judge.locator('.judge-page').getAttribute('data-status', { timeout: 5000 }).catch(() => 'gone');
    if (status !== 'live') problems.push(`the judge's phone is ${status}`);
    if ((await this.session()).hostState.status !== 'QUESTION_ACTIVE' && await judge.locator('.judge-verdicts button').count()) problems.push('the judge still has verdict buttons after the question');
    return problems;
  }

  private async open(phone: Phone) {
    const page = await this.context.newPage();
    phone.page = page;
    phone.cut = false;
    this.watch(page, phone.name);
    await this.prepare(page, phone.index + 1);
    await page.setViewportSize(this.rng.pick([{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 640, height: 360 }]));
    await page.goto(this.link);
    // A returning phone takes a moment to resume by itself; a person would not type over it.
    await expect(page.locator('.join-page, .player-waiting, .answering-page, .result-page, .player-podium').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(500);
  }

  /** Types the name and asks to come in, picking a team when the Room wants one. Being refused (locked, full) is an answer too. */
  private async join(phone: Phone) {
    const page = phone.page!;
    const submit = page.locator('.join-card button.button-primary.button-wide');
    // Already asked: connecting, or waiting for the Host.
    if (await page.locator('.join-card .spinner').count()) return;
    // A removed Player is asked for the link: they open it again.
    if (await page.locator('.join-card input[autocomplete="url"]').count()) {
      await page.goto('about:blank');
      await this.open(phone);
    }
    try {
      await page.locator('.join-card input[autocomplete="nickname"]').fill(phone.name, { timeout: 5000 });
      if (!await page.locator('.join-card .team-picker').count()) await submit.click({ timeout: 5000 });
      const picker = page.locator('.join-card .select-trigger');
      await expect(picker.or(page.locator('.player-waiting, .answering-page, .result-page, .join-card .form-error, .join-card .spinner')).first()).toBeVisible({ timeout: 8000 });
      if (await picker.count()) {
        if (await submit.isDisabled()) {
          await picker.click({ timeout: 3000 });
          const teams = page.getByRole('option');
          await teams.nth(this.rng.int(0, await teams.count() - 1)).click({ timeout: 3000 });
        }
        await submit.click({ timeout: 3000 });
      }
      phone.joined = true;
      const refused = page.locator('.join-card .form-error');
      this.note(`${phone.name} joins${await refused.count() ? `, refused: ${await refused.innerText()}` : ''}`);
    } catch (error) {
      if (await page.locator('.join-page').count()) this.note(`${phone.name} could not join: ${String(error).split('\n')[0]} | ${(await page.locator('.join-card').innerText()).replace(/\s+/g, ' ')}`);
    }
  }

  private async hostStep() {
    if (this.rng.chance(0.03)) {
      this.note('Host reloads');
      await this.host.reload();
      this.hostCut = false;
      await this.resume();
      return;
    }
    if (this.rng.chance(0.025)) {
      this.note(this.hostCut ? 'Host back online' : 'Host offline');
      await this.network(this.host, this.hostCut);
      this.hostCut = !this.hostCut;
      return;
    }
    const did = await act(this.host, this.rng, hostWeight, (problem) => this.fail(`Host: ${problem}`));
    if (did) this.note(`Host: ${did}`);
  }

  private async resume() {
    const resume = this.host.getByRole('button', { name: new RegExp(`${en.resumeRoom}|${en.takeOverControl}|${en.retryHosting}`) }).first();
    const playing = this.host.locator('.host-room-page, .podium-page');
    await expect(resume.or(playing).first()).toBeVisible({ timeout: 15_000 });
    if (await resume.isVisible()) await resume.click();
    await expect(playing.first()).toBeVisible({ timeout: 15_000 });
  }

  private network(page: Page, restore: boolean) {
    return page.evaluate((restore) => (window as unknown as MockNet).__tapquizMockNet?.forEach((net) => restore ? net.restore() : net.drop()), restore);
  }

  private async phoneStep() {
    const phone = this.rng.pick(this.phones);
    const luck = this.rng.next();
    if (!phone.page) {
      // A closed tab comes back; somebody who was late or left may join now.
      if (luck < 0.3) { this.note(`${phone.name} opens the link`); await this.open(phone); }
      return;
    }
    const screen = (await screenOf(phone.page)).name;
    if (screen === 'join') {
      if (luck < 0.5) await this.join(phone);
      return;
    }
    if (screen === 'library') {
      await phone.page.goto(this.link);
      return;
    }
    if (luck < 0.025) { this.note(`${phone.name} reloads`); await phone.page.reload(); phone.cut = false; return; }
    if (luck < 0.055) {
      this.note(`${phone.name} ${phone.cut ? 'back online' : 'offline'}`);
      await this.network(phone.page, phone.cut);
      phone.cut = !phone.cut;
      return;
    }
    if (luck < 0.07) { this.note(`${phone.name} closes the tab`); await phone.page.close(); phone.page = null; return; }
    if (luck < 0.08) {
      const leave = phone.page.getByRole('button', { name: new RegExp(`${en.leaveRoom}|${en.leaveRoomConfirm}`) });
      if (await leave.count()) {
        this.note(`${phone.name} leaves`);
        try {
          await leave.click({ timeout: 2000 });
          await leave.click({ timeout: 2000 });
          phone.joined = false;
          await phone.page.goto(this.link);
        } catch { /* the screen changed between the two taps */ }
        return;
      }
    }
    const did = await act(phone.page, this.rng, phoneWeight, (problem) => this.fail(`${phone.name} (${screen}): ${problem}`));
    if (did) this.note(`${phone.name}: ${did}`);
  }

  private async restoreNetworks() {
    if (this.hostCut) await this.network(this.host, true);
    this.hostCut = false;
    if (this.judge && this.judgeCut) await this.network(this.judge, true);
    this.judgeCut = false;
    for (const phone of this.phones) {
      if (phone.page && phone.cut) await this.network(phone.page, true);
      phone.cut = false;
    }
  }

  private async closeDialogs() {
    for (const page of [this.host]) {
      for (let attempt = 0; attempt < 3 && await page.locator('.dialog-card, [role=listbox]').count(); attempt += 1) await page.keyboard.press('Escape');
      // A menu left open can lie over the next button: a person clicks beside it.
      if (await page.locator('.action-menu').count()) await page.mouse.click(2, 2);
    }
  }

  /** Retries until `check` finds nothing, then records what is still wrong. */
  private async settle(when: string, check: () => Promise<string[]>, timeout = 30_000) {
    const until = Date.now() + timeout;
    let found = await check();
    while (found.length && Date.now() < until) {
      await this.host.waitForTimeout(400);
      found = await check();
    }
    for (const problem of found) this.fail(`${when}: ${problem}`);
    if (found.length) await this.describe();
  }

  private async describe() {
    for (const [name, page] of [['Host', this.host] as const, ...this.phones.flatMap((phone) => phone.page ? [[phone.name, phone.page] as const] : [])]) {
      const screen = await screenOf(page);
      this.note(`${name} sees [${screen.name}] ${screen.body.replace(/\s+/g, ' ').slice(0, 250)}`);
    }
  }

  /** Every phone that is in the Room is connected and shows what the Room shows. */
  private async screenProblems(phase: 'LOBBY' | 'ROUND_SUMMARY' | 'FINAL_PODIUM', fresh: boolean): Promise<string[]> {
    const session = await this.session();
    const problems: string[] = [];
    const players = Object.values(session.hostState.players);
    for (const phone of this.phones) {
      if (!phone.page) continue;
      const screen = await screenOf(phone.page);
      const person = players.find((candidate) => candidate.nickname === phone.name);
      if (!person) {
        // Refused, kicked or gone: such a phone must not sit on a game screen as if it still played.
        if (['answering', 'result', 'lobby'].includes(screen.name)) problems.push(`${phone.name} is not in the Room but shows the ${screen.name} screen`);
        continue;
      }
      if (screen.name === 'join' || screen.name === 'library') continue;
      // A phone that saw the last result stays on it until its Player asks for the podium.
      if (phase === 'FINAL_PODIUM' && screen.name === 'result') {
        const see = phone.page.getByRole('button', { name: en.seePodium });
        if (await see.count()) { await see.click({ timeout: 2000 }).catch(() => undefined); problems.push(`${phone.name} is still on the result screen after asking for the podium`); continue; }
      }
      if (!person.connected) { problems.push(`${phone.name} is open on the ${screen.name} screen but the Host counts them away`); continue; }
      const late = session.review !== undefined && !session.review.before[person.id];
      const onResult = late ? ['result', 'lobby', 'answering'] : ['result'];
      // A result that ends the game offers the podium to everybody in the Room, also to whoever joined after the question was scored.
      const expected = phase === 'LOBBY' ? ['lobby'] : phase === 'FINAL_PODIUM' ? ['podium'] : session.finalPodium !== undefined ? [...onResult, 'podium'] : onResult;
      if (!expected.includes(screen.name)) { problems.push(`${phone.name} is on the ${screen.name} screen during ${phase}`); continue; }
      if (screen.total !== undefined && screen.total !== person.score) problems.push(`${phone.name} sees total ${screen.total}, the Room has ${person.score}`);
      const roundPoints = (person.roundScore ?? 0) + (person.roundBonus ?? 0);
      if (phase === 'ROUND_SUMMARY' && fresh && !late && screen.roundPoints !== undefined && screen.roundPoints !== roundPoints) problems.push(`${phone.name} sees ${screen.roundPoints} points for the question, the Room has ${roundPoints}`);
    }
    const host = await screenOf(this.host);
    for (const row of host.board) {
      const person = players.find((candidate) => candidate.nickname === row.name);
      if (person && row.total !== person.score) problems.push(`Host ranking shows ${row.name} ${row.total}, the Room has ${person.score}`);
    }
    if (host.teamBoard.length) {
      const { teams } = session.hostState.roomConfig;
      const expected = rankTeams(playedTeams(teams, players), players).map((entry) => entry.score);
      if (String(host.teamBoard.map((row) => row.total)) !== String(expected)) problems.push(`Host team ranking shows ${host.teamBoard.map((row) => row.total)}, the Room says ${expected}`);
    }
    return problems;
  }

  /** Nobody has pressed yet: a button shown as pressed is left over from an earlier question or game. */
  private async buzzerProblems(): Promise<string[]> {
    const problems: string[] = [];
    for (const phone of this.phones) {
      if (phone.page && !phone.cut && await phone.page.locator('.buzzer-page[data-buzzer-state="sent"]').count()) problems.push(`${phone.name}'s buzzer is already pressed`);
    }
    return problems;
  }

  /** What a phone showed as sent has reached the Host. */
  private async sentProblems(): Promise<string[]> {
    const session = await this.session();
    if (session.hostState.status !== 'QUESTION_ACTIVE') return [];
    const problems: string[] = [];
    const sent = [en.answerSent, en.answerSentLocked];
    for (const phone of this.phones) {
      if (!phone.page) continue;
      const screen = await screenOf(phone.page);
      const person = Object.values(session.hostState.players).find((candidate) => candidate.nickname === phone.name);
      if (!person?.connected || screen.name !== 'answering' || screen.offline) continue;
      if (!sent.some((text) => screen.status.includes(text))) continue;
      const answer = session.hostState.roundAnswers[person.token];
      if (!answer) problems.push(`${phone.name}'s phone says "${screen.status}" but the Host has no answer`);
      else if (screen.selected >= 0 && answer.selectedOption !== screen.selected) problems.push(`${phone.name} sees tile ${screen.selected} sent, the Host has ${answer.selectedOption}`);
    }
    return problems;
  }

  private async actions(count: number, status: Session['hostState']['status']) {
    for (let step = 0; step < count; step += 1) {
      if (this.problems.length || (await this.session()).hostState.status !== status) return;
      if (this.rng.chance(0.18)) await this.hostStep();
      else if (this.world.buttons && this.rng.chance(0.15)) {
        const number = this.rng.int(1, this.world.buttons);
        this.note(`Button ${number} is pressed`);
        await this.press(number, this.rng.chance(0.5) ? this.rng.int(100, 2000) : undefined);
      } else if (this.judge && this.rng.chance(0.15)) await this.judgeStep();
      else await this.phoneStep();
      await this.host.waitForTimeout(this.rng.int(0, 120));
    }
  }

  private async closeQuestion(round: number) {
    await this.restoreNetworks();
    await this.closeDialogs();
    await this.settle(`question ${round}, before it ends`, () => this.sentProblems(), 20_000);
    const until = Date.now() + 30_000;
    while ((await this.session()).hostState.status === 'QUESTION_ACTIVE') {
      if (Date.now() > until) { this.fail(`question ${round}: the Host cannot end it`); await this.describe(); return; }
      await this.closeDialogs();
      const resume = this.host.getByRole('button', { name: en.resumeQuestion });
      const end = this.host.getByRole('button', { name: en.endQuestion });
      try {
        const answers = this.host.locator('.is-cinema').getByRole('button', { name: en.showAnswersView });
        if (await answers.count()) await answers.click({ timeout: 2000 });
        if (await resume.count()) await resume.click({ timeout: 2000 });
        if (await end.count()) await end.click({ timeout: 2000 });
      } catch (error) {
        const covered = /intercepts pointer events/.test(String(error));
        if (covered) this.note(`End question was covered: ${String(error).slice(0, 300)}`);
      }
      await this.host.waitForTimeout(300);
    }
    this.note(`question ${round} ended`);
  }

  /** Cancelling the question and bringing it back, even across a Host reload, must give everybody exactly what they had. */
  private async voidAndRestore(round: number) {
    const standing = (session: Session) => Object.fromEntries(Object.values(session.hostState.players).map((person) => [person.nickname,
      `score ${person.score}, lives ${person.lives}, correct ${person.correctAnswers}, ms ${person.reactionMs}, streak ${person.streak ?? 0}, team ${Math.round((person.teamPoints ?? 0) * 1000)}, round ${person.roundScore ?? 0}`]));
    const open = this.host.locator('.round-corrections');
    if (!await open.count()) return;
    // By id: somebody who left and joined again under the same name is a newcomer, who starts from nothing.
    const people = (session: Session) => Object.values(session.hostState.players).map((person) => person.id).sort().join();
    const untouched = await this.session();
    const before = standing(untouched);
    this.note('Host cancels the question and brings it back');
    await open.click({ timeout: 15_000 });
    // Corrections are a draft until saved.
    const press = (name: string) => this.host.getByRole('button', { name, exact: true }).click({ timeout: 15_000 });
    await press(en.voidQuestion);
    await press(en.correctionsSave);
    if (this.rng.chance(0.3)) {
      this.note('Host reloads while it is cancelled');
      await this.host.reload();
      await this.resume();
    }
    // Phones carry on meanwhile.
    for (let step = this.rng.int(0, 4); step > 0; step -= 1) await this.phoneStep();
    await open.click({ timeout: 15_000 });
    await press(en.restoreQuestion);
    await press(en.correctionsSave);
    const session = await this.session();
    const after = standing(session);
    // Somebody who left meanwhile changes their team's average: only a Room with the same people has to come back exactly.
    if (people(session) !== people(untouched)) return;
    for (const [name, value] of Object.entries(before)) {
      if (after[name] !== value) this.fail(`question ${round} cancelled and restored: ${name} had ${value}, now ${after[name]}`);
    }
  }

  private check(session: Session, fresh: boolean, when: string) {
    for (const problem of roomProblems(session, fresh)) this.fail(`${when}: ${problem}`);
  }

  /** One game from the lobby to the podium. */
  private async playGame() {
    const start = this.host.getByRole('button', { name: new RegExp(`^${en.startGame}`) });
    // A Host left offline by the moves before could not let anybody in.
    await this.restoreNetworks();
    for (let attempt = 0; attempt < 40 && (await start.isDisabled() || (await this.session()).hostState.status !== 'LOBBY'); attempt += 1) {
      const phone = this.phones[attempt % this.phones.length];
      if (!phone.page) await this.open(phone);
      const screen = (await screenOf(phone.page!)).name;
      if (screen === 'library') await phone.page!.goto(this.link);
      if (screen === 'join') await this.join(phone);
      const approve = this.host.locator('.pending-join .button-primary').first();
      if (await approve.count()) await approve.click({ timeout: 2000 }).catch(() => undefined);
      await this.host.waitForTimeout(250);
    }
    await this.restoreNetworks();
    await this.closeDialogs();
    if (await start.isDisabled()) { this.fail('nobody can get into the lobby to start a game'); await this.describe(); return; }
    await start.click({ timeout: 10_000 });
    for (let round = 1; round <= this.world.quiz.questions.length && !this.problems.length; round += 1) {
      await expect.poll(async () => (await this.session()).hostState.status, { timeout: 15_000, message: `question ${round} opens` }).toBe('QUESTION_ACTIVE');
      this.note(`question ${round} opens`);
      await this.settle(`question ${round} opens`, () => this.buzzerProblems(), 8_000);
      await this.actions(this.rng.int(this.phones.length, this.phones.length * 4 + 4), 'QUESTION_ACTIVE');
      await this.closeQuestion(round);
      if (this.problems.length) return;
      let session = await this.session();
      this.check(session, true, `question ${round} scored`);
      await this.restoreNetworks();
      await this.settle(`question ${round} result`, () => this.screenProblems('ROUND_SUMMARY', true));
      await this.settle(`question ${round} result, judge`, () => this.judgeProblems());
      if (this.rng.chance(0.4)) await this.voidAndRestore(round);
      await this.actions(this.rng.int(0, this.phones.length + 3), 'ROUND_SUMMARY');
      await this.restoreNetworks();
      await this.closeDialogs();
      session = await this.session();
      this.check(session, false, `question ${round} after corrections`);
      await this.settle(`question ${round} after corrections`, () => this.screenProblems('ROUND_SUMMARY', false));
      if (this.problems.length) return;
      const last = session.finalPodium !== undefined || round === this.world.quiz.questions.length;
      const next = this.host.locator('.summary-actions .button-primary');
      await next.click({ timeout: 10_000 });
      if (last || (await this.session()).hostState.status === 'FINAL_PODIUM') break;
    }
    if (this.problems.length) return;
    await expect(this.host.locator('.podium-page')).toBeVisible({ timeout: 10_000 });
    this.note('podium');
    this.check(await this.session(), false, 'podium');
    await this.settle('podium', () => this.screenProblems('FINAL_PODIUM', false));
  }

  async play() {
    this.note(`seed ${this.seed}: ${this.world.names.length} phones, ${this.world.quiz.questions.map((question) => question.kind + (question.delivery ? `/${question.delivery}` : '')).join(', ')}`);
    this.note(`options ${JSON.stringify(this.world.options)} teams ${JSON.stringify(this.world.teams)}`);
    await this.setUp();
    // With late joining allowed, some arrive only once the game runs.
    const late = this.world.options.lockJoinAfterStart ? 0 : this.rng.int(0, Math.floor(this.phones.length / 3));
    for (const phone of this.phones.slice(0, this.phones.length - late)) {
      await this.open(phone);
      await this.join(phone);
      if (this.world.options.manualApproval) await this.host.locator('.pending-join .button-primary').first().click({ timeout: 3000 }).catch(() => undefined);
    }
    await this.actions(this.rng.int(0, this.phones.length), 'LOBBY');
    await this.playGame();
    if (this.problems.length || !this.rng.chance(0.2)) return;
    this.note('play again');
    await this.host.getByRole('button', { name: en.playAgain }).click();
    await expect.poll(async () => (await this.session()).hostState.status).toBe('LOBBY');
    await this.settle('rematch lobby', () => this.screenProblems('LOBBY', false));
    if (!this.problems.length) await this.playGame();
  }
}

for (const seed of seeds) {
  test(`chaos game, seed ${seed}`, async ({ context }, info) => {
    const game = new Game(context, seed);
    try {
      await game.play();
    } catch (error) {
      game.log.push(`CRASH: ${String(error).slice(0, 600)}`);
      throw error;
    } finally {
      if (game.problems.length || info.errors.length || game.log.at(-1)?.includes('CRASH') || process.env.CHAOS_LOG) {
        await info.attach('game-log', { body: game.log.join('\n'), contentType: 'text/plain' });
        const { writeFileSync, mkdirSync } = await import('node:fs');
        mkdirSync('test-results/chaos-logs', { recursive: true });
        writeFileSync(`test-results/chaos-logs/seed-${seed}.log`, game.log.join('\n'));
      }
    }
    expect(game.problems, `seed ${seed}`).toEqual([]);
  });
}
