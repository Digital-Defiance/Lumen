import { render, screen, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { PoolDiscoveryView } from '../PoolDiscoveryView';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IPoolDiscoveryResult, IPoolInfo, MemberType } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/poolDiscovery';

// --- Mock useAuthState as Admin ------------------------------------------

let mockMemberType: MemberType = 'Admin';

vi.mock('../../state/AuthContext', () => ({
  useAuthState: () => ({
    state: {
      token: 'test-token',
      memberId: 'member-1',
      memberType: mockMemberType,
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
      getMemberType: vi.fn(() => mockMemberType),
      onTokenRefreshed: vi.fn(() => () => {}),
      refreshToken: vi.fn(),
    },
    wsManager: {
      connect: vi.fn(),
      disconnect: vi.fn(),
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      onEvent: vi.fn(() => vi.fn()),
      isConnected: vi.fn(() => true),
    },
  }),
}));

// --- Generators ----------------------------------------------------------

const poolIdArb: fc.Arbitrary<string> = fc
  .stringMatching(/^[a-f0-9]{8}$/)
  .map((hex) => `pool-${hex}`);

function poolInfoArb(index: number): fc.Arbitrary<IPoolInfo> {
  return fc.record({
    poolId: poolIdArb.map((id) => `${id}-${index}`),
    blockCount: fc.integer({ min: 0, max: 10000 }),
    totalSize: fc.integer({ min: 0, max: 999999999 }),
    memberCount: fc.integer({ min: 1, max: 100 }),
    encrypted: fc.boolean(),
    publicRead: fc.boolean(),
    publicWrite: fc.boolean(),
    hostingNodes: fc.array(fc.stringMatching(/^node-[a-f0-9]{4}$/), { minLength: 0, maxLength: 3 }),
  });
}

const poolArrayArb: fc.Arbitrary<IPoolInfo[]> = fc
  .integer({ min: 0, max: 5 })
  .chain((len) =>
    len === 0
      ? fc.constant([] as IPoolInfo[])
      : fc.tuple(...Array.from({ length: len }, (_, i) => poolInfoArb(i))).map((t) => [...t]),
  );

const peerArb: fc.Arbitrary<string> = fc
  .stringMatching(/^[a-f0-9]{6}$/)
  .map((hex) => `peer-${hex}`);

function uniquePeerArrayArb(prefix: string): fc.Arbitrary<string[]> {
  return fc
    .array(peerArb, { minLength: 0, maxLength: 10 })
    .map((peers) => [...new Set(peers.map((p, i) => `${prefix}-${p}-${i}`))]);
}

const discoveryResultArb: fc.Arbitrary<IPoolDiscoveryResult> = fc
  .tuple(poolArrayArb, uniquePeerArrayArb('q'), uniquePeerArrayArb('u'))
  .map(([pools, queriedPeers, unreachablePeers]) => ({
    pools,
    queriedPeers,
    unreachablePeers,
    timestamp: new Date().toISOString(),
  }));

// --- Helpers -------------------------------------------------------------

function makeClient(result: IPoolDiscoveryResult): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn(),
    getPools: vi.fn(),
    getPoolDetail: vi.fn(),
    getStats: vi.fn(),
    getEnergy: vi.fn(),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn().mockResolvedValue(result),
  };
}

// --- Property Test -------------------------------------------------------

describe('Feature: lumen-protocol-fixes, Property 8: Pool discovery result rendering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMemberType = 'Admin';
  });

  it('**Validates: Requirements 8.2, 8.3** — For any IPoolDiscoveryResult, counts are displayed correctly', async () => {
    await fc.assert(
      fc.asyncProperty(discoveryResultArb, async (result) => {
        const client = makeClient(result);
        const user = userEvent.setup();

        const { unmount } = render(
          <I18nProvider><PoolDiscoveryView introspectionClient={client} /></I18nProvider>,
        );

        try {
          // Click the "Discover Pools" button to trigger discovery
          await user.click(screen.getByRole('button', { name: /discover pools/i }));

          // Wait for results to render
          await waitFor(() => {
            expect(screen.getByText('Discovered Pools')).toBeTruthy();
          });

          // Verify counts by finding the label, then checking the h6 within the parent
          const discoveredLabel = screen.getByText('Discovered Pools');
          const queriedLabel = screen.getByText('Queried Peers');
          const unreachableLabel = screen.getByText('Unreachable Peers');

          expect(discoveredLabel.parentElement?.querySelector('h6')?.textContent).toBe(
            String(result.pools.length),
          );
          expect(queriedLabel.parentElement?.querySelector('h6')?.textContent).toBe(
            String(result.queriedPeers.length),
          );
          expect(unreachableLabel.parentElement?.querySelector('h6')?.textContent).toBe(
            String(result.unreachablePeers.length),
          );
        } finally {
          unmount();
          cleanup();
        }
      }),
      { numRuns: 50 },
    );
  }, 60000);
});
