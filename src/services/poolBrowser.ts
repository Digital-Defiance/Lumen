import { ConnectionConfig, StoragePool } from '../types/connection';
import type { IAuthService } from './authService';
import { buildIntrospectionUrl } from './urlBuilder';
import { parseEnvelope } from './apiEnvelope';
import type { IPoolInfo } from '../types/lumen';

export interface IPoolBrowser {
  listPools(config: ConnectionConfig): Promise<StoragePool[]>;
}

const TIMEOUT_MS = 10_000;

/**
 * Fetches pools from the Lumen introspection API using JWT Bearer auth.
 *
 * Requires an IAuthService to provide the current token.
 * Maps IPoolInfo[] from the API to StoragePool[] for the connection tree.
 */
export class PoolBrowser implements IPoolBrowser {
  constructor(private readonly authService: IAuthService) {}

  async listPools(config: ConnectionConfig): Promise<StoragePool[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const url = `${buildIntrospectionUrl(config.host, config.port)}/pools`;
      const token = this.authService.getToken();
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      const pools = await parseEnvelope<IPoolInfo[]>(response);

      // Map IPoolInfo to StoragePool for the connection tree
      return pools.map((p) => ({
        poolId: p.poolId,
        encryptionMode: p.encrypted ? 'encrypted' : 'none',
        lifecycleState: 'active',
      }));
    } finally {
      clearTimeout(timer);
    }
  }
}
