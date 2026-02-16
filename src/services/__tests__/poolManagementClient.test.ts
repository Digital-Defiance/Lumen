import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoolManagementClient } from '../poolManagementClient';
import type { IAuthService } from '../authService';
import { AuthError, ForbiddenError } from '../apiErrors';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const HOST = 'node1.example.com';
const PORT = 8080;
const TOKEN = 'test-jwt-token';
const POOL_ID = 'pool-abc';
const MEMBER_ID = 'member-xyz';

function mockAuthService(overrides: Partial<IAuthService> = {}): IAuthService {
  return {
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    getToken: vi.fn().mockReturnValue(TOKEN),
    getMemberId: vi.fn().mockReturnValue('member-1'),
    getMemberType: vi.fn().mockReturnValue('Admin'),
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

function ok<T>(data: T) {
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
// Sample data
// ---------------------------------------------------------------------------

const POOL_INFO = {
  poolId: POOL_ID,
  name: 'My Pool',
  encrypted: true,
  publicRead: false,
  publicWrite: false,
};

const ACL_ENTRY = { memberId: MEMBER_ID, permissions: ['Read' as const, 'Write' as const] };

const CREATE_REQUEST = {
  name: 'My Pool',
  encrypted: true,
  publicRead: false,
  publicWrite: false,
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('PoolManagementClient', () => {
  // ── createPool ─────────────────────────────────────────────────────────────

  describe('createPool', () => {
    it('calls POST /api/pools with request body', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(POOL_INFO)));
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT);
      const result = await client.createPool(CREATE_REQUEST);
      expect(result).toEqual(POOL_INFO);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/pools`);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body)).toEqual(CREATE_REQUEST);
    });
  });

  // ── deletePool ─────────────────────────────────────────────────────────────

  describe('deletePool', () => {
    it('calls DELETE /api/pools/:poolId', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(null)));
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT);
      await client.deletePool(POOL_ID);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/pools/${POOL_ID}`);
      expect(init.method).toBe('DELETE');
    });
  });

  // ── getAcl ─────────────────────────────────────────────────────────────────

  describe('getAcl', () => {
    it('calls GET /api/pools/:poolId/acl', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok([ACL_ENTRY])));
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT);
      const result = await client.getAcl(POOL_ID);
      expect(result).toEqual([ACL_ENTRY]);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/pools/${POOL_ID}/acl`);
      expect(init.method).toBe('GET');
    });
  });

  // ── addAclEntry ────────────────────────────────────────────────────────────

  describe('addAclEntry', () => {
    it('calls POST /api/pools/:poolId/acl with entry body', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(null)));
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT);
      await client.addAclEntry(POOL_ID, ACL_ENTRY);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/pools/${POOL_ID}/acl`);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body)).toEqual(ACL_ENTRY);
    });
  });

  // ── updateAclEntry ─────────────────────────────────────────────────────────

  describe('updateAclEntry', () => {
    it('calls PUT /api/pools/:poolId/acl/:memberId with entry body', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(null)));
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT);
      await client.updateAclEntry(POOL_ID, ACL_ENTRY);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/pools/${POOL_ID}/acl/${MEMBER_ID}`);
      expect(init.method).toBe('PUT');
      expect(JSON.parse(init.body)).toEqual(ACL_ENTRY);
    });
  });

  // ── removeAclEntry ─────────────────────────────────────────────────────────

  describe('removeAclEntry', () => {
    it('calls DELETE /api/pools/:poolId/acl/:memberId', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(null)));
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT);
      await client.removeAclEntry(POOL_ID, MEMBER_ID);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/pools/${POOL_ID}/acl/${MEMBER_ID}`);
      expect(init.method).toBe('DELETE');
    });
  });

  // ── Auth header ────────────────────────────────────────────────────────────

  describe('Bearer token attachment', () => {
    it('attaches Authorization header on every request', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok([ACL_ENTRY])));
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT);
      await client.getAcl(POOL_ID);
      const [, init] = fetchMock.mock.calls[0];
      expect(init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    });
  });

  // ── 401 retry flow ─────────────────────────────────────────────────────────

  describe('401 retry flow', () => {
    it('refreshes token and retries on 401, returning data on success', async () => {
      const auth = mockAuthService();
      fetchMock
        .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Token expired' }))
        .mockResolvedValueOnce(jsonResponse(200, ok([ACL_ENTRY])));

      const client = new PoolManagementClient(auth, HOST, PORT);
      const result = await client.getAcl(POOL_ID);

      expect(auth.refreshToken).toHaveBeenCalledOnce();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result).toEqual([ACL_ENTRY]);
    });

    it('throws AuthError when refreshToken returns false', async () => {
      const auth = mockAuthService({ refreshToken: vi.fn().mockResolvedValue(false) });
      fetchMock.mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Expired' }));

      const client = new PoolManagementClient(auth, HOST, PORT);
      await expect(client.getAcl(POOL_ID)).rejects.toThrow(AuthError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('throws AuthError when retry also returns 401', async () => {
      const auth = mockAuthService();
      fetchMock
        .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Expired' }))
        .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Still expired' }));

      const client = new PoolManagementClient(auth, HOST, PORT);
      await expect(client.getAcl(POOL_ID)).rejects.toThrow(AuthError);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  // ── 403 propagation ────────────────────────────────────────────────────────

  describe('403 propagates ForbiddenError', () => {
    it('throws ForbiddenError on 403 response', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(403, { success: false, message: 'Access denied' }),
      );
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT);
      await expect(client.getAcl(POOL_ID)).rejects.toThrow(ForbiddenError);
    });

    it('does not retry on 403', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(403, { success: false, message: 'Access denied' }),
      );
      const auth = mockAuthService();
      const client = new PoolManagementClient(auth, HOST, PORT);
      await expect(client.createPool(CREATE_REQUEST)).rejects.toThrow(ForbiddenError);
      expect(auth.refreshToken).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  // ── TLS support ────────────────────────────────────────────────────────────

  describe('TLS support', () => {
    it('uses https when tls=true', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok([ACL_ENTRY])));
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT, true);
      await client.getAcl(POOL_ID);
      const [url] = fetchMock.mock.calls[0];
      expect(url).toMatch(/^https:\/\//);
    });

    it('uses http when tls is omitted', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok([ACL_ENTRY])));
      const client = new PoolManagementClient(mockAuthService(), HOST, PORT);
      await client.getAcl(POOL_ID);
      const [url] = fetchMock.mock.calls[0];
      expect(url).toMatch(/^http:\/\//);
    });
  });
});
