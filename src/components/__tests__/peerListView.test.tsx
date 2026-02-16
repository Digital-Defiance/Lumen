import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PeerListView } from '../PeerListView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { INetworkTopology, IClientEvent } from '../../types/lumen';
import { ClientEventType, ClientEventAccessTier } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/peerList';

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

const sampleTopology: INetworkTopology = {
  localNodeId: 'local-node',
  peers: [
    { nodeId: 'peer-1', connected: true, lastSeen: '2025-01-01T00:00:00Z', latencyMs: 42 },
    { nodeId: 'peer-2', connected: false, lastSeen: '2025-01-01T01:00:00Z', latencyMs: 150 },
  ],
  totalConnected: 1,
};

function makeClient(overrides: Partial<IIntrospectionClient> = {}): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn().mockResolvedValue(sampleTopology),
    getPools: vi.fn(),
    getPoolDetail: vi.fn(),
    getStats: vi.fn(),
    getEnergy: vi.fn(),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn(),
    ...overrides,
  };
}

function makeEvent(eventType: string): IClientEvent {
  return {
    eventType,
    accessTier: ClientEventAccessTier.Admin,
    payload: {},
    timestamp: new Date().toISOString(),
    correlationId: 'corr-1',
  };
}

// --- Tests ---------------------------------------------------------------

describe('PeerListView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedEventCallback = null;
    mockMemberType = 'Admin';
  });

  it('shows access-denied alert for User role', () => {
    mockMemberType = 'User';
    const client = makeClient();

    render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);

    expect(screen.getByText(/access denied/i)).toBeTruthy();
    expect(client.getPeers).not.toHaveBeenCalled();
  });

  it('shows loading indicator while fetching', () => {
    const client = makeClient({
      getPeers: vi.fn(() => new Promise<INetworkTopology>(() => {})),
    });

    render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('displays peer table after successful fetch', async () => {
    const client = makeClient();

    render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Peers')).toBeTruthy();
    });

    expect(screen.getByText('peer-1')).toBeTruthy();
    expect(screen.getByText('peer-2')).toBeTruthy();
    expect(screen.getByText('Connected')).toBeTruthy();
    expect(screen.getByText('Disconnected')).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('150')).toBeTruthy();
  });

  it('shows error alert on fetch failure', async () => {
    const client = makeClient({
      getPeers: vi.fn().mockRejectedValue(new Error('Network error')),
    });

    render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Network error')).toBeTruthy();
    });
  });

  it('shows empty state when no peers', async () => {
    const emptyTopology: INetworkTopology = {
      localNodeId: 'local-node',
      peers: [],
      totalConnected: 0,
    };
    const client = makeClient({
      getPeers: vi.fn().mockResolvedValue(emptyTopology),
    });

    render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('No peers found')).toBeTruthy();
    });
  });

  it('re-fetches peers on peer:connected event', async () => {
    const updatedTopology: INetworkTopology = {
      ...sampleTopology,
      peers: [...sampleTopology.peers, { nodeId: 'peer-3', connected: true, lastSeen: '2025-01-01T02:00:00Z', latencyMs: 10 }],
    };
    const getPeers = vi.fn<() => Promise<INetworkTopology>>()
      .mockResolvedValueOnce(sampleTopology)
      .mockResolvedValueOnce(updatedTopology);
    const client = makeClient({ getPeers });

    render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('peer-1')).toBeTruthy();
    });

    await act(async () => {
      capturedEventCallback?.(makeEvent(ClientEventType.PeerConnected));
    });

    await waitFor(() => {
      expect(screen.getByText('peer-3')).toBeTruthy();
    });

    expect(getPeers).toHaveBeenCalledTimes(2);
  });

  it('re-fetches peers on peer:disconnected event', async () => {
    const getPeers = vi.fn<() => Promise<INetworkTopology>>()
      .mockResolvedValueOnce(sampleTopology)
      .mockResolvedValueOnce(sampleTopology);
    const client = makeClient({ getPeers });

    render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('peer-1')).toBeTruthy();
    });

    await act(async () => {
      capturedEventCallback?.(makeEvent(ClientEventType.PeerDisconnected));
    });

    expect(getPeers).toHaveBeenCalledTimes(2);
  });

  it('does not re-fetch on unrelated events', async () => {
    const getPeers = vi.fn().mockResolvedValue(sampleTopology);
    const client = makeClient({ getPeers });

    render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Peers')).toBeTruthy();
    });

    act(() => {
      capturedEventCallback?.(makeEvent(ClientEventType.EnergyUpdated));
    });

    expect(getPeers).toHaveBeenCalledTimes(1);
  });

  it('cleans up event subscription on unmount', async () => {
    const client = makeClient();

    const { unmount } = render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Peers')).toBeTruthy();
    });

    unmount();
    expect(mockUnsubscribe).toHaveBeenCalled();
  });

  it('allows access for System role', async () => {
    mockMemberType = 'System';
    const client = makeClient();

    render(<I18nProvider><PeerListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Peers')).toBeTruthy();
    });

    expect(screen.queryByText(/access denied/i)).toBeNull();
  });
});
