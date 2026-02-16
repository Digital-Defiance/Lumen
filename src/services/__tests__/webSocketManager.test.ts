import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WebSocketManager } from '../webSocketManager';
import type { IAuthService } from '../authService';
import { ClientEventType, ClientEventAccessTier } from '../../types/lumen';

// ---------------------------------------------------------------------------
// Mock WebSocket
// ---------------------------------------------------------------------------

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

Object.defineProperty(MockWebSocket.prototype, 'CONNECTING', { value: 0 });
Object.defineProperty(MockWebSocket.prototype, 'OPEN', { value: 1 });
Object.defineProperty(MockWebSocket.prototype, 'CLOSING', { value: 2 });
Object.defineProperty(MockWebSocket.prototype, 'CLOSED', { value: 3 });

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createMockAuthService(): IAuthService {
  return {
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    getToken: vi.fn().mockReturnValue('refreshed-token'),
    getMemberId: vi.fn().mockReturnValue('member-1'),
    getMemberType: vi.fn().mockReturnValue('User'),
    onTokenRefreshed: vi.fn().mockReturnValue(() => {}),
    refreshToken: vi.fn().mockResolvedValue(true),
  };
}

async function connectAndOpen(manager: WebSocketManager): Promise<MockWebSocket> {
  manager.connect('localhost', 8080, 'test-token');
  await vi.advanceTimersByTimeAsync(0);
  return mockInstances[mockInstances.length - 1];
}

// ---------------------------------------------------------------------------
// Tests — Requirements 5.5, 3.1, 3.4
// ---------------------------------------------------------------------------

describe('WebSocketManager lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockInstances.length = 0;
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('close code 4001 triggers re-auth', () => {
    it('calls refreshToken and reconnects with new token', async () => {
      const authService = createMockAuthService();
      const manager = new WebSocketManager(authService);
      const ws = await connectAndOpen(manager);

      // Simulate auth-failure close
      ws.onclose!(new CloseEvent('close', { code: 4001 }));

      // refreshToken is async — flush microtasks
      await vi.advanceTimersByTimeAsync(0);

      expect(authService.refreshToken).toHaveBeenCalledOnce();
      expect(authService.getToken).toHaveBeenCalled();
      // A new WebSocket should have been created for reconnection
      expect(mockInstances.length).toBe(2);
      expect(mockInstances[1].url).toContain('token=refreshed-token');

      manager.disconnect();
    });
  });

  describe('close code 4002 triggers re-auth', () => {
    it('calls refreshToken and reconnects with new token', async () => {
      const authService = createMockAuthService();
      const manager = new WebSocketManager(authService);
      const ws = await connectAndOpen(manager);

      ws.onclose!(new CloseEvent('close', { code: 4002 }));
      await vi.advanceTimersByTimeAsync(0);

      expect(authService.refreshToken).toHaveBeenCalledOnce();
      expect(mockInstances.length).toBe(2);
      expect(mockInstances[1].url).toContain('token=refreshed-token');

      manager.disconnect();
    });
  });

  describe('normal close (1000) does not reconnect', () => {
    it('does not call refreshToken or create a new socket', async () => {
      const authService = createMockAuthService();
      const manager = new WebSocketManager(authService);
      const ws = await connectAndOpen(manager);

      ws.onclose!(new CloseEvent('close', { code: 1000 }));
      await vi.advanceTimersByTimeAsync(0);

      expect(authService.refreshToken).not.toHaveBeenCalled();
      // No new WebSocket created
      expect(mockInstances.length).toBe(1);
      expect(manager.isConnected()).toBe(false);
    });
  });

  describe('auth:token_expiring event triggers token refresh', () => {
    it('calls refreshToken when receiving auth:token_expiring message', async () => {
      const authService = createMockAuthService();
      const manager = new WebSocketManager(authService);
      const ws = await connectAndOpen(manager);

      const tokenExpiringEvent = JSON.stringify({
        eventType: ClientEventType.AuthTokenExpiring,
        accessTier: ClientEventAccessTier.MemberScoped,
        payload: null,
        timestamp: new Date().toISOString(),
        correlationId: 'corr-123',
      });

      ws.onmessage!(new MessageEvent('message', { data: tokenExpiringEvent }));

      expect(authService.refreshToken).toHaveBeenCalledOnce();

      manager.disconnect();
    });

    it('still dispatches the event to registered listeners', async () => {
      const authService = createMockAuthService();
      const manager = new WebSocketManager(authService);
      const ws = await connectAndOpen(manager);

      const received: unknown[] = [];
      manager.onEvent((e) => received.push(e));

      const tokenExpiringEvent = JSON.stringify({
        eventType: ClientEventType.AuthTokenExpiring,
        accessTier: ClientEventAccessTier.MemberScoped,
        payload: null,
        timestamp: new Date().toISOString(),
        correlationId: 'corr-456',
      });

      ws.onmessage!(new MessageEvent('message', { data: tokenExpiringEvent }));

      expect(received).toHaveLength(1);
      expect((received[0] as { eventType: string }).eventType).toBe('auth:token_expiring');

      manager.disconnect();
    });
  });
});


// ---------------------------------------------------------------------------
// Branded enum validation in handleMessage — Requirements 2.4
// ---------------------------------------------------------------------------

describe('WebSocketManager branded enum validation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockInstances.length = 0;
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('drops messages with an invalid eventType string', async () => {
    const authService = createMockAuthService();
    const manager = new WebSocketManager(authService);
    const ws = await connectAndOpen(manager);

    const received: unknown[] = [];
    manager.onEvent((e) => received.push(e));

    const invalidEvent = JSON.stringify({
      eventType: 'not:a:valid:event',
      accessTier: ClientEventAccessTier.Public,
      payload: null,
      timestamp: new Date().toISOString(),
      correlationId: 'corr-789',
    });

    ws.onmessage!(new MessageEvent('message', { data: invalidEvent }));

    expect(received).toHaveLength(0);

    manager.disconnect();
  });

  it('accepts messages with a valid branded enum eventType', async () => {
    const authService = createMockAuthService();
    const manager = new WebSocketManager(authService);
    const ws = await connectAndOpen(manager);

    const received: unknown[] = [];
    manager.onEvent((e) => received.push(e));

    const validEvent = JSON.stringify({
      eventType: ClientEventType.PeerConnected,
      accessTier: ClientEventAccessTier.Public,
      payload: { nodeId: 'peer-1' },
      timestamp: new Date().toISOString(),
      correlationId: 'corr-101',
    });

    ws.onmessage!(new MessageEvent('message', { data: validEvent }));

    expect(received).toHaveLength(1);
    expect((received[0] as { eventType: string }).eventType).toBe('peer:connected');

    manager.disconnect();
  });

  it('drops messages with malformed JSON', async () => {
    const authService = createMockAuthService();
    const manager = new WebSocketManager(authService);
    const ws = await connectAndOpen(manager);

    const received: unknown[] = [];
    manager.onEvent((e) => received.push(e));

    ws.onmessage!(new MessageEvent('message', { data: 'not-json{{{' }));

    expect(received).toHaveLength(0);

    manager.disconnect();
  });
});
