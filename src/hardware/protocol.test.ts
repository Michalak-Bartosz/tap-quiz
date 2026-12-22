import { describe, expect, it } from 'vitest';
import { deviceName } from './deviceName';
import { encodeCommand, parseEvent, skipMask } from './protocol';

describe('parseEvent', () => {
  it('reads an event and drops the fields the Host does not use', () => {
    expect(parseEvent('{"event":"buzz","round":3,"player":2,"mac":"AA","reaction_ms":231.40,"synced":true,"extra":1}'))
      .toEqual({ event: 'buzz', round: 3, player: 2, mac: 'AA', reaction_ms: 231.4, synced: true });
  });

  it('ignores noise, unknown events and events with wrong fields', () => {
    for (const line of ['', 'OK reset', '{"event":"scores_reset"}', '{"event":"buzz","player":"2"}', '{"event":"buzz","play', '[1]']) {
      expect(parseEvent(line), line).toBeNull();
    }
  });

  it('still reads the event that a cut off line ran into', () => {
    expect(parseEvent('{"event":"roster","players":[{"player":1,"ma{"event":"press","player":3,"mac":"AA"}')).toEqual({ event: 'press', player: 3, mac: 'AA' });
  });
});

describe('commands', () => {
  it('are single lines without a space after a colon', () => {
    expect(encodeCommand({ cmd: 'arm', host: 1, skip: 5 })).toBe('{"cmd":"arm","host":1,"skip":5}\n');
  });

  it('number players from bit 0', () => {
    expect(skipMask([])).toBe(0);
    expect(skipMask([1, 3])).toBe(5);
    expect(skipMask([10])).toBe(512);
  });
});

describe('deviceName', () => {
  const bytes = (text: string) => new TextEncoder().encode(text).length;

  it('cuts to 12 bytes at a whole letter', () => {
    expect(deviceName('Ola')).toBe('Ola');
    expect(deviceName('Konstantynopol')).toBe('Konstantynop');
    expect(deviceName('Żółćżółćżółć')).toBe('Żółćżó');
    expect(bytes(deviceName('Żółćżółćżółć'))).toBeLessThanOrEqual(12);
    expect(deviceName('Zażó\u0142ć gęślą'.normalize('NFD'))).toBe(deviceName('Zażó\u0142ć gęślą'));
    expect(deviceName('Ala 🦊🦊🦊')).toBe('Ala 🦊🦊');
  });

  it('drops what would break the Master parser', () => {
    expect(deviceName('  "Jan"\\\n ')).toBe('Jan');
  });
});
