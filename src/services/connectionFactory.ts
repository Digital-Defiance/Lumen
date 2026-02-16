import { ConnectionConfig, ConnectionFormInput } from '../types/connection';
import { validateConnectionInput } from './validation';

export function createConnectionConfig(input: ConnectionFormInput): ConnectionConfig {
  const errors = validateConnectionInput(input);
  if (errors.length > 0) {
    throw new Error(`Invalid input: ${errors.map((e) => e.message).join(', ')}`);
  }

  const now = new Date().toISOString();

  return {
    id: crypto.randomUUID(),
    displayName: input.displayName,
    host: input.host,
    port: input.port,
    username: input.username,
    password: input.password,
    tls: input.tls,
    createdAt: now,
    modifiedAt: now,
  };
}
