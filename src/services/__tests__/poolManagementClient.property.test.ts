// Feature: pool-data-gui, Property 6: MockPoolManagementAdapter create then exists
// **Validates: Requirements 2.5**

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { MockPoolManagementAdapter } from '../mockPoolManagementAdapter';
import type { IPoolCreateRequest } from '../poolManagementAdapter';

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** Generates a valid pool name: non-empty alphanumeric string. */
const poolName: fc.Arbitrary<string> = fc.stringMatching(/^[a-zA-Z0-9_-]{1,30}$/);

/** Generates a valid IPoolCreateRequest. */
const poolCreateRequest: fc.Arbitrary<IPoolCreateRequest> = fc.record({
  name: poolName,
  encrypted: fc.boolean(),
  publicRead: fc.boolean(),
  publicWrite: fc.boolean(),
});

// ---------------------------------------------------------------------------
// Property 6: MockPoolManagementAdapter create then exists
// ---------------------------------------------------------------------------

describe('Property 6: MockPoolManagementAdapter create then exists', () => {
  it('createPool returns IPoolInfo with matching encrypted, publicRead, and publicWrite', async () => {
    await fc.assert(
      fc.asyncProperty(poolCreateRequest, async (request) => {
        const adapter = new MockPoolManagementAdapter();

        const poolInfo = await adapter.createPool(request);

        // The returned IPoolInfo must reflect the request's boolean flags
        expect(poolInfo.encrypted).toBe(request.encrypted);
        expect(poolInfo.publicRead).toBe(request.publicRead);
        expect(poolInfo.publicWrite).toBe(request.publicWrite);

        // The returned IPoolInfo must have a valid poolId assigned
        expect(typeof poolInfo.poolId).toBe('string');
        expect(poolInfo.poolId.length).toBeGreaterThan(0);
      }),
      { numRuns: 100 },
    );
  });

  it('createPool assigns a unique poolId for each call', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(poolCreateRequest, { minLength: 2, maxLength: 10 }),
        async (requests) => {
          const adapter = new MockPoolManagementAdapter();

          const results = await Promise.all(requests.map((r) => adapter.createPool(r)));
          const ids = results.map((p) => p.poolId);
          const uniqueIds = new Set(ids);

          expect(uniqueIds.size).toBe(ids.length);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// Feature: pool-data-gui, Property 7: MockPoolManagementAdapter delete non-existent returns error
// **Validates: Requirements 2.6**

// ---------------------------------------------------------------------------
// Arbitraries for Property 7
// ---------------------------------------------------------------------------

/** Generates a UUID-like string that was never created in the adapter. */
const neverCreatedPoolId: fc.Arbitrary<string> = fc.uuid();

// ---------------------------------------------------------------------------
// Property 7: MockPoolManagementAdapter delete non-existent returns error
// ---------------------------------------------------------------------------

describe('Property 7: MockPoolManagementAdapter delete non-existent returns error', () => {
  it('deletePool rejects with an error for any poolId that was never created', async () => {
    await fc.assert(
      fc.asyncProperty(neverCreatedPoolId, async (poolId) => {
        const adapter = new MockPoolManagementAdapter();

        await expect(adapter.deletePool(poolId)).rejects.toThrow();
      }),
      { numRuns: 100 },
    );
  });

  it('deletePool rejects even when other pools exist but the target was never created', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(poolCreateRequest, { minLength: 1, maxLength: 5 }),
        neverCreatedPoolId,
        async (requests, unknownPoolId) => {
          const adapter = new MockPoolManagementAdapter();

          // Create some pools
          const created = await Promise.all(requests.map((r) => adapter.createPool(r)));
          const createdIds = new Set(created.map((p) => p.poolId));

          // Skip if the random UUID happens to collide with a created ID (astronomically unlikely)
          if (createdIds.has(unknownPoolId)) return;

          await expect(adapter.deletePool(unknownPoolId)).rejects.toThrow();
        },
      ),
      { numRuns: 100 },
    );
  });
});
