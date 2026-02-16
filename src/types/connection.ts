export interface ConnectionConfig {
  id: string;
  displayName: string;
  host: string;
  port: number;
  username?: string;
  password?: string;
  tls?: boolean;
  createdAt: string;
  modifiedAt: string;
}

export interface StoragePool {
  poolId: string;
  encryptionMode: string;
  lifecycleState: string;
}

export enum ConnectionStatus {
  Disconnected = 'disconnected',
  Connecting = 'connecting',
  Connected = 'connected',
  Error = 'error'
}

export interface ConnectionTestResult {
  success: boolean;
  responseTime?: number;
  error?: string;
  errorCategory?: 'timeout' | 'auth' | 'unreachable' | 'unknown';
}


export interface ConnectionFormInput {
  displayName: string;
  host: string;
  port: number;
  username?: string;
  password?: string;
  tls?: boolean;
}

export interface ValidationError {
  field: keyof ConnectionFormInput;
  message: string;
}
