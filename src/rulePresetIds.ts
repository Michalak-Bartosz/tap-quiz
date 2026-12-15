/** The ready-made rule sets a quiz can suggest to its Host; their values live in rulePresets.ts. */
export const ROOM_PRESET_IDS = ['LESSON', 'PARTY', 'MELODY', 'ELIMINATION', 'DUEL', 'SPRINT'] as const;
export type RoomPresetId = typeof ROOM_PRESET_IDS[number];
