/** Sets of Room rules the Host saved under a name; kept on this device only. */
import { z } from '../quiz/zod';
import { roomOptionsSchema, type RoomOptions } from '../game/roomOptions';

const CUSTOM_PRESETS_KEY = 'tapquiz_rule_presets_v1';
const MAX_SAVED_PRESETS = 12;
export const PRESET_NAME_MAX_LENGTH = 30;

const savedPresetSchema = z.object({ id: z.string().check(z.minLength(1)), name: z.string().check(z.trim()).check(z.minLength(1)).check(z.maxLength(PRESET_NAME_MAX_LENGTH)), options: roomOptionsSchema });
export type SavedPreset = z.infer<typeof savedPresetSchema>;

export function readSavedPresets(): SavedPreset[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(CUSTOM_PRESETS_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((entry) => { const parsed = savedPresetSchema.safeParse(entry); return parsed.success ? [parsed.data] : []; }).slice(0, MAX_SAVED_PRESETS);
  } catch {
    return [];
  }
}

function writeSavedPresets(presets: SavedPreset[]): void {
  try { localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(presets)); } catch { /* storage is full or blocked: the sets simply are not kept */ }
}

/**
 * Adds a set (a name used before is replaced) and returns the new list. Like deleting, it starts from what is stored:
 * another tab may have changed the list since this one read it.
 */
export function savePreset(name: string, options: RoomOptions): SavedPreset[] {
  const presets = readSavedPresets();
  const clean = name.trim().slice(0, PRESET_NAME_MAX_LENGTH);
  if (!clean) return presets;
  const key = clean.toLowerCase();
  const kept = presets.filter((entry) => entry.name.toLowerCase() !== key);
  const next = [...kept, { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: clean, options }].slice(-MAX_SAVED_PRESETS);
  writeSavedPresets(next);
  return next;
}

export function deleteSavedPreset(id: string): SavedPreset[] {
  const next = readSavedPresets().filter((entry) => entry.id !== id);
  writeSavedPresets(next);
  return next;
}
