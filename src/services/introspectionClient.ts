import type {
  INodeStatus,
  INetworkTopology,
  IPoolInfo,
  IPoolDetail,
  IBlockStoreStats,
  IEnergyAccountStatus,
  IPoolDiscoveryResult,
} from '../types/lumen';
import type { IAuthService } from './authService';
import { parseEnvelope } from './apiEnvelope';
import { AuthError } from './apiErrors';
import { buildIntrospectionUrl } from './urlBuilder';
import type { BrandedInterfaceDefinition } from '@digitaldefiance/branded-interface';
import {
  BrandedNodeStatus,
  BrandedNetworkTopology,
  BrandedBlockStoreStats,
  BrandedEnergyAccountStatus,
  BrandedPoolDiscoveryResult,
} from '../types/brandedInterfaces';

const TIMEOUT_MS = 10_000;

export interface IIntrospectionClient {
  getStatus(): Promise<INodeStatus>;
  getPeers(): Promise<INetworkTopology>;
  getPools(): Promise<IPoolInfo[]>;
  getPoolDetail(poolId: string): Promise<IPoolDetail>;
  getStats(): Promise<IBlockStoreStats>;
  getEnergy(): Promise<IEnergyAccountStatus>;
  getEnergyForMember(memberId: string): Promise<IEnergyAccountStatus>;
  discoverPools(): Promise<IPoolDiscoveryResult>;
}

export class IntrospectionClient implements IIntrospectionClient {
  private readonly baseUrl: string;

  constructor(
    private readonly authService: IAuthService,
    host: string,
    port: number,
    tls?: boolean,
  ) {
    this.baseUrl = buildIntrospectionUrl(host, port, tls);
  }

  getStatus(): Promise<INodeStatus> {
    return this.get<INodeStatus>('/status', BrandedNodeStatus as unknown as BrandedInterfaceDefinition<INodeStatus & Record<string, unknown>>);
  }

  getPeers(): Promise<INetworkTopology> {
    return this.get<INetworkTopology>('/peers', BrandedNetworkTopology as unknown as BrandedInterfaceDefinition<INetworkTopology & Record<string, unknown>>);
  }

  getPools(): Promise<IPoolInfo[]> {
    return this.get<IPoolInfo[]>('/pools');
  }

  getPoolDetail(poolId: string): Promise<IPoolDetail> {
    return this.get<IPoolDetail>(`/pools/${poolId}`);
  }

  getStats(): Promise<IBlockStoreStats> {
    return this.get<IBlockStoreStats>('/stats', BrandedBlockStoreStats as unknown as BrandedInterfaceDefinition<IBlockStoreStats & Record<string, unknown>>);
  }

  getEnergy(): Promise<IEnergyAccountStatus> {
    return this.get<IEnergyAccountStatus>('/energy', BrandedEnergyAccountStatus as unknown as BrandedInterfaceDefinition<IEnergyAccountStatus & Record<string, unknown>>);
  }

  getEnergyForMember(memberId: string): Promise<IEnergyAccountStatus> {
    return this.get<IEnergyAccountStatus>(`/energy/${memberId}`, BrandedEnergyAccountStatus as unknown as BrandedInterfaceDefinition<IEnergyAccountStatus & Record<string, unknown>>);
  }

  discoverPools(): Promise<IPoolDiscoveryResult> {
    return this.post<IPoolDiscoveryResult>('/discover-pools', BrandedPoolDiscoveryResult as unknown as BrandedInterfaceDefinition<IPoolDiscoveryResult & Record<string, unknown>>);
  }

  private async get<T>(path: string, definition?: BrandedInterfaceDefinition<T & Record<string, unknown>>): Promise<T> {
    return this.requestWithRetry<T>(() => this.fetchWithAuth(path, 'GET'), definition);
  }

  private async post<T>(path: string, definition?: BrandedInterfaceDefinition<T & Record<string, unknown>>): Promise<T> {
    return this.requestWithRetry<T>(() => this.fetchWithAuth(path, 'POST'), definition);
  }

  private async requestWithRetry<T>(
    doRequest: () => Promise<Response>,
    definition?: BrandedInterfaceDefinition<T & Record<string, unknown>>,
  ): Promise<T> {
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
      return parseEnvelope<T>(retryResponse, definition);
    }

    return parseEnvelope<T>(response, definition);
  }

  private async fetchWithAuth(
    path: string,
    method: 'GET' | 'POST',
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
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
