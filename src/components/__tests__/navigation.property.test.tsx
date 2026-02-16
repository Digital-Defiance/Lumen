import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { ThemeProvider, createTheme } from '@mui/material';
import { NavigationTree } from '../NavigationTree';
import { AppProvider } from '../../state/AppContext';
import { AuthContext, type AuthContextValue, type AuthState } from '../../state/AuthContext';
import type { MemberType } from '../../types/lumen';
import type { IClientEvent } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/navigation';

// Feature: lumen-protocol, Property 16: Auth-aware navigation items
// **Validates: Requirements 12.1, 12.2, 12.3**

const theme = createTheme({ palette: { mode: 'dark' } });

// --- Generators ----------------------------------------------------------

const memberTypeArb: fc.Arbitrary<MemberType> = fc.constantFrom('User', 'Admin', 'System');
const adminMemberTypeArb: fc.Arbitrary<MemberType> = fc.constantFrom('Admin', 'System');

// --- Helpers -------------------------------------------------------------

type EventCallback = (event: IClientEvent) => void;

function makeAuthContextValue(authState: AuthState): AuthContextValue {
  return {
    state: authState,
    dispatch: vi.fn(),
    authService: {
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      getToken: vi.fn(() => authState.token),
      getMemberId: vi.fn(() => authState.memberId),
      getMemberType: vi.fn(() => authState.memberType),
      onTokenRefreshed: vi.fn(() => () => {}),
      refreshToken: vi.fn(),
    },
    wsManager: {
      connect: vi.fn(),
      disconnect: vi.fn(),
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      onEvent: vi.fn((_cb: EventCallback) => vi.fn()),
      isConnected: vi.fn(() => false),
    },
  };
}

function makeAuthenticatedState(memberType: MemberType): AuthState {
  return {
    token: 'test-jwt-token',
    memberId: 'member-1',
    memberType,
    energyBalance: 100,
    isAuthenticated: true,
  };
}

/** Lumen nav item labels that appear when authenticated */
const COMMON_NAV_ITEMS = ['Status', 'Energy', 'Pools', 'Events'];
const ADMIN_ONLY_NAV_ITEMS = ['Peers', 'Storage Stats', 'Discover Pools'];
const ALL_LUMEN_NAV_ITEMS = [...COMMON_NAV_ITEMS, ...ADMIN_ONLY_NAV_ITEMS, 'Logout'];

function renderWithAuth(authState: AuthState) {
  const ctxValue = makeAuthContextValue(authState);
  return render(
    <I18nProvider>
      <ThemeProvider theme={theme}>
        <AppProvider>
          <AuthContext.Provider value={ctxValue}>
            <NavigationTree />
          </AuthContext.Provider>
        </AppProvider>
      </ThemeProvider>
    </I18nProvider>,
  );
}

function renderUnauthenticated() {
  // Provide AuthContext as null by not wrapping with provider at all,
  // but NavigationTree uses useContext(AuthContext) which defaults to null
  return render(
    <I18nProvider>
      <ThemeProvider theme={theme}>
        <AppProvider>
          <NavigationTree />
        </AppProvider>
      </ThemeProvider>
    </I18nProvider>,
  );
}

// --- Property Tests ------------------------------------------------------

describe('Property 16: Auth-aware navigation items', () => {
  it('Unauthenticated: no lumen nav items visible — **Validates: Requirements 12.1, 12.2, 12.3**', () => {
    fc.assert(
      fc.property(fc.constant(null), () => {
        const { unmount } = renderUnauthenticated();

        // No lumen nav items should be visible when unauthenticated
        for (const item of ALL_LUMEN_NAV_ITEMS) {
          expect(screen.queryByText(item)).toBeNull();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });

  it('User: shows Status, Energy, Events, Logout; hides Peers and Storage Stats — **Validates: Requirements 12.1, 12.2, 12.3**', () => {
    fc.assert(
      fc.property(fc.constant('User' as MemberType), (mt) => {
        const { unmount } = renderWithAuth(makeAuthenticatedState(mt));

        // Common items + Logout should be visible
        for (const item of COMMON_NAV_ITEMS) {
          expect(screen.getByText(item)).toBeTruthy();
        }
        expect(screen.getByText('Logout')).toBeTruthy();

        // Admin-only items should NOT be visible
        for (const item of ADMIN_ONLY_NAV_ITEMS) {
          expect(screen.queryByText(item)).toBeNull();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });

  it('Admin/System: shows Status, Energy, Events, Peers, Storage Stats, Logout — **Validates: Requirements 12.1, 12.2, 12.3**', () => {
    fc.assert(
      fc.property(adminMemberTypeArb, (mt) => {
        const { unmount } = renderWithAuth(makeAuthenticatedState(mt));

        // All lumen nav items should be visible
        for (const item of ALL_LUMEN_NAV_ITEMS) {
          expect(screen.getByText(item)).toBeTruthy();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });

  it('For any auth state, nav items match the expected set exactly — **Validates: Requirements 12.1, 12.2, 12.3**', () => {
    // Comprehensive property: for any member type, the visible set matches exactly
    fc.assert(
      fc.property(memberTypeArb, (mt) => {
        const { unmount } = renderWithAuth(makeAuthenticatedState(mt));

        const expectedVisible = mt === 'User'
          ? [...COMMON_NAV_ITEMS, 'Logout']
          : [...ALL_LUMEN_NAV_ITEMS];

        const expectedHidden = mt === 'User'
          ? ADMIN_ONLY_NAV_ITEMS
          : [];

        for (const item of expectedVisible) {
          expect(screen.getByText(item)).toBeTruthy();
        }

        for (const item of expectedHidden) {
          expect(screen.queryByText(item)).toBeNull();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });
});
