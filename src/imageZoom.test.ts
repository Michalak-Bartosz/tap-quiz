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
