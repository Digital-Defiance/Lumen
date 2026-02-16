import { describe, it, expect } from 'vitest';
import {
  ApiError,
  ValidationError,
  AuthError,
  ForbiddenError,
  NotFoundError,
  ServerError,
} from '../apiErrors';

describe('ApiError base class', () => {
  it('stores statusCode, message, and details', () => {
    const err = new ApiError(418, 'teapot', { extra: true });
    expect(err.statusCode).toBe(418);
    expect(err.message).toBe('teapot');
    expect(err.details).toEqual({ extra: true });
    expect(err.name).toBe('ApiError');
  });

  it('is an instance of Error', () => {
    const err = new ApiError(500, 'boom');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(ApiError);
  });

  it('leaves details undefined when omitted', () => {
    const err = new ApiError(400, 'bad');
    expect(err.details).toBeUndefined();
  });
});

describe('ValidationError', () => {
  it('has statusCode 400', () => {
    const err = new ValidationError('invalid input');
    expect(err.statusCode).toBe(400);
    expect(err.name).toBe('ValidationError');
    expect(err).toBeInstanceOf(ApiError);
  });
});

describe('AuthError', () => {
  it('has statusCode 401 and default message', () => {
    const err = new AuthError();
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Authentication required');
    expect(err.name).toBe('AuthError');
    expect(err).toBeInstanceOf(ApiError);
  });
});

describe('ForbiddenError', () => {
  it('has statusCode 403 and default message', () => {
    const err = new ForbiddenError();
    expect(err.statusCode).toBe(403);
    expect(err.message).toBe('Access denied');
    expect(err.name).toBe('ForbiddenError');
    expect(err).toBeInstanceOf(ApiError);
  });
});

describe('NotFoundError', () => {
  it('has statusCode 404 and default message', () => {
    const err = new NotFoundError();
    expect(err.statusCode).toBe(404);
    expect(err.message).toBe('Not found');
    expect(err.name).toBe('NotFoundError');
    expect(err).toBeInstanceOf(ApiError);
  });
});

describe('ServerError', () => {
  it('has statusCode 500 and default message', () => {
    const err = new ServerError();
    expect(err.statusCode).toBe(500);
    expect(err.message).toBe('Internal server error');
    expect(err.name).toBe('ServerError');
    expect(err).toBeInstanceOf(ApiError);
  });
});

describe('instanceof checks across hierarchy', () => {
  it('all subclasses are instanceof ApiError and Error', () => {
    const errors = [
      new ValidationError('x'),
      new AuthError('x'),
      new ForbiddenError('x'),
      new NotFoundError('x'),
      new ServerError('x'),
    ];
    for (const err of errors) {
      expect(err).toBeInstanceOf(ApiError);
      expect(err).toBeInstanceOf(Error);
    }
  });
});
