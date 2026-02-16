import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { EnergyAccountView } from '../EnergyAccountView';
import type { AuthContextValue } from '../../state/AuthContext';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IEnergyAccountStatus, IClientEvent } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/energyAccount';

// --- Mock useAuthState (same pattern as unit tests) ----------------------

type EventCallback = (event: IClientEvent) => void;

const mockWsManager = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  onEvent: vi.fn((_cb: EventCallback) => vi.fn()),
  isConnected: vi.fn(() => true),
};

vi.mock('../../state/AuthContext', () => ({
  useAuthState: () =>
    ({
      state: {
        token: 'test-token',
        memberId: 'member-1',
        memberType: 'User',
        energyBalance: 100,
        isAuthenticated: true,
      },
      dispatch: vi.fn(),
      authService: {
        login: vi.fn(),
        register: vi.fn(),
        logout: vi.fn(),
        getToken: vi.fn(() => 'test-token'),
        getMemberId: vi.fn(() => 'member-1'),
        getMemberType: vi.fn(() => 'User' as const),
        onTokenRefreshed: vi.fn(() => () => {}),
        refreshToken: vi.fn(),
      },
      wsManager: mockWsManager,
    }) satisfies AuthContextValue,
}));

// --- Generators ----------------------------------------------------------

const energyAccountArb: fc.Arbitrary<IEnergyAccountStatus> = fc.record({
  memberId: fc.string({ minLength: 1 }),
  balance: fc.double({ min: -1e9, max: 1e9, noNaN: true, noDefaultInfinity: true }),
  availableBalance: fc.double({ min: -1e9, max: 1e9, noNaN: true, noDefaultInfinity: true }),
  earned: fc.double({ min: -1e9, max: 1e9, noNaN: true, noDefaultInfinity: true }),
  spent: fc.double({ min: -1e9, max: 1e9, noNaN: true, noDefaultInfinity: true }),
  reserved: fc.double({ min: -1e9, max: 1e9, noNaN: true, noDefaultInfinity: true }),
});

// --- Helpers -------------------------------------------------------------

function makeClient(energy: IEnergyAccountStatus): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn(),
    getPools: vi.fn(),
    getPoolDetail: vi.fn(),
    getStats: vi.fn(),
    getEnergy: vi.fn().mockResolvedValue(energy),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn(),
  };
}

// --- Property Test -------------------------------------------------------

describe('EnergyAccountView Property Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('Property 12: Energy view renders all required fields — **Validates: Requirements 8.1**', async () => {
    await fc.assert(
      fc.asyncProperty(energyAccountArb, async (energy) => {
        const client = makeClient(energy);

        const { unmount } = render(
          <I18nProvider><EnergyAccountView introspectionClient={client} /></I18nProvider>,
        );

        await waitFor(() => {
          expect(screen.getByText('Energy Account')).toBeTruthy();
        });

        // Verify all 5 numeric fields appear as text in the document
        const container = document.body;
        expect(container.textContent).toContain(String(energy.balance));
        expect(container.textContent).toContain(String(energy.availableBalance));
        expect(container.textContent).toContain(String(energy.earned));
        expect(container.textContent).toContain(String(energy.spent));
        expect(container.textContent).toContain(String(energy.reserved));

        unmount();
      }),
      { numRuns: 100 },
    );
  });
});
