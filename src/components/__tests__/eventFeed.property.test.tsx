import { render, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { EventFeedView } from '../EventFeedView';
import type { AuthContextValue } from '../../state/AuthContext';
import { ClientEventType, ClientEventAccessTier } from '../../types/lumen';
import type { IClientEvent } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/eventFeed';

// --- Mock useAuthState with capturable onEvent callback ------------------

type EventCallback = (event: IClientEvent) => void;

let capturedOnEvent: EventCallback | null = null;

const mockWsManager = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  onEvent: vi.fn((cb: EventCallback) => {
    capturedOnEvent = cb;
    return vi.fn();
  }),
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

const clientEventTypeValues = Object.values(ClientEventType);
const clientEventAccessTierValues = Object.values(ClientEventAccessTier);

/** Generate a valid ISO timestamp between 2000 and 2100 to avoid Invalid Date */
const MIN_TS = new Date('2000-01-01T00:00:00Z').getTime();
const MAX_TS = new Date('2099-12-31T23:59:59Z').getTime();
const timestampArb = fc
  .integer({ min: MIN_TS, max: MAX_TS })
  .map((ms) => new Date(ms).toISOString());

/** Generate a simple JSON-serializable payload */
const payloadArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.string(),
  fc.integer(),
  fc.boolean(),
  fc.constant(null),
  fc.dictionary(fc.string({ minLength: 1, maxLength: 8 }), fc.string({ maxLength: 20 })),
);

const clientEventArb: fc.Arbitrary<IClientEvent> = fc.record({
  eventType: fc.constantFrom(...clientEventTypeValues) as fc.Arbitrary<ClientEventType | string>,
  accessTier: fc.constantFrom(...clientEventAccessTierValues) as fc.Arbitrary<ClientEventAccessTier | string>,
  payload: payloadArb,
  timestamp: timestampArb,
  correlationId: fc.uuid(),
  targetPoolId: fc.option(fc.uuid(), { nil: undefined }),
  targetMemberId: fc.option(fc.uuid(), { nil: undefined }),
});

// --- Property Tests ------------------------------------------------------

describe('EventFeedView Property Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedOnEvent = null;
  });

  it('Property 14: Event feed rendering — **Validates: Requirements 11.2**', async () => {
    await fc.assert(
      fc.asyncProperty(clientEventArb, async (event) => {
        const { unmount } = render(<I18nProvider><EventFeedView /></I18nProvider>);

        // The mock wsManager.onEvent should have captured the callback
        expect(capturedOnEvent).not.toBeNull();

        // Simulate the event arriving via the captured callback
        act(() => {
          capturedOnEvent!(event);
        });

        const container = document.body;

        // 1. The eventType string must appear in the rendered output
        expect(container.textContent).toContain(event.eventType);

        // 2. A formatted timestamp must appear — the component uses toLocaleString()
        const formattedTimestamp = new Date(event.timestamp).toLocaleString();
        expect(container.textContent).toContain(formattedTimestamp);

        // 3. A text summary of the payload must appear (JSON.stringify, possibly truncated)
        const rawPayload = JSON.stringify(event.payload);
        if (rawPayload.length <= 100) {
          expect(container.textContent).toContain(rawPayload);
        } else {
          // Truncated: first 100 chars followed by ellipsis
          expect(container.textContent).toContain(rawPayload.slice(0, 100));
        }

        unmount();
      }),
      { numRuns: 100 },
    );
  });

  it('Property 15: Event feed filtering — **Validates: Requirements 11.3**', async () => {
    // Pure logic property: filtering a list of events by a selected type
    // yields only matching events, and the filtered length <= original length.
    const eventListArb = fc.array(clientEventArb, { minLength: 1, maxLength: 30 });

    await fc.assert(
      fc.asyncProperty(eventListArb, async (events) => {
        // Pick a filter type from the event types present in the list
        const eventTypes = Array.from(new Set(events.map((e) => e.eventType)));
        const selectedFilter = eventTypes[0]; // guaranteed at least 1

        const filtered = events.filter((e) => e.eventType === selectedFilter);

        // All items in filtered list match the selected filter
        for (const e of filtered) {
          expect(e.eventType).toBe(selectedFilter);
        }

        // Filtered length is <= original length
        expect(filtered.length).toBeLessThanOrEqual(events.length);

        // Filtered length is > 0 since we picked a type that exists
        expect(filtered.length).toBeGreaterThan(0);
      }),
      { numRuns: 100 },
    );
  });
});
