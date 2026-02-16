import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';
import React from 'react';
import { PoolDetailView } from '../PoolDetailView';
import { AuthContext, type AuthContextValue, initialAuthState } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { StoragePool } from '../../types/connection';
import type { IPoolDetail } from '../../types/lumen';

const theme = createTheme({ palette: { mode: 'dark' } });

const mockPool: StoragePool = {
  poolId: 'pool-abc-123',
  encryptionMode: 'AES256',
  lifecycleState: 'active',
};

const mockPoolDetail: IPoolDetail = {
  poolId: 'pool-abc-123',
  blockCount: 42,
  totalSize: 1048576,
  memberCount: 5,
  encrypted: true,
  publicRead: false,
  publicWrite: false,
  hostingNodes: ['node-1', 'node-2'],
  owner: 'member-xyz',
  aclSummary: {
    memberCount: 5,
    adminCount: 1,
    publicRead: false,
    publicWrite: false,
    currentUserPermissions: ['read', 'write'],
  },
};

function createMockIntrospectionClient(overrides: Partial<IIntrospectionClient> = {}): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn(),
    getPools: vi.fn(),
    getPoolDetail: vi.fn().mockResolvedValue(mockPoolDetail),
    getStats: vi.fn(),
    getEnergy: vi.fn(),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn(),
    ...overrides,
  };
}

function createAuthContextValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    state: { ...initialAuthState },
    dispatch: vi.fn(),
    authService: {
      register: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      getToken: vi.fn().mockReturnValue('test-token'),
      getMemberId: vi.fn(),
      getMemberType: vi.fn(),
      onTokenRefreshed: vi.fn().mockReturnValue(() => {}),
      refreshToken: vi.fn(),
    },
    wsManager: {
      connect: vi.fn(),
      disconnect: vi.fn(),
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      onEvent: vi.fn().mockReturnValue(() => {}),
      isConnected: vi.fn().mockReturnValue(false),
    },
    ...overrides,
  };
}

function renderWithProviders(
  ui: React.ReactElement,
  authValue?: AuthContextValue,
) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <ThemeProvider theme={theme}>
      {authValue ? (
        <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
      ) : (
        children
      )}
    </ThemeProvider>
  );
  return render(ui, { wrapper });
}

describe('PoolDetailView', () => {
  describe('fallback behavior (no auth)', () => {
    it('renders basic pool fields when no introspectionClient is provided', () => {
      renderWithProviders(<PoolDetailView pool={mockPool} />);

      expect(screen.getByText('pool-abc-123')).toBeTruthy();
      expect(screen.getByText('AES256')).toBeTruthy();
      expect(screen.getByText('active')).toBeTruthy();
    });

    it('renders basic pool fields when not authenticated', () => {
      const authValue = createAuthContextValue();
      const client = createMockIntrospectionClient();

      renderWithProviders(
        <PoolDetailView pool={mockPool} introspectionClient={client} />,
        authValue,
      );

      expect(screen.getByText('pool-abc-123')).toBeTruthy();
      expect(screen.getByText('AES256')).toBeTruthy();
      expect(screen.getByText('active')).toBeTruthy();
      expect(client.getPoolDetail).not.toHaveBeenCalled();
    });
  });

  describe('authenticated with Lumen', () => {
    let authValue: AuthContextValue;
    let client: IIntrospectionClient;

    beforeEach(() => {
      authValue = createAuthContextValue({
        state: { ...initialAuthState, isAuthenticated: true, token: 'jwt-token', memberId: 'member-1', memberType: 'User', energyBalance: 100 },
      });
      client = createMockIntrospectionClient();
    });

    it('shows loading state while fetching pool detail', () => {
      // Make getPoolDetail never resolve during this test
      (client.getPoolDetail as ReturnType<typeof vi.fn>).mockReturnValue(new Promise(() => {}));

      renderWithProviders(
        <PoolDetailView pool={mockPool} introspectionClient={client} />,
        authValue,
      );

      expect(screen.getByLabelText('Loading pool details')).toBeTruthy();
    });

    it('fetches and displays Lumen pool detail fields', async () => {
      renderWithProviders(
        <PoolDetailView pool={mockPool} introspectionClient={client} />,
        authValue,
      );

      await waitFor(() => {
        expect(screen.getByText('42')).toBeTruthy();
      });

      expect(client.getPoolDetail).toHaveBeenCalledWith('pool-abc-123');
      expect(screen.getByText('1048576')).toBeTruthy();
      expect(screen.getByText('member-xyz')).toBeTruthy();
      expect(screen.getByText('5')).toBeTruthy();
      expect(screen.getByText('node-1')).toBeTruthy();
      expect(screen.getByText('node-2')).toBeTruthy();
    });

    it('displays error and falls back to basic fields on fetch failure', async () => {
      (client.getPoolDetail as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('Network error'));

      renderWithProviders(
        <PoolDetailView pool={mockPool} introspectionClient={client} />,
        authValue,
      );

      await waitFor(() => {
        expect(screen.getByText('Network error')).toBeTruthy();
      });

      // Fallback fields still shown
      expect(screen.getByText('pool-abc-123')).toBeTruthy();
      expect(screen.getByText('AES256')).toBeTruthy();
      expect(screen.getByText('active')).toBeTruthy();
    });
  });
});
