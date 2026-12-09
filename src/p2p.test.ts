import { describe, expect, it } from 'vitest';
import { isDoorRoomFor } from './p2p';

const room = '123e4567-e89b-42d3-a456-426614174000';

describe('isDoorRoomFor', () => {
  it('accepts only a private room derived from the Room id', () => {
    expect(isDoorRoomFor(room, `${room}~0123456789abcdef`)).toBe(true);
    expect(isDoorRoomFor(room, `${room}~short`)).toBe(false);
    expect(isDoorRoomFor(room, `${room}~0123456789abcdef0`)).toBe(false);
    expect(isDoorRoomFor(room, 'other-room~0123456789abcdef')).toBe(false);
    expect(isDoorRoomFor(room, room)).toBe(false);
    expect(isDoorRoomFor(room, 42)).toBe(false);
  });
});
