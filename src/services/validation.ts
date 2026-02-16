import { ConnectionFormInput, ValidationError } from '../types/connection';

export function validateConnectionInput(input: ConnectionFormInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!input.displayName || input.displayName.trim() === '') {
    errors.push({ field: 'displayName', message: 'Display name is required' });
  }

  if (!input.host || input.host.trim() === '') {
    errors.push({ field: 'host', message: 'Host is required' });
  }

  if (
    !Number.isInteger(input.port) ||
    input.port < 1 ||
    input.port > 65535
  ) {
    errors.push({ field: 'port', message: 'Port must be an integer between 1 and 65535' });
  }

  return errors;
}

const COLLECTION_NAME_RE = /^[a-zA-Z0-9_-]+$/;

export function isValidCollectionName(name: string): boolean {
  return name.length > 0 && COLLECTION_NAME_RE.test(name);
}
