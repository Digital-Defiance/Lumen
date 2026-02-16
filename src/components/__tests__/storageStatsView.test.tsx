import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StorageStatsView } from '../StorageStatsView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IBlockStoreStats, IClientEvent } from '../../types/lumen';
import { ClientEventType, ClientEventAccessTier } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/storageStats';

// --- Mock useAuthState ---------------------------------------------------

type EventCallback = (event: IClientEvent) => void;
let capturedEventCallback: EventCallback | null = null;
const mockUnsubscribe = vi.fn();

const mockWsManager = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  onEvent: vi.fn((cb: EventCallback) => {
    capturedEventCallback = cb;
    return mockUnsubscribe;
  }),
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

const sampleStats: IBlockStoreStats = {
  totalCapacity: 1000000,
  currentUsage: 350000,
  availableSpace: 650000,
  blockCounts: { data: 100, parity: 50 },
  totalBlocks: 150,
};

function makeClient(overrides: Partial<IIntrospectionClient> = {}): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn(),
    getPools: vi.fn(),
    getPoolDetail: vi.fn(),
    getStats: vi.fn().mockResolvedValue(sampleStats),
    getEnergy: vi.fn(),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn(),
    ...overrides,
  };
}

function makeEvent(eventType: string, payload?: unknown): IClientEvent {
  return {
    eventType,
    accessTier: ClientEventAccessTier.Admin,
    payload: payload ?? {},
    timestamp: new Date().toISOString(),
    correlationId: 'corr-1',
  };
}

// --- Tests ---------------------------------------------------------------

describe('StorageStatsView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedEventCallback = null;
    mockMemberType = 'Admin';
  });

  it('shows access-denied alert for User role', () => {
    mockMemberType = 'User';
    const client = makeClient();

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    expect(screen.getByText(/access denied/i)).toBeTruthy();
    expect(client.getStats).not.toHaveBeenCalled();
  });

  it('shows loading indicator while fetching', () => {
    const client = makeClient({
      getStats: vi.fn(() => new Promise<IBlockStoreStats>(() => {})),
    });

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('displays stats after successful fetch', async () => {
    const client = makeClient();

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Storage Stats')).toBeTruthy();
    });

    expect(screen.getByText('1000000')).toBeTruthy();
    expect(screen.getByText('350000')).toBeTruthy();
    expect(screen.getByText('650000')).toBeTruthy();
    expect(screen.getByText('150')).toBeTruthy();
  });

  it('shows error alert on fetch failure', async () => {
    const client = makeClient({
      getStats: vi.fn().mockRejectedValue(new Error('Network error')),
    });

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Network error')).toBeTruthy();
    });
  });

  it('shows notification and re-fetches on storage:alert event', async () => {
    const updatedStats: IBlockStoreStats = {
      ...sampleStats,
      currentUsage: 500000,
      availableSpace: 500000,
    };
    const getStats = vi.fn<() => Promise<IBlockStoreStats>>()
      .mockResolvedValueOnce(sampleStats)
      .mockResolvedValueOnce(updatedStats);
    const client = makeClient({ getStats });

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Storage Stats')).toBeTruthy();
    });

    await act(async () => {
      capturedEventCallback?.(makeEvent(ClientEventType.StorageAlert, 'Disk nearly full'));
    });

    await waitFor(() => {
      expect(screen.getAllByText('500000')).toHaveLength(2);
    });

    expect(screen.getByText('Disk nearly full')).toBeTruthy();
    expect(getStats).toHaveBeenCalledTimes(2);
  });

  it('does not re-fetch on unrelated events', async () => {
    const getStats = vi.fn().mockResolvedValue(sampleStats);
    const client = makeClient({ getStats });

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Storage Stats')).toBeTruthy();
    });

    act(() => {
      capturedEventCallback?.(makeEvent(ClientEventType.EnergyUpdated));
    });

    expect(getStats).toHaveBeenCalledTimes(1);
  });

  it('cleans up event subscription on unmount', async () => {
    const client = makeClient();

    const { unmount } = render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Storage Stats')).toBeTruthy();
    });

    unmount();
    expect(mockUnsubscribe).toHaveBeenCalled();
  });

  it('allows access for System role', async () => {
    mockMemberType = 'System';
    const client = makeClient();

    render(<I18nProvider><StorageStatsView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Storage Stats')).toBeTruthy();
    });

    expect(screen.queryByText(/access denied/i)).toBeNull();
  });
});
