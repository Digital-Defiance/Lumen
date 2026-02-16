import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { createElement } from 'react';
import { ThemeProvider, createTheme } from '@mui/material';
import { AppShell } from '../AppShell';
import { AppProvider } from '../../state/AppContext';
import * as AuthContextModule from '../../state/AuthContext';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/appShell';

const theme = createTheme({ palette: { mode: 'dark' } });

// Mock AuthContext so we control auth state and capture wsManager calls
vi.mock('../../state/AuthContext', async () => {
  const actual = await vi.importActual<typeof AuthContextModule>('../../state/AuthContext');
  return {
    ...actual,
    AuthProvider: ({ children }: { children: React.ReactNode }) => createElement('div', null, children),
    useAuthState: vi.fn(),
  };
});

// Stub child components to keep tests focused on AppShell behavior
vi.mock('../NavigationTree', () => ({
  NavigationTree: () => createElement('div', { 'data-testid': 'nav-tree' }, 'NavTree'),
}));
vi.mock('../LoginView', () => ({
  LoginView: () => createElement('div', { 'data-testid': 'login-view' }, 'LoginView'),
}));
vi.mock('../RegisterView', () => ({
  RegisterView: () => createElement('div', { 'data-testid': 'register-view' }, 'RegisterView'),
}));
vi.mock('../NodeStatusView', () => ({
  NodeStatusView: () => createElement('div', null, 'NodeStatusView'),
}));
vi.mock('../EnergyAccountView', () => ({
  EnergyAccountView: () => createElement('div', null, 'EnergyAccountView'),
}));
vi.mock('../EventFeedView', () => ({
  EventFeedView: () => createElement('div', null, 'EventFeedView'),
}));
vi.mock('../PeerListView', () => ({
  PeerListView: () => createElement('div', null, 'PeerListView'),
}));
vi.mock('../StorageStatsView', () => ({
  StorageStatsView: () => createElement('div', null, 'StorageStatsView'),
}));

// Shared mock instances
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

function renderAppShell() {
  return render(
    createElement(I18nProvider, null,
      createElement(ThemeProvider, { theme },
        createElement(AppProvider, null,
          createElement(AppShell)
        )
      )
    )
  );
}

const BASE_EVENTS = [
  'pool:changed',
  'pool:created',
  'pool:deleted',
  'energy:updated',
  'auth:token_expiring',
];

const ADMIN_EVENTS = [
  'peer:connected',
  'peer:disconnected',
  'storage:alert',
];

beforeEach(() => {
  vi.clearAllMocks();
  cleanup();
});

describe('AppShell WebSocket lifecycle', () => {
  it('calls wsManager.connect after LOGIN_SUCCESS (authenticated with token)', () => {
    setAuthState({
      isAuthenticated: true,
      token: 'jwt-token-123',
      memberId: 'member-1',
      memberType: 'User',
      energyBalance: 100,
    });

    renderAppShell();

    expect(mockWsManager.connect).toHaveBeenCalledWith('localhost', 3000, 'jwt-token-123', false);
  });

  it('calls wsManager.subscribe after connecting', () => {
    setAuthState({
      isAuthenticated: true,
      token: 'jwt-token-123',
      memberId: 'member-1',
      memberType: 'User',
      energyBalance: 100,
    });

    renderAppShell();

    expect(mockWsManager.subscribe).toHaveBeenCalledTimes(1);
  });

  it('calls wsManager.disconnect when unauthenticated', () => {
    setAuthState({ isAuthenticated: false });

    renderAppShell();

    expect(mockWsManager.disconnect).toHaveBeenCalled();
    expect(mockWsManager.connect).not.toHaveBeenCalled();
  });

  it('does not call wsManager.connect when token is null', () => {
    setAuthState({
      isAuthenticated: false,
      token: null,
    });

    renderAppShell();

    expect(mockWsManager.connect).not.toHaveBeenCalled();
  });
});

describe('AppShell event subscription by MemberType', () => {
  it('subscribes to base events only for User memberType', () => {
    setAuthState({
      isAuthenticated: true,
      token: 'jwt-token',
      memberId: 'member-1',
      memberType: 'User',
      energyBalance: 50,
    });

    renderAppShell();

    expect(mockWsManager.subscribe).toHaveBeenCalledWith(BASE_EVENTS);
  });

  it('subscribes to base + admin events for Admin memberType', () => {
    setAuthState({
      isAuthenticated: true,
      token: 'jwt-token',
      memberId: 'member-1',
      memberType: 'Admin',
      energyBalance: 50,
    });

    renderAppShell();

    expect(mockWsManager.subscribe).toHaveBeenCalledWith([...BASE_EVENTS, ...ADMIN_EVENTS]);
  });

  it('subscribes to base + admin events for System memberType', () => {
    setAuthState({
      isAuthenticated: true,
      token: 'jwt-token',
      memberId: 'member-1',
      memberType: 'System',
      energyBalance: 50,
    });

    renderAppShell();

    expect(mockWsManager.subscribe).toHaveBeenCalledWith([...BASE_EVENTS, ...ADMIN_EVENTS]);
  });
});
