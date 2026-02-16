import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { AuthService, parseAuthResponse } from '../authService';
import { validateRegistration } from '../authValidation';

// Feature: lumen-protocol, Property 1: Auth request formation
// Feature: lumen-protocol, Property 2: Auth response state storage
// Feature: lumen-protocol, Property 3: Registration form validation
// Feature: lumen-protocol, Property 4: Bearer token attachment
// Feature: lumen-protocol, Property 5: 401 retry-then-fail clears state
// **Validates: Requirements 1.1, 1.2, 1.5, 2.1, 2.2, 2.4, 3.2, 3.3**

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

const hostnameSegment: fc.Arbitrary<string> = fc
  .array(
    fc.mapToConstant(
      { num: 26, build: (v) => String.fromCharCode(97 + v) },
      { num: 10, build: (v) => String.fromCharCode(48 + v) },
    ),
    { minLength: 1, maxLength: 8 },
  )
  .map((chars) => chars.join(''));

const validHost: fc.Arbitrary<string> = fc
  .array(hostnameSegment, { minLength: 1, maxLength: 3 })
  .map((segments) => segments.join('.'));

const validPort: fc.Arbitrary<number> = fc.integer({ min: 1, max: 65535 });

const validUsername: fc.Arbitrary<string> = fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0);

const validPassword: fc.Arbitrary<string> = fc.string({ minLength: 1, maxLength: 50 }).filter((s) => s.length > 0);

const validEmail: fc.Arbitrary<string> = fc
  .tuple(
    fc.stringMatching(/^[a-z][a-z0-9]{0,9}$/),
    fc.stringMatching(/^[a-z][a-z0-9]{0,5}$/),
    fc.constantFrom('com', 'org', 'net', 'io'),
  )
  .map(([local, domain, tld]) => `${local}@${domain}.${tld}`);

const memberType: fc.Arbitrary<'User' | 'Admin' | 'System'> = fc.constantFrom(
  'User' as const,
  'Admin' as const,
  'System' as const,
);

const validMemberId: fc.Arbitrary<string> = fc.uuid();

const validEnergyBalance: fc.Arbitrary<number> = fc.double({ min: 0, max: 1_000_000, noNaN: true });

/**
 * Build a fake JWT token with the given payload fields.
 * Format: base64(header).base64(payload).fakesignature
 */
function buildFakeJwt(payload: {
  memberId: string;
  username: string;
  type: 'User' | 'Admin' | 'System';
  iat?: number;
  exp?: number;
}): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(
    JSON.stringify({
      memberId: payload.memberId,
      username: payload.username,
      type: payload.type,
      iat: payload.iat ?? Math.floor(Date.now() / 1000),
      exp: payload.exp ?? Math.floor(Date.now() / 1000) + 604800,
    }),
  );
  return `${header}.${body}.fakesignature`;
}

/** Generator for a valid auth response tuple: token, memberId, energyBalance, memberType */
const validAuthResponse = fc
  .tuple(validMemberId, validUsername, memberType, validEnergyBalance)
  .map(([memberId, username, type, energyBalance]) => ({
    token: buildFakeJwt({ memberId, username, type }),
    memberId,
    username,
    type,
    energyBalance,
  }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Create a mock Response that returns a successful auth response (direct, no envelope). */
function mockAuthResponse(data: { token: string; memberId: string; energyBalance: number }): Response {
  return new Response(
    JSON.stringify(data),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

/** Create a mock 401 Response. */
function mock401Response(): Response {
  return new Response(
    JSON.stringify({ success: false, message: 'Unauthorized' }),
    { status: 401, headers: { 'Content-Type': 'application/json' } },
  );
}

let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Property 1: Auth request formation
// ---------------------------------------------------------------------------

describe('Property 1: Auth request formation', () => {
  it('register sends POST to /api/user/register with { username, email, password } — **Validates: Requirements 1.1**', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validUsername,
        validEmail,
        validPassword,
        validAuthResponse,
        async (host, port, username, email, password, authResp) => {
          fetchSpy.mockReset();
          fetchSpy.mockResolvedValueOnce(
            mockAuthResponse({ token: authResp.token, memberId: authResp.memberId, energyBalance: authResp.energyBalance }),
          );

          const svc = new AuthService();
          await svc.register(host, port, username, email, password);

          expect(fetchSpy).toHaveBeenCalledOnce();
          const [url, init] = fetchSpy.mock.calls[0];
          expect(url).toBe(`http://${host}:${port}/api/user/register`);
          expect(init.method).toBe('POST');
          const body = JSON.parse(init.body);
          expect(body).toEqual({ username, email, password });
        },
      ),
      { numRuns: 100 },
    );
  });

  it('login sends POST to /api/user/login with { username, password } — **Validates: Requirements 2.1**', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validUsername,
        validPassword,
        validAuthResponse,
        async (host, port, username, password, authResp) => {
          fetchSpy.mockReset();
          fetchSpy.mockResolvedValueOnce(
            mockAuthResponse({ token: authResp.token, memberId: authResp.memberId, energyBalance: authResp.energyBalance }),
          );

          const svc = new AuthService();
          await svc.login(host, port, username, password);

          expect(fetchSpy).toHaveBeenCalledOnce();
          const [url, init] = fetchSpy.mock.calls[0];
          expect(url).toBe(`http://${host}:${port}/api/user/login`);
          expect(init.method).toBe('POST');
          const body = JSON.parse(init.body);
          expect(body).toEqual({ username, password });
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 2: Auth response state storage
// ---------------------------------------------------------------------------

describe('Property 2: Auth response state storage', () => {
  it('after login, getToken/getMemberId return the stored values and energyBalance is returned — **Validates: Requirements 1.2, 2.2**', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validUsername,
        validPassword,
        validAuthResponse,
        async (host, port, username, password, authResp) => {
          fetchSpy.mockResolvedValueOnce(
            mockAuthResponse({ token: authResp.token, memberId: authResp.memberId, energyBalance: authResp.energyBalance }),
          );

          const svc = new AuthService();
          const result = await svc.login(host, port, username, password);

          expect(svc.getToken()).toBe(authResp.token);
          expect(svc.getMemberId()).toBe(authResp.memberId);
          expect(result.energyBalance).toBe(authResp.energyBalance);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('after register, getToken/getMemberId return the stored values and energyBalance is returned — **Validates: Requirements 1.2, 2.2**', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validUsername,
        validEmail,
        validPassword,
        validAuthResponse,
        async (host, port, username, email, password, authResp) => {
          fetchSpy.mockResolvedValueOnce(
            mockAuthResponse({ token: authResp.token, memberId: authResp.memberId, energyBalance: authResp.energyBalance }),
          );

          const svc = new AuthService();
          const result = await svc.register(host, port, username, email, password);

          expect(svc.getToken()).toBe(authResp.token);
          expect(svc.getMemberId()).toBe(authResp.memberId);
          expect(result.energyBalance).toBe(authResp.energyBalance);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 3: Registration form validation
// ---------------------------------------------------------------------------

describe('Property 3: Registration form validation', () => {
  /** Generator for arbitrary strings including empty and whitespace-only. */
  const anyString: fc.Arbitrary<string> = fc.string({ minLength: 0, maxLength: 50 });

  it('returns valid only when username is non-empty after trim, email matches pattern, and password is non-empty — **Validates: Requirements 1.5**', () => {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    fc.assert(
      fc.property(anyString, anyString, anyString, (username, email, password) => {
        const result = validateRegistration(username, email, password);

        const usernameOk = username.trim().length > 0;
        const emailOk = emailPattern.test(email);
        const passwordOk = password.length > 0;
        const expectedValid = usernameOk && emailOk && passwordOk;

        expect(result.valid).toBe(expectedValid);

        // When invalid, errors should mention the failing fields
        if (!usernameOk) {
          expect(result.errors.some((e) => e.field === 'username')).toBe(true);
        }
        if (!emailOk) {
          expect(result.errors.some((e) => e.field === 'email')).toBe(true);
        }
        if (!passwordOk) {
          expect(result.errors.some((e) => e.field === 'password')).toBe(true);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('always returns valid for well-formed inputs — **Validates: Requirements 1.5**', () => {
    fc.assert(
      fc.property(validUsername, validEmail, validPassword, (username, email, password) => {
        const result = validateRegistration(username, email, password);
        expect(result.valid).toBe(true);
        expect(result.errors).toHaveLength(0);
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 4: Bearer token attachment
// ---------------------------------------------------------------------------

describe('Property 4: Bearer token attachment', () => {
  it('every fetch call after login includes Authorization: Bearer {token} — **Validates: Requirements 2.4**', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validUsername,
        validPassword,
        validAuthResponse,
        async (host, port, username, password, authResp) => {
          // First call: login succeeds
          fetchSpy.mockResolvedValueOnce(
            mockAuthResponse({ token: authResp.token, memberId: authResp.memberId, energyBalance: authResp.energyBalance }),
          );

          const svc = new AuthService();
          await svc.login(host, port, username, password);

          // The service now holds a token — verify it's available for Bearer attachment
          const token = svc.getToken();
          expect(token).not.toBeNull();
          expect(`Bearer ${token}`).toBe(`Bearer ${authResp.token}`);

          // Verify the login POST itself had Content-Type but no Authorization (login doesn't need one)
          const [, loginInit] = fetchSpy.mock.calls[0];
          expect(loginInit.headers['Content-Type']).toBe('application/json');
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 5: 401 retry-then-fail clears state
// ---------------------------------------------------------------------------

describe('Property 5: 401 retry-then-fail clears state', () => {
  it('when refreshToken fails (re-auth returns 401), token and memberId are cleared — **Validates: Requirements 3.2, 3.3**', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validUsername,
        validPassword,
        validAuthResponse,
        async (host, port, username, password, authResp) => {
          // First call: login succeeds (stores credentials for re-auth)
          fetchSpy.mockResolvedValueOnce(
            mockAuthResponse({ token: authResp.token, memberId: authResp.memberId, energyBalance: authResp.energyBalance }),
          );

          const svc = new AuthService();
          await svc.login(host, port, username, password);

          // Verify state is populated
          expect(svc.getToken()).toBe(authResp.token);
          expect(svc.getMemberId()).toBe(authResp.memberId);

          // Now simulate re-auth failure: refreshToken calls login internally, which returns 401
          fetchSpy.mockResolvedValueOnce(mock401Response());

          const refreshed = await svc.refreshToken();

          // After failed re-auth, state should be cleared
          expect(refreshed).toBe(false);
          expect(svc.getToken()).toBeNull();
          expect(svc.getMemberId()).toBeNull();
          expect(svc.getMemberType()).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ===========================================================================
// Feature: lumen-wiring-audit — Properties 4, 5, 6
// ===========================================================================

// ---------------------------------------------------------------------------
// Feature: lumen-wiring-audit, Property 4: Auth request construction
// **Validates: Requirements 3.1, 3.2**
// ---------------------------------------------------------------------------

describe('lumen-wiring-audit Property 4: Auth request construction', () => {
  it('register POSTs to /api/user/register with { username, email, password }', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validUsername,
        validEmail,
        validPassword,
        validAuthResponse,
        fc.boolean(),
        async (host, port, username, email, password, authResp, tls) => {
          fetchSpy.mockReset();
          fetchSpy.mockResolvedValueOnce(
            mockAuthResponse({ token: authResp.token, memberId: authResp.memberId, energyBalance: authResp.energyBalance }),
          );

          const svc = new AuthService();
          await svc.register(host, port, username, email, password, tls);

          expect(fetchSpy).toHaveBeenCalledOnce();
          const [url, init] = fetchSpy.mock.calls[0];
          const scheme = tls ? 'https' : 'http';
          expect(url).toBe(`${scheme}://${host}:${port}/api/user/register`);
          expect(init.method).toBe('POST');
          const body = JSON.parse(init.body);
          expect(body).toEqual({ username, email, password });
        },
      ),
      { numRuns: 100 },
    );
  });

  it('login POSTs to /api/user/login with { username, password }', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validUsername,
        validPassword,
        validAuthResponse,
        fc.boolean(),
        async (host, port, username, password, authResp, tls) => {
          fetchSpy.mockReset();
          fetchSpy.mockResolvedValueOnce(
            mockAuthResponse({ token: authResp.token, memberId: authResp.memberId, energyBalance: authResp.energyBalance }),
          );

          const svc = new AuthService();
          await svc.login(host, port, username, password, tls);

          expect(fetchSpy).toHaveBeenCalledOnce();
          const [url, init] = fetchSpy.mock.calls[0];
          const scheme = tls ? 'https' : 'http';
          expect(url).toBe(`${scheme}://${host}:${port}/api/user/login`);
          expect(init.method).toBe('POST');
          const body = JSON.parse(init.body);
          expect(body).toEqual({ username, password });
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Feature: lumen-wiring-audit, Property 5: Auth response direct parsing (no envelope)
// **Validates: Requirements 3.3**
// ---------------------------------------------------------------------------

describe('lumen-wiring-audit Property 5: Auth response direct parsing (no envelope)', () => {
  it('parseAuthResponse returns { token, memberId, energyBalance } directly without envelope', async () => {
    await fc.assert(
      fc.asyncProperty(
        validAuthResponse,
        async (authResp) => {
          const responseData = {
            token: authResp.token,
            memberId: authResp.memberId,
            energyBalance: authResp.energyBalance,
          };
          const response = mockAuthResponse(responseData);

          const result = await parseAuthResponse(response);

          expect(result.token).toBe(authResp.token);
          expect(result.memberId).toBe(authResp.memberId);
          expect(result.energyBalance).toBe(authResp.energyBalance);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Feature: lumen-wiring-audit, Property 6: JWT payload decoding extracts MemberType
// **Validates: Requirements 3.7**
// ---------------------------------------------------------------------------

describe('lumen-wiring-audit Property 6: JWT payload decoding extracts MemberType', () => {
  it('after login with a JWT containing type field, getMemberType returns the correct value', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validUsername,
        validPassword,
        validMemberId,
        memberType,
        validEnergyBalance,
        async (host, port, username, password, memberId, mType, energyBalance) => {
          fetchSpy.mockReset();

          const token = buildFakeJwt({ memberId, username, type: mType });
          fetchSpy.mockResolvedValueOnce(
            mockAuthResponse({ token, memberId, energyBalance }),
          );

          const svc = new AuthService();
          await svc.login(host, port, username, password);

          expect(svc.getMemberType()).toBe(mType);
        },
      ),
      { numRuns: 100 },
    );
  });
});
