import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NodeStatusView } from '../NodeStatusView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { INodeStatus, IClientEvent, MemberType } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/nodeStatus';

// --- Mock useAuthState ---------------------------------------------------

type EventCallback = (event: IClientEvent) => void;
const mockUnsubscribe = vi.fn();

const mockWsManager = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  onEvent: vi.fn((_cb: EventCallback) => {
    return mockUnsubscribe;
  }),
  isConnected: vi.fn(() => true),
};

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
    wsManager: mockWsManager,
  } satisfies AuthContextValue),
}));

// --- Helpers -------------------------------------------------------------

function makeStatus(overrides: Partial<INodeStatus> = {}): INodeStatus {
  return {
    nodeId: 'node-1',
    healthy: true,
    uptime: 3600,
    version: '1.0.0',
    capabilities: ['storage', 'relay'],
    partitionMode: false,
    disconnectedPeers: [],
    ...overrides,
  };
}

function makeClient(overrides: Partial<IIntrospectionClient> = {}): IIntrospectionClient {
  return {
    getStatus: vi.fn().mockResolvedValue(makeStatus()),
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

// --- Tests ---------------------------------------------------------------

describe('NodeStatusView – partitionMode display', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMemberType = 'Admin';
  });

  // --- partitionMode indicator renders for all users ---

  it('shows "Connected" chip when partitionMode is false (User)', async () => {
    mockMemberType = 'User';
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue(makeStatus({ partitionMode: false })),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Connected')).toBeTruthy();
    });
  });

  it('shows "Partitioned" chip when partitionMode is true (User)', async () => {
    mockMemberType = 'User';
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue(makeStatus({ partitionMode: true })),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Partitioned')).toBeTruthy();
    });
  });

  it('shows "Connected" chip when partitionMode is false (Admin)', async () => {
    mockMemberType = 'Admin';
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue(makeStatus({ partitionMode: false })),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Connected')).toBeTruthy();
    });
  });

  it('shows "Partitioned" chip when partitionMode is true (Admin)', async () => {
    mockMemberType = 'Admin';
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue(makeStatus({ partitionMode: true })),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Partitioned')).toBeTruthy();
    });
  });

  it('shows "Partitioned" chip when partitionMode is true (System)', async () => {
    mockMemberType = 'System';
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue(makeStatus({ partitionMode: true })),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Partitioned')).toBeTruthy();
    });
  });

  // --- disconnectedPeers shown for Admin when partitionMode is true ---

  it('shows disconnectedPeers list for Admin when partitionMode is true', async () => {
    mockMemberType = 'Admin';
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue(
        makeStatus({
          partitionMode: true,
          disconnectedPeers: ['peer-alpha', 'peer-beta'],
        }),
      ),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Disconnected Peers:')).toBeTruthy();
    });
    expect(screen.getByText('peer-alpha')).toBeTruthy();
    expect(screen.getByText('peer-beta')).toBeTruthy();
  });

  it('shows disconnectedPeers list for System when partitionMode is true', async () => {
    mockMemberType = 'System';
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue(
        makeStatus({
          partitionMode: true,
          disconnectedPeers: ['peer-gamma'],
        }),
      ),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Disconnected Peers:')).toBeTruthy();
    });
    expect(screen.getByText('peer-gamma')).toBeTruthy();
  });

  // --- disconnectedPeers hidden for User when partitionMode is true ---

  it('hides disconnectedPeers for User when partitionMode is true', async () => {
    mockMemberType = 'User';
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue(
        makeStatus({
          partitionMode: true,
          disconnectedPeers: ['peer-alpha', 'peer-beta'],
        }),
      ),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Partitioned')).toBeTruthy();
    });
    expect(screen.queryByText('Disconnected Peers:')).toBeNull();
    expect(screen.queryByText('peer-alpha')).toBeNull();
    expect(screen.queryByText('peer-beta')).toBeNull();
  });

  // --- Edge case: Admin with partitionMode false should not show disconnectedPeers ---

  it('hides disconnectedPeers for Admin when partitionMode is false', async () => {
    mockMemberType = 'Admin';
    const client = makeClient({
      getStatus: vi.fn().mockResolvedValue(
        makeStatus({
          partitionMode: false,
          disconnectedPeers: ['peer-alpha'],
        }),
      ),
    });

    render(<I18nProvider><NodeStatusView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Connected')).toBeTruthy();
    });
    expect(screen.queryByText('Disconnected Peers:')).toBeNull();
    expect(screen.queryByText('peer-alpha')).toBeNull();
  });
});
