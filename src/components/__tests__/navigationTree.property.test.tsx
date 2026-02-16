import { useEffect } from 'react';
import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import { render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';
import { NavigationTree } from '../NavigationTree';
import { AppProvider, useAppState } from '../../state/AppContext';
import type { StoragePool, ConnectionConfig } from '../../types/connection';
import { AuthContext, type AuthContextValue, type AuthState } from '../../state/AuthContext';
import type { MemberType } from '../../types/lumen';
import type { IClientEvent } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/navigation';

// Feature: brightchain-db-gui, Property 8: Pool list rendering completeness
// **Validates: Requirements 6.3**

const theme = createTheme({ palette: { mode: 'dark' } });

const POOL_ID_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';

const arbPoolId: fc.Arbitrary<string> = fc
  .array(fc.constantFrom(...POOL_ID_CHARS.split('')), { minLength: 1, maxLength: 20 })
  .map((chars: string[]) => chars.join(''));

const arbStoragePool: fc.Arbitrary<StoragePool> = fc.record({
  poolId: arbPoolId,
  encryptionMode: fc.constantFrom('None', 'NodeSpecific', 'PoolShared'),
  lifecycleState: fc.constantFrom('Created', 'Bootstrapped', 'Active', 'Sealed'),
});

const arbStoragePoolArray: fc.Arbitrary<StoragePool[]> = fc.uniqueArray(arbStoragePool, {
  minLength: 1,
  maxLength: 5,
  selector: (p: StoragePool) => p.poolId,
});

const CONN_ID = 'test-conn-1';

function makeConnection(): ConnectionConfig {
  return {
    id: CONN_ID,
    displayName: 'Test Connection',
    host: 'localhost',
    port: 3000,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString(),
  };
}

function StateInjector({ pools }: { pools: StoragePool[] }) {
  const { dispatch } = useAppState();

  useEffect(() => {
    dispatch({ type: 'SET_CONNECTIONS', payload: [makeConnection()] });
    dispatch({ type: 'SET_POOLS', payload: { connectionId: CONN_ID, pools } });
    dispatch({ type: 'TOGGLE_EXPAND', payload: CONN_ID });
  }, [dispatch, pools]);

  return <NavigationTree />;
}

function renderWithPools(pools: StoragePool[]) {
  return render(
    <I18nProvider>
      <ThemeProvider theme={theme}>
        <AppProvider>
          <StateInjector pools={pools} />
        </AppProvider>
      </ThemeProvider>
    </I18nProvider>,
  );
}

describe('Property 8: Pool list rendering completeness', () => {
  it('renders a node for each pool with its poolId visible', () => {
    fc.assert(
      fc.property(arbStoragePoolArray, (pools: StoragePool[]) => {
        const { unmount, getByText } = renderWithPools(pools);

        for (const pool of pools) {
          expect(getByText(pool.poolId)).toBeTruthy();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });
});


// Feature: lumen-wiring-audit, Property 14: Navigation visibility by member type
// **Validates: Requirements 7.1, 7.2, 7.3**

// --- Auth helpers for Property 14 ----------------------------------------

type EventCallback = (event: IClientEvent) => void;

function makeMockAuthContextValue(memberType: MemberType): AuthContextValue {
  const authState: AuthState = {
    token: 'test-token',
    memberId: 'member-1',
    memberType,
    energyBalance: 100,
    isAuthenticated: true,
  };

  return {
    state: authState,
    dispatch: vi.fn(),
    authService: {
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      getToken: vi.fn(() => 'test-token'),
      getMemberId: vi.fn(() => 'member-1'),
      getMemberType: vi.fn(() => memberType),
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

function renderNavWithAuth(memberType: MemberType) {
  const authCtxValue = makeMockAuthContextValue(memberType);
  return render(
    <I18nProvider>
      <ThemeProvider theme={theme}>
        <AppProvider>
          <AuthContext.Provider value={authCtxValue}>
            <NavigationTree />
          </AuthContext.Provider>
        </AppProvider>
      </ThemeProvider>
    </I18nProvider>,
  );
}

// Common views visible to all authenticated members
const COMMON_VIEWS = ['Status', 'Energy', 'Pools', 'Events'];
// Admin-only views
const ADMIN_VIEWS = ['Peers', 'Storage Stats', 'Discover Pools'];

// --- Generators ----------------------------------------------------------

const memberTypeArb: fc.Arbitrary<MemberType> = fc.constantFrom(
  'User' as MemberType,
  'Admin' as MemberType,
  'System' as MemberType,
);

const adminMemberTypeArb: fc.Arbitrary<MemberType> = fc.constantFrom(
  'Admin' as MemberType,
  'System' as MemberType,
);

const userMemberTypeArb: fc.Arbitrary<MemberType> = fc.constant('User' as MemberType);

// --- Property 14 Tests ---------------------------------------------------

describe('Property 14: Navigation visibility by member type', () => {
  it('common views (Status, Energy, Pools, Events) are visible for all authenticated member types', () => {
    // Feature: lumen-wiring-audit, Property 14: Navigation visibility by member type
    fc.assert(
      fc.property(memberTypeArb, (memberType) => {
        const { unmount } = renderNavWithAuth(memberType);

        for (const viewLabel of COMMON_VIEWS) {
          expect(screen.getByText(viewLabel)).toBeTruthy();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });

  it('admin views (Peers, Storage Stats, Discover Pools) are visible for Admin and System', () => {
    // Feature: lumen-wiring-audit, Property 14: Navigation visibility by member type
    fc.assert(
      fc.property(adminMemberTypeArb, (memberType) => {
        const { unmount } = renderNavWithAuth(memberType);

        for (const viewLabel of ADMIN_VIEWS) {
          expect(screen.getByText(viewLabel)).toBeTruthy();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });

  it('admin views (Peers, Storage Stats, Discover Pools) are hidden for User', () => {
    // Feature: lumen-wiring-audit, Property 14: Navigation visibility by member type
    fc.assert(
      fc.property(userMemberTypeArb, (memberType) => {
        const { unmount } = renderNavWithAuth(memberType);

        for (const viewLabel of ADMIN_VIEWS) {
          expect(screen.queryByText(viewLabel)).toBeNull();
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });
});
