import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { validateConnectionInput } from '../validation';
import { ConnectionFormInput } from '../../types/connection';

// Feature: brightchain-db-gui, Property 3: Validation rejects all invalid inputs
// **Validates: Requirements 2.5, 2.6**

/**
 * Arbitrary for a fully valid ConnectionFormInput.
 */
const validInput: fc.Arbitrary<ConnectionFormInput> = fc.record({
  displayName: fc.string({ minLength: 1 }).filter((s: string) => s.trim().length > 0),
  host: fc.string({ minLength: 1 }).filter((s: string) => s.trim().length > 0),
  port: fc.integer({ min: 1, max: 65535 }),
  username: fc.option(fc.string(), { nil: undefined }),
  password: fc.option(fc.string(), { nil: undefined }),
});

/**
 * Arbitrary for a ConnectionFormInput with at least one invalid field.
 * We pick which fields to invalidate via a bitmask (1–7 covers all combos of 3 fields).
 */
const invalidInput: fc.Arbitrary<{ input: ConnectionFormInput; invalidFields: Set<string> }> =
  fc.record({
    displayName: fc.string({ minLength: 1 }).filter((s: string) => s.trim().length > 0),
    host: fc.string({ minLength: 1 }).filter((s: string) => s.trim().length > 0),
    port: fc.integer({ min: 1, max: 65535 }),
    username: fc.option(fc.string(), { nil: undefined }),
    password: fc.option(fc.string(), { nil: undefined }),
    // bitmask 1=displayName, 2=host, 4=port; at least one bit set
    mask: fc.integer({ min: 1, max: 7 }),
  }).map(({ displayName, host, port, username, password, mask }: {
    displayName: string; host: string; port: number;
    username: string | undefined; password: string | undefined; mask: number;
  }) => {
    const invalidFields = new Set<string>();
    const input: ConnectionFormInput = { displayName, host, port, username, password };

    if (mask & 1) {
      // Make displayName invalid: empty or whitespace-only
      input.displayName = '   ';
      invalidFields.add('displayName');
    }
    if (mask & 2) {
      // Make host invalid: empty string
      input.host = '';
      invalidFields.add('host');
    }
    if (mask & 4) {
      // Make port invalid: outside 1–65535
      input.port = fc.sample(fc.oneof(
        fc.integer({ min: -1000, max: 0 }),
        fc.integer({ min: 65536, max: 100000 }),
        fc.constant(1.5),
      ), 1)[0];
      invalidFields.add('port');
    }

    return { input, invalidFields };
  });

describe('Property 3: Validation rejects all invalid inputs', () => {
  it('returns non-empty errors with correct field references for invalid inputs', () => {
    fc.assert(
      fc.property(invalidInput, ({ input, invalidFields }: { input: ConnectionFormInput; invalidFields: Set<string> }) => {
        const errors = validateConnectionInput(input);

        // Must have at least one error
        expect(errors.length).toBeGreaterThan(0);

        // Every invalidated field should appear in the errors
        const errorFields = new Set(errors.map((e) => e.field));
        for (const field of invalidFields) {
          expect(errorFields).toContain(field);
        }

        // Every error should reference a field that was actually invalid
        for (const err of errors) {
          expect(invalidFields).toContain(err.field);
        }

        // Each error should have a non-empty message
        for (const err of errors) {
          expect(err.message.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('returns empty error array for fully valid inputs', () => {
    fc.assert(
      fc.property(validInput, (input: ConnectionFormInput) => {
        const errors = validateConnectionInput(input);
        expect(errors).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});

// Feature: pool-data-gui, Property 14: Collection name validation
// **Validates: Requirements 7.7**

import { isValidCollectionName } from '../validation';

const VALID_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';

/** Generates non-empty strings using only [a-zA-Z0-9_-] */
const validCollectionName: fc.Arbitrary<string> = fc
  .array(fc.constantFrom(...VALID_CHARS.split('')), { minLength: 1, maxLength: 50 })
  .map((chars) => chars.join(''));

/** Generates strings that are either empty or contain at least one invalid character */
const invalidCollectionName: fc.Arbitrary<string> = fc.oneof(
  // empty string
  fc.constant(''),
  // strings containing at least one invalid char (space, dot, $, @, !, etc.)
  fc.tuple(
    fc.string({ minLength: 0, maxLength: 20 }),
    fc.constantFrom(' ', '.', '$', '@', '!', '#', '%', '^', '&', '*', '(', ')', '+', '=', '[', ']', '{', '}', '|', '\\', '/', '?', '<', '>'),
    fc.string({ minLength: 0, maxLength: 20 }),
  ).map(([pre, bad, post]) => pre + bad + post),
);

describe('Property 14: Collection name validation', () => {
  it('accepts any non-empty string containing only [a-zA-Z0-9_-]', () => {
    fc.assert(
      fc.property(validCollectionName, (name: string) => {
        expect(isValidCollectionName(name)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('rejects empty strings and strings with invalid characters', () => {
    fc.assert(
      fc.property(invalidCollectionName, (name: string) => {
        expect(isValidCollectionName(name)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});
