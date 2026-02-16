import type { IPoolInfo } from '../types/lumen';
import type { AclEntry, IPoolCreateRequest, IPoolManagementAdapter } from './poolManagementAdapter';

export class MockPoolManagementAdapter implements IPoolManagementAdapter {
  private pools: Map<string, IPoolInfo> = new Map();
  private acls: Map<string, AclEntry[]> = new Map();

  async createPool(request: IPoolCreateRequest): Promise<IPoolInfo> {
    const poolId = crypto.randomUUID();
    const pool: IPoolInfo = {
      poolId,
      blockCount: 0,
      totalSize: 0,
      memberCount: request.initialAcl ? request.initialAcl.length : 0,
      encrypted: request.encrypted,
      publicRead: request.publicRead,
      publicWrite: request.publicWrite,
      hostingNodes: [],
    };
    this.pools.set(poolId, pool);
    this.acls.set(poolId, request.initialAcl ? [...request.initialAcl] : []);
    return pool;
  }

  async deletePool(poolId: string): Promise<void> {
    if (!this.pools.has(poolId)) {
      throw new Error(`Pool not found: ${poolId}`);
    }
    this.pools.delete(poolId);
    this.acls.delete(poolId);
  }

  async getAcl(poolId: string): Promise<AclEntry[]> {
    return [...(this.acls.get(poolId) ?? [])];
  }

  async addAclEntry(poolId: string, entry: AclEntry): Promise<void> {
    const entries = this.acls.get(poolId) ?? [];
    const idx = entries.findIndex((e) => e.memberId === entry.memberId);
    if (idx >= 0) {
      entries[idx] = { ...entry };
    } else {
      entries.push({ ...entry });
    }
    this.acls.set(poolId, entries);
  }

  async updateAclEntry(poolId: string, entry: AclEntry): Promise<void> {
    const entries = this.acls.get(poolId) ?? [];
    const idx = entries.findIndex((e) => e.memberId === entry.memberId);
    if (idx < 0) {
      throw new Error(`ACL entry not found for member: ${entry.memberId}`);
    }
    entries[idx] = { ...entry };
    this.acls.set(poolId, entries);
  }

  async removeAclEntry(poolId: string, memberId: string): Promise<void> {
    const entries = this.acls.get(poolId) ?? [];
    const filtered = entries.filter((e) => e.memberId !== memberId);
    this.acls.set(poolId, filtered);
  }
}
