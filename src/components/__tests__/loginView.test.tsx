import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LoginView, type LoginViewProps } from '../LoginView';
import type { AuthContextValue } from '../../state/AuthContext';
import { AuthError } from '../../services/apiErrors';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/login';

// Mock useAuthState
const mockDispatch = vi.fn();
const mockLogin = vi.fn();

const mockAuthContext: AuthContextValue = {
  state: {
    token: null,
    memberId: null,
    memberType: null,
    energyBalance: null,
    isAuthenticated: false,
  },
  dispatch: mockDispatch,
  authService: {
    login: mockLogin,
    register: vi.fn(),
    logout: vi.fn(),
    getToken: vi.fn(() => null),
    getMemberId: vi.fn(() => null),
    getMemberType: vi.fn(() => null),
    onTokenRefreshed: vi.fn(() => () => {}),
    refreshToken: vi.fn(),
  },
  wsManager: {
    connect: vi.fn(),
    disconnect: vi.fn(),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
    onEvent: vi.fn(() => () => {}),
    isConnected: vi.fn(() => false),
  },
};

vi.mock('../../state/AuthContext', () => ({
  useAuthState: () => mockAuthContext,
}));

// Helper to build a fake JWT with a given memberType
function fakeJwt(memberType: string = 'User'): string {
  const header = btoa(JSON.stringify({ alg: 'HS256' }));
  const payload = btoa(
    JSON.stringify({ memberId: 'member-1', username: 'alice', type: memberType, iat: 0, exp: 0 }),
  );
  const sig = btoa('signature');
  return `${header}.${payload}.${sig}`;
}

describe('LoginView', () => {
  const defaultProps: LoginViewProps = {
    host: 'localhost',
    port: 3000,
    onSwitchToRegister: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders username, password fields and login button', () => {
    render(<I18nProvider><LoginView {...defaultProps} /></I18nProvider>);
    expect(screen.getByLabelText('Username')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.getByRole('button', { name: /login/i })).toBeTruthy();
  });

  it('disables submit when fields are empty', () => {
    render(<I18nProvider><LoginView {...defaultProps} /></I18nProvider>);
    const btn = screen.getByRole('button', { name: /login/i }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('dispatches LOGIN_SUCCESS on successful login', async () => {
    const token = fakeJwt('Admin');
    mockLogin.mockResolvedValueOnce({ token, memberId: 'member-1', energyBalance: 42 });

    render(<I18nProvider><LoginView {...defaultProps} /></I18nProvider>);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: /login/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('localhost', 3000, 'alice', 'secret', undefined);
      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'LOGIN_SUCCESS',
        payload: { token, memberId: 'member-1', memberType: 'Admin', energyBalance: 42 },
      });
    });
  });

  it('shows "Invalid credentials" on AuthError (401)', async () => {
    mockLogin.mockRejectedValueOnce(new AuthError('Unauthorized'));

    render(<I18nProvider><LoginView {...defaultProps} /></I18nProvider>);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: /login/i }));

    await waitFor(() => {
      expect(screen.getByText('Invalid credentials')).toBeTruthy();
    });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('shows generic error on unexpected failure', async () => {
    mockLogin.mockRejectedValueOnce(new Error('Network failure'));

    render(<I18nProvider><LoginView {...defaultProps} /></I18nProvider>);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pass' } });
    fireEvent.click(screen.getByRole('button', { name: /login/i }));

    await waitFor(() => {
      expect(screen.getByText('An unexpected error occurred. Please try again.')).toBeTruthy();
    });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('calls onSwitchToRegister when register link is clicked', () => {
    const onSwitch = vi.fn();
    render(<I18nProvider><LoginView {...defaultProps} onSwitchToRegister={onSwitch} /></I18nProvider>);
    fireEvent.click(screen.getByText('Register'));
    expect(onSwitch).toHaveBeenCalledOnce();
  });
});
