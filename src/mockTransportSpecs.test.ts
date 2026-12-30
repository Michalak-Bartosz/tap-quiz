import { describe, expect, it } from 'vitest';
import { MOCK_TRANSPORT_SPECS } from '../tests/e2e/mockTransportSpecs';

const specs = Object.entries(import.meta.glob<string>('../tests/e2e/*.spec.ts', { query: '?raw', import: 'default', eager: true }))
  .map(([path, code]) => ({ name: path.replace(/^.*\/|\.spec\.ts$/g, ''), code }));
// The room helpers that join a phone to a Host. A form filled by hand with no Host behind it (quiz-library) is fine on the real build.
const JOINS = /\b(joinPhone|openPhone)\(/;

describe('browser specs that join a phone', () => {
  // Elsewhere the phone finds the Host through public relays: slow, flaky and dependent on a network.
  it('run against the transport stub (add the spec to tests/e2e/mockTransportSpecs.ts)', () => {
    expect(specs.filter((spec) => JOINS.test(spec.code) && !MOCK_TRANSPORT_SPECS.includes(spec.name)).map((spec) => spec.name)).toEqual([]);
  });
});
