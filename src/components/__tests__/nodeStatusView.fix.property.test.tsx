import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { NodeStatusView } from '../NodeStatusView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { INodeStatus, IClientEvent, MemberType } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/nodeStatus';

// --- Mock useAuthState with dynamic memberType ---------------------------

type EventCallback = (event: IClientEvent) => void;

const mockWsManager = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  onEvent: vi.fn((_cb: EventCallback) => vi.fn()),
  isConnected: vi.fn(() => true),
};

let mockMemberType: MemberType = 'Admin';

vi.mock('../../state/AuthContext', () => ({
  useAuthState: () =>
    ({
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
      wsManager: mockWsManager,
    }) satisfies AuthContextValue,
}));

// --- Generators ----------------------------------------------------------

const memberTypeArb: fc.Arbitrary<MemberType> = fc.constantFrom('User', 'Admin', 'System');

const nodeStatusArb: fc.Arbitrary<INodeStatus> = fc.record({
  nodeId: fc.string({ minLength: 1, maxLength: 30 }),
  healthy: fc.boolean(),
  uptime: fc.nat({ max: 999999 }),
  version: fc.tuple(fc.nat({ max: 99 }), fc.nat({ max: 99 }), fc.nat({ max: 99 })).map(
    ([a, b, c]) => `${a}.${b}.${c}`,
  ),
  capabilities: fc.array(fc.stringMatching(/^[a-z]{1,10}$/), { minLength: 0, maxLength: 5 }),
  partitionMode: fc.boolean(),
  disconnectedPeers: fc.option(
    fc.array(fc.stringMatching(/^peer-[a-z0-9]{1,10}$/), { minLength: 1, maxLength: 5 }),
    { nil: undefined },
  ),
});

// --- Helpers -------------------------------------------------------------

function makeClient(status: INodeStatus): IIntrospectionClient {
  return {
    getStatus: vi.fn().mockResolvedValue(status),
    getPeers: vi.fn(),
    getPools: vi.fn(),
    getPoolDetail: vi.fn(),
    getStats: vi.fn(),
    getEnergy: vi.fn(),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn(),
  };
}

// --- Property Tests ------------------------------------------------------

describe('Feature: lumen-protocol-fixes, Property 5: NodeStatusView displays partitionMode for any INodeStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMemberType = 'Admin';
  });

  it('**Validates: Requirements 6.1** — For any INodeStatus, a visible partition mode indicator is rendered', async () => {
    await fc.assert(
      fc.asyncProperty(nodeStatusArb, memberTypeArb, async (status, memberType) => {
        mockMemberType = memberType;
        const client = makeClient(status);

        const { unmount } = render(
          <I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>,
        );

        await waitFor(() => {
          expect(screen.getByText('Partition Mode:')).toBeTruthy();
        });

        const expectedLabel = status.partitionMode ? 'Partitioned' : 'Connected';
        expect(screen.getByText(expectedLabel)).toBeTruthy();

        unmount();
      }),
      { numRuns: 50 },
    );
  }, 30000);
});

describe('Feature: lumen-protocol-fixes, Property 6: DisconnectedPeers visibility by MemberType and partitionMode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMemberType = 'Admin';
  });

  it('**Validates: Requirements 6.2, 6.3** — Admin/System see disconnectedPeers when partitionMode is true; User does not', async () => {
    // Generate statuses that have partitionMode: true and non-empty disconnectedPeers
    const partitionedStatusArb = nodeStatusArb.map((s) => ({
      ...s,
      partitionMode: true,
      disconnectedPeers: s.disconnectedPeers && s.disconnectedPeers.length > 0
        ? s.disconnectedPeers
        : ['peer-fallback1'],
    }));

    // Sub-property 6a: Admin/System users see disconnectedPeers
    await fc.assert(
      fc.asyncProperty(
        partitionedStatusArb,
        fc.constantFrom('Admin' as const, 'System' as const),
        async (status, memberType) => {
          mockMemberType = memberType;
          const client = makeClient(status);

          const { unmount } = render(
            <I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>,
          );

          await waitFor(() => {
            expect(screen.getByText('Disconnected Peers:')).toBeTruthy();
          });

          for (const peerId of status.disconnectedPeers!) {
            expect(screen.getByText(peerId)).toBeTruthy();
          }

          unmount();
        },
      ),
      { numRuns: 50 },
    );

    // Sub-property 6b: User does NOT see disconnectedPeers
    await fc.assert(
      fc.asyncProperty(partitionedStatusArb, async (status) => {
        mockMemberType = 'User';
        const client = makeClient(status);

        const { unmount } = render(
          <I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>,
        );

        await waitFor(() => {
          expect(screen.getByText('Partitioned')).toBeTruthy();
        });

        expect(screen.queryByText('Disconnected Peers:')).toBeNull();

        unmount();
      }),
      { numRuns: 50 },
    );
  }, 30000);
});
