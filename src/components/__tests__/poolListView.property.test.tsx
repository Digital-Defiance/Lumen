import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { PoolListView } from '../PoolListView';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IPoolInfo } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/poolList';

// --- Generators ----------------------------------------------------------

/**
 * Generate a unique poolId string that won't collide with numeric values
 * or table header text. Uses a "pool-" prefix with a hex-like suffix.
 */
const poolIdArb: fc.Arbitrary<string> = fc
  .stringMatching(/^[a-f0-9]{8}$/)
  .map((hex) => `pool-${hex}`);

/**
 * Generate a single IPoolInfo with large unique numeric values to avoid
 * collisions with each other and with table header text.
 */
function poolInfoArb(index: number): fc.Arbitrary<IPoolInfo> {
  // Offset ranges per field so blockCount, totalSize, memberCount never overlap
  const blockCountArb = fc.integer({ min: 100000 + index * 1000000, max: 199999 + index * 1000000 });
  const totalSizeArb = fc.integer({ min: 200000 + index * 1000000, max: 299999 + index * 1000000 });
  const memberCountArb = fc.integer({ min: 300000 + index * 1000000, max: 399999 + index * 1000000 });

  return fc.record({
    poolId: poolIdArb,
    blockCount: blockCountArb,
    totalSize: totalSizeArb,
    memberCount: memberCountArb,
    encrypted: fc.boolean(),
    publicRead: fc.boolean(),
    publicWrite: fc.boolean(),
    hostingNodes: fc.array(fc.stringMatching(/^node-[a-f0-9]{4}$/), { minLength: 0, maxLength: 3 }),
  });
}

/**
 * Generate a non-empty array of IPoolInfo with unique poolIds and
 * non-colliding numeric field values.
 */
const poolArrayArb: fc.Arbitrary<IPoolInfo[]> = fc
  .integer({ min: 1, max: 5 })
  .chain((len) =>
    fc.tuple(...Array.from({ length: len }, (_, i) => poolInfoArb(i))),
  )
  .map((tuple) => {
    // Ensure unique poolIds by appending index
    return tuple.map((pool, i) => ({
      ...pool,
      poolId: `${pool.poolId}-${i}`,
    }));
  });

// --- Helpers -------------------------------------------------------------

function makeClient(pools: IPoolInfo[]): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn(),
    getPools: vi.fn().mockResolvedValue(pools),
    getPoolDetail: vi.fn(),
    getStats: vi.fn(),
    getEnergy: vi.fn(),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn(),
  };
}

// --- Property Test -------------------------------------------------------

describe('Feature: lumen-protocol-fixes, Property 9: Pool list rendering with required fields', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('**Validates: Requirements 9.1, 9.2** — For any non-empty IPoolInfo array, all required fields are displayed', async () => {
    await fc.assert(
      fc.asyncProperty(poolArrayArb, async (pools) => {
        const client = makeClient(pools);

        const { unmount } = render(
          <I18nProvider><PoolListView introspectionClient={client} /></I18nProvider>,
        );

        try {
          // Wait for the table to render (Pools heading appears after loading)
          await waitFor(() => {
            expect(screen.getByText('Pools')).toBeTruthy();
          });

          for (const pool of pools) {
            // poolId
            expect(screen.getByText(pool.poolId)).toBeTruthy();
            // blockCount
            expect(screen.getByText(String(pool.blockCount))).toBeTruthy();
            // totalSize
            expect(screen.getByText(String(pool.totalSize))).toBeTruthy();
            // memberCount
            expect(screen.getByText(String(pool.memberCount))).toBeTruthy();
            // encrypted status
            const expectedLabel = pool.encrypted ? 'Encrypted' : 'Unencrypted';
            expect(
              screen.getAllByText(expectedLabel).length,
            ).toBeGreaterThanOrEqual(1);
          }
        } finally {
          unmount();
          cleanup();
        }
      }),
      { numRuns: 50 },
    );
  }, 30000);
});
