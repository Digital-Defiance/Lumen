import type { IAuthService } from './authService';
import { parseEnvelope } from './apiEnvelope';
import { AuthError } from './apiErrors';
import { buildBaseUrl } from './urlBuilder';
import type {
  IPoolDataAdapter,
  FindResult,
  FindOptions,
  IndexInfo,
  IndexSpec,
  BsonDocument,
  FilterQuery,
  UpdateQuery,
} from './poolDataAdapter';

const TIMEOUT_MS = 10_000;

export class PoolDataClient implements IPoolDataAdapter {
  private readonly baseUrl: string;

  constructor(
    private readonly authService: IAuthService,
    host: string,
    port: number,
    tls?: boolean,
  ) {
    this.baseUrl = `${buildBaseUrl(host, port, tls)}/api/db`;
  }

  // ── Query ──────────────────────────────────────────────────────────────────

  findDocuments(
    poolId: string,
    collection: string,
    options: FindOptions<BsonDocument>,
  ): Promise<FindResult<BsonDocument>> {
    const params = new URLSearchParams();
    if (options.filter !== undefined) {
      params.set('filter', JSON.stringify(options.filter));
    }
    if (options.sort !== undefined) {
      params.set('sort', JSON.stringify(options.sort));
    }
    if (options.limit !== undefined) {
      params.set('limit', String(options.limit));
    }
    if (options.skip !== undefined) {
      params.set('skip', String(options.skip));
    }
    const qs = params.toString();
    const path = `/${poolId}/${collection}${qs ? `?${qs}` : ''}`;
    return this.requestWithRetry<FindResult<BsonDocument>>(() =>
      this.fetchWithAuth(path, 'GET'),
    );
  }

  findById(
    poolId: string,
    collection: string,
    id: string,
  ): Promise<BsonDocument | null> {
    return this.requestWithRetry<BsonDocument | null>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/${id}`, 'GET'),
    );
  }

  countDocuments(
    poolId: string,
    collection: string,
    filter: FilterQuery<BsonDocument>,
  ): Promise<number> {
    const params = new URLSearchParams();
    params.set('filter', JSON.stringify(filter));
    return this.requestWithRetry<number>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/count?${params.toString()}`, 'GET'),
    );
  }

  distinctValues(
    poolId: string,
    collection: string,
    field: string,
    filter?: FilterQuery<BsonDocument>,
  ): Promise<unknown[]> {
    const params = new URLSearchParams();
    if (filter !== undefined) {
      params.set('filter', JSON.stringify(filter));
    }
    const qs = params.toString();
    const path = `/${poolId}/${collection}/distinct/${field}${qs ? `?${qs}` : ''}`;
    return this.requestWithRetry<unknown[]>(() =>
      this.fetchWithAuth(path, 'GET'),
    );
  }

  aggregate(
    poolId: string,
    collection: string,
    pipeline: Record<string, unknown>[],
  ): Promise<BsonDocument[]> {
    return this.requestWithRetry<BsonDocument[]>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/aggregate`, 'POST', pipeline),
    );
  }

  // ── Write ──────────────────────────────────────────────────────────────────

  insertOne(
    poolId: string,
    collection: string,
    doc: Omit<BsonDocument, '_id'>,
  ): Promise<BsonDocument> {
    return this.requestWithRetry<BsonDocument>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}`, 'POST', doc),
    );
  }

  insertMany(
    poolId: string,
    collection: string,
    docs: Omit<BsonDocument, '_id'>[],
  ): Promise<BsonDocument[]> {
    return this.requestWithRetry<BsonDocument[]>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/bulk`, 'POST', docs),
    );
  }

  replaceOne(
    poolId: string,
    collection: string,
    id: string,
    doc: BsonDocument,
  ): Promise<BsonDocument> {
    return this.requestWithRetry<BsonDocument>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/${id}`, 'PUT', doc),
    );
  }

  updateOne(
    poolId: string,
    collection: string,
    id: string,
    update: UpdateQuery<BsonDocument>,
  ): Promise<BsonDocument> {
    return this.requestWithRetry<BsonDocument>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/${id}`, 'PATCH', update),
    );
  }

  updateMany(
    poolId: string,
    collection: string,
    filter: FilterQuery<BsonDocument>,
    update: UpdateQuery<BsonDocument>,
  ): Promise<number> {
    const params = new URLSearchParams();
    params.set('filter', JSON.stringify(filter));
    return this.requestWithRetry<number>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}?${params.toString()}`, 'PATCH', update),
    );
  }

  deleteOne(poolId: string, collection: string, id: string): Promise<number> {
    return this.requestWithRetry<number>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/${id}`, 'DELETE'),
    );
  }

  deleteMany(
    poolId: string,
    collection: string,
    filter: FilterQuery<BsonDocument>,
  ): Promise<number> {
    const params = new URLSearchParams();
    params.set('filter', JSON.stringify(filter));
    return this.requestWithRetry<number>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}?${params.toString()}`, 'DELETE'),
    );
  }

  // ── Collection management ──────────────────────────────────────────────────

  listCollections(poolId: string): Promise<string[]> {
    return this.requestWithRetry<string[]>(() =>
      this.fetchWithAuth(`/${poolId}/collections`, 'GET'),
    );
  }

  createCollection(poolId: string, name: string): Promise<void> {
    return this.requestWithRetry<void>(() =>
      this.fetchWithAuth(`/${poolId}/collections`, 'POST', { name }),
    );
  }

  dropCollection(poolId: string, name: string): Promise<void> {
    return this.requestWithRetry<void>(() =>
      this.fetchWithAuth(`/${poolId}/collections/${name}`, 'DELETE'),
    );
  }

  // ── Index management ───────────────────────────────────────────────────────

  listIndexes(poolId: string, collection: string): Promise<IndexInfo[]> {
    return this.requestWithRetry<IndexInfo[]>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/indexes`, 'GET'),
    );
  }

  createIndex(poolId: string, collection: string, spec: IndexSpec): Promise<void> {
    return this.requestWithRetry<void>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/indexes`, 'POST', spec),
    );
  }

  dropIndex(poolId: string, collection: string, name: string): Promise<void> {
    return this.requestWithRetry<void>(() =>
      this.fetchWithAuth(`/${poolId}/${collection}/indexes/${name}`, 'DELETE'),
    );
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private async requestWithRetry<T>(doRequest: () => Promise<Response>): Promise<T> {
    const response = await doRequest();

    if (response.status === 401) {
      const refreshed = await this.authService.refreshToken();
      if (!refreshed) {
        throw new AuthError('Authentication failed after token refresh');
      }
      const retryResponse = await doRequest();
      if (retryResponse.status === 401) {
        throw new AuthError('Authentication failed after retry');
      }
      return parseEnvelope<T>(retryResponse);
    }

    return parseEnvelope<T>(response);
  }

  private async fetchWithAuth(
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    body?: unknown,
  ): Promise<Response> {
    const token = this.authService.getToken();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
