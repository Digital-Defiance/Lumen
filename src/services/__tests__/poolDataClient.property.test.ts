// Feature: pool-data-gui, Property 1: MockPoolDataAdapter filter fidelity
// **Validates: Requirements 1.6, 10.1**

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { MockPoolDataAdapter, matchesFilter } from '../mockPoolDataAdapter';
import type { BsonDocument, FilterQuery } from '../poolDataAdapter';

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** A single BsonDocument with a fixed set of fields: num, str, flag. */
const bsonDoc: fc.Arbitrary<BsonDocument> = fc.record({
  _id: fc.uuid(),
  num: fc.integer({ min: -100, max: 100 }),
  str: fc.string({ minLength: 0, maxLength: 10 }),
  flag: fc.boolean(),
});

/** An array of 0–20 BsonDocuments. */
const docArray: fc.Arbitrary<BsonDocument[]> = fc.array(bsonDoc, { minLength: 0, maxLength: 20 });

/**
 * Generates a FilterQuery that targets the `num` field using one of the
 * comparison operators, or uses plain equality shorthand on `str`.
 */
const filterQuery: fc.Arbitrary<FilterQuery<BsonDocument>> = fc.oneof(
  // Plain equality shorthand: { str: value }
  fc.string({ minLength: 0, maxLength: 10 }).map((v) => ({ str: v } as FilterQuery<BsonDocument>)),

  // $eq on num
  fc.integer({ min: -100, max: 100 }).map((v) => ({ num: { $eq: v } } as FilterQuery<BsonDocument>)),

  // $ne on num
  fc.integer({ min: -100, max: 100 }).map((v) => ({ num: { $ne: v } } as FilterQuery<BsonDocument>)),

  // $gt on num
  fc.integer({ min: -100, max: 100 }).map((v) => ({ num: { $gt: v } } as FilterQuery<BsonDocument>)),

  // $gte on num
  fc.integer({ min: -100, max: 100 }).map((v) => ({ num: { $gte: v } } as FilterQuery<BsonDocument>)),

  // $lt on num
  fc.integer({ min: -100, max: 100 }).map((v) => ({ num: { $lt: v } } as FilterQuery<BsonDocument>)),

  // $lte on num
  fc.integer({ min: -100, max: 100 }).map((v) => ({ num: { $lte: v } } as FilterQuery<BsonDocument>)),

  // $in on num: pick a small array of integers
  fc.array(fc.integer({ min: -100, max: 100 }), { minLength: 0, maxLength: 5 }).map(
    (arr) => ({ num: { $in: arr } } as FilterQuery<BsonDocument>),
  ),

  // $nin on num: pick a small array of integers
  fc.array(fc.integer({ min: -100, max: 100 }), { minLength: 0, maxLength: 5 }).map(
    (arr) => ({ num: { $nin: arr } } as FilterQuery<BsonDocument>),
  ),

  // $eq on flag (boolean)
  fc.boolean().map((v) => ({ flag: { $eq: v } } as FilterQuery<BsonDocument>)),

  // Plain equality on flag
  fc.boolean().map((v) => ({ flag: v } as FilterQuery<BsonDocument>)),
);

// ---------------------------------------------------------------------------
// Property 1: MockPoolDataAdapter filter fidelity
// ---------------------------------------------------------------------------

describe('Property 1: MockPoolDataAdapter filter fidelity', () => {
  const POOL_ID = 'test-pool';
  const COLLECTION = 'test-col';

  it('every document returned by findDocuments satisfies the filter (soundness)', async () => {
    await fc.assert(
      fc.asyncProperty(docArray, filterQuery, async (docs, filter) => {
        const adapter = new MockPoolDataAdapter();
        adapter.seed(POOL_ID, COLLECTION, docs);

        const result = await adapter.findDocuments(POOL_ID, COLLECTION, { filter });

        for (const doc of result.documents) {
          expect(
            matchesFilter(doc, filter),
            `Returned doc _id=${doc._id} does not satisfy the filter`,
          ).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('no document satisfying the filter is omitted (completeness)', async () => {
    await fc.assert(
      fc.asyncProperty(docArray, filterQuery, async (docs, filter) => {
        const adapter = new MockPoolDataAdapter();
        adapter.seed(POOL_ID, COLLECTION, docs);

        const result = await adapter.findDocuments(POOL_ID, COLLECTION, { filter });
        const returnedIds = new Set(result.documents.map((d) => d._id));

        for (const doc of docs) {
          if (matchesFilter(doc, filter)) {
            expect(
              returnedIds.has(doc._id),
              `Doc _id=${doc._id} satisfies the filter but was not returned`,
            ).toBe(true);
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it('returned document count equals number of seeded docs matching the filter', async () => {
    await fc.assert(
      fc.asyncProperty(docArray, filterQuery, async (docs, filter) => {
        const adapter = new MockPoolDataAdapter();
        adapter.seed(POOL_ID, COLLECTION, docs);

        const result = await adapter.findDocuments(POOL_ID, COLLECTION, { filter });
        const expectedCount = docs.filter((d) => matchesFilter(d, filter)).length;

        expect(result.documents.length).toBe(expectedCount);
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 2: MockPoolDataAdapter count/find consistency
// **Validates: Requirements 10.5, 10.6**
// Feature: pool-data-gui, Property 2: MockPoolDataAdapter count/find consistency
// ---------------------------------------------------------------------------

describe('Property 2: MockPoolDataAdapter count/find consistency', () => {
  const POOL_ID = 'test-pool';
  const COLLECTION = 'test-col';

  it('countDocuments equals findDocuments (no limit/skip) length for any filter', async () => {
    await fc.assert(
      fc.asyncProperty(docArray, filterQuery, async (docs, filter) => {
        const adapter = new MockPoolDataAdapter();
        adapter.seed(POOL_ID, COLLECTION, docs);

        const [count, findResult] = await Promise.all([
          adapter.countDocuments(POOL_ID, COLLECTION, filter),
          adapter.findDocuments(POOL_ID, COLLECTION, { filter }),
        ]);

        expect(count).toBe(findResult.documents.length);
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 3: MockPoolDataAdapter pagination
// **Validates: Requirements 10.2**
// Feature: pool-data-gui, Property 3: MockPoolDataAdapter pagination
// ---------------------------------------------------------------------------

describe('Property 3: MockPoolDataAdapter pagination', () => {
  const POOL_ID = 'test-pool';
  const COLLECTION = 'test-col';

  /**
   * For any document set of size N, any limit L, and any skip S,
   * findDocuments must return at most L documents and the first returned
   * document must be the (S+1)-th document in the unfiltered, unsorted store.
   */
  it('returns at most limit documents and starts at the correct offset', async () => {
    // docArray: 0–20 docs; limit: 1–25; skip: 0–30
    await fc.assert(
      fc.asyncProperty(
        docArray,
        fc.integer({ min: 1, max: 25 }),
        fc.integer({ min: 0, max: 30 }),
        async (docs, limit, skip) => {
          const adapter = new MockPoolDataAdapter();
          adapter.seed(POOL_ID, COLLECTION, docs);

          const result = await adapter.findDocuments(POOL_ID, COLLECTION, {
            filter: {},
            limit,
            skip,
          });

          // Must return at most `limit` documents
          expect(result.documents.length).toBeLessThanOrEqual(limit);

          // If there are documents at or after the skip offset, the first
          // returned document must be the (skip+1)-th document in the store.
          if (result.documents.length > 0) {
            const expectedFirst = docs[skip];
            expect(result.documents[0]._id).toBe(expectedFirst._id);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 4: MockPoolDataAdapter insert round-trip
// **Validates: Requirements 10.3**
// Feature: pool-data-gui, Property 4: MockPoolDataAdapter insert round-trip
// ---------------------------------------------------------------------------

describe('Property 4: MockPoolDataAdapter insert round-trip', () => {
  const POOL_ID = 'test-pool';
  const COLLECTION = 'test-col';

  /**
   * For any document without an _id, after calling insertOne, calling
   * findById with the returned _id must return a document equal to the
   * inserted document (with the assigned _id).
   */
  it('findById returns the inserted document with the assigned _id', async () => {
    // Generate documents without _id (Omit<BsonDocument, '_id'>)
    const docWithoutId: fc.Arbitrary<Omit<BsonDocument, '_id'>> = fc.record({
      num: fc.integer({ min: -100, max: 100 }),
      str: fc.string({ minLength: 0, maxLength: 10 }),
      flag: fc.boolean(),
    });

    await fc.assert(
      fc.asyncProperty(docWithoutId, async (doc) => {
        const adapter = new MockPoolDataAdapter();

        // Insert the document — no _id provided
        const inserted = await adapter.insertOne(POOL_ID, COLLECTION, doc);

        // The returned document must have an _id assigned
        expect(inserted._id).toBeDefined();
        expect(typeof inserted._id).toBe('string');
        expect(inserted._id.length).toBeGreaterThan(0);

        // findById with the returned _id must return the same document
        const found = await adapter.findById(POOL_ID, COLLECTION, inserted._id);

        expect(found).not.toBeNull();
        expect(found!._id).toBe(inserted._id);

        // All original fields must be preserved
        for (const [key, value] of Object.entries(doc)) {
          expect(found![key]).toBe(value);
        }
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 5: MockPoolDataAdapter delete non-existent returns zero
// **Validates: Requirements 10.4**
// Feature: pool-data-gui, Property 5: MockPoolDataAdapter delete non-existent returns zero
// ---------------------------------------------------------------------------

describe('Property 5: MockPoolDataAdapter delete non-existent returns zero', () => {
  const POOL_ID = 'test-pool';
  const COLLECTION = 'test-col';

  /**
   * For any _id that was never inserted into the MockPoolDataAdapter,
   * calling deleteOne must return a deleted count of 0.
   */
  it('deleteOne returns 0 for any _id that was never inserted', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate a UUID that will be used as the "never-inserted" _id
        fc.uuid(),
        async (neverInsertedId) => {
          const adapter = new MockPoolDataAdapter();
          // Start with an empty collection — no documents seeded

          const deletedCount = await adapter.deleteOne(POOL_ID, COLLECTION, neverInsertedId);

          expect(deletedCount).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('deleteOne returns 0 for a non-existent _id even when other documents exist', async () => {
    // Generate a doc array and a separate UUID that is guaranteed not to be in the array
    const docWithoutId: fc.Arbitrary<Omit<BsonDocument, '_id'>> = fc.record({
      num: fc.integer({ min: -100, max: 100 }),
      str: fc.string({ minLength: 0, maxLength: 10 }),
      flag: fc.boolean(),
    });

    await fc.assert(
      fc.asyncProperty(
        fc.array(docWithoutId, { minLength: 0, maxLength: 10 }),
        fc.uuid(),
        async (docsWithoutId, neverInsertedId) => {
          const adapter = new MockPoolDataAdapter();

          // Insert all docs and collect their assigned _ids
          const insertedIds = new Set<string>();
          for (const doc of docsWithoutId) {
            const inserted = await adapter.insertOne(POOL_ID, COLLECTION, doc);
            insertedIds.add(inserted._id);
          }

          // Skip the run if the random UUID happened to collide with an assigned _id
          // (astronomically unlikely with UUIDs, but guard for correctness)
          if (insertedIds.has(neverInsertedId)) {
            return;
          }

          const deletedCount = await adapter.deleteOne(POOL_ID, COLLECTION, neverInsertedId);

          expect(deletedCount).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});
