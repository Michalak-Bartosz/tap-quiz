import { describe, expect, it } from 'vitest';
import { cropRect, effectiveRatio } from './imageFile';

describe('cropRect', () => {
  it('fits the ratio and stays inside the image', () => {
    const r = cropRect(2000, 1000, 1, 1, 0, 0);
    expect(r).toEqual({ x: 0, y: 0, width: 1000, height: 1000 });
  });
  it('zooms in around the centre', () => {
    const r = cropRect(1600, 900, 16 / 9, 2, 800, 450);
    expect(r.width).toBe(800);
    expect(r.x).toBe(400);
  });
  it('keeps the original ratio when none is given', () => {
    const r = cropRect(800, 600, null, 1, 400, 300);
    expect(r).toEqual({ x: 0, y: 0, width: 800, height: 600 });
  });
  it('clamps the centre', () => {
    const r = cropRect(1000, 1000, 1, 2, 5000, 5000);
    expect(r.x + r.width).toBe(1000);
    expect(r.y + r.height).toBe(1000);
  });
});

describe('extreme pictures', () => {
  it('limits the original-ratio crop window to 1:4 .. 4:1', () => {
    expect(effectiveRatio(1, 4000, null)).toBe(0.25);
    expect(effectiveRatio(4000, 1, null)).toBe(4);
    expect(effectiveRatio(800, 600, null)).toBeCloseTo(4 / 3);
    expect(effectiveRatio(1, 4000, 1)).toBe(1);
  });
  it('crops a 1x4000 strip to a window that is at least a pixel wide and four tall', () => {
    const r = cropRect(1, 4000, null, 1, 0.5, 2000);
    expect(r.width).toBe(1);
    expect(r.height).toBe(4);
  });
});

describe('imageFileToDataUrl', () => {
  it('rejects a zero-byte image', async () => {
    const { imageFileToDataUrl, ImageFileError } = await import('./imageFile');
    await expect(imageFileToDataUrl(new File([], 'a.png', { type: 'image/png' }))).rejects.toBeInstanceOf(ImageFileError);
  });
});
