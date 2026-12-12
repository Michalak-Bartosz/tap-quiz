import { describe, expect, it } from 'vitest';
import { clampView, focusPosition, panBy, zoomAt, IMAGE_VIEW_RESET } from './imageZoom';

describe('imageZoom', () => {
  it('resets when scaled back to 1', () => {
    expect(clampView({ scale: 1, x: -40, y: -10 }, 400, 300)).toEqual(IMAGE_VIEW_RESET);
  });
  it('keeps the point under the pointer when zooming', () => {
    const view = zoomAt(IMAGE_VIEW_RESET, 2, 200, 150, 400, 300);
    expect(view).toEqual({ scale: 2, x: -200, y: -150 });
    // the picture point under (200,150) is still (200,150) of the original
    expect((200 - view.x) / view.scale).toBe(200);
  });
  it('caps the scale and cannot pan off the edges', () => {
    expect(zoomAt(IMAGE_VIEW_RESET, 99, 0, 0, 400, 300).scale).toBe(6);
    expect(panBy({ scale: 2, x: -200, y: -150 }, -999, -999, 400, 300)).toEqual({ scale: 2, x: -400, y: -300 });
    expect(panBy({ scale: 2, x: -200, y: -150 }, 999, 999, 400, 300)).toEqual({ scale: 2, x: 0, y: 0 });
  });
  it('formats the focus position', () => {
    expect(focusPosition({ x: 0.25, y: 0.8 })).toBe('25% 80%');
    expect(focusPosition(undefined)).toBe('50% 50%');
  });
});

import { zoomToFocus } from './imageZoom';
describe('zoomToFocus', () => {
  it('puts the focus point in the middle and keeps it there while zooming further', () => {
    const first = zoomToFocus(2, { x: 0.25, y: 0.5 }, 400, 300);
    expect(first).toEqual({ scale: 2, x: 0, y: -150 });
    const second = zoomToFocus(4, { x: 0.25, y: 0.5 }, 400, 300);
    expect(second.scale).toBe(4);
    expect((200 - second.x) / (400 * second.scale)).toBeCloseTo(0.25, 5);
  });
});

describe('starting zoom', () => {
  it('shows the whole picture without a zoom', async () => {
    const { startView, startViewFractions } = await import('./imageZoom');
    expect(startView(undefined, { x: 0.2, y: 0.2 }, 400, 300)).toEqual(IMAGE_VIEW_RESET);
    expect(startViewFractions(1, undefined)).toEqual({ scale: 1, x: 0, y: 0 });
  });
  it('centres the focus point and stays inside the picture', async () => {
    const { startView } = await import('./imageZoom');
    expect(startView(2, { x: 0.5, y: 0.5 }, 400, 300)).toEqual({ scale: 2, x: -200, y: -150 });
    expect(startView(2, { x: 0, y: 1 }, 400, 300)).toEqual({ scale: 2, x: 0, y: -300 });
    expect(startView(4, undefined, 400, 300)).toEqual({ scale: 4, x: -600, y: -450 });
  });
});

describe('picture rectangle in a box of other proportions (cinema mode)', () => {
  it('fills a box that has the picture proportions and letterboxes any other', async () => {
    const { pictureRect } = await import('./imageZoom');
    expect(pictureRect(400, 300, 4 / 3, undefined)).toEqual({ x: 0, y: 0, w: 400, h: 300 });
    expect(pictureRect(800, 300, 4 / 3, undefined)).toEqual({ x: 200, y: 0, w: 400, h: 300 });
    expect(pictureRect(800, 300, 4 / 3, { x: 0, y: 0.5 })).toEqual({ x: 0, y: 0, w: 400, h: 300 });
  });
  it('puts the focus on the same detail whatever the box around the picture', async () => {
    const { startView, pictureRect } = await import('./imageZoom');
    const focus = { x: 0.25, y: 0.25 };
    for (const [w, h] of [[400, 300], [900, 300], [300, 600]] as const) {
      const view = startView(3, focus, w, h, 4 / 3);
      const rect = pictureRect(w, h, 4 / 3, focus);
      // the picture point under the middle of the box is the focus point (as far as the pan limits allow)
      const fx = ((w / 2 - view.x) / view.scale - rect.x) / rect.w;
      if (view.x < 0 && view.x > w - w * view.scale) expect(fx).toBeCloseTo(0.25, 5);
    }
  });
});
