import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { StorageStatsView } from '../StorageStatsView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IBlockStoreStats, IClientEvent } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/storageStats';

// --- Mock useAuthState as Admin ------------------------------------------

const mockWsManager = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  onEvent: vi.fn((_cb: (event: IClientEvent) => void) => vi.fn()),
  isConnected: vi.fn(() => true),
};

vi.mock('../../state/AuthContext', () => ({
  useAuthState: () =>
    ({
      state: {
        token: 'test-token',
        memberId: 'member-1',
        memberType: 'Admin',
        energyBalance: 100,
        isAuthenticated: true,
      },
      dispatch: vi.fn(),
      authService: {
        login: vi.fn(),
        register: vi.fn(),
        logout: vi.fn(),
        getToken: vi.fn(() => 'test-token'),
        getMemberId: vi.fn(() => 'member-1'),
        getMemberType: vi.fn(() => 'Admin' as const),
        onTokenRefreshed: vi.fn(() => () => {}),
        refreshToken: vi.fn(),
      },
      wsManager: mockWsManager,
    }) satisfies AuthContextValue,
}));

// --- Generators ----------------------------------------------------------

/**
 * Generate a non-empty blockCounts record with simple alpha-only keys
 * (to avoid collisions with numeric stat values rendered elsewhere).
 * Each entry gets a unique count to avoid getByText collisions when
 * multiple block types share the same count value.
 */
const blockCountsArb: fc.Arbitrary<Record<string, number>> = fc
  .uniqueArray(
    fc.stringMatching(/^[a-z]{3,10}$/),
    { minLength: 1, maxLength: 6 },
  )
  .chain((keys) =>
    fc
      .uniqueArray(fc.integer({ min: 10000, max: 9999999 }), {
        minLength: keys.length,
        maxLength: keys.length,
      })
      .map((values) => {
        const record: Record<string, number> = {};
        keys.forEach((k, i) => {
          record[k] = values[i];
        });
        return record;
      }),
  );

// --- Helpers -------------------------------------------------------------

function makeStats(blockCounts: Record<string, number>): IBlockStoreStats {
  return {
    totalCapacity: 1,
    currentUsage: 2,
    availableSpace: 3,
    blockCounts,
    totalBlocks: 4,
  };
}

function makeClient(stats: IBlockStoreStats): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn(),
    getPools: vi.fn(),
    getPoolDetail: vi.fn(),
    getStats: vi.fn().mockResolvedValue(stats),
    getEnergy: vi.fn(),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn(),
  };
}

// --- Property Test -------------------------------------------------------

describe('Feature: lumen-protocol-fixes, Property 7: BlockCounts breakdown rendering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('**Validates: Requirements 7.1** — For any non-empty blockCounts, all entries are displayed', async () => {
    await fc.assert(
      fc.asyncProperty(blockCountsArb, async (blockCounts) => {
        const stats = makeStats(blockCounts);
        const client = makeClient(stats);

        const { unmount } = render(
          <I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>,
        );

        try {
          await waitFor(() => {
            expect(screen.getByText('Block Counts by Type')).toBeTruthy();
          });

          for (const [typeName, count] of Object.entries(blockCounts)) {
            expect(screen.getByText(typeName)).toBeTruthy();
            expect(screen.getByText(String(count))).toBeTruthy();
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
