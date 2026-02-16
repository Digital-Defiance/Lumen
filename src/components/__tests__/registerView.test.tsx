import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RegisterView, type RegisterViewProps } from '../RegisterView';
import type { AuthContextValue } from '../../state/AuthContext';
import { ApiError, ValidationError } from '../../services/apiErrors';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/register';

// Mock useAuthState
const mockDispatch = vi.fn();
const mockRegister = vi.fn();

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
    login: vi.fn(),
    register: mockRegister,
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

/** Build a fake JWT with a given memberType. */
function fakeJwt(memberType: string = 'User'): string {
  const header = btoa(JSON.stringify({ alg: 'HS256' }));
  const payload = btoa(
    JSON.stringify({ memberId: 'member-1', username: 'alice', type: memberType, iat: 0, exp: 0 }),
  );
  const sig = btoa('signature');
  return `${header}.${payload}.${sig}`;
}

describe('RegisterView', () => {
  const defaultProps: RegisterViewProps = {
    host: 'localhost',
    port: 3000,
    onSwitchToLogin: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders username, email, password fields and register button', () => {
    render(<I18nProvider><RegisterView {...defaultProps} /></I18nProvider>);
    expect(screen.getByLabelText('Username')).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.getByRole('button', { name: /register/i })).toBeTruthy();
  });

  it('disables submit when fields are empty', () => {
    render(<I18nProvider><RegisterView {...defaultProps} /></I18nProvider>);
    const btn = screen.getByRole('button', { name: /register/i }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('disables submit when email is invalid', () => {
    render(<I18nProvider><RegisterView {...defaultProps} /></I18nProvider>);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-email' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    const btn = screen.getByRole('button', { name: /register/i }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('enables submit when all fields are valid', () => {
    render(<I18nProvider><RegisterView {...defaultProps} /></I18nProvider>);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    const btn = screen.getByRole('button', { name: /register/i }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
  });

  it('dispatches LOGIN_SUCCESS on successful registration', async () => {
    const token = fakeJwt('User');
    mockRegister.mockResolvedValueOnce({ token, memberId: 'member-1', energyBalance: 100 });

    render(<I18nProvider><RegisterView {...defaultProps} /></I18nProvider>);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: /register/i }));

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith('localhost', 3000, 'alice', 'alice@example.com', 'secret', undefined);
      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'LOGIN_SUCCESS',
        payload: { token, memberId: 'member-1', memberType: 'User', energyBalance: 100 },
      });
    });
  });

  it('shows server validation message on ValidationError (400)', async () => {
    mockRegister.mockRejectedValueOnce(new ValidationError('Username must be unique'));

    render(<I18nProvider><RegisterView {...defaultProps} /></I18nProvider>);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: /register/i }));

    await waitFor(() => {
      expect(screen.getByText('Username must be unique')).toBeTruthy();
    });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('shows "Email is already registered" on 409 conflict', async () => {
    mockRegister.mockRejectedValueOnce(new ApiError(409, 'Conflict'));

    render(<I18nProvider><RegisterView {...defaultProps} /></I18nProvider>);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: /register/i }));

    await waitFor(() => {
      expect(screen.getByText('Email is already registered')).toBeTruthy();
    });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('shows generic error on unexpected failure', async () => {
    mockRegister.mockRejectedValueOnce(new Error('Network failure'));

    render(<I18nProvider><RegisterView {...defaultProps} /></I18nProvider>);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: /register/i }));

    await waitFor(() => {
      expect(screen.getByText('An unexpected error occurred. Please try again.')).toBeTruthy();
    });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('calls onSwitchToLogin when login link is clicked', () => {
    const onSwitch = vi.fn();
    render(<I18nProvider><RegisterView {...defaultProps} onSwitchToLogin={onSwitch} /></I18nProvider>);
    fireEvent.click(screen.getByText('Login'));
    expect(onSwitch).toHaveBeenCalledOnce();
  });
});
