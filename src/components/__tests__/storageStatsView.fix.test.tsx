import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StorageStatsView } from '../StorageStatsView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IBlockStoreStats } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/storageStats';

// --- Mock useAuthState ---------------------------------------------------

const mockWsManager = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  onEvent: vi.fn(() => vi.fn()),
  isConnected: vi.fn(() => true),
};

let mockMemberType: 'User' | 'Admin' | 'System' = 'Admin';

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
    wsManager: mockWsManager,
  } satisfies AuthContextValue),
}));

// --- Helpers -------------------------------------------------------------

function makeStats(blockCounts: Record<string, number>): IBlockStoreStats {
  return {
    totalCapacity: 1000000,
    currentUsage: 350000,
    availableSpace: 650000,
    blockCounts,
    totalBlocks: Object.values(blockCounts).reduce((a, b) => a + b, 0),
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

// --- Tests ---------------------------------------------------------------

describe('StorageStatsView — blockCounts breakdown (Requirement 7)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMemberType = 'Admin';
  });

  it('renders each blockCounts entry with type name and count', async () => {
    const stats = makeStats({ data: 120, parity: 45, metadata: 10 });
    const client = makeClient(stats);

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Block Counts by Type')).toBeTruthy();
    });

    expect(screen.getByText('data')).toBeTruthy();
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.getByText('parity')).toBeTruthy();
    expect(screen.getByText('45')).toBeTruthy();
    expect(screen.getByText('metadata')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
  });

  it('shows fallback message when blockCounts is empty', async () => {
    const stats = makeStats({});
    const client = makeClient(stats);

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('No block type data available')).toBeTruthy();
    });
  });

  it('renders a single blockCounts entry and hides fallback message', async () => {
    const stats = makeStats({ erasure: 42 });
    // Override totalBlocks to avoid collision with the block count value
    stats.totalBlocks = 999;
    const client = makeClient(stats);

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('erasure')).toBeTruthy();
    });

    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.queryByText('No block type data available')).toBeNull();
  });
});
