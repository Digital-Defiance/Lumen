import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';
import { AppShell } from '../AppShell';
import { AppProvider } from '../../state/AppContext';
import * as AuthContextModule from '../../state/AuthContext';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/appShell';

const theme = createTheme({ palette: { mode: 'dark' } });

// Mock the AuthContext module so we can control auth state
vi.mock('../../state/AuthContext', async () => {
  const actual = await vi.importActual<typeof AuthContextModule>('../../state/AuthContext');
  return {
    ...actual,
    AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useAuthState: vi.fn(),
  };
});

// Mock view components to simple stubs so we can detect which one renders
vi.mock('../LoginView', () => ({
  LoginView: (_props: { onSwitchToRegister?: () => void }) => (
    <div data-testid="login-view">LoginView</div>
  ),
}));
vi.mock('../RegisterView', () => ({
  RegisterView: (_props: { onSwitchToLogin?: () => void }) => (
    <div data-testid="register-view">RegisterView</div>
  ),
}));
vi.mock('../NodeStatusView', () => ({
  NodeStatusView: () => <div data-testid="node-status-view">NodeStatusView</div>,
}));
vi.mock('../EnergyAccountView', () => ({
  EnergyAccountView: () => <div data-testid="energy-view">EnergyAccountView</div>,
}));
vi.mock('../EventFeedView', () => ({
  EventFeedView: () => <div data-testid="event-feed-view">EventFeedView</div>,
}));
vi.mock('../PeerListView', () => ({
  PeerListView: () => <div data-testid="peer-list-view">PeerListView</div>,
}));
vi.mock('../StorageStatsView', () => ({
  StorageStatsView: () => <div data-testid="storage-stats-view">StorageStatsView</div>,
}));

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

const mockWsManager = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  onEvent: vi.fn().mockReturnValue(() => {}),
  isConnected: vi.fn().mockReturnValue(false),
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

function renderAppShell(contentArea?: React.ReactNode) {
  return render(
    <I18nProvider>
      <ThemeProvider theme={theme}>
        <AppProvider>
          <AppShell contentArea={contentArea} />
        </AppProvider>
      </ThemeProvider>
    </I18nProvider>,
  );
}

describe('AppShell auth-aware routing', () => {
  it('shows LoginView when unauthenticated', () => {
    setAuthState({ isAuthenticated: false });
    renderAppShell();
    expect(screen.getByTestId('login-view')).toBeTruthy();
  });

  it('shows contentArea fallback when authenticated with no lumen route selected', () => {
    setAuthState({ isAuthenticated: true, token: 'tok', memberType: 'User' });
    renderAppShell(<div data-testid="fallback-content">Fallback</div>);
    expect(screen.getByTestId('fallback-content')).toBeTruthy();
  });
});
