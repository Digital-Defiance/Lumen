import React, { createContext, useContext, useReducer, useRef, type Dispatch } from 'react';
import type { MemberType } from '../types/lumen';
import { AuthService, type IAuthService } from '../services/authService';
import { WebSocketManager, type IWebSocketManager } from '../services/webSocketManager';

// ---------------------------------------------------------------------------
// State & Actions
// ---------------------------------------------------------------------------

export interface AuthState {
  token: string | null;
  memberId: string | null;
  memberType: MemberType | null;
  energyBalance: number | null;
  isAuthenticated: boolean;
}

export type AuthAction =
  | { type: 'LOGIN_SUCCESS'; payload: { token: string; memberId: string; memberType: MemberType; energyBalance: number } }
  | { type: 'LOGOUT' }
  | { type: 'TOKEN_REFRESHED'; payload: { token: string } }
  | { type: 'ENERGY_UPDATED'; payload: { balance: number } };

export const initialAuthState: AuthState = {
  token: null,
  memberId: null,
  memberType: null,
  energyBalance: null,
  isAuthenticated: false,
};

// ---------------------------------------------------------------------------
// Reducer (exported for unit testing)
// ---------------------------------------------------------------------------

export function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'LOGIN_SUCCESS':
      return {
        token: action.payload.token,
        memberId: action.payload.memberId,
        memberType: action.payload.memberType,
        energyBalance: action.payload.energyBalance,
        isAuthenticated: true,
      };

    case 'LOGOUT':
      return { ...initialAuthState };

    case 'TOKEN_REFRESHED':
      return { ...state, token: action.payload.token };

    case 'ENERGY_UPDATED':
      return { ...state, energyBalance: action.payload.balance };

    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

export interface AuthContextValue {
  state: AuthState;
  dispatch: Dispatch<AuthAction>;
  authService: IAuthService;
  wsManager: IWebSocketManager;
}

const AuthContext = createContext<AuthContextValue | null>(null);
export { AuthContext };

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialAuthState);

  // Use refs so service instances are created once and survive re-renders
  const authServiceRef = useRef<IAuthService | null>(null);
  if (!authServiceRef.current) {
    authServiceRef.current = new AuthService();
  }

  const wsManagerRef = useRef<IWebSocketManager | null>(null);
  if (!wsManagerRef.current) {
    wsManagerRef.current = new WebSocketManager(authServiceRef.current as AuthService);
  }

  const value: AuthContextValue = {
    state,
    dispatch,
    authService: authServiceRef.current,
    wsManager: wsManagerRef.current,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAuthState(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthState must be used within an AuthProvider');
  }
  return ctx;
}
