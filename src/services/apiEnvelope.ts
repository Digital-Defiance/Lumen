import type { ApiEnvelope } from '../types/lumen';
import {
  safeParseInterface,
  type BrandedInterfaceDefinition,
} from '@digitaldefiance/branded-interface';
import {
  ApiError,
  ValidationError,
  AuthError,
  ForbiddenError,
  NotFoundError,
  ServerError,
} from './apiErrors';

/**
 * Validate an unknown value against a branded interface definition.
 *
 * Returns the validated value on success, throws `ApiError` on failure.
 */
export function validateResponse<T extends Record<string, unknown>>(
  data: unknown,
  definition: BrandedInterfaceDefinition<T>,
): T {
  const result = safeParseInterface(data, definition);
  if (!result.success) {
    throw new ApiError(0, `Invalid ${definition.id} response: ${result.error.message}`);
  }
  return result.value as unknown as T;
}

/**
 * Parse a fetch `Response` as an `ApiEnvelope<T>`.
 *
 * Returns `data` on success, throws the appropriate `ApiError` subclass on failure.
 * Status-code-to-error mapping follows the design's error handling table.
 *
 * When a branded interface `definition` is provided, the extracted `data` field
 * is validated against it before being returned.
 */
export async function parseEnvelope<T>(
  response: Response,
  definition?: BrandedInterfaceDefinition<T & Record<string, unknown>>,
): Promise<T> {
  const envelope: ApiEnvelope<T> = await response.json();

  if (response.ok && envelope.success && envelope.data !== undefined) {
    if (definition) {
      return validateResponse(envelope.data as unknown, definition) as unknown as T;
    }
    return envelope.data;
  }

  const message = envelope.message || response.statusText;
  const status = response.status;

  switch (status) {
    case 400:
      throw new ValidationError(message);
    case 401:
      throw new AuthError(message);
    case 403:
      throw new ForbiddenError(message);
    case 404:
      throw new NotFoundError(message);
    case 500:
      throw new ServerError('Internal server error');
    default:
      throw new ApiError(status, message);
  }
}
