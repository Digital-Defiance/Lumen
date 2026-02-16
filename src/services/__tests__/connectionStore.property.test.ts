import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ConnectionConfig } from '../../types/connection';

// Feature: brightchain-db-gui, Property 2: ConnectionConfig serialization round-trip
// **Validates: Requirements 2.3, 2.4**

const arbitraryConnectionConfig: fc.Arbitrary<ConnectionConfig> = fc.record({
  id: fc.uuid(),
  displayName: fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
  host: fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
  port: fc.integer({ min: 1, max: 65535 }),
  username: fc.option(fc.string(), { nil: undefined }),
  password: fc.option(fc.string(), { nil: undefined }),
  createdAt: fc.integer({ min: 0, max: 4102444800000 }).map((ms) => new Date(ms).toISOString()),
  modifiedAt: fc.integer({ min: 0, max: 4102444800000 }).map((ms) => new Date(ms).toISOString()),
});

describe('Property 2: ConnectionConfig serialization round-trip', () => {
  it('serializing to JSON and deserializing produces a deeply equal object', () => {
    fc.assert(
      fc.property(arbitraryConnectionConfig, (config: ConnectionConfig) => {
        const json = JSON.stringify(config);
        const result: ConnectionConfig = JSON.parse(json);
        expect(result).toEqual(config);
      }),
      { numRuns: 100 },
    );
  });
});
