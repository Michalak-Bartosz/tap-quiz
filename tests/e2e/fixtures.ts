import { readFileSync } from 'node:fs';
import type { BrowserContext, Locator, Page } from '@playwright/test';
import type { StoredQuizEntry } from '../../src/domain';

export const GREEN_PICTURE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAUUlEQVR4nO3PMQ0AIADAMEA1StCLCI6GZFWwzX32+NnSAa8a0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQLg7mAeYd7uHQAAAAAElFTkSuQmCC', 'base64');
const SHORT_CLIP = readFileSync(new URL('./assets/red-clip.webm', import.meta.url));

/**
 * The demo quizzes link to Wikimedia Commons for their pictures and video: serve a small stand-in picture and clip instead,
 * so a run needs no network and does not depend on the live files. YouTube is blocked separately by the specs that play it.
 */
export async function mockDemoMedia(target: Page | BrowserContext): Promise<void> {
  await target.route(/^https:\/\/upload\.wikimedia\.org\//, (route) => {
    const clip = /\.webm(?:$|\?)/.test(route.request().url());
    return route.fulfill(clip
      ? { body: SHORT_CLIP, contentType: 'video/webm', headers: { 'access-control-allow-origin': '*' } }
      : { body: GREEN_PICTURE, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } });
  });
}

/** A persisted Host session in the canonical `HostState` shape, as saved in localStorage. */
export function savedHostSession(lastActiveTimestamp = Date.now()) {
  return {
    roomId: '550e8400-e29b-41d4-a716-446655440000',
    roomKey: 'A'.repeat(43),
    quizId: 'saved-room-quiz',
    hostState: {
      status: 'LOBBY',
      podiumReadyEmitted: false,
      roomConfig: { gameMode: 'SOLO', teams: [], teamAssignment: 'AUTO' },
      scoringMode: 'DYNAMIC',
      quizData: {
        title: 'Saved Room Quiz',
        description: '',
        questions: [{
          id: 'saved-question',
          text: 'Which answer is saved?',
          options: ['First', 'Second'],
          correctOptionIndex: 0,
          timeLimit: 20,
          pointsWeight: 1,
        }],
      },
      currentQuestionIndex: 0,
      players: {},
      roundAnswers: {},
      lastCorrectOption: null,
      currentQuestionTiming: null,
      lastActiveTimestamp,
    },
  };
}

/** Opens a quiz card's "more actions" menu and picks an item. */
export async function cardAction(card: Locator, name: string | RegExp) {
  await card.getByRole('button', { name: /More actions/ }).click();
  await card.page().getByRole('menuitem', { name }).click();
}

/** Questions without media fold their picture/audio cards away; this opens them. */
export async function openMedia(page: Page) {
  await page.getByRole('button', { name: 'Add media' }).click();
}

/** The saved quiz library as IndexedDB holds it (one entry per quiz). Polls until at least `minimum` entries are stored. */
export async function storedLibrary(page: Page, minimum = 1): Promise<StoredQuizEntry[]> {
  const read = () => page.evaluate(() => new Promise<unknown[]>((resolve, reject) => {
    const open = indexedDB.open('tapquiz_library_v1', 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = open.result.transaction('quizzes', 'readonly').objectStore('quizzes').getAll();
      request.onsuccess = () => { open.result.close(); resolve(request.result); };
      request.onerror = () => reject(request.error);
    };
  })) as Promise<never[]>;
  let entries = await read();
  for (let attempt = 0; attempt < 40 && entries.length < minimum; attempt += 1) {
    await page.waitForTimeout(100);
    entries = await read();
  }
  return entries;
}

/**
 * A short, valid, silent MP3 (MPEG-1 Layer III, 128 kbps, 44.1 kHz: 40 frames of 417 bytes, about a second). Safari refuses to read
 * the length of a file that only looks like an MP3, so audio uploads need real frames. `variant` makes the bytes differ between tests.
 */
export function silentMp3(variant = 0): Buffer {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  const frames = Array.from({ length: 40 }, () => Buffer.from(frame));
  frames[0][200] = variant;
  return Buffer.concat(frames);
}

/** How many uploaded files the browser keeps. */
export const storedClips = (page: Page) => page.evaluate(() => new Promise<number>((resolve, reject) => {
  const request = indexedDB.open('tapquiz_media_db_v1');
  request.onerror = () => reject(request.error);
  request.onsuccess = () => {
    const count = request.result.transaction('media').objectStore('media').count();
    count.onsuccess = () => { request.result.close(); resolve(count.result); };
    count.onerror = () => reject(count.error);
  };
}));
