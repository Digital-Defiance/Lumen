import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { PeerListView } from '../PeerListView';
import { StorageStatsView } from '../StorageStatsView';
import { EnergyAccountView } from '../EnergyAccountView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IClientEvent, IEnergyAccountStatus } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/peerList';
import '../../i18n/translations/storageStats';
import '../../i18n/translations/energyAccount';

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

let mockMemberType: 'User' | 'Admin' | 'System' = 'User';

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

// --- Helpers -------------------------------------------------------------

const sampleEnergy: IEnergyAccountStatus = {
  memberId: 'member-1',
  balance: 500,
  availableBalance: 450,
  earned: 300,
  spent: 100,
  reserved: 50,
};

function makeClient(): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn().mockResolvedValue({ peers: [] }),
    getPools: vi.fn(),
    getPoolDetail: vi.fn(),
    getStats: vi.fn().mockResolvedValue({
      totalCapacity: 1000,
      currentUsage: 500,
      availableSpace: 500,
      blockCounts: { data: 10, parity: 5 },
      totalBlocks: 15,
    }),
    getEnergy: vi.fn().mockResolvedValue(sampleEnergy),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn(),
  };
}

// --- Generators ----------------------------------------------------------

const deniedMemberTypeArb = fc.constant('User' as const);
const allowedMemberTypeArb = fc.constantFrom('Admin' as const, 'System' as const);

// --- Property Tests ------------------------------------------------------

describe('Access Control Property Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMemberType = 'User';
  });

  it('Property 13: Admin-only view access control — **Validates: Requirements 8.3, 9.3, 10.3**', async () => {
    // Sub-property 13a: Non-Admin/System users see access-denied on PeerListView
    await fc.assert(
      fc.asyncProperty(deniedMemberTypeArb, async (memberType) => {
        mockMemberType = memberType;
        const client = makeClient();

        const { unmount } = render(
          <I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>,
        );

        expect(screen.getByText(/access denied/i)).toBeTruthy();
        unmount();
      }),
      { numRuns: 5 },
    );

    // Sub-property 13b: Admin/System users do NOT see access-denied on PeerListView
    await fc.assert(
      fc.asyncProperty(allowedMemberTypeArb, async (memberType) => {
        mockMemberType = memberType;
        const client = makeClient();

        const { unmount } = render(
          <I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>,
        );

        await waitFor(() => {
          expect(screen.queryByText(/access denied/i)).toBeNull();
        });
        unmount();
      }),
      { numRuns: 5 },
    );

    // Sub-property 13c: Non-Admin/System users see access-denied on StorageStatsView
    await fc.assert(
      fc.asyncProperty(deniedMemberTypeArb, async (memberType) => {
        mockMemberType = memberType;
        const client = makeClient();

        const { unmount } = render(
          <I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>,
        );

        expect(screen.getByText(/access denied/i)).toBeTruthy();
        unmount();
      }),
      { numRuns: 5 },
    );

    // Sub-property 13d: Admin/System users do NOT see access-denied on StorageStatsView
    await fc.assert(
      fc.asyncProperty(allowedMemberTypeArb, async (memberType) => {
        mockMemberType = memberType;
        const client = makeClient();

        const { unmount } = render(
          <I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>,
        );

        await waitFor(() => {
          expect(screen.queryByText(/access denied/i)).toBeNull();
        });
        unmount();
      }),
      { numRuns: 5 },
    );

    // Sub-property 13e: Non-Admin/System users do NOT see "Look Up Member Energy" on EnergyAccountView
    await fc.assert(
      fc.asyncProperty(deniedMemberTypeArb, async (memberType) => {
        mockMemberType = memberType;
        const client = makeClient();

        const { unmount } = render(
          <I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>,
        );

        await waitFor(() => {
          expect(screen.getByText('Energy Account')).toBeTruthy();
        });

        expect(screen.queryByText('Look Up Member Energy')).toBeNull();
        unmount();
      }),
      { numRuns: 5 },
    );

    // Sub-property 13f: Admin/System users DO see "Look Up Member Energy" on EnergyAccountView
    await fc.assert(
      fc.asyncProperty(allowedMemberTypeArb, async (memberType) => {
        mockMemberType = memberType;
        const client = makeClient();

        const { unmount } = render(
          <I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>,
        );

        await waitFor(() => {
          expect(screen.getByText('Look Up Member Energy')).toBeTruthy();
        });
        unmount();
      }),
      { numRuns: 5 },
    );
  }, 15000);
});
