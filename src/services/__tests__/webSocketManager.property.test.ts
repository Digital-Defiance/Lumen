import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { WebSocketManager, calculateBackoff } from '../webSocketManager';
import type { IAuthService } from '../authService';
import type { IClientEvent } from '../../types/lumen';
import { ClientEventType, ClientEventAccessTier } from '../../types/lumen';

// Feature: lumen-wiring-audit, Property 10: Subscription message format
// Feature: lumen-wiring-audit, Property 11: Exponential backoff calculation
// Feature: lumen-wiring-audit, Property 12: Event envelope parsing and branded enum validation
// **Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.11**

// ---------------------------------------------------------------------------
// Mock WebSocket
// ---------------------------------------------------------------------------

/** Tracks all created MockWebSocket instances for test access. */
const mockInstances: MockWebSocket[] = [];

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = MockWebSocket.CONNECTING;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;

  sentMessages: string[] = [];

  constructor(public url: string) {
    mockInstances.push(this);
    // Simulate async open — fires on next timer tick for test control
    setTimeout(() => {
      this.readyState = MockWebSocket.OPEN;
      if (this.onopen) {
        this.onopen(new Event('open'));
      }
    }, 0);
  }

  send(data: string): void {
    this.sentMessages.push(data);
  }

  close(_code?: number): void {
    this.readyState = MockWebSocket.CLOSED;
  }
}

// Make constants available as instance properties for readyState checks
Object.defineProperty(MockWebSocket.prototype, 'CONNECTING', { value: 0 });
Object.defineProperty(MockWebSocket.prototype, 'OPEN', { value: 1 });
Object.defineProperty(MockWebSocket.prototype, 'CLOSING', { value: 2 });
Object.defineProperty(MockWebSocket.prototype, 'CLOSED', { value: 3 });

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Minimal mock of IAuthService — only the methods WebSocketManager calls. */
function createMockAuthService(): IAuthService {
  return {
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    getToken: vi.fn().mockReturnValue('test-token'),
    getMemberId: vi.fn().mockReturnValue('member-1'),
    getMemberType: vi.fn().mockReturnValue('User'),
    onTokenRefreshed: vi.fn().mockReturnValue(() => {}),
    refreshToken: vi.fn().mockResolvedValue(true),
  };
}

/**
 * Connect a WebSocketManager and flush the mock open event so the socket
 * is in OPEN state and ready to send messages.
 */
async function connectAndOpen(manager: WebSocketManager): Promise<MockWebSocket> {
  manager.connect('localhost', 8080, 'test-token');
  // Flush the setTimeout(0) that triggers onopen
  await vi.advanceTimersByTimeAsync(0);
  // Grab the most recently created MockWebSocket instance
  return mockInstances[mockInstances.length - 1];
}

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

/** Valid ClientEventType values for generating valid events. */
const validEventTypes = Object.values(ClientEventType) as string[];

/** Arbitrary for subscription action. */
const actionArb: fc.Arbitrary<'subscribe' | 'unsubscribe'> = fc.constantFrom(
  'subscribe' as const,
  'unsubscribe' as const,
);

/** Arbitrary for a non-empty array of event type strings. */
const eventTypesArb: fc.Arbitrary<string[]> = fc.array(
  fc.oneof(
    fc.constantFrom(...validEventTypes),
    fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
  ),
  { minLength: 1, maxLength: 10 },
);

/** Arbitrary for a valid IClientEvent object with a valid branded enum eventType. */
const validClientEventArb: fc.Arbitrary<IClientEvent> = fc.record({
  eventType: fc.constantFrom(...validEventTypes) as fc.Arbitrary<string>,
  accessTier: fc.constantFrom(...Object.values(ClientEventAccessTier)),
  payload: fc.oneof(
    fc.constant(null),
    fc.string(),
    fc.integer(),
    fc.dictionary(fc.string({ minLength: 1, maxLength: 10 }), fc.string()),
  ),
  timestamp: fc.integer({ min: 946684800000, max: 4102444800000 }).map((ms) => new Date(ms).toISOString()),
  correlationId: fc.uuid(),
});

/**
 * Arbitrary for an invalid eventType string — guaranteed NOT to be a valid
 * ClientEventType branded enum value.
 */
const invalidEventTypeArb: fc.Arbitrary<string> = fc
  .string({ minLength: 1, maxLength: 40 })
  .filter((s) => !validEventTypes.includes(s));

/** Arbitrary for reconnection attempt number. */
const attemptArb: fc.Arbitrary<number> = fc.integer({ min: 0, max: 100 });

// ---------------------------------------------------------------------------
// Property 10: Subscription message format
// Feature: lumen-wiring-audit, Property 10: Subscription message format
// **Validates: Requirements 5.2, 5.3**
// ---------------------------------------------------------------------------

describe('Property 10: Subscription message format', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockInstances.length = 0;
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('subscribe/unsubscribe sends JSON with exactly { action, eventTypes } — **Validates: Requirements 5.2, 5.3**', async () => {
    await fc.assert(
      fc.asyncProperty(actionArb, eventTypesArb, async (action, eventTypes) => {
        const authService = createMockAuthService();
        const manager = new WebSocketManager(authService);
        const ws = await connectAndOpen(manager);

        // Clear any messages sent during connect
        ws.sentMessages.length = 0;

        if (action === 'subscribe') {
          manager.subscribe(eventTypes);
        } else {
          manager.unsubscribe(eventTypes);
        }

        expect(ws.sentMessages).toHaveLength(1);
        const parsed = JSON.parse(ws.sentMessages[0]);
        // Must have exactly two keys: action and eventTypes
        expect(Object.keys(parsed).sort()).toEqual(['action', 'eventTypes']);
        expect(parsed).toEqual({ action, eventTypes });

        manager.disconnect();
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 11: Exponential backoff calculation
// Feature: lumen-wiring-audit, Property 11: Exponential backoff calculation
// **Validates: Requirements 5.11**
// ---------------------------------------------------------------------------

describe('Property 11: Exponential backoff calculation', () => {
  it('backoff equals min(2^attempt * 1000, 30000) for any attempt — **Validates: Requirements 5.11**', () => {
    fc.assert(
      fc.property(attemptArb, (n) => {
        const result = calculateBackoff(n);
        const expected = Math.min(Math.pow(2, n) * 1000, 30000);
        expect(result).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });

  it('backoff is always between 1000 and 30000 ms', () => {
    fc.assert(
      fc.property(attemptArb, (n) => {
        const result = calculateBackoff(n);
        expect(result).toBeGreaterThanOrEqual(1000);
        expect(result).toBeLessThanOrEqual(30000);
      }),
      { numRuns: 100 },
    );
  });

  it('backoff is monotonically non-decreasing', () => {
    fc.assert(
      fc.property(attemptArb.filter((n) => n < 100), (n) => {
        const current = calculateBackoff(n);
        const next = calculateBackoff(n + 1);
        expect(next).toBeGreaterThanOrEqual(current);
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 12: Event envelope parsing and branded enum validation
// Feature: lumen-wiring-audit, Property 12: Event envelope parsing and branded enum validation
// **Validates: Requirements 5.4, 5.5**
// ---------------------------------------------------------------------------

describe('Property 12: Event envelope parsing and branded enum validation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockInstances.length = 0;
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('dispatches events with valid ClientEventType to all listeners — **Validates: Requirements 5.4**', async () => {
    await fc.assert(
      fc.asyncProperty(validClientEventArb, async (event) => {
        const authService = createMockAuthService();
        const manager = new WebSocketManager(authService);
        const ws = await connectAndOpen(manager);

        const received1: IClientEvent[] = [];
        const received2: IClientEvent[] = [];
        manager.onEvent((e) => received1.push(e));
        manager.onEvent((e) => received2.push(e));

        // Simulate incoming message with a valid eventType
        ws.onmessage!(new MessageEvent('message', { data: JSON.stringify(event) }));

        // Both listeners must receive the event
        expect(received1).toHaveLength(1);
        expect(received2).toHaveLength(1);
        expect(received1[0]).toEqual(event);
        expect(received2[0]).toEqual(event);

        manager.disconnect();
      }),
      { numRuns: 100 },
    );
  });

  it('silently discards events with invalid eventType — **Validates: Requirements 5.5**', async () => {
    await fc.assert(
      fc.asyncProperty(invalidEventTypeArb, async (badType) => {
        const authService = createMockAuthService();
        const manager = new WebSocketManager(authService);
        const ws = await connectAndOpen(manager);

        const received: IClientEvent[] = [];
        manager.onEvent((e) => received.push(e));

        const invalidEvent = {
          eventType: badType,
          accessTier: 'public',
          payload: null,
          timestamp: new Date().toISOString(),
          correlationId: 'corr-test',
        };

        ws.onmessage!(new MessageEvent('message', { data: JSON.stringify(invalidEvent) }));

        // Listener must NOT be called for invalid eventType
        expect(received).toHaveLength(0);

        manager.disconnect();
      }),
      { numRuns: 100 },
    );
  });
});
