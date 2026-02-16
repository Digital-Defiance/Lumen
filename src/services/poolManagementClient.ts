import type { IAuthService } from './authService';
import { parseEnvelope } from './apiEnvelope';
import { AuthError } from './apiErrors';
import { buildPoolManagementUrl } from './urlBuilder';
import type {
  IPoolManagementAdapter,
  IPoolCreateRequest,
  AclEntry,
} from './poolManagementAdapter';
import type { IPoolInfo } from '../types/lumen';

const TIMEOUT_MS = 10_000;

export class PoolManagementClient implements IPoolManagementAdapter {
  private readonly baseUrl: string;

  constructor(
    private readonly authService: IAuthService,
    host: string,
    port: number,
    tls?: boolean,
  ) {
    this.baseUrl = buildPoolManagementUrl(host, port, tls);
  }

  createPool(request: IPoolCreateRequest): Promise<IPoolInfo> {
    return this.requestWithRetry<IPoolInfo>(() =>
      this.fetchWithAuth('', 'POST', request),
    );
  }

  deletePool(poolId: string): Promise<void> {
    return this.requestWithRetry<void>(() =>
      this.fetchWithAuth(`/${poolId}`, 'DELETE'),
    );
  }

  getAcl(poolId: string): Promise<AclEntry[]> {
    return this.requestWithRetry<AclEntry[]>(() =>
      this.fetchWithAuth(`/${poolId}/acl`, 'GET'),
    );
  }

  addAclEntry(poolId: string, entry: AclEntry): Promise<void> {
    return this.requestWithRetry<void>(() =>
      this.fetchWithAuth(`/${poolId}/acl`, 'POST', entry),
    );
  }

  updateAclEntry(poolId: string, entry: AclEntry): Promise<void> {
    return this.requestWithRetry<void>(() =>
      this.fetchWithAuth(`/${poolId}/acl/${entry.memberId}`, 'PUT', entry),
    );
  }

  removeAclEntry(poolId: string, memberId: string): Promise<void> {
    return this.requestWithRetry<void>(() =>
      this.fetchWithAuth(`/${poolId}/acl/${memberId}`, 'DELETE'),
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
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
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
