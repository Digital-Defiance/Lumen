import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoolDataClient } from '../poolDataClient';
import type { IAuthService } from '../authService';
import { AuthError, ForbiddenError } from '../apiErrors';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const HOST = 'node1.example.com';
const PORT = 8080;
const TOKEN = 'test-jwt-token';
const POOL_ID = 'pool-abc';
const COLLECTION = 'users';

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

const DOC = { _id: 'doc-1', name: 'Alice', age: 30 };
const FIND_RESULT = { documents: [DOC], total: 1, limit: 20, skip: 0 };
const INDEX_INFO = { name: 'name_1', key: { name: 1 as const }, unique: false };

// ---------------------------------------------------------------------------
// Query methods
// ---------------------------------------------------------------------------

describe('PoolDataClient', () => {
  describe('findDocuments', () => {
    it('calls GET /api/db/:poolId/:collection with query params', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(FIND_RESULT)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.findDocuments(POOL_ID, COLLECTION, { filter: {}, limit: 20, skip: 0 });
      expect(result).toEqual(FIND_RESULT);
      const [url] = fetchMock.mock.calls[0];
      expect(url).toContain(`/api/db/${POOL_ID}/${COLLECTION}`);
      expect(url).toContain('filter=');
      expect(url).toContain('limit=20');
      expect(url).toContain('skip=0');
    });

    it('omits absent options from query string', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(FIND_RESULT)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.findDocuments(POOL_ID, COLLECTION, {});
      const [url] = fetchMock.mock.calls[0];
      expect(url).not.toContain('filter=');
      expect(url).not.toContain('limit=');
    });
  });

  describe('findById', () => {
    it('calls GET /api/db/:poolId/:collection/:id', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(DOC)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.findById(POOL_ID, COLLECTION, 'doc-1');
      expect(result).toEqual(DOC);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/${COLLECTION}/doc-1`);
      expect(init.method).toBe('GET');
    });
  });

  describe('countDocuments', () => {
    it('calls GET /api/db/:poolId/:collection/count with filter param', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(42)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.countDocuments(POOL_ID, COLLECTION, { age: { $gt: 18 } });
      expect(result).toBe(42);
      const [url] = fetchMock.mock.calls[0];
      expect(url).toContain(`/${POOL_ID}/${COLLECTION}/count`);
      expect(url).toContain('filter=');
    });
  });

  describe('distinctValues', () => {
    it('calls GET /api/db/:poolId/:collection/distinct/:field', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(['Alice', 'Bob'])));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.distinctValues(POOL_ID, COLLECTION, 'name');
      expect(result).toEqual(['Alice', 'Bob']);
      const [url] = fetchMock.mock.calls[0];
      expect(url).toContain(`/${POOL_ID}/${COLLECTION}/distinct/name`);
    });
  });

  describe('aggregate', () => {
    it('calls POST /api/db/:poolId/:collection/aggregate with pipeline body', async () => {
      const pipeline = [{ $match: { age: { $gt: 18 } } }];
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok([DOC])));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.aggregate(POOL_ID, COLLECTION, pipeline);
      expect(result).toEqual([DOC]);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toContain(`/${POOL_ID}/${COLLECTION}/aggregate`);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body)).toEqual(pipeline);
    });
  });

  // ── Write ────────────────────────────────────────────────────────────────

  describe('insertOne', () => {
    it('calls POST /api/db/:poolId/:collection with doc body', async () => {
      const newDoc = { name: 'Bob', age: 25 };
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok({ _id: 'doc-2', ...newDoc })));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.insertOne(POOL_ID, COLLECTION, newDoc);
      expect(result._id).toBe('doc-2');
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/${COLLECTION}`);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body)).toEqual(newDoc);
    });
  });

  describe('insertMany', () => {
    it('calls POST /api/db/:poolId/:collection/bulk with docs array', async () => {
      const docs = [{ name: 'C' }, { name: 'D' }];
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok([{ _id: 'x', name: 'C' }, { _id: 'y', name: 'D' }])));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.insertMany(POOL_ID, COLLECTION, docs);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toContain(`/${POOL_ID}/${COLLECTION}/bulk`);
      expect(init.method).toBe('POST');
    });
  });

  describe('replaceOne', () => {
    it('calls PUT /api/db/:poolId/:collection/:id with doc body', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(DOC)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.replaceOne(POOL_ID, COLLECTION, 'doc-1', DOC);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/${COLLECTION}/doc-1`);
      expect(init.method).toBe('PUT');
    });
  });

  describe('updateOne', () => {
    it('calls PATCH /api/db/:poolId/:collection/:id with update body', async () => {
      const update = { $set: { age: 31 } };
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(DOC)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.updateOne(POOL_ID, COLLECTION, 'doc-1', update);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/${COLLECTION}/doc-1`);
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(init.body)).toEqual(update);
    });
  });

  describe('updateMany', () => {
    it('calls PATCH /api/db/:poolId/:collection?filter=... with update body', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(3)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.updateMany(POOL_ID, COLLECTION, { active: true }, { $set: { flag: 1 } });
      expect(result).toBe(3);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toContain(`/${POOL_ID}/${COLLECTION}`);
      expect(url).toContain('filter=');
      expect(init.method).toBe('PATCH');
    });
  });

  describe('deleteOne', () => {
    it('calls DELETE /api/db/:poolId/:collection/:id', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(1)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.deleteOne(POOL_ID, COLLECTION, 'doc-1');
      expect(result).toBe(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/${COLLECTION}/doc-1`);
      expect(init.method).toBe('DELETE');
    });
  });

  describe('deleteMany', () => {
    it('calls DELETE /api/db/:poolId/:collection?filter=...', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(5)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.deleteMany(POOL_ID, COLLECTION, { age: { $lt: 18 } });
      expect(result).toBe(5);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toContain(`/${POOL_ID}/${COLLECTION}`);
      expect(url).toContain('filter=');
      expect(init.method).toBe('DELETE');
    });
  });

  // ── Collection management ────────────────────────────────────────────────

  describe('listCollections', () => {
    it('calls GET /api/db/:poolId/collections', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(['users', 'posts'])));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.listCollections(POOL_ID);
      expect(result).toEqual(['users', 'posts']);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/collections`);
      expect(init.method).toBe('GET');
    });
  });

  describe('createCollection', () => {
    it('calls POST /api/db/:poolId/collections with name body', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(null)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.createCollection(POOL_ID, 'new-col');
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/collections`);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body)).toEqual({ name: 'new-col' });
    });
  });

  describe('dropCollection', () => {
    it('calls DELETE /api/db/:poolId/collections/:name', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(null)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.dropCollection(POOL_ID, 'old-col');
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/collections/old-col`);
      expect(init.method).toBe('DELETE');
    });
  });

  // ── Index management ─────────────────────────────────────────────────────

  describe('listIndexes', () => {
    it('calls GET /api/db/:poolId/:collection/indexes', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok([INDEX_INFO])));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      const result = await client.listIndexes(POOL_ID, COLLECTION);
      expect(result).toEqual([INDEX_INFO]);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/${COLLECTION}/indexes`);
      expect(init.method).toBe('GET');
    });
  });

  describe('createIndex', () => {
    it('calls POST /api/db/:poolId/:collection/indexes with spec body', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(null)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.createIndex(POOL_ID, COLLECTION, INDEX_INFO);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/${COLLECTION}/indexes`);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body)).toEqual(INDEX_INFO);
    });
  });

  describe('dropIndex', () => {
    it('calls DELETE /api/db/:poolId/:collection/indexes/:name', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(null)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.dropIndex(POOL_ID, COLLECTION, 'name_1');
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`http://${HOST}:${PORT}/api/db/${POOL_ID}/${COLLECTION}/indexes/name_1`);
      expect(init.method).toBe('DELETE');
    });
  });

  // ── Auth header ──────────────────────────────────────────────────────────

  describe('Bearer token attachment', () => {
    it('attaches Authorization header on every request', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(FIND_RESULT)));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.findDocuments(POOL_ID, COLLECTION, {});
      const [, init] = fetchMock.mock.calls[0];
      expect(init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    });
  });

  // ── 401 retry flow ───────────────────────────────────────────────────────

  describe('401 retry flow', () => {
    it('refreshes token and retries on 401, returning data on success', async () => {
      const auth = mockAuthService();
      fetchMock
        .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Token expired' }))
        .mockResolvedValueOnce(jsonResponse(200, ok(FIND_RESULT)));

      const client = new PoolDataClient(auth, HOST, PORT);
      const result = await client.findDocuments(POOL_ID, COLLECTION, {});

      expect(auth.refreshToken).toHaveBeenCalledOnce();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result).toEqual(FIND_RESULT);
    });

    it('throws AuthError when refreshToken returns false', async () => {
      const auth = mockAuthService({ refreshToken: vi.fn().mockResolvedValue(false) });
      fetchMock.mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Expired' }));

      const client = new PoolDataClient(auth, HOST, PORT);
      await expect(client.findDocuments(POOL_ID, COLLECTION, {})).rejects.toThrow(AuthError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('throws AuthError when retry also returns 401', async () => {
      const auth = mockAuthService();
      fetchMock
        .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Expired' }))
        .mockResolvedValueOnce(jsonResponse(401, { success: false, message: 'Still expired' }));

      const client = new PoolDataClient(auth, HOST, PORT);
      await expect(client.findDocuments(POOL_ID, COLLECTION, {})).rejects.toThrow(AuthError);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  // ── 403 propagation ──────────────────────────────────────────────────────

  describe('403 propagates ForbiddenError', () => {
    it('throws ForbiddenError on 403 response', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(403, { success: false, message: 'Access denied' }),
      );
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await expect(client.findDocuments(POOL_ID, COLLECTION, {})).rejects.toThrow(ForbiddenError);
    });
  });

  // ── TLS ──────────────────────────────────────────────────────────────────

  describe('TLS support', () => {
    it('uses https when tls=true', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(['col'])));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT, true);
      await client.listCollections(POOL_ID);
      const [url] = fetchMock.mock.calls[0];
      expect(url).toMatch(/^https:\/\//);
    });

    it('uses http when tls is omitted', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, ok(['col'])));
      const client = new PoolDataClient(mockAuthService(), HOST, PORT);
      await client.listCollections(POOL_ID);
      const [url] = fetchMock.mock.calls[0];
      expect(url).toMatch(/^http:\/\//);
    });
  });
});
