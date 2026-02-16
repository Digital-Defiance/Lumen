import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { createConnectionConfig } from '../connectionFactory';
import { ConnectionFormInput } from '../../types/connection';

// Feature: brightchain-db-gui, Property 1: ConnectionConfig creation completeness
// **Validates: Requirements 2.1, 2.2**

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_8601_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}.\d{3}Z$/;

/**
 * Arbitrary for a valid ConnectionFormInput.
 */
const validInput: fc.Arbitrary<ConnectionFormInput> = fc.record({
  displayName: fc.string({ minLength: 1 }).filter((s: string) => s.trim().length > 0),
  host: fc.string({ minLength: 1 }).filter((s: string) => s.trim().length > 0),
  port: fc.integer({ min: 1, max: 65535 }),
  username: fc.option(fc.string(), { nil: undefined }),
  password: fc.option(fc.string(), { nil: undefined }),
});

describe('Property 1: ConnectionConfig creation completeness', () => {
  it('produces a config with UUID, matching fields, and valid ISO 8601 timestamps for any valid input', () => {
    fc.assert(
      fc.property(validInput, (input: ConnectionFormInput) => {
        const config = createConnectionConfig(input);

        // id is a valid UUID v4
        expect(config.id).toMatch(UUID_V4_REGEX);

        // Fields match the input
        expect(config.displayName).toBe(input.displayName);
        expect(config.host).toBe(input.host);
        expect(config.port).toBe(input.port);
        expect(config.username).toBe(input.username);
        expect(config.password).toBe(input.password);

        // Timestamps are valid ISO 8601
        expect(config.createdAt).toMatch(ISO_8601_REGEX);
        expect(config.modifiedAt).toMatch(ISO_8601_REGEX);

        // Timestamps are parseable and not NaN
        expect(Number.isNaN(Date.parse(config.createdAt))).toBe(false);
        expect(Number.isNaN(Date.parse(config.modifiedAt))).toBe(false);

        // createdAt and modifiedAt should be equal on creation
        expect(config.createdAt).toBe(config.modifiedAt);
      }),
      { numRuns: 100 },
    );
  });
});
