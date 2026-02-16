import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ConnectionTester } from '../connectionTester';
import { ConnectionConfig } from '../../types/connection';
import { IAuthService } from '../authService';

const baseConfig: ConnectionConfig = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  displayName: 'Test',
  host: 'localhost',
  port: 3000,
  createdAt: '2025-01-01T00:00:00.000Z',
  modifiedAt: '2025-01-01T00:00:00.000Z',
};

function createMockAuthService(token: string | null = 'test-jwt-token'): IAuthService {
  return {
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    getToken: vi.fn(() => token),
    getMemberId: vi.fn(() => null),
    getMemberType: vi.fn(() => null),
    onTokenRefreshed: vi.fn(() => () => {}),
    refreshToken: vi.fn(),
  };
}

describe('ConnectionTester', () => {
  let tester: ConnectionTester;
  let authService: IAuthService;

  beforeEach(() => {
    tester = new ConnectionTester();
    authService = createMockAuthService();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('returns timeout error when request exceeds 10 seconds', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            });
          }),
      ),
    );

    const resultPromise = tester.test(baseConfig, authService);
    await vi.advanceTimersByTimeAsync(10_001);
    const result = await resultPromise;

    expect(result.success).toBe(false);
    expect(result.errorCategory).toBe('timeout');
    expect(result.error).toBe('Connection timed out after 10 seconds');
  });

  it('returns auth error on 401 response with token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 401 }))),
    );

    const result = await tester.test(baseConfig, authService);

    expect(result.success).toBe(false);
    expect(result.errorCategory).toBe('auth');
    expect(result.error).toBe('Authentication failed');
  });

  it('returns auth-required on 401 when no token available', async () => {
    const noTokenAuth = createMockAuthService(null);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 401 }))),
    );

    const result = await tester.test(baseConfig, noTokenAuth);

    expect(result.success).toBe(false);
    expect(result.errorCategory).toBe('auth');
    expect(result.error).toBe('Authentication required');
  });

  it('returns unreachable error on network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );

    const result = await tester.test(baseConfig, authService);

    expect(result.success).toBe(false);
    expect(result.errorCategory).toBe('unreachable');
    expect(result.error).toBe('Host unreachable');
  });

  it('returns success with responseTime on envelope { success: true }', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({ success: true, message: 'OK', data: { status: 'healthy' } }),
            { status: 200 },
          ),
        ),
      ),
    );

    const result = await tester.test(baseConfig, authService);

    expect(result.success).toBe(true);
    expect(result.responseTime).toBeDefined();
    expect(result.responseTime).toBeGreaterThanOrEqual(0);
  });

  it('sends request to /api/introspection/status with Bearer auth', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ success: true, message: 'OK', data: {} }),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await tester.test(baseConfig, authService);

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/api/introspection/status',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-jwt-token',
        }),
      }),
    );
  });

  it('uses https when tls is true', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ success: true, message: 'OK', data: {} }),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await tester.test(baseConfig, authService, true);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://localhost:3000/api/introspection/status',
      expect.anything(),
    );
  });

  it('returns failure when envelope has success: false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({ success: false, message: 'Node is starting up', data: null }),
            { status: 200 },
          ),
        ),
      ),
    );

    const result = await tester.test(baseConfig, authService);

    expect(result.success).toBe(false);
    expect(result.error).toBe('Node is starting up');
    expect(result.errorCategory).toBe('unknown');
  });
});
