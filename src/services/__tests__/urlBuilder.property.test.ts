import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildBaseUrl, buildIntrospectionUrl, buildWsUrl, buildAuthUrl, buildPoolDataUrl } from '../urlBuilder';

// Feature: lumen-protocol, Property 7: Base URL derivation
// Feature: lumen-protocol, Property 8: WebSocket URL construction
// **Validates: Requirements 4.4, 5.1**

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
 * Generates strings resembling real hostnames: alphanumeric segments separated by dots.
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
 * Uses base64url-safe characters to resemble real JWTs.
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

describe('Property 7: Base URL derivation', () => {
  it('buildBaseUrl returns http://{host}:{port}', () => {
    fc.assert(
      fc.property(validHost, validPort, (host: string, port: number) => {
        const result = buildBaseUrl(host, port);
        expect(result).toBe(`http://${host}:${port}`);
      }),
      { numRuns: 100 },
    );
  });

  it('buildIntrospectionUrl returns http://{host}:{port}/api/introspection', () => {
    fc.assert(
      fc.property(validHost, validPort, (host: string, port: number) => {
        const result = buildIntrospectionUrl(host, port);
        expect(result).toBe(`http://${host}:${port}/api/introspection`);
      }),
      { numRuns: 100 },
    );
  });

  it('introspection URL starts with the base URL', () => {
    fc.assert(
      fc.property(validHost, validPort, (host: string, port: number) => {
        const base = buildBaseUrl(host, port);
        const introspection = buildIntrospectionUrl(host, port);
        expect(introspection.startsWith(base)).toBe(true);
        expect(introspection).toBe(`${base}/api/introspection`);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Property 8: WebSocket URL construction', () => {
  it('buildWsUrl returns ws://{host}:{port}/ws/client?token={jwt}', () => {
    fc.assert(
      fc.property(validHost, validPort, validToken, (host: string, port: number, token: string) => {
        const result = buildWsUrl(host, port, token);
        expect(result).toBe(`ws://${host}:${port}/ws/client?token=${token}`);
      }),
      { numRuns: 100 },
    );
  });

  it('WebSocket URL uses ws:// protocol, not http://', () => {
    fc.assert(
      fc.property(validHost, validPort, validToken, (host: string, port: number, token: string) => {
        const result = buildWsUrl(host, port, token);
        expect(result.startsWith('ws://')).toBe(true);
        expect(result.startsWith('http://')).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('WebSocket URL contains the token as a query parameter', () => {
    fc.assert(
      fc.property(validHost, validPort, validToken, (host: string, port: number, token: string) => {
        const result = buildWsUrl(host, port, token);
        expect(result).toContain(`?token=${token}`);
      }),
      { numRuns: 100 },
    );
  });
});


// Feature: lumen-wiring-audit, Property 1: URL scheme selection based on TLS flag
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4**

/**
 * Arbitrary for a valid URL path starting with '/'.
 */
const validPath: fc.Arbitrary<string> = fc
  .array(
    fc.mapToConstant(
      { num: 26, build: (v) => String.fromCharCode(97 + v) }, // a-z
      { num: 10, build: (v) => String.fromCharCode(48 + v) }, // 0-9
      { num: 2, build: (v) => ['/', '-'][v] },
    ),
    { minLength: 1, maxLength: 30 },
  )
  .map((chars) => '/' + chars.join('').replace(/^\/+/, ''));

describe('Property 1: URL scheme selection based on TLS flag', () => {
  it('buildBaseUrl uses http:// when tls is false', () => {
    fc.assert(
      fc.property(validHost, validPort, (host: string, port: number) => {
        const result = buildBaseUrl(host, port, false);
        expect(result).toBe(`http://${host}:${port}`);
      }),
      { numRuns: 100 },
    );
  });

  it('buildBaseUrl uses https:// when tls is true', () => {
    fc.assert(
      fc.property(validHost, validPort, (host: string, port: number) => {
        const result = buildBaseUrl(host, port, true);
        expect(result).toBe(`https://${host}:${port}`);
      }),
      { numRuns: 100 },
    );
  });

  it('buildBaseUrl uses http:// when tls is omitted', () => {
    fc.assert(
      fc.property(validHost, validPort, (host: string, port: number) => {
        const result = buildBaseUrl(host, port);
        expect(result).toBe(`http://${host}:${port}`);
      }),
      { numRuns: 100 },
    );
  });

  it('buildWsUrl uses ws:// when tls is false', () => {
    fc.assert(
      fc.property(validHost, validPort, validToken, (host: string, port: number, token: string) => {
        const result = buildWsUrl(host, port, token, false);
        expect(result.startsWith('ws://')).toBe(true);
        expect(result.startsWith('wss://')).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('buildWsUrl uses wss:// when tls is true', () => {
    fc.assert(
      fc.property(validHost, validPort, validToken, (host: string, port: number, token: string) => {
        const result = buildWsUrl(host, port, token, true);
        expect(result.startsWith('wss://')).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('buildIntrospectionUrl uses https:// when tls is true', () => {
    fc.assert(
      fc.property(validHost, validPort, (host: string, port: number) => {
        const result = buildIntrospectionUrl(host, port, true);
        expect(result.startsWith('https://')).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('buildIntrospectionUrl uses http:// when tls is false', () => {
    fc.assert(
      fc.property(validHost, validPort, (host: string, port: number) => {
        const result = buildIntrospectionUrl(host, port, false);
        expect(result.startsWith('http://')).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});

// Feature: lumen-wiring-audit, Property 2: URL path construction
// **Validates: Requirements 2.5, 2.6, 2.7**

describe('Property 2: URL path construction', () => {
  it('introspection URL equals base URL + /api/introspection for any TLS flag', () => {
    fc.assert(
      fc.property(validHost, validPort, fc.boolean(), (host: string, port: number, tls: boolean) => {
        const base = buildBaseUrl(host, port, tls);
        const introspection = buildIntrospectionUrl(host, port, tls);
        expect(introspection).toBe(`${base}/api/introspection`);
      }),
      { numRuns: 100 },
    );
  });

  it('WebSocket URL contains /ws/client?token={jwt} for any TLS flag', () => {
    fc.assert(
      fc.property(
        validHost,
        validPort,
        validToken,
        fc.boolean(),
        (host: string, port: number, token: string, tls: boolean) => {
          const result = buildWsUrl(host, port, token, tls);
          expect(result).toContain(`/ws/client?token=${token}`);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('auth URL equals base URL + given path for any TLS flag', () => {
    fc.assert(
      fc.property(
        validHost,
        validPort,
        validPath,
        fc.boolean(),
        (host: string, port: number, path: string, tls: boolean) => {
          const base = buildBaseUrl(host, port, tls);
          const authUrl = buildAuthUrl(host, port, path, tls);
          expect(authUrl).toBe(`${base}${path}`);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('auth URL works for /api/user/login and /api/user/register paths', () => {
    fc.assert(
      fc.property(
        validHost,
        validPort,
        fc.boolean(),
        fc.constantFrom('/api/user/login', '/api/user/register'),
        (host: string, port: number, tls: boolean, path: string) => {
          const base = buildBaseUrl(host, port, tls);
          const authUrl = buildAuthUrl(host, port, path, tls);
          expect(authUrl).toBe(`${base}${path}`);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// Feature: pool-data-gui, Property 8: URL builder round-trip
// Feature: pool-data-gui, Property 9: URL builder TLS scheme
// **Validates: Requirements 3.1, 3.3, 3.4**

/**
 * Arbitrary for a valid poolId: non-empty alphanumeric string (no slashes).
 */
const validPoolId: fc.Arbitrary<string> = fc
  .array(
    fc.mapToConstant(
      { num: 26, build: (v) => String.fromCharCode(97 + v) }, // a-z
      { num: 26, build: (v) => String.fromCharCode(65 + v) }, // A-Z
      { num: 10, build: (v) => String.fromCharCode(48 + v) }, // 0-9
      { num: 2, build: (v) => ['-', '_'][v] },
    ),
    { minLength: 1, maxLength: 36 },
  )
  .map((chars) => chars.join(''));

/**
 * Arbitrary for a hostname that always contains at least one letter per segment,
 * preventing the URL parser from interpreting any segment as a numeric IPv4 octet.
 */
const validHostWithLetter: fc.Arbitrary<string> = fc
  .array(
    fc.tuple(
      fc.mapToConstant({ num: 26, build: (v) => String.fromCharCode(97 + v) }), // leading letter
      fc.array(
        fc.mapToConstant(
          { num: 26, build: (v) => String.fromCharCode(97 + v) },
          { num: 10, build: (v) => String.fromCharCode(48 + v) },
        ),
        { minLength: 0, maxLength: 11 },
      ),
    ).map(([first, rest]) => first + rest.join('')),
    { minLength: 1, maxLength: 4 },
  )
  .map((segments) => segments.join('.'));

describe('Property 8: URL builder round-trip', () => {
  it('parsing buildPoolDataUrl with URL constructor yields same hostname, port, and pathname', () => {
    fc.assert(
      fc.property(
        validHostWithLetter,
        validPort,
        validPoolId,
        fc.boolean(),
        (host: string, port: number, poolId: string, tls: boolean) => {
          const urlStr = buildPoolDataUrl(host, port, poolId, tls);
          const parsed = new URL(urlStr);
          expect(parsed.hostname).toBe(host);
          expect(Number(parsed.port)).toBe(port);
          expect(parsed.pathname).toBe(`/api/db/${poolId}`);
          expect(parsed.pathname.startsWith('/api/db/')).toBe(true);
          expect(parsed.pathname.slice('/api/db/'.length)).toBe(poolId);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('Property 9: URL builder TLS scheme', () => {
  it('buildPoolDataUrl uses https:// when tls=true', () => {
    fc.assert(
      fc.property(
        validHost,
        validPort,
        validPoolId,
        (host: string, port: number, poolId: string) => {
          const result = buildPoolDataUrl(host, port, poolId, true);
          expect(result.startsWith('https://')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('buildPoolDataUrl uses http:// when tls=false', () => {
    fc.assert(
      fc.property(
        validHost,
        validPort,
        validPoolId,
        (host: string, port: number, poolId: string) => {
          const result = buildPoolDataUrl(host, port, poolId, false);
          expect(result.startsWith('http://')).toBe(true);
          expect(result.startsWith('https://')).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('buildPoolDataUrl uses http:// when tls is omitted', () => {
    fc.assert(
      fc.property(
        validHost,
        validPort,
        validPoolId,
        (host: string, port: number, poolId: string) => {
          const result = buildPoolDataUrl(host, port, poolId);
          expect(result.startsWith('http://')).toBe(true);
          expect(result.startsWith('https://')).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});
