import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PoolDiscoveryView } from '../PoolDiscoveryView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IPoolDiscoveryResult, MemberType } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/poolDiscovery';

// --- Mock useAuthState ---------------------------------------------------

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
      wsManager: {
        connect: vi.fn(),
        disconnect: vi.fn(),
        subscribe: vi.fn(),
        unsubscribe: vi.fn(),
        onEvent: vi.fn(() => vi.fn()),
        isConnected: vi.fn(() => true),
      },
    } satisfies AuthContextValue),
}));

// --- Helpers -------------------------------------------------------------

function makeClient(overrides: Partial<IIntrospectionClient> = {}): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn(),
    getPools: vi.fn(),
    getPoolDetail: vi.fn(),
    getStats: vi.fn(),
    getEnergy: vi.fn(),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn().mockResolvedValue({
      pools: [],
      queriedPeers: [],
      unreachablePeers: [],
      timestamp: new Date().toISOString(),
    } satisfies IPoolDiscoveryResult),
    ...overrides,
  };
}

const sampleResult: IPoolDiscoveryResult = {
  pools: [
    {
      poolId: 'pool-abc-123',
      blockCount: 42,
      totalSize: 1048576,
      memberCount: 3,
      encrypted: true,
      publicRead: false,
      publicWrite: false,
      hostingNodes: ['node-1'],
    },
    {
      poolId: 'pool-def-456',
      blockCount: 0,
      totalSize: 0,
      memberCount: 1,
      encrypted: false,
      publicRead: true,
      publicWrite: false,
      hostingNodes: [],
    },
  ],
  queriedPeers: ['peer-1', 'peer-2', 'peer-3'],
  unreachablePeers: ['peer-4'],
  timestamp: '2025-01-01T00:00:00.000Z',
};

// --- Tests ---------------------------------------------------------------

describe('PoolDiscoveryView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMemberType = 'Admin';
  });

  // --- Access control ---

  it('shows access-denied alert for User memberType', () => {
    mockMemberType = 'User';
    const client = makeClient();

    render(<I18nProvider><PoolDiscoveryView introspectionClient={client} /></I18nProvider>);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText(/access denied/i)).toBeTruthy();
    expect(screen.queryByText('Discover Pools')).toBeNull();
  });

  // --- Discover Pools button visible for Admin ---

  it('shows "Discover Pools" button for Admin', () => {
    mockMemberType = 'Admin';
    const client = makeClient();

    render(<I18nProvider><PoolDiscoveryView introspectionClient={client} /></I18nProvider>);

    expect(screen.getByRole('button', { name: /discover pools/i })).toBeTruthy();
  });

  it('shows "Discover Pools" button for System', () => {
    mockMemberType = 'System';
    const client = makeClient();

    render(<I18nProvider><PoolDiscoveryView introspectionClient={client} /></I18nProvider>);

    expect(screen.getByRole('button', { name: /discover pools/i })).toBeTruthy();
  });

  // --- Loading state ---

  it('shows loading indicator when discovery is in progress', async () => {
    const client = makeClient({
      discoverPools: vi.fn(() => new Promise<IPoolDiscoveryResult>(() => {})), // never resolves
    });
    const user = userEvent.setup();

    render(<I18nProvider><PoolDiscoveryView introspectionClient={client} /></I18nProvider>);

    await user.click(screen.getByRole('button', { name: /discover pools/i }));

    expect(screen.getByLabelText('Discovering pools')).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  // --- Successful discovery ---

  it('displays discovery results after successful discovery', async () => {
    const client = makeClient({
      discoverPools: vi.fn().mockResolvedValue(sampleResult),
    });
    const user = userEvent.setup();

    render(<I18nProvider><PoolDiscoveryView introspectionClient={client} /></I18nProvider>);

    await user.click(screen.getByRole('button', { name: /discover pools/i }));

    // Wait for results to render
    await waitFor(() => {
      expect(screen.getByText('Discovered Pools')).toBeTruthy();
    });

    // Verify summary counts by checking the heading text near each label
    const discoveredLabel = screen.getByText('Discovered Pools');
    const queriedLabel = screen.getByText('Queried Peers');
    const unreachableLabel = screen.getByText('Unreachable Peers');

    // The count is the next sibling h6 element within the same parent box
    expect(discoveredLabel.parentElement?.querySelector('h6')?.textContent).toBe('2');
    expect(queriedLabel.parentElement?.querySelector('h6')?.textContent).toBe('3');
    expect(unreachableLabel.parentElement?.querySelector('h6')?.textContent).toBe('1');

    // Pool table data
    expect(screen.getByText('pool-abc-123')).toBeTruthy();
    expect(screen.getByText('pool-def-456')).toBeTruthy();
  });

  // --- Error state ---

  it('shows error alert when discovery fails', async () => {
    const client = makeClient({
      discoverPools: vi.fn().mockRejectedValue(new Error('Network timeout')),
    });
    const user = userEvent.setup();

    render(<I18nProvider><PoolDiscoveryView introspectionClient={client} /></I18nProvider>);

    await user.click(screen.getByRole('button', { name: /discover pools/i }));

    await waitFor(() => {
      expect(screen.getByText('Network timeout')).toBeTruthy();
    });

    expect(screen.getByRole('alert')).toBeTruthy();
  });
});
