import { deleteUploadedMedia } from './media';

/**
 * Marks things this tab works with, so other tabs leave them alone: a shared Web Lock per id, which the browser drops
 * with the tab, so nothing stays behind. Without Web Locks (plain http from another machine) nothing is marked.
 */
export function createHold(prefix: string) {
  const held = new Map<string, { release: () => void; released: Promise<unknown> }>();
  return {
    /** Holds these too; earlier ones stay held. */
    keep(ids: string[]): void {
      for (const id of ids) {
        if (held.has(id)) continue;
        let release = (): void => undefined;
        const until = new Promise<void>((resolve) => { release = resolve; });
        const released: Promise<unknown> = navigator.locks ? navigator.locks.request(prefix + id, { mode: 'shared' }, () => until) : until;
        held.set(id, { release, released });
      }
    },
    /** Lets everything go. Resolves with what was held, once others can see that it is free. */
    async drop(): Promise<string[]> {
      const entries = [...held];
      held.clear();
      for (const [, entry] of entries) entry.release();
      await Promise.all(entries.map(([, entry]) => entry.released));
      return entries.map(([id]) => id);
    },
  };
}

const MEDIA = 'tapquiz_media:';

/**
 * Uploads this tab works with must survive what other tabs do: a quiz deleted there may still be open in an editor
 * here, and saving it brings it back. An undo can also bring a removed clip back, so they are let go only all at once.
 */
export const createMediaHold = () => createHold(MEDIA);

/** Deletes an upload unless some tab holds it. Without Web Locks it is deleted as if no tab did. */
export async function deleteUnheldMedia(id: string): Promise<void> {
  if (!navigator.locks) return deleteUploadedMedia(id);
  await navigator.locks.request(MEDIA + id, { ifAvailable: true }, (lock) => (lock ? deleteUploadedMedia(id) : undefined));
}
