import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EnergyAccountView } from '../EnergyAccountView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IEnergyAccountStatus, IClientEvent } from '../../types/lumen';
import { ClientEventType, ClientEventAccessTier } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/energyAccount';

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

let mockMemberType: 'User' | 'Admin' | 'System' = 'User';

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

const sampleEnergy: IEnergyAccountStatus = {
  memberId: 'member-1',
  balance: 500,
  availableBalance: 450,
  earned: 300,
  spent: 100,
  reserved: 50,
};

const otherEnergy: IEnergyAccountStatus = {
  memberId: 'member-2',
  balance: 200,
  availableBalance: 180,
  earned: 150,
  spent: 50,
  reserved: 20,
};

function makeClient(overrides: Partial<IIntrospectionClient> = {}): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn(),
    getPools: vi.fn(),
    getPoolDetail: vi.fn(),
    getStats: vi.fn(),
    getEnergy: vi.fn().mockResolvedValue(sampleEnergy),
    getEnergyForMember: vi.fn().mockResolvedValue(otherEnergy),
    discoverPools: vi.fn(),
    ...overrides,
  };
}

function makeEvent(eventType: string): IClientEvent {
  return {
    eventType,
    accessTier: ClientEventAccessTier.MemberScoped,
    payload: {},
    timestamp: new Date().toISOString(),
    correlationId: 'corr-1',
  };
}

// --- Tests ---------------------------------------------------------------

describe('EnergyAccountView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedEventCallback = null;
    mockMemberType = 'User';
  });

  it('shows loading indicator while fetching', () => {
    const client = makeClient({
      getEnergy: vi.fn(() => new Promise<IEnergyAccountStatus>(() => {})),
    });

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('displays energy fields after successful fetch', async () => {
    const client = makeClient();

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Energy Account')).toBeTruthy();
    });

    expect(screen.getByText('500')).toBeTruthy();
    expect(screen.getByText('450')).toBeTruthy();
    expect(screen.getByText('300')).toBeTruthy();
    expect(screen.getByText('100')).toBeTruthy();
    expect(screen.getByText('50')).toBeTruthy();
  });

  it('shows error alert on fetch failure', async () => {
    const client = makeClient({
      getEnergy: vi.fn().mockRejectedValue(new Error('Network error')),
    });

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Network error')).toBeTruthy();
    });
  });

  it('re-fetches energy when energy:updated event arrives', async () => {
    const updatedEnergy: IEnergyAccountStatus = { ...sampleEnergy, balance: 600 };
    const getEnergy = vi.fn<() => Promise<IEnergyAccountStatus>>()
      .mockResolvedValueOnce(sampleEnergy)
      .mockResolvedValueOnce(updatedEnergy);
    const client = makeClient({ getEnergy });

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('500')).toBeTruthy();
    });

    await act(async () => {
      capturedEventCallback?.(makeEvent(ClientEventType.EnergyUpdated));
    });

    await waitFor(() => {
      expect(screen.getByText('600')).toBeTruthy();
    });

    expect(getEnergy).toHaveBeenCalledTimes(2);
  });

  it('does not re-fetch on unrelated events', async () => {
    const getEnergy = vi.fn().mockResolvedValue(sampleEnergy);
    const client = makeClient({ getEnergy });

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Energy Account')).toBeTruthy();
    });

    act(() => {
      capturedEventCallback?.(makeEvent(ClientEventType.PeerConnected));
    });

    expect(getEnergy).toHaveBeenCalledTimes(1);
  });

  it('cleans up event subscription on unmount', async () => {
    const client = makeClient();

    const { unmount } = render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Energy Account')).toBeTruthy();
    });

    unmount();
    expect(mockUnsubscribe).toHaveBeenCalled();
  });

  it('does not show member lookup for User role', async () => {
    mockMemberType = 'User';
    const client = makeClient();

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Energy Account')).toBeTruthy();
    });

    expect(screen.queryByText('Look Up Member Energy')).toBeNull();
  });

  it('shows member lookup for Admin role', async () => {
    mockMemberType = 'Admin';
    const client = makeClient();

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Look Up Member Energy')).toBeTruthy();
    });
  });

  it('shows member lookup for System role', async () => {
    mockMemberType = 'System';
    const client = makeClient();

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Look Up Member Energy')).toBeTruthy();
    });
  });

  it('looks up another member energy by memberId', async () => {
    mockMemberType = 'Admin';
    const user = userEvent.setup();
    const client = makeClient();

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Look Up Member Energy')).toBeTruthy();
    });

    const input = screen.getByLabelText('Member ID');
    await user.type(input, 'member-2');
    await user.click(screen.getByRole('button', { name: 'Look Up' }));

    await waitFor(() => {
      expect(screen.getByText('200')).toBeTruthy();
    });

    expect(client.getEnergyForMember).toHaveBeenCalledWith('member-2');
  });

  it('shows error when member lookup fails', async () => {
    mockMemberType = 'Admin';
    const user = userEvent.setup();
    const client = makeClient({
      getEnergyForMember: vi.fn().mockRejectedValue(new Error('Not found')),
    });

    render(<I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Look Up Member Energy')).toBeTruthy();
    });

    const input = screen.getByLabelText('Member ID');
    await user.type(input, 'bad-id');
    await user.click(screen.getByRole('button', { name: 'Look Up' }));

    await waitFor(() => {
      expect(screen.getByText('Not found')).toBeTruthy();
    });
  });
});
