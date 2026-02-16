import { describe, it, expect } from 'vitest';
import { authReducer, initialAuthState, type AuthState, type AuthAction } from '../AuthContext';

describe('authReducer', () => {
  const loggedInState: AuthState = {
    token: 'jwt-abc',
    memberId: 'member-1',
    memberType: 'User',
    energyBalance: 500,
    isAuthenticated: true,
  };

  it('LOGIN_SUCCESS sets all fields and isAuthenticated: true', () => {
    const action: AuthAction = {
      type: 'LOGIN_SUCCESS',
      payload: { token: 'tok-1', memberId: 'm-1', memberType: 'Admin', energyBalance: 42 },
    };

    const next = authReducer(initialAuthState, action);

    expect(next).toEqual({
      token: 'tok-1',
      memberId: 'm-1',
      memberType: 'Admin',
      energyBalance: 42,
      isAuthenticated: true,
    });
  });

  it('LOGOUT resets to initialAuthState', () => {
    const next = authReducer(loggedInState, { type: 'LOGOUT' });

    expect(next).toEqual(initialAuthState);
    expect(next.isAuthenticated).toBe(false);
    expect(next.token).toBeNull();
    expect(next.memberId).toBeNull();
    expect(next.memberType).toBeNull();
    expect(next.energyBalance).toBeNull();
  });

  it('TOKEN_REFRESHED updates only the token, preserves other fields', () => {
    const next = authReducer(loggedInState, {
      type: 'TOKEN_REFRESHED',
      payload: { token: 'new-jwt' },
    });

    expect(next.token).toBe('new-jwt');
    expect(next.memberId).toBe(loggedInState.memberId);
    expect(next.memberType).toBe(loggedInState.memberType);
    expect(next.energyBalance).toBe(loggedInState.energyBalance);
    expect(next.isAuthenticated).toBe(true);
  });

  it('ENERGY_UPDATED updates only the energyBalance, preserves other fields', () => {
    const next = authReducer(loggedInState, {
      type: 'ENERGY_UPDATED',
      payload: { balance: 999 },
    });

    expect(next.energyBalance).toBe(999);
    expect(next.token).toBe(loggedInState.token);
    expect(next.memberId).toBe(loggedInState.memberId);
    expect(next.memberType).toBe(loggedInState.memberType);
    expect(next.isAuthenticated).toBe(true);
  });

  it('unknown action returns state unchanged', () => {
    const bogus = { type: 'DOES_NOT_EXIST' } as unknown as AuthAction;
    const next = authReducer(loggedInState, bogus);

    expect(next).toBe(loggedInState);
  });
});
