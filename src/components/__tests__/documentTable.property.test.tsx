// Feature: pool-data-gui, Property 12: Tabular view column headers equal key union

import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { DocumentTable } from '../DocumentTable';
import type { BsonDocument } from '../../services/poolDataAdapter';

// --- Generators ----------------------------------------------------------

/**
 * Generate a valid field key: non-empty string of alphanumeric + underscore chars.
 * Kept short to avoid collisions with MUI internal text.
 */
const fieldKeyArb: fc.Arbitrary<string> = fc
  .stringMatching(/^[a-z][a-z0-9_]{0,7}$/)
  .filter((s) => s.length > 0);

/**
 * Generate a primitive value (string, number, boolean, null).
 */
const primitiveArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.string({ maxLength: 10 }),
  fc.integer({ min: -999, max: 999 }),
  fc.boolean(),
  fc.constant(null),
);

/**
 * Generate a nested object value (to exercise the truncation path).
 */
const nestedArb: fc.Arbitrary<unknown> = fc.record({
  x: fc.integer(),
  y: fc.string({ maxLength: 5 }),
});

/**
 * Generate a single BsonDocument with 1–5 top-level keys.
 * Always includes _id to satisfy the BsonDocument type.
 */
const bsonDocArb: fc.Arbitrary<BsonDocument> = fc
  .array(fieldKeyArb, { minLength: 1, maxLength: 5 })
  .chain((keys) => {
    // Deduplicate keys
    const uniqueKeys = Array.from(new Set(keys));
    const valueArbs = uniqueKeys.map(() => fc.oneof(primitiveArb, nestedArb));
    return fc.tuple(...valueArbs).map((values) => {
      const doc: BsonDocument = { _id: 'id-placeholder' };
      uniqueKeys.forEach((k, i) => {
        doc[k] = values[i];
      });
      return doc;
    });
  });

/**
 * Generate an array of 0–8 BsonDocuments with unique _ids.
 */
const bsonDocArrayArb: fc.Arbitrary<BsonDocument[]> = fc
  .array(bsonDocArb, { minLength: 0, maxLength: 8 })
  .map((docs) =>
    docs.map((doc, i) => ({ ...doc, _id: `doc-${i}` })),
  );

// --- Helper: compute expected column union --------------------------------

function expectedColumns(documents: BsonDocument[]): Set<string> {
  const keys = new Set<string>();
  for (const doc of documents) {
    for (const key of Object.keys(doc)) {
      keys.add(key);
    }
  }
  return keys;
}

// --- Property Test -------------------------------------------------------

describe('Feature: pool-data-gui, Property 12: Tabular view column headers equal key union', () => {
  it('**Validates: Requirements 5.3** — column headers equal the union of all top-level keys', { timeout: 60000 }, () => {
    fc.assert(
      fc.property(bsonDocArrayArb, (documents) => {
        const { unmount } = render(<DocumentTable documents={documents} />);

        try {
          const expected = expectedColumns(documents);

          if (expected.size === 0) {
            // Empty documents → no header cells expected
            const headerCells = screen.queryAllByRole('columnheader');
            expect(headerCells).toHaveLength(0);
            return;
          }

          // Collect rendered column header text
          const headerCells = screen.getAllByRole('columnheader');
          const renderedHeaders = new Set(headerCells.map((cell) => cell.textContent ?? ''));

          // Every expected key must appear as a header
          for (const key of expected) {
            expect(renderedHeaders.has(key)).toBe(true);
          }

          // No extra headers beyond the expected set
          expect(renderedHeaders.size).toBe(expected.size);
        } finally {
          unmount();
          cleanup();
        }
      }),
      { numRuns: 100 },
    );
  });
});
