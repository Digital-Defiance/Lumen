import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthService, parseAuthResponse } from '../authService';
import { ValidationError, AuthError, ApiError } from '../apiErrors';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a fake JWT with the given payload fields. */
function buildFakeJwt(payload: {
  memberId: string;
  username: string;
  type: 'User' | 'Admin' | 'System';
}): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(
    JSON.stringify({
      memberId: payload.memberId,
      username: payload.username,
      type: payload.type,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 604800,
    }),
  );
  return `${header}.${body}.fakesig`;
}

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const HOST = 'node1.example.com';
const PORT = 8080;
const TOKEN = buildFakeJwt({ memberId: 'member-1', username: 'alice', type: 'User' });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// 400 validation error — Requirements 1.3
// ---------------------------------------------------------------------------

describe('400 validation error', () => {
  it('register surfaces the server validation message', async () => {
    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(400, { success: false, message: 'Email format is invalid' }),
    );

    const svc = new AuthService();
    const err = await svc.register(HOST, PORT, 'alice', 'bad', 'pass123').catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.message).toBe('Email format is invalid');
  });

  it('does not store any token on 400', async () => {
    fetchMock.mockResolvedValue(
      mockJsonResponse(400, { success: false, message: 'Bad request' }),
    );

    const svc = new AuthService();
    try { await svc.register(HOST, PORT, 'alice', 'bad', 'pass123'); } catch { /* expected */ }

    expect(svc.getToken()).toBeNull();
    expect(svc.getMemberId()).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 401 invalid credentials — Requirements 2.3
// ---------------------------------------------------------------------------

describe('401 invalid credentials', () => {
  it('login throws AuthError with server message', async () => {
    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(401, { success: false, message: 'Invalid credentials' }),
    );

    const svc = new AuthService();
    const err = await svc.login(HOST, PORT, 'alice', 'wrong').catch((e) => e);
    expect(err).toBeInstanceOf(AuthError);
    expect(err.message).toBe('Invalid credentials');
  });
});

// ---------------------------------------------------------------------------
// 409 email already registered — Requirements 1.4
// ---------------------------------------------------------------------------

describe('409 email already registered', () => {
  it('register throws ApiError with status 409 and conflict message', async () => {
    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(409, { success: false, message: 'Email is already registered' }),
    );

    const svc = new AuthService();
    await expect(svc.register(HOST, PORT, 'alice', 'alice@example.com', 'pass123'))
      .rejects.toSatisfy((err: ApiError) => err.statusCode === 409 && err.message === 'Email is already registered');
  });
});

// ---------------------------------------------------------------------------
// Logout clears all state — Requirements 3.3, 12.4
// ---------------------------------------------------------------------------

describe('logout clears all state', () => {
  it('clears token, memberId, and memberType after login', async () => {
    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(200, { token: TOKEN, memberId: 'member-1', energyBalance: 100 }),
    );

    const svc = new AuthService();
    await svc.login(HOST, PORT, 'alice', 'pass123');

    expect(svc.getToken()).toBe(TOKEN);
    expect(svc.getMemberId()).toBe('member-1');
    expect(svc.getMemberType()).toBe('User');

    svc.logout();

    expect(svc.getToken()).toBeNull();
    expect(svc.getMemberId()).toBeNull();
    expect(svc.getMemberType()).toBeNull();
  });

  it('refreshToken fails after logout (stored credentials cleared)', async () => {
    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(200, { token: TOKEN, memberId: 'member-1', energyBalance: 100 }),
    );

    const svc = new AuthService();
    await svc.login(HOST, PORT, 'alice', 'pass123');
    svc.logout();

    const result = await svc.refreshToken();
    expect(result).toBe(false);
    // fetch should NOT have been called again — no stored credentials
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// Token refresh updates stored token and notifies callbacks — Requirements 3.1
// ---------------------------------------------------------------------------

describe('token refresh', () => {
  it('updates stored token and notifies registered callbacks', async () => {
    const firstToken = buildFakeJwt({ memberId: 'member-1', username: 'alice', type: 'Admin' });
    const secondToken = buildFakeJwt({ memberId: 'member-1', username: 'alice', type: 'Admin' });

    // Initial login
    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(200, { token: firstToken, memberId: 'member-1', energyBalance: 50 }),
    );

    const svc = new AuthService();
    await svc.login(HOST, PORT, 'alice', 'pass123');
    expect(svc.getToken()).toBe(firstToken);

    // Register callback
    const cb = vi.fn();
    const unsub = svc.onTokenRefreshed(cb);

    // Refresh succeeds with new token
    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(200, { token: secondToken, memberId: 'member-1', energyBalance: 75 }),
    );

    const refreshed = await svc.refreshToken();

    expect(refreshed).toBe(true);
    expect(svc.getToken()).toBe(secondToken);
    expect(cb).toHaveBeenCalledOnce();
    expect(cb).toHaveBeenCalledWith(secondToken);

    // Unsubscribe and verify callback is no longer called
    unsub();

    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(200, { token: firstToken, memberId: 'member-1', energyBalance: 80 }),
    );

    await svc.refreshToken();
    expect(cb).toHaveBeenCalledOnce(); // still 1 — not called again
  });
});

// ---------------------------------------------------------------------------
// Branded interface validation in parseAuthResponse — Requirements 4.2
// ---------------------------------------------------------------------------

describe('parseAuthResponse branded interface validation', () => {
  it('rejects a response missing the token field', async () => {
    const response = mockJsonResponse(200, { memberId: 'member-1', energyBalance: 100 });
    await expect(parseAuthResponse(response)).rejects.toThrow(ApiError);
  });

  it('rejects a response missing the memberId field', async () => {
    const response = mockJsonResponse(200, { token: 'some-token', energyBalance: 100 });
    await expect(parseAuthResponse(response)).rejects.toThrow(ApiError);
  });

  it('rejects a response missing the energyBalance field', async () => {
    const response = mockJsonResponse(200, { token: 'some-token', memberId: 'member-1' });
    await expect(parseAuthResponse(response)).rejects.toThrow(ApiError);
  });

  it('rejects a response with wrong type for energyBalance', async () => {
    const response = mockJsonResponse(200, {
      token: 'some-token',
      memberId: 'member-1',
      energyBalance: 'not-a-number',
    });
    await expect(parseAuthResponse(response)).rejects.toThrow(ApiError);
  });

  it('accepts a well-formed response with all required fields', async () => {
    const response = mockJsonResponse(200, {
      token: TOKEN,
      memberId: 'member-1',
      energyBalance: 100,
    });
    const result = await parseAuthResponse(response);
    expect(result.token).toBe(TOKEN);
    expect(result.memberId).toBe('member-1');
    expect(result.energyBalance).toBe(100);
  });
});
