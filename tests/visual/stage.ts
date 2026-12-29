import { expect, type BrowserContext, type Page } from '@playwright/test';
import { editorPanelCopy } from '../../src/i18n/copy/editorPanel';
import { en, pl } from '../../src/i18n/dictionaries';
import { animationsDone } from '../e2e/helpers/settle';
import { STATES, type State, type StateId, type WalkName } from './registry';

export type Size = { width: number; height: number };

/** One way of looking at the app: a language, a theme, a pointer and the window sizes each kind of screen is seen at. */
export type Profile = {
  id: string;
  locale: 'en' | 'pl';
  theme: 'light' | 'dark';
  touch: boolean;
  /** Device pixel ratio; matters only for pictures. */
  scale: number;
  /** Text content made of very long unbroken words, to catch layouts that a long word widens. */
  longText?: boolean;
  /** The reader's own default font size in px (every rem grows with it); set through the Chrome DevTools Protocol. */
  fontSize?: number;
  /** Saved settings on top of language and theme (projector mode). */
  settings?: object;
  /** The first size is the one the walk is played at. */
  host: Size[];
  player: Size[];
};

/** Called once for every state at every size of the profile. */
export type Look = (page: Page, id: StateId, size: Size, primary: boolean) => Promise<void>;

export type Quiz = { storageId: string; quiz: { title: string; description: string; questions: object[] } };

export const exactly = (text: string) => new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`);

export async function settle(page: Page) {
  await page.waitForTimeout(250);
  await animationsDone(page);
}

const PIXELS = { width: 640, height: 400 };

/** Everything a walk needs: pages at the right size, the app's own words in the profile's language, and `visit`. */
export class Stage {
  readonly seen = new Set<StateId>();

  constructor(readonly context: BrowserContext, readonly profile: Profile, private readonly look: Look) {}

  /** The app's text for a key, as this profile's language shows it. */
  t(key: keyof typeof en, values: Record<string, string | number> = {}): string {
    const table: Record<string, string> = this.profile.locale === 'pl' ? pl : en;
    return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), table[key]!);
  }

  /** The editor keeps its own table. */
  tx(key: keyof typeof editorPanelCopy.en): string {
    return editorPanelCopy[this.profile.locale][key];
  }

  /** Matches a button or field named exactly by that text. */
  exact(key: keyof typeof en, values: Record<string, string | number> = {}): RegExp {
    return exactly(this.t(key, values));
  }

  button(scope: Page, key: keyof typeof en, values: Record<string, string | number> = {}) {
    return scope.getByRole('button', { name: this.exact(key, values) }).first();
  }

  /** The text of a quiz: its plain form, or a very long unbroken word for the long-text profile. */
  text(plain: string, long = 'Floccinaucinihilipilification'.repeat(4)): string {
    return this.profile.longText ? `${plain} ${long}` : plain;
  }

  /** Settings, library and room rules, written once before the app boots. */
  async seed(quizzes: Quiz[], rules: object = {}, settings: object = {}) {
    await this.context.addInitScript(({ quizzes: list, rules: room, settings: saved }) => {
      if (localStorage.getItem('tapquiz_visual_seeded')) return;
      localStorage.setItem('tapquiz_visual_seeded', '1');
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify(saved));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify(list));
      localStorage.setItem('tapquiz_room_options_v1', JSON.stringify(room));
    }, { quizzes, rules: { autoEndWhenAllAnswered: false, ...rules }, settings: { locale: this.profile.locale, theme: this.profile.theme, hapticsEnabled: false, soundEnabled: false, ...this.profile.settings, ...settings } });
  }

  async open(who: 'host' | 'player', url = './'): Promise<Page> {
    const page = await this.context.newPage();
    await page.setViewportSize(this.profile[who][0]!);
    if (this.profile.fontSize) {
      const session = await this.context.newCDPSession(page);
      await session.send('Page.enable');
      await session.send('Page.setFontSizes', { fontSizes: { standard: this.profile.fontSize } });
    }
    await page.goto(url);
    return page;
  }

  /** The Host picks a quiz from the library and arrives at the Setup screen. */
  async openSetup(quiz: Quiz): Promise<Page> {
    const host = await this.open('host');
    await host.locator('.quiz-card').filter({ hasText: quiz.quiz.title }).locator('.quiz-select').click();
    await host.locator('.quiz-card.selected .quiz-launch').click();
    return host;
  }

  /** Creates the Room and returns its invitation link. */
  async createRoom(host: Page): Promise<string> {
    await this.button(host, 'createRoom').click();
    return host.locator('.link-field').first().inputValue();
  }

  async openJoin(link: string, name: string): Promise<Page> {
    const phone = await this.open('player', link);
    await phone.locator('.join-card input[autocomplete="nickname"]').fill(name);
    return phone;
  }

  /** A Player joins by the link; `team` picks that team in team mode. */
  async join(link: string, name: string, team?: number): Promise<Page> {
    const phone = await this.openJoin(link, name);
    await phone.locator('.join-card button[type="submit"], .join-card form > .button-primary').click();
    if (team !== undefined) await this.pickTeam(phone, team);
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    return phone;
  }

  async pickTeam(phone: Page, team: number) {
    await phone.locator('.join-card [aria-haspopup="listbox"]').click();
    await phone.getByRole('listbox').getByRole('option').nth(team).click();
    await phone.locator('.join-card form > .button-primary').click();
  }

  /** The state is on screen: look at it at every size its device comes in. */
  async visit(page: Page, id: StateId) {
    const state: State = STATES[id];
    await expect(page.locator(state.ready).first(), `${id} is on screen`).toBeVisible({ timeout: 15_000 });
    const all = this.profile[state.who === 'player' ? 'player' : 'host'];
    const sizes = state.transient ? all.slice(0, 1) : [...all, ...(this.profile.touch ? state.extra ?? [] : [])];
    const primary = all[0]!;
    for (const [index, size] of sizes.entries()) {
      const now = page.viewportSize();
      if (now?.width !== size.width || now.height !== size.height) await page.setViewportSize(size);
      await settle(page);
      await this.look(page, id, size, index === 0);
    }
    if (sizes.length > 1) await page.setViewportSize(primary);
    this.seen.add(id);
  }

  /** A picture to upload: two coloured fields, drawn by the browser. */
  async picture(page: Page): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
    const data = await page.evaluate(({ width, height }) => {
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      const paint = canvas.getContext('2d')!;
      paint.fillStyle = '#2a7f7a';
      paint.fillRect(0, 0, width, height);
      paint.fillStyle = '#f2b134';
      paint.beginPath();
      paint.arc(width / 2, height / 2, height / 3, 0, Math.PI * 2);
      paint.fill();
      return canvas.toDataURL('image/png');
    }, PIXELS);
    return { name: 'picture.png', mimeType: 'image/png', buffer: Buffer.from(data.split(',')[1]!, 'base64') };
  }
}

export type Walk = (stage: Stage) => Promise<void>;

/** The states a walk has to show: the walk fails when it skips one, so the registry cannot claim what nobody looks at. */
export const statesOf = (walk: WalkName, touch: boolean): StateId[] => (Object.keys(STATES) as StateId[]).filter((id) => STATES[id].walk === walk && !(touch && (STATES[id] as State).keyboard));
