import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { IntrospectionClient } from '../introspectionClient';
import type { IAuthService } from '../authService';
import { AuthError } from '../apiErrors';

// Feature: lumen-wiring-audit, Property 7: 401 retry with token refresh
// Feature: lumen-wiring-audit, Property 8: Introspection endpoint path and method compliance
// Feature: lumen-wiring-audit, Property 9: Bearer auth on all introspection requests
// **Validates: Requirements 3.8, 4.1–4.10**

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

const validToken: fc.Arbitrary<string> = fc
  .stringMatching(/^[A-Za-z0-9._-]{10,60}$/)
  .filter((s) => s.length >= 10);

const validPoolId: fc.Arbitrary<string> = fc.uuid();
const validMemberId: fc.Arbitrary<string> = fc.uuid();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mockAuthService(token: string, overrides: Partial<IAuthService> = {}): IAuthService {
  return {
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    getToken: vi.fn().mockReturnValue(token),
    getMemberId: vi.fn().mockReturnValue('member-1'),
    getMemberType: vi.fn().mockReturnValue('User'),
    onTokenRefreshed: vi.fn().mockReturnValue(() => {}),
    refreshToken: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function successEnvelope<T>(data: T) {
  return { success: true, message: 'OK', data };
}

/** Minimal valid data stubs for each endpoint so parseEnvelope succeeds. */
const STUB_DATA: Record<string, unknown> = {
  status: { nodeId: 'n1', healthy: true, uptime: 1, version: '1.0', capabilities: [], partitionMode: false },
  peers: { localNodeId: 'n1', peers: [], totalConnected: 0 },
  pools: [{ poolId: 'p1', blockCount: 0, totalSize: 0, memberCount: 1, encrypted: false, publicRead: false, publicWrite: false, hostingNodes: [] }],
  poolDetail: { poolId: 'p1', blockCount: 0, totalSize: 0, memberCount: 1, encrypted: false, publicRead: false, publicWrite: false, hostingNodes: [], owner: 'm1', aclSummary: { memberCount: 1, adminCount: 1, publicRead: false, publicWrite: false, currentUserPermissions: [] } },
  stats: { totalCapacity: 1000, currentUsage: 500, availableSpace: 500, blockCounts: { data: 10, parity: 5 }, totalBlocks: 15 },
  energy: { memberId: 'm1', balance: 100, availableBalance: 80, earned: 120, spent: 20, reserved: 20 },
  discover: { pools: [], queriedPeers: [], unreachablePeers: [], timestamp: '2025-01-01T00:00:00Z' },
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
});


// ---------------------------------------------------------------------------
// Property 7: 401 retry with token refresh
// Feature: lumen-wiring-audit, Property 7: 401 retry with token refresh
// **Validates: Requirements 3.8, 4.10**
// ---------------------------------------------------------------------------

describe('Property 7: 401 retry with token refresh', () => {
  it('on 401, calls refreshToken and retries exactly once; success on retry returns data', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validToken,
        async (host, port, token) => {
          fetchMock.mockReset();
          const auth = mockAuthService(token);

          // First call: 401, second call: success
          fetchMock
            .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Expired' }))
            .mockResolvedValueOnce(jsonResponse(200, successEnvelope(STUB_DATA.status)));

          const client = new IntrospectionClient(auth, host, port);
          const result = await client.getStatus();

          expect(auth.refreshToken).toHaveBeenCalledOnce();
          expect(fetchMock).toHaveBeenCalledTimes(2);
          expect(result).toEqual(STUB_DATA.status);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('on double 401, throws AuthError after single retry', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validToken,
        async (host, port, token) => {
          fetchMock.mockReset();
          const auth = mockAuthService(token);

          fetchMock
            .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Expired' }))
            .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Still expired' }));

          const client = new IntrospectionClient(auth, host, port);
          await expect(client.getStatus()).rejects.toThrow(AuthError);
          expect(auth.refreshToken).toHaveBeenCalledOnce();
          expect(fetchMock).toHaveBeenCalledTimes(2);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('when refreshToken returns false, throws AuthError without retrying fetch', async () => {
    await fc.assert(
      fc.asyncProperty(
        validHost,
        validPort,
        validToken,
        async (host, port, token) => {
          fetchMock.mockReset();
          const auth = mockAuthService(token, {
            refreshToken: vi.fn().mockResolvedValue(false),
          });

          fetchMock.mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Expired' }));

          const client = new IntrospectionClient(auth, host, port);
          await expect(client.getStatus()).rejects.toThrow(AuthError);
          expect(auth.refreshToken).toHaveBeenCalledOnce();
          expect(fetchMock).toHaveBeenCalledTimes(1);
        },
      ),
      { numRuns: 100 },
    );
  });
});


// ---------------------------------------------------------------------------
// Property 8: Introspection endpoint path and method compliance
// Feature: lumen-wiring-audit, Property 8: Introspection endpoint path and method compliance
// **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8**
// ---------------------------------------------------------------------------

describe('Property 8: Introspection endpoint path and method compliance', () => {
  /**
   * Table-driven: each entry maps a client method to its expected HTTP method and path suffix.
   * For methods that take an argument (getPoolDetail, getEnergyForMember), we supply a
   * generated value and include it in the expected path.
   */
  const endpointTable: Array<{
    name: string;
    method: 'GET' | 'POST';
    pathSuffix: string;
    stubKey: string;
    call: (client: IntrospectionClient, arg?: string) => Promise<unknown>;
    needsArg?: boolean;
  }> = [
    { name: 'getStatus', method: 'GET', pathSuffix: '/status', stubKey: 'status', call: (c) => c.getStatus() },
    { name: 'getPeers', method: 'GET', pathSuffix: '/peers', stubKey: 'peers', call: (c) => c.getPeers() },
    { name: 'getPools', method: 'GET', pathSuffix: '/pools', stubKey: 'pools', call: (c) => c.getPools() },
    { name: 'getPoolDetail', method: 'GET', pathSuffix: '/pools/', stubKey: 'poolDetail', call: (c, arg) => c.getPoolDetail(arg!), needsArg: true },
    { name: 'getStats', method: 'GET', pathSuffix: '/stats', stubKey: 'stats', call: (c) => c.getStats() },
    { name: 'getEnergy', method: 'GET', pathSuffix: '/energy', stubKey: 'energy', call: (c) => c.getEnergy() },
    { name: 'getEnergyForMember', method: 'GET', pathSuffix: '/energy/', stubKey: 'energy', call: (c, arg) => c.getEnergyForMember(arg!), needsArg: true },
    { name: 'discoverPools', method: 'POST', pathSuffix: '/discover-pools', stubKey: 'discover', call: (c) => c.discoverPools() },
  ];

  for (const entry of endpointTable) {
    it(`${entry.name} uses ${entry.method} on /api/introspection${entry.pathSuffix}${entry.needsArg ? '{id}' : ''}`, async () => {
      const argGen = entry.name === 'getPoolDetail' ? validPoolId : validMemberId;

      await fc.assert(
        fc.asyncProperty(
          validHost,
          validPort,
          validToken,
          fc.boolean(),
          entry.needsArg ? argGen : fc.constant('unused'),
          async (host, port, token, tls, arg) => {
            fetchMock.mockReset();
            const auth = mockAuthService(token);
            fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(STUB_DATA[entry.stubKey])));

            const client = new IntrospectionClient(auth, host, port, tls);
            await entry.call(client, arg);

            const [url, init] = fetchMock.mock.calls[0];
            const scheme = tls ? 'https' : 'http';
            const expectedBase = `${scheme}://${host}:${port}/api/introspection`;

            if (entry.needsArg) {
              expect(url).toBe(`${expectedBase}${entry.pathSuffix}${arg}`);
            } else {
              expect(url).toBe(`${expectedBase}${entry.pathSuffix}`);
            }
            expect(init.method).toBe(entry.method);
          },
        ),
        { numRuns: 100 },
      );
    });
  }
});


// ---------------------------------------------------------------------------
// Property 9: Bearer auth on all introspection requests
// Feature: lumen-wiring-audit, Property 9: Bearer auth on all introspection requests
// **Validates: Requirements 4.9**
// ---------------------------------------------------------------------------

describe('Property 9: Bearer auth on all introspection requests', () => {
  /** All client methods that issue requests. */
  const methods: Array<{
    name: string;
    stubKey: string;
    call: (client: IntrospectionClient) => Promise<unknown>;
  }> = [
    { name: 'getStatus', stubKey: 'status', call: (c) => c.getStatus() },
    { name: 'getPeers', stubKey: 'peers', call: (c) => c.getPeers() },
    { name: 'getPools', stubKey: 'pools', call: (c) => c.getPools() },
    { name: 'getPoolDetail', stubKey: 'poolDetail', call: (c) => c.getPoolDetail('pool-1') },
    { name: 'getStats', stubKey: 'stats', call: (c) => c.getStats() },
    { name: 'getEnergy', stubKey: 'energy', call: (c) => c.getEnergy() },
    { name: 'getEnergyForMember', stubKey: 'energy', call: (c) => c.getEnergyForMember('m1') },
    { name: 'discoverPools', stubKey: 'discover', call: (c) => c.discoverPools() },
  ];

  for (const entry of methods) {
    it(`${entry.name} includes Authorization: Bearer {token} header`, async () => {
      await fc.assert(
        fc.asyncProperty(
          validHost,
          validPort,
          validToken,
          async (host, port, token) => {
            fetchMock.mockReset();
            const auth = mockAuthService(token);
            fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(STUB_DATA[entry.stubKey])));

            const client = new IntrospectionClient(auth, host, port);
            await entry.call(client);

            const [, init] = fetchMock.mock.calls[0];
            expect(init.headers.Authorization).toBe(`Bearer ${token}`);
          },
        ),
        { numRuns: 100 },
      );
    });
  }
});
