import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IntrospectionClient } from '../introspectionClient';
import type { IAuthService } from '../authService';
import { AuthError, ForbiddenError } from '../apiErrors';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const HOST = 'node1.example.com';
const PORT = 8080;
const TOKEN = 'test-jwt-token';

function mockAuthService(overrides: Partial<IAuthService> = {}): IAuthService {
  return {
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    getToken: vi.fn().mockReturnValue(TOKEN),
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
  return { success: true, message: 'ok', data };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Mock response data
// ---------------------------------------------------------------------------

const STATUS_DATA = {
  nodeId: 'node-abc',
  healthy: true,
  uptime: 86400,
  version: '1.0.0',
  capabilities: ['storage', 'compute'],
  partitionMode: false,
};

const PEERS_DATA = {
  localNodeId: 'node-abc',
  peers: [
    { nodeId: 'peer-1', connected: true, lastSeen: '2025-01-01T00:00:00Z', latencyMs: 12 },
  ],
  totalConnected: 1,
};

const POOLS_DATA = [
  {
    poolId: 'pool-1',
    blockCount: 100,
    totalSize: 1024,
    memberCount: 3,
    encrypted: true,
    publicRead: false,
    publicWrite: false,
    hostingNodes: ['node-abc'],
  },
];

const POOL_DETAIL_DATA = {
  ...POOLS_DATA[0],
  owner: 'member-1',
  aclSummary: {
    memberCount: 3,
    adminCount: 1,
    publicRead: false,
    publicWrite: false,
    currentUserPermissions: ['read', 'write'],
  },
};

const STATS_DATA = {
  totalCapacity: 1_000_000,
  currentUsage: 500_000,
  availableSpace: 500_000,
  blockCounts: { data: 100, parity: 50 },
  totalBlocks: 150,
};

const ENERGY_DATA = {
  memberId: 'member-1',
  balance: 1000,
  availableBalance: 800,
  earned: 1200,
  spent: 200,
  reserved: 200,
};

const DISCOVER_DATA = {
  pools: POOLS_DATA,
  queriedPeers: ['peer-1'],
  unreachablePeers: [],
  timestamp: '2025-01-01T00:00:00Z',
};

// ---------------------------------------------------------------------------
// Endpoint tests — Requirements 4.1, 4.2
// ---------------------------------------------------------------------------

describe('IntrospectionClient', () => {
  describe('getStatus', () => {
    it('returns typed INodeStatus from the status endpoint', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(STATUS_DATA)));
      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      const result = await client.getStatus();
      expect(result).toEqual(STATUS_DATA);
      expect(fetchMock).toHaveBeenCalledWith(
        `http://${HOST}:${PORT}/api/introspection/status`,
        expect.objectContaining({ method: 'GET' }),
      );
    });
  });

  describe('getPeers', () => {
    it('returns typed INetworkTopology from the peers endpoint', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(PEERS_DATA)));
      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      const result = await client.getPeers();
      expect(result).toEqual(PEERS_DATA);
    });
  });

  describe('getPools', () => {
    it('returns typed IPoolInfo[] from the pools endpoint', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(POOLS_DATA)));
      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      const result = await client.getPools();
      expect(result).toEqual(POOLS_DATA);
    });
  });

  describe('getPoolDetail', () => {
    it('returns typed IPoolDetail for a given poolId', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(POOL_DETAIL_DATA)));
      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      const result = await client.getPoolDetail('pool-1');
      expect(result).toEqual(POOL_DETAIL_DATA);
      expect(fetchMock).toHaveBeenCalledWith(
        `http://${HOST}:${PORT}/api/introspection/pools/pool-1`,
        expect.objectContaining({ method: 'GET' }),
      );
    });
  });

  describe('getStats', () => {
    it('returns typed IBlockStoreStats from the stats endpoint', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(STATS_DATA)));
      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      const result = await client.getStats();
      expect(result).toEqual(STATS_DATA);
    });
  });

  describe('getEnergy', () => {
    it('returns typed IEnergyAccountStatus from the energy endpoint', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(ENERGY_DATA)));
      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      const result = await client.getEnergy();
      expect(result).toEqual(ENERGY_DATA);
      expect(fetchMock).toHaveBeenCalledWith(
        `http://${HOST}:${PORT}/api/introspection/energy`,
        expect.objectContaining({ method: 'GET' }),
      );
    });
  });

  describe('getEnergyForMember', () => {
    it('returns typed IEnergyAccountStatus for a specific memberId', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(ENERGY_DATA)));
      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      const result = await client.getEnergyForMember('member-1');
      expect(result).toEqual(ENERGY_DATA);
      expect(fetchMock).toHaveBeenCalledWith(
        `http://${HOST}:${PORT}/api/introspection/energy/member-1`,
        expect.objectContaining({ method: 'GET' }),
      );
    });
  });

  describe('discoverPools', () => {
    it('returns typed IPoolDiscoveryResult via POST', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(DISCOVER_DATA)));
      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      const result = await client.discoverPools();
      expect(result).toEqual(DISCOVER_DATA);
      expect(fetchMock).toHaveBeenCalledWith(
        `http://${HOST}:${PORT}/api/introspection/discover-pools`,
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  // ---------------------------------------------------------------------------
  // Bearer token attachment — Requirements 2.4
  // ---------------------------------------------------------------------------

  describe('Bearer token attachment', () => {
    it('attaches Authorization header with the token from AuthService', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(STATUS_DATA)));
      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      await client.getStatus();

      const [, init] = fetchMock.mock.calls[0];
      expect(init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    });
  });

  // ---------------------------------------------------------------------------
  // 401 retry flow — Requirements 3.2
  // ---------------------------------------------------------------------------

  describe('401 triggers re-auth and retry', () => {
    it('refreshes token and retries on 401, returning data on success', async () => {
      const auth = mockAuthService();
      fetchMock
        .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Token expired' }))
        .mockResolvedValueOnce(jsonResponse(200, successEnvelope(STATUS_DATA)));

      const client = new IntrospectionClient(auth, HOST, PORT);
      const result = await client.getStatus();

      expect(auth.refreshToken).toHaveBeenCalledOnce();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result).toEqual(STATUS_DATA);
    });

    it('throws AuthError when refreshToken returns false', async () => {
      const auth = mockAuthService({
        refreshToken: vi.fn().mockResolvedValue(false),
      });
      fetchMock.mockResolvedValueOnce(
        jsonResponse(401, { success: false, message: 'Token expired' }),
      );

      const client = new IntrospectionClient(auth, HOST, PORT);
      await expect(client.getStatus()).rejects.toThrow(AuthError);
      expect(auth.refreshToken).toHaveBeenCalledOnce();
      // Should NOT retry fetch after failed refresh
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('throws AuthError when retry also returns 401', async () => {
      const auth = mockAuthService();
      fetchMock
        .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Token expired' }))
        .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Still expired' }));

      const client = new IntrospectionClient(auth, HOST, PORT);
      await expect(client.getStatus()).rejects.toThrow(AuthError);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  // ---------------------------------------------------------------------------
  // 403 propagates ForbiddenError — Requirements 4.3
  // ---------------------------------------------------------------------------

  describe('403 propagates ForbiddenError', () => {
    it('throws ForbiddenError for admin-only endpoints', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(403, { success: false, message: 'Admin access required' }),
      );

      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      const err = await client.getPeers().catch((e) => e);

      expect(err).toBeInstanceOf(ForbiddenError);
      expect(err.message).toBe('Admin access required');
    });

    it('throws ForbiddenError for stats endpoint with User token', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(403, { success: false, message: 'Access denied' }),
      );

      const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
      await expect(client.getStats()).rejects.toThrow(ForbiddenError);
    });
  });
});

// ---------------------------------------------------------------------------
// Branded interface validation rejects malformed data — Requirements 4.3
// ---------------------------------------------------------------------------

describe('Branded interface validation in responses', () => {
  it('getStatus rejects response missing nodeId', async () => {
    const badData = { healthy: true, uptime: 100, version: '1.0', capabilities: [], partitionMode: false };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(badData)));
    const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
    await expect(client.getStatus()).rejects.toThrow(/Invalid.*INodeStatus/);
  });

  it('getPeers rejects response missing localNodeId', async () => {
    const badData = { peers: [], totalConnected: 0 };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(badData)));
    const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
    await expect(client.getPeers()).rejects.toThrow(/Invalid.*INetworkTopology/);
  });

  it('getStats rejects response with wrong type for totalCapacity', async () => {
    const badData = { ...STATS_DATA, totalCapacity: 'not-a-number' };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(badData)));
    const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
    await expect(client.getStats()).rejects.toThrow(/Invalid.*IBlockStoreStats/);
  });

  it('getEnergy rejects response missing memberId', async () => {
    const { memberId: _, ...badData } = ENERGY_DATA;
    fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(badData)));
    const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
    await expect(client.getEnergy()).rejects.toThrow(/Invalid.*IEnergyAccountStatus/);
  });

  it('discoverPools rejects response missing timestamp', async () => {
    const { timestamp: _, ...badData } = DISCOVER_DATA;
    fetchMock.mockResolvedValueOnce(jsonResponse(200, successEnvelope(badData)));
    const client = new IntrospectionClient(mockAuthService(), HOST, PORT);
    await expect(client.discoverPools()).rejects.toThrow(/Invalid.*IPoolDiscoveryResult/);
  });
});
