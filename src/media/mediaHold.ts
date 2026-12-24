import { deleteUploadedMedia } from './media';

/**
 * Uploads this tab works with must survive what other tabs do: a quiz deleted there may still be open in an editor
 * here, and saving it brings it back. A shared Web Lock per file says so; the browser drops it with the tab, so nothing
 * stays behind. Without Web Locks (plain http from another machine) files are deleted as if no tab held them.
 */
const lockName = (id: string) => `tapquiz_media:${id}`;

export function createMediaHold() {
  const held = new Map<string, { release: () => void; released: Promise<unknown> }>();
  return {
    /** Holds these uploads too. Earlier ones stay held: an undo can bring a removed clip back. */
    keep(ids: string[]): void {
      for (const id of ids) {
        if (held.has(id)) continue;
        let release = (): void => undefined;
        const until = new Promise<void>((resolve) => { release = resolve; });
        const released: Promise<unknown> = navigator.locks ? navigator.locks.request(lockName(id), { mode: 'shared' }, () => until) : until;
        held.set(id, { release, released });
      }
    },
    /** Lets everything go. Resolves with what was held, once a deletion can see that it is free. */
    async drop(): Promise<string[]> {
      const entries = [...held];
      held.clear();
      for (const [, entry] of entries) entry.release();
      await Promise.all(entries.map(([, entry]) => entry.released));
      return entries.map(([id]) => id);
    },
  };
}

/** Deletes an upload unless some tab holds it. */
export async function deleteUnheldMedia(id: string): Promise<void> {
  if (!navigator.locks) return deleteUploadedMedia(id);
  await navigator.locks.request(lockName(id), { ifAvailable: true }, (lock) => (lock ? deleteUploadedMedia(id) : undefined));
}
