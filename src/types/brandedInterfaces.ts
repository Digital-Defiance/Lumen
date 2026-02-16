/**
 * Branded interface definitions for Lumen Protocol API responses.
 *
 * Each definition validates incoming JSON at runtime using
 * `@digitaldefiance/branded-interface`, catching malformed server
 * responses before they reach the UI layer.
 */

import { createBrandedInterface } from '@digitaldefiance/branded-interface';

export const BrandedAuthResponse = createBrandedInterface<{
  token: string;
  memberId: string;
  energyBalance: number;
}>('IAuthResponse', {
  token: { type: 'string' },
  memberId: { type: 'string' },
  energyBalance: { type: 'number' },
});

export const BrandedNodeStatus = createBrandedInterface<{
  nodeId: string;
  healthy: boolean;
  uptime: number;
  version: string;
  capabilities: string[];
  partitionMode: boolean;
  disconnectedPeers?: string[];
}>('INodeStatus', {
  nodeId: { type: 'string' },
  healthy: { type: 'boolean' },
  uptime: { type: 'number' },
  version: { type: 'string' },
  capabilities: { type: 'array' },
  partitionMode: { type: 'boolean' },
  disconnectedPeers: { type: 'array', optional: true },
});

export const BrandedPoolInfo = createBrandedInterface<{
  poolId: string;
  blockCount: number;
  totalSize: number;
  memberCount: number;
  encrypted: boolean;
  publicRead: boolean;
  publicWrite: boolean;
  hostingNodes: string[];
}>('IPoolInfo', {
  poolId: { type: 'string' },
  blockCount: { type: 'number' },
  totalSize: { type: 'number' },
  memberCount: { type: 'number' },
  encrypted: { type: 'boolean' },
  publicRead: { type: 'boolean' },
  publicWrite: { type: 'boolean' },
  hostingNodes: { type: 'array' },
});

export const BrandedPoolDiscoveryResult = createBrandedInterface<{
  pools: Record<string, unknown>[];
  queriedPeers: string[];
  unreachablePeers: string[];
  timestamp: string;
}>('IPoolDiscoveryResult', {
  pools: { type: 'array' },
  queriedPeers: { type: 'array' },
  unreachablePeers: { type: 'array' },
  timestamp: { type: 'string' },
});

export const BrandedBlockStoreStats = createBrandedInterface<{
  totalCapacity: number;
  currentUsage: number;
  availableSpace: number;
  blockCounts: Record<string, number>;
  totalBlocks: number;
}>('IBlockStoreStats', {
  totalCapacity: { type: 'number' },
  currentUsage: { type: 'number' },
  availableSpace: { type: 'number' },
  blockCounts: { type: 'object' },
  totalBlocks: { type: 'number' },
});

export const BrandedEnergyAccountStatus = createBrandedInterface<{
  memberId: string;
  balance: number;
  availableBalance: number;
  earned: number;
  spent: number;
  reserved: number;
}>('IEnergyAccountStatus', {
  memberId: { type: 'string' },
  balance: { type: 'number' },
  availableBalance: { type: 'number' },
  earned: { type: 'number' },
  spent: { type: 'number' },
  reserved: { type: 'number' },
});

export const BrandedNetworkTopology = createBrandedInterface<{
  localNodeId: string;
  peers: Record<string, unknown>[];
  totalConnected: number;
}>('INetworkTopology', {
  localNodeId: { type: 'string' },
  peers: { type: 'array' },
  totalConnected: { type: 'number' },
});
