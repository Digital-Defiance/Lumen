import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { ThemeProvider, createTheme } from '@mui/material';
import { NavigationTree } from '../NavigationTree';
import { AppProvider } from '../../state/AppContext';
import { AuthContext, type AuthState, type AuthContextValue } from '../../state/AuthContext';
import type { MemberType } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/navigation';

// Feature: lumen-protocol-fixes, Property 4: Navigation visibility by auth state
// **Validates: Requirements 5.1, 8.1**

const theme = createTheme({ palette: { mode: 'dark' } });

// ---------------------------------------------------------------------------
// Expected nav items per auth state (current implementation)
// ---------------------------------------------------------------------------

/** All authenticated users see these Lumen nav items */
const USER_NAV_ITEMS = ['Status', 'Pools', 'Energy', 'Events'];

/** Admin/System users additionally see these */
const ADMIN_EXTRA_NAV_ITEMS = ['Peers', 'Storage Stats', 'Discover Pools'];

/** Full admin set */
const ADMIN_NAV_ITEMS = [...USER_NAV_ITEMS, ...ADMIN_EXTRA_NAV_ITEMS];

function expectedNavItems(isAuthenticated: boolean, memberType: MemberType | null): string[] {
  if (!isAuthenticated) return [];
  if (memberType === 'Admin' || memberType === 'System') return ADMIN_NAV_ITEMS;
  return USER_NAV_ITEMS;
}

// ---------------------------------------------------------------------------
// Auth state generators
// ---------------------------------------------------------------------------

type AuthScenario = { isAuthenticated: false; memberType: null } | { isAuthenticated: true; memberType: MemberType };

const unauthenticatedArb: fc.Arbitrary<AuthScenario> = fc.constant({
  isAuthenticated: false as const,
  memberType: null,
});

const authenticatedArb: fc.Arbitrary<AuthScenario> = fc.constantFrom(
  { isAuthenticated: true as const, memberType: 'User' as MemberType },
  { isAuthenticated: true as const, memberType: 'Admin' as MemberType },
  { isAuthenticated: true as const, memberType: 'System' as MemberType },
);

const authScenarioArb: fc.Arbitrary<AuthScenario> = fc.oneof(unauthenticatedArb, authenticatedArb);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeAuthState(scenario: AuthScenario): AuthState {
  if (!scenario.isAuthenticated) {
    return {
      token: null,
      memberId: null,
      memberType: null,
      energyBalance: null,
      isAuthenticated: false,
    };
  }
  return {
    token: 'test-token',
    memberId: 'member-1',
    memberType: scenario.memberType,
    energyBalance: 100,
    isAuthenticated: true,
  };
}

function makeAuthContextValue(scenario: AuthScenario): AuthContextValue {
  return {
    state: makeAuthState(scenario),
    dispatch: vi.fn(),
    authService: {
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      getToken: vi.fn(() => scenario.isAuthenticated ? 'test-token' : null),
      getMemberId: vi.fn(() => scenario.isAuthenticated ? 'member-1' : null),
      getMemberType: vi.fn(() => scenario.isAuthenticated ? scenario.memberType : null),
      onTokenRefreshed: vi.fn(() => () => {}),
      refreshToken: vi.fn(),
    },
    wsManager: {
      connect: vi.fn(),
      disconnect: vi.fn(),
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      onEvent: vi.fn(() => vi.fn()),
      isConnected: vi.fn(() => false),
    },
  };
}

/** All Lumen nav item labels that could appear */
const ALL_NAV_LABELS = [...USER_NAV_ITEMS, ...ADMIN_EXTRA_NAV_ITEMS];

function renderNavigationTree(scenario: AuthScenario) {
  const authValue = makeAuthContextValue(scenario);
  return render(
    createElement(I18nProvider, null,
      createElement(ThemeProvider, { theme },
        createElement(AppProvider, null,
          createElement(AuthContext.Provider, { value: authValue },
            createElement(NavigationTree),
          ),
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------------------
// Property 4: Navigation visibility by auth state
// ---------------------------------------------------------------------------

describe('Feature: lumen-protocol-fixes, Property 4: Navigation visibility by auth state', () => {
  it('for any auth state, visible Lumen nav items match the spec — **Validates: Requirements 5.1, 8.1**', () => {
    fc.assert(
      fc.property(authScenarioArb, (scenario) => {
        const { unmount, queryByText } = renderNavigationTree(scenario);
        const expected = new Set(expectedNavItems(scenario.isAuthenticated, scenario.isAuthenticated ? scenario.memberType : null));

        for (const label of ALL_NAV_LABELS) {
          const element = queryByText(label);
          if (expected.has(label)) {
            expect(element, `Expected "${label}" to be visible for ${JSON.stringify(scenario)}`).not.toBeNull();
          } else {
            expect(element, `Expected "${label}" to NOT be visible for ${JSON.stringify(scenario)}`).toBeNull();
          }
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });

  it('unauthenticated users see no Lumen nav items — **Validates: Requirements 5.1**', () => {
    fc.assert(
      fc.property(unauthenticatedArb, (scenario) => {
        const { unmount, queryByText } = renderNavigationTree(scenario);

        for (const label of ALL_NAV_LABELS) {
          expect(queryByText(label), `"${label}" should not be visible when unauthenticated`).toBeNull();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });

  it('User role sees exactly the base nav items — **Validates: Requirements 5.1**', () => {
    fc.assert(
      fc.property(fc.constant({ isAuthenticated: true as const, memberType: 'User' as MemberType }), (scenario) => {
        const { unmount, queryByText } = renderNavigationTree(scenario);

        for (const label of USER_NAV_ITEMS) {
          expect(queryByText(label), `"${label}" should be visible for User`).not.toBeNull();
        }
        for (const label of ADMIN_EXTRA_NAV_ITEMS) {
          expect(queryByText(label), `"${label}" should NOT be visible for User`).toBeNull();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });

  it('Admin and System roles see all nav items including admin-only — **Validates: Requirements 5.1, 8.1**', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          { isAuthenticated: true as const, memberType: 'Admin' as MemberType },
          { isAuthenticated: true as const, memberType: 'System' as MemberType },
        ),
        (scenario) => {
          const { unmount, queryByText } = renderNavigationTree(scenario);

          for (const label of ADMIN_NAV_ITEMS) {
            expect(queryByText(label), `"${label}" should be visible for ${scenario.memberType}`).not.toBeNull();
          }

          unmount();
        },
      ),
      { numRuns: 100 },
    );
  });
});
