/**
 * Lumen Protocol types.
 *
 * The design calls for re-exporting these from @brightchain/brightchain-lib,
 * but the current version of the library (0.16.0) does not yet publish the
 * Lumen-specific interfaces. They are defined locally here so the rest of
 * the client can import from a single module. When the library ships them,
 * swap the local definitions for re-exports.
 */

import { createBrandedEnum, type EnumValues } from '@digitaldefiance/branded-enum';
// ---------------------------------------------------------------------------
// Auth request / response types
// ---------------------------------------------------------------------------

/** POST /api/user/login body */
export interface ILoginRequest {
  username: string;
  password: string;
}

/** POST /api/user/register body */
export interface IRegistrationRequest {
  username: string;
  email: string;
  password: string;
}

/** Successful auth response (login or register) */
export interface IAuthResponse {
  token: string;
  memberId: string;
  energyBalance: number;
}

/** Decoded JWT payload */
export interface ITokenPayload {
  memberId: string;
  username: string;
  type: MemberType;
  iat: number;
  exp: number;
}

// ---------------------------------------------------------------------------
// Introspection data types
// ---------------------------------------------------------------------------

/** GET /api/introspection/status */
export interface INodeStatus {
  nodeId: string;
  healthy: boolean;
  uptime: number;
  version: string;
  capabilities: string[];
  partitionMode: boolean;
  disconnectedPeers?: string[];
}

/** Single peer entry inside INetworkTopology */
export interface IPeerInfo {
  nodeId: string;
  connected: boolean;
  lastSeen: string;
  latencyMs: number;
}

/** GET /api/introspection/peers */
export interface INetworkTopology {
  localNodeId: string;
  peers: IPeerInfo[];
  totalConnected: number;
}

/** GET /api/introspection/pools (array element) */
export interface IPoolInfo {
  poolId: string;
  blockCount: number;
  totalSize: number;
  memberCount: number;
  encrypted: boolean;
  publicRead: boolean;
  publicWrite: boolean;
  hostingNodes: string[];
}

/** ACL summary embedded in IPoolDetail */
export interface IPoolAclSummary {
  memberCount: number;
  adminCount: number;
  publicRead: boolean;
  publicWrite: boolean;
  currentUserPermissions: string[];
}

/** GET /api/introspection/pools/:poolId */
export interface IPoolDetail extends IPoolInfo {
  owner: string;
  aclSummary: IPoolAclSummary;
}

/** POST /api/introspection/discover-pools */
export interface IPoolDiscoveryResult {
  pools: IPoolInfo[];
  queriedPeers: string[];
  unreachablePeers: string[];
  timestamp: string;
}

/** GET /api/introspection/stats */
export interface IBlockStoreStats {
  totalCapacity: number;
  currentUsage: number;
  availableSpace: number;
  blockCounts: Record<string, number>;
  totalBlocks: number;
}

/** GET /api/introspection/energy */
export interface IEnergyAccountStatus {
  memberId: string;
  balance: number;
  availableBalance: number;
  earned: number;
  spent: number;
  reserved: number;
}

// ---------------------------------------------------------------------------
// WebSocket event types
// ---------------------------------------------------------------------------

/** All known client event type strings */
export const ClientEventType = createBrandedEnum('ClientEventType', {
  PeerConnected: 'peer:connected',
  PeerDisconnected: 'peer:disconnected',
  PoolChanged: 'pool:changed',
  PoolCreated: 'pool:created',
  PoolDeleted: 'pool:deleted',
  EnergyUpdated: 'energy:updated',
  StorageAlert: 'storage:alert',
  AuthTokenExpiring: 'auth:token_expiring',
} as const);
export type ClientEventType = EnumValues<typeof ClientEventType>;

/** Access tier that determines who receives an event */
export const ClientEventAccessTier = createBrandedEnum('ClientEventAccessTier', {
  Public: 'public',
  Admin: 'admin',
  PoolScoped: 'pool-scoped',
  MemberScoped: 'member-scoped',
} as const);
export type ClientEventAccessTier = EnumValues<typeof ClientEventAccessTier>;

/** Incoming WebSocket event envelope */
export interface IClientEvent {
  eventType: ClientEventType | string;
  accessTier: ClientEventAccessTier | string;
  payload: unknown;
  timestamp: string;
  correlationId: string;
  targetPoolId?: string;
  targetMemberId?: string;
}

/** Message sent to the server to subscribe/unsubscribe */
export interface ISubscriptionMessage {
  action: 'subscribe' | 'unsubscribe';
  eventTypes: string[];
}

// ---------------------------------------------------------------------------
// Client-only types (not in brightchain-lib)
// ---------------------------------------------------------------------------

export const MemberType = createBrandedEnum('MemberType', {
  User: 'User',
  Admin: 'Admin',
  System: 'System',
} as const);
export type MemberType = EnumValues<typeof MemberType>;

export interface AuthResult {
  token: string;
  memberId: string;
  energyBalance: number;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data?: T;
}
