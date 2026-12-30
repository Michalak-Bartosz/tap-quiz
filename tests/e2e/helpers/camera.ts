import type { Page } from '@playwright/test';
import encodeQR from 'qr';

type CameraWindow = Window & { fakeCamera: { code: boolean[][] | null; tracks: MediaStreamTrack[] } };

/**
 * A camera for a browser that has none: a canvas stream that shows the code given to `showCode`, on a grey wall. `denied`
 * answers as a browser whose Player said no. Call before the page loads; `none` is a device without a camera.
 */
export async function fakeCamera(page: Page, mode: 'working' | 'denied' | 'none' = 'working'): Promise<void> {
  await page.addInitScript((kind) => {
    const state: CameraWindow['fakeCamera'] = { code: null, tracks: [] };
    (window as unknown as CameraWindow).fakeCamera = state;
    const devices = Object.assign(new EventTarget(), {
      enumerateDevices: async () => (kind === 'none' ? [] : [{ kind: 'videoinput' }]),
      getUserMedia: async () => {
        if (kind === 'denied') throw new DOMException('Permission denied', 'NotAllowedError');
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 480;
        const context = canvas.getContext('2d')!;
        const draw = () => {
          context.fillStyle = '#777';
          context.fillRect(0, 0, canvas.width, canvas.height);
          if (!state.code) return;
          const cell = Math.floor(440 / state.code.length);
          const left = (canvas.width - cell * state.code.length) / 2;
          const top = (canvas.height - cell * state.code.length) / 2;
          state.code.forEach((row, y) => row.forEach((dark, x) => {
            context.fillStyle = dark ? '#000' : '#fff';
            context.fillRect(left + x * cell, top + y * cell, cell, cell);
          }));
        };
        draw();
        const stream = canvas.captureStream();
        const timer = window.setInterval(() => {
          if (stream.getTracks().every((track) => track.readyState === 'ended')) window.clearInterval(timer);
          else draw();
        }, 100);
        state.tracks.push(...stream.getTracks());
        return stream;
      },
    });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: devices });
  }, mode);
}

/** Holds a QR code with this text in front of the fake camera. */
export async function showCode(page: Page, text: string): Promise<void> {
  await page.evaluate((code) => { (window as unknown as CameraWindow).fakeCamera.code = code; }, encodeQR(text, 'raw', { border: 4 }));
}

/** True while the app still holds the camera. */
export async function cameraInUse(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as CameraWindow).fakeCamera.tracks.some((track) => track.readyState === 'live'));
}
