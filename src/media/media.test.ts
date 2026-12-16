import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_UPLOADED_MEDIA_BYTES } from '../domain';
import { MediaError, deleteUploadedMedia, getUploadedMedia, normalizedMimeType, saveUploadedMedia } from './media';

beforeEach(() => vi.stubGlobal('window', globalThis));
afterEach(() => vi.unstubAllGlobals());

const file = (parts: BlobPart[], name: string, type = '') => new File(parts, name, { type });
const codeOf = async (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => (error as MediaError).code);

describe('normalizedMimeType', () => {
  it('maps declared aliases to one canonical type', () => {
    expect(normalizedMimeType({ name: 'a', type: 'audio/mp3' })).toBe('audio/mpeg');
    expect(normalizedMimeType({ name: 'a', type: 'AUDIO/X-WAV' })).toBe('audio/wav');
    expect(normalizedMimeType({ name: 'a', type: 'video/webm' })).toBe('video/webm');
  });
  it('falls back to the extension when the browser declares nothing', () => {
    expect(normalizedMimeType({ name: 'Song.MP3', type: '' })).toBe('audio/mpeg');
    expect(normalizedMimeType({ name: 'clip.mp4', type: 'application/octet-stream' })).toBe('video/mp4');
  });
  it('rejects unknown types and files without an extension', () => {
    expect(normalizedMimeType({ name: 'notes.txt', type: 'text/plain' })).toBe('');
    expect(normalizedMimeType({ name: 'noextension', type: '' })).toBe('');
  });
});

describe('uploaded media storage', () => {
  it('rejects empty, oversized and unsupported files before touching storage', async () => {
    expect(await codeOf(saveUploadedMedia(file([], 'a.mp3', 'audio/mpeg')))).toBe('empty');
    expect(await codeOf(saveUploadedMedia(file([new Uint8Array(MAX_UPLOADED_MEDIA_BYTES + 1)], 'a.mp3')))).toBe('tooLarge');
    expect(await codeOf(saveUploadedMedia(file(['x'], 'a.txt', 'text/plain')))).toBe('type');
  });
  it('saves, reads back and deletes a file', async () => {
    const saved = await saveUploadedMedia(file(['hello'], 'hi.mp3', 'audio/mp3'));
    expect(saved).toMatchObject({ fileName: 'hi.mp3', mimeType: 'audio/mpeg', size: 5 });
    const loaded = await getUploadedMedia(saved.id);
    expect(loaded?.fileName).toBe('hi.mp3');
    expect(loaded?.mimeType).toBe('audio/mpeg');
    expect(await loaded?.blob.text()).toBe('hello');
    await deleteUploadedMedia(saved.id);
    expect(await getUploadedMedia(saved.id)).toBeNull();
  });
  it('stores raw bytes when the browser refuses a Blob (Safari in a private window) and still reads a Blob back', async () => {
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
      throw new DOMException('Error preparing Blob/File data to be stored in object store', 'UnknownError');
    });
    const saved = await saveUploadedMedia(file(['hello'], 'hi.mp3', 'audio/mpeg'));
    expect(put).toHaveBeenCalledTimes(2);
    const loaded = await getUploadedMedia(saved.id);
    expect(loaded?.fileName).toBe('hi.mp3');
    expect(await loaded?.blob.text()).toBe('hello');
    expect(loaded?.blob.type).toBe('audio/mpeg');
    put.mockRestore();
  });
  it('reports a storage error when neither a Blob nor raw bytes can be stored', async () => {
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('quota', 'QuotaExceededError'); });
    expect(await codeOf(saveUploadedMedia(file(['hello'], 'hi.mp3', 'audio/mpeg')))).toBe('storage');
    put.mockRestore();
  });
  it('returns null for an unknown id and tolerates deleting one', async () => {
    expect(await getUploadedMedia('missing')).toBeNull();
    await expect(deleteUploadedMedia('missing')).resolves.toBeUndefined();
  });
});
