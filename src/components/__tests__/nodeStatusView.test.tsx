import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NodeStatusView } from '../NodeStatusView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { INodeStatus, IClientEvent } from '../../types/lumen';
import { ClientEventType, ClientEventAccessTier } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/nodeStatus';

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

const mockAuthContext: AuthContextValue = {
  state: {
    token: 'test-token',
    memberId: 'member-1',
    memberType: 'User',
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
    getMemberType: vi.fn(() => 'User' as const),
    onTokenRefreshed: vi.fn(() => () => {}),
    refreshToken: vi.fn(),
  },
  wsManager: mockWsManager,
};

vi.mock('../../state/AuthContext', () => ({
  useAuthState: () => mockAuthContext,
}));

// --- Helpers -------------------------------------------------------------

const sampleStatus: INodeStatus = {
  nodeId: 'node-abc',
  healthy: true,
  uptime: 90061, // 1d 1h 1m 1s
  version: '1.2.3',
  capabilities: ['storage', 'replication', 'encryption'],
  partitionMode: false,
};

function makeClient(overrides: Partial<IIntrospectionClient> = {}): IIntrospectionClient {
  return {
    getStatus: vi.fn().mockResolvedValue(sampleStatus),
    getPeers: vi.fn(),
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
    accessTier: ClientEventAccessTier.Public,
    payload: {},
    timestamp: new Date().toISOString(),
    correlationId: 'corr-1',
  };
}

// --- Tests ---------------------------------------------------------------

describe('NodeStatusView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedEventCallback = null;
  });

  it('shows loading indicator while fetching', () => {
    // Never-resolving promise keeps loading state
    const client = makeClient({
      getStatus: vi.fn(() => new Promise<INodeStatus>(() => {})),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('displays node status after successful fetch', async () => {
    const client = makeClient();

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Node Status')).toBeTruthy();
    });

    expect(screen.getByText('Healthy')).toBeTruthy();
    expect(screen.getByText('1d 1h 1m 1s')).toBeTruthy();
    expect(screen.getByText('1.2.3')).toBeTruthy();
    expect(screen.getByText('storage')).toBeTruthy();
    expect(screen.getByText('replication')).toBeTruthy();
    expect(screen.getByText('encryption')).toBeTruthy();
  });

  it('displays unhealthy chip when node is not healthy', async () => {
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue({ ...sampleStatus, healthy: false }),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Unhealthy')).toBeTruthy();
    });
  });

  it('shows error alert on fetch failure', async () => {
    const client = makeClient({
      getStatus: vi.fn().mockRejectedValue(new Error('Connection refused')),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Connection refused')).toBeTruthy();
    });
  });

  it('calls onPoolsChanged when pool:changed event arrives', async () => {
    const client = makeClient();
    const onPoolsChanged = vi.fn();

    render(<I18nProvider><NodeStatusView introspectionClient={client} onPoolsChanged={onPoolsChanged} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Node Status')).toBeTruthy();
    });

    act(() => {
      capturedEventCallback?.(makeEvent(ClientEventType.PoolChanged));
    });

    expect(onPoolsChanged).toHaveBeenCalledOnce();
  });

  it('calls onPoolsChanged when pool:created event arrives', async () => {
    const client = makeClient();
    const onPoolsChanged = vi.fn();

    render(<I18nProvider><NodeStatusView introspectionClient={client} onPoolsChanged={onPoolsChanged} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Node Status')).toBeTruthy();
    });

    act(() => {
      capturedEventCallback?.(makeEvent(ClientEventType.PoolCreated));
    });

    expect(onPoolsChanged).toHaveBeenCalledOnce();
  });

  it('calls onPoolsChanged when pool:deleted event arrives', async () => {
    const client = makeClient();
    const onPoolsChanged = vi.fn();

    render(<I18nProvider><NodeStatusView introspectionClient={client} onPoolsChanged={onPoolsChanged} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Node Status')).toBeTruthy();
    });

    act(() => {
      capturedEventCallback?.(makeEvent(ClientEventType.PoolDeleted));
    });

    expect(onPoolsChanged).toHaveBeenCalledOnce();
  });

  it('does not call onPoolsChanged for unrelated events', async () => {
    const client = makeClient();
    const onPoolsChanged = vi.fn();

    render(<I18nProvider><NodeStatusView introspectionClient={client} onPoolsChanged={onPoolsChanged} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Node Status')).toBeTruthy();
    });

    act(() => {
      capturedEventCallback?.(makeEvent(ClientEventType.EnergyUpdated));
    });

    expect(onPoolsChanged).not.toHaveBeenCalled();
  });

  it('cleans up event subscription on unmount', async () => {
    const client = makeClient();

    const { unmount } = render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Node Status')).toBeTruthy();
    });

    unmount();
    expect(mockUnsubscribe).toHaveBeenCalled();
  });

  it('formats zero uptime correctly', async () => {
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue({ ...sampleStatus, uptime: 0 }),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('0s')).toBeTruthy();
    });
  });
});
