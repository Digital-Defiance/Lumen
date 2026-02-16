import type { IPoolInfo } from '../types/lumen';

export type { IPoolInfo };

export interface AclEntry {
  memberId: string;
  permissions: ('Read' | 'Write' | 'Admin')[];
}

export interface IPoolCreateRequest {
  name: string;
  encrypted: boolean;
  publicRead: boolean;
  publicWrite: boolean;
  initialAcl?: AclEntry[];
}

export interface IPoolManagementAdapter {
  createPool(request: IPoolCreateRequest): Promise<IPoolInfo>;
  deletePool(poolId: string): Promise<void>;
  getAcl(poolId: string): Promise<AclEntry[]>;
  addAclEntry(poolId: string, entry: AclEntry): Promise<void>;
  updateAclEntry(poolId: string, entry: AclEntry): Promise<void>;
  removeAclEntry(poolId: string, memberId: string): Promise<void>;
}
