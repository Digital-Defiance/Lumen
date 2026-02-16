import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { ConnectionTester } from '../connectionTester';
import { ConnectionConfig } from '../../types/connection';
import { IAuthService } from '../authService';

// Feature: lumen-wiring-audit, Property 3: ConnectionTester endpoint and auth compliance
// **Validates: Requirements 1.1, 1.2**

/**
 * Arbitrary for a single hostname segment: 1–12 lowercase alphanumeric chars.
 */
const hostnameSegment: fc.Arbitrary<string> = fc
  .array(
    fc.mapToConstant(
      { num: 26, build: (v) => String.fromCharCode(97 + v) }, // a-z
      { num: 10, build: (v) => String.fromCharCode(48 + v) }, // 0-9
    ),
    { minLength: 1, maxLength: 12 },
  )
  .map((chars) => chars.join(''));

/**
 * Arbitrary for valid hostname-like strings.
 */
const validHost: fc.Arbitrary<string> = fc
  .array(hostnameSegment, { minLength: 1, maxLength: 4 })
  .map((segments) => segments.join('.'));

/**
 * Arbitrary for valid port numbers (1–65535).
 */
const validPort: fc.Arbitrary<number> = fc.integer({ min: 1, max: 65535 });

/**
 * Arbitrary for non-empty JWT-like token strings.
 */
const validToken: fc.Arbitrary<string> = fc
  .array(
    fc.mapToConstant(
      { num: 26, build: (v) => String.fromCharCode(65 + v) }, // A-Z
      { num: 26, build: (v) => String.fromCharCode(97 + v) }, // a-z
      { num: 10, build: (v) => String.fromCharCode(48 + v) }, // 0-9
      { num: 3, build: (v) => ['-', '_', '.'][v] },
    ),
    { minLength: 1, maxLength: 200 },
  )
  .map((chars) => chars.join(''));


function createMockAuthService(token: string): IAuthService {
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

function makeConfig(host: string, port: number): ConnectionConfig {
  return {
    id: '550e8400-e29b-41d4-a716-446655440000',
    displayName: 'Test',
    host,
    port,
    createdAt: '2025-01-01T00:00:00.000Z',
    modifiedAt: '2025-01-01T00:00:00.000Z',
  };
}

describe('Property 3: ConnectionTester endpoint and auth compliance', () => {
  let tester: ConnectionTester;

  beforeEach(() => {
    tester = new ConnectionTester();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('constructs request to /api/introspection/status with Bearer {token} header (http)', async () => {
    await fc.assert(
      fc.asyncProperty(validHost, validPort, validToken, async (host, port, token) => {
        let capturedUrl = '';
        let capturedHeaders: Record<string, string> = {};

        vi.stubGlobal(
          'fetch',
          vi.fn((url: string, init?: RequestInit) => {
            capturedUrl = url;
            capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
            return Promise.resolve(
              new Response(
                JSON.stringify({ success: true, message: 'OK', data: { status: 'healthy' } }),
                { status: 200 },
              ),
            );
          }),
        );

        const authService = createMockAuthService(token);
        const config = makeConfig(host, port);
        const result = await tester.test(config, authService, false);

        // Requirement 1.1: GET request to /api/introspection/status
        expect(capturedUrl).toBe(`http://${host}:${port}/api/introspection/status`);

        // Requirement 1.1: Bearer JWT authorization header
        expect(capturedHeaders['Authorization']).toBe(`Bearer ${token}`);

        // Requirement 1.2: success with non-negative responseTime
        expect(result.success).toBe(true);
        expect(result.responseTime).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 100 },
    );
  });

  it('constructs request to https endpoint when tls is true', async () => {
    await fc.assert(
      fc.asyncProperty(validHost, validPort, validToken, async (host, port, token) => {
        let capturedUrl = '';

        vi.stubGlobal(
          'fetch',
          vi.fn((url: string) => {
            capturedUrl = url;
            return Promise.resolve(
              new Response(
                JSON.stringify({ success: true, message: 'OK', data: {} }),
                { status: 200 },
              ),
            );
          }),
        );

        const authService = createMockAuthService(token);
        const config = makeConfig(host, port);
        await tester.test(config, authService, true);
        expect(capturedUrl).toBe(`https://${host}:${port}/api/introspection/status`);
      }),
      { numRuns: 100 },
    );
  });

  it('reports success with non-negative responseTime when envelope has success: true', async () => {
    await fc.assert(
      fc.asyncProperty(validHost, validPort, validToken, async (host, port, token) => {
        vi.stubGlobal(
          'fetch',
          vi.fn(() =>
            Promise.resolve(
              new Response(
                JSON.stringify({ success: true, message: 'OK', data: { uptime: 12345 } }),
                { status: 200 },
              ),
            ),
          ),
        );

        const authService = createMockAuthService(token);
        const config = makeConfig(host, port);
        const result = await tester.test(config, authService);
        expect(result.success).toBe(true);
        expect(typeof result.responseTime).toBe('number');
        expect(result.responseTime).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 100 },
    );
  });
});
