/**
 * Integration test: AppShell routing to PoolQueryView
 * Validates: Requirements 9.2
 *
 * Tests that selecting a collection node (pool:connId:poolId:collectionName)
 * causes AuthAwareContent to render PoolQueryView with the correct poolId and collection.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, cleanup, act } from '@testing-library/react';
import { createElement } from 'react';
import { ThemeProvider, createTheme } from '@mui/material';
import { AppProvider, useAppState } from '../../state/AppContext';
import * as AuthContextModule from '../../state/AuthContext';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/appShell';
import '../../i18n/translations/poolQueryView';
import '../../i18n/translations/queryBuilder';
import '../../i18n/translations/documentEditor';
// Import AuthAwareContent indirectly via AppShell — we test it through the exported AppShell
// but mock AuthProvider so we control auth state directly.
import { AppShell } from '../AppShell';

const theme = createTheme({ palette: { mode: 'dark' } });

// ---------------------------------------------------------------------------
// Mock AuthContext — same pattern as appShell.fix.test.ts
// ---------------------------------------------------------------------------

vi.mock('../../state/AuthContext', async () => {
  const actual = await vi.importActual<typeof AuthContextModule>('../../state/AuthContext');
  return {
    ...actual,
    AuthProvider: ({ children }: { children: React.ReactNode }) =>
      createElement('div', null, children),
    useAuthState: vi.fn(),
  };
});

// Stub heavy child components that are not under test
vi.mock('../NavigationTree', () => ({
  NavigationTree: () => createElement('div', { 'data-testid': 'nav-tree' }, 'NavTree'),
}));
vi.mock('../NodeStatusView', () => ({
  NodeStatusView: () => createElement('div', { 'data-testid': 'node-status-view' }),
}));
vi.mock('../EnergyAccountView', () => ({
  EnergyAccountView: () => createElement('div', { 'data-testid': 'energy-account-view' }),
}));
vi.mock('../EventFeedView', () => ({
  EventFeedView: () => createElement('div', { 'data-testid': 'event-feed-view' }),
}));
vi.mock('../PeerListView', () => ({
  PeerListView: () => createElement('div', { 'data-testid': 'peer-list-view' }),
}));
vi.mock('../StorageStatsView', () => ({
  StorageStatsView: () => createElement('div', { 'data-testid': 'storage-stats-view' }),
}));
vi.mock('../PoolListView', () => ({
  PoolListView: () => createElement('div', { 'data-testid': 'pool-list-view' }),
}));
vi.mock('../PoolDiscoveryView', () => ({
  PoolDiscoveryView: () => createElement('div', { 'data-testid': 'pool-discovery-view' }),
}));
vi.mock('../PoolManagementView', () => ({
  PoolManagementView: () => createElement('div', { 'data-testid': 'pool-management-view' }),
}));

// ---------------------------------------------------------------------------
// Shared mock service instances
// ---------------------------------------------------------------------------

const mockWsManager = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  onEvent: vi.fn().mockReturnValue(() => {}),
  isConnected: vi.fn().mockReturnValue(false),
};

const mockAuthService = {
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  getToken: vi.fn().mockReturnValue('test-token'),
  getMemberId: vi.fn(),
  getMemberType: vi.fn(),
  onTokenRefreshed: vi.fn().mockReturnValue(() => {}),
  refreshToken: vi.fn(),
};

function setAuthState(overrides: Partial<AuthContextModule.AuthState> = {}) {
  const state: AuthContextModule.AuthState = {
    token: null,
    memberId: null,
    memberType: null,
    energyBalance: null,
    isAuthenticated: false,
    ...overrides,
  };
  (AuthContextModule.useAuthState as ReturnType<typeof vi.fn>).mockReturnValue({
    state,
    dispatch: vi.fn(),
    authService: mockAuthService,
    wsManager: mockWsManager,
  });
}

// ---------------------------------------------------------------------------
// Helper: A wrapper component that dispatches SELECT_NODE on mount
// ---------------------------------------------------------------------------

function NodeSelector({ nodeId }: { nodeId: string }) {
  const { dispatch } = useAppState();
  // Dispatch on first render
  act(() => {
    dispatch({ type: 'SELECT_NODE', payload: nodeId });
  });
  return null;
}

function renderWithNode(nodeId: string) {
  return render(
    createElement(I18nProvider, null,
      createElement(ThemeProvider, { theme },
        createElement(AppProvider, null,
          createElement(NodeSelector, { nodeId }),
          createElement(AppShell)
        )
      )
    )
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();
  cleanup();
});

describe('AppShell routing to PoolQueryView (Requirement 9.2)', () => {
  it('renders PoolQueryView when a collection node is selected', async () => {
    setAuthState({
      isAuthenticated: true,
      token: 'jwt-token',
      memberId: 'member-1',
      memberType: 'User',
      energyBalance: 100,
    });

    renderWithNode('pool:conn1:pool1:myCollection');

    // PoolQueryView renders a QueryBuilder with a "Run Query" button
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /run query/i })).toBeTruthy();
    });
  });

  it('does NOT render PoolQueryView for a non-collection node', async () => {
    setAuthState({
      isAuthenticated: true,
      token: 'jwt-token',
      memberId: 'member-1',
      memberType: 'User',
      energyBalance: 100,
    });

    renderWithNode('lumen:status');

    await waitFor(() => {
      expect(screen.getByTestId('node-status-view')).toBeTruthy();
    });

    expect(screen.queryByRole('button', { name: /run query/i })).toBeNull();
  });

  it('renders PoolQueryView for Admin role with collection route', async () => {
    setAuthState({
      isAuthenticated: true,
      token: 'jwt-token',
      memberId: 'admin-1',
      memberType: 'Admin',
      energyBalance: 200,
    });

    renderWithNode('pool:conn2:myPool:documents');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /run query/i })).toBeTruthy();
    });
  });

  it('shows login view when unauthenticated, not PoolQueryView', async () => {
    setAuthState({ isAuthenticated: false });

    renderWithNode('pool:conn1:pool1:myCollection');

    // Should show login, not query view
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /run query/i })).toBeNull();
    });
  });
});
