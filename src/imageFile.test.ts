import { describe, expect, it } from 'vitest';
import { cropRect } from './imageFile';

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

describe('imageFileToDataUrl', () => {
  it('rejects a zero-byte image', async () => {
    const { imageFileToDataUrl, ImageFileError } = await import('./imageFile');
    await expect(imageFileToDataUrl(new File([], 'a.png', { type: 'image/png' }))).rejects.toBeInstanceOf(ImageFileError);
  });
});
