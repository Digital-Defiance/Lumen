/**
 * Custom API error classes for the Lumen Protocol.
 *
 * All custom errors extend `ApiError`, which carries `statusCode`, `message`,
 * and an optional `details` bag so callers can pattern-match on the class
 * and still access structured information.
 */

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
    // Restore prototype chain broken by extending built-ins
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** 400 – request validation failed */
export class ValidationError extends ApiError {
  constructor(message: string, details?: unknown) {
    super(400, message, details);
    this.name = 'ValidationError';
  }
}

/** 401 – authentication required or failed */
export class AuthError extends ApiError {
  constructor(message: string = 'Authentication required', details?: unknown) {
    super(401, message, details);
    this.name = 'AuthError';
  }
}

/** 403 – insufficient permissions */
export class ForbiddenError extends ApiError {
  constructor(message: string = 'Access denied', details?: unknown) {
    super(403, message, details);
    this.name = 'ForbiddenError';
  }
}

/** 409 – resource conflict (e.g. duplicate registration) */
export class ConflictError extends ApiError {
  constructor(message: string = 'Conflict', details?: unknown) {
    super(409, message, details);
    this.name = 'ConflictError';
  }
}

/** 404 – resource not found */
export class NotFoundError extends ApiError {
  constructor(message: string = 'Not found', details?: unknown) {
    super(404, message, details);
    this.name = 'NotFoundError';
  }
}

/** 500 – internal server error */
export class ServerError extends ApiError {
  constructor(message: string = 'Internal server error', details?: unknown) {
    super(500, message, details);
    this.name = 'ServerError';
  }
}
