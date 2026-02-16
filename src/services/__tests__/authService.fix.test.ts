import { describe, it, expect } from 'vitest';
import { parseAuthResponse } from '../authService';
import {
  ApiError,
  AuthError,
  ConflictError,
  ValidationError,
} from '../apiErrors';
import type { IAuthResponse } from '../../types/lumen';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ---------------------------------------------------------------------------
// Successful responses — Requirements 1.1, 1.2
// ---------------------------------------------------------------------------

describe('parseAuthResponse — success', () => {
  it('returns IAuthResponse directly from a 200 response', async () => {
    const expected: IAuthResponse = {
      token: 'jwt-token-abc',
      memberId: 'member-42',
      energyBalance: 500,
    };

    const res = jsonResponse(200, expected);
    const result = await parseAuthResponse(res);

    expect(result).toEqual(expected);
  });

  it('handles zero energy balance', async () => {
    const expected: IAuthResponse = {
      token: 'tok',
      memberId: 'm-0',
      energyBalance: 0,
    };

    const res = jsonResponse(200, expected);
    const result = await parseAuthResponse(res);

    expect(result).toEqual(expected);
  });
});

// ---------------------------------------------------------------------------
// Error mapping — Requirement 1.3
// ---------------------------------------------------------------------------

describe('parseAuthResponse — 400 ValidationError', () => {
  it('throws ValidationError with server message', async () => {
    const res = jsonResponse(400, { message: 'Email format is invalid' });

    await expect(parseAuthResponse(res)).rejects.toThrow(ValidationError);
    // Re-run to check message (rejects consumes the promise)
    const res2 = jsonResponse(400, { message: 'Email format is invalid' });
    const err = await parseAuthResponse(res2).catch((e: unknown) => e);
    expect((err as ValidationError).message).toBe('Email format is invalid');
    expect((err as ValidationError).statusCode).toBe(400);
  });
});

describe('parseAuthResponse — 401 AuthError', () => {
  it('throws AuthError with server message', async () => {
    const res = jsonResponse(401, { message: 'Invalid credentials' });

    const err = await parseAuthResponse(res).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AuthError);
    expect((err as AuthError).message).toBe('Invalid credentials');
    expect((err as AuthError).statusCode).toBe(401);
  });
});

describe('parseAuthResponse — 409 ConflictError', () => {
  it('throws ConflictError with server message', async () => {
    const res = jsonResponse(409, { message: 'Email is already registered' });

    const err = await parseAuthResponse(res).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).message).toBe('Email is already registered');
    expect((err as ConflictError).statusCode).toBe(409);
  });
});

describe('parseAuthResponse — other non-OK status', () => {
  it('throws ApiError for 500', async () => {
    const res = jsonResponse(500, { message: 'Internal server error' });

    const err = await parseAuthResponse(res).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).statusCode).toBe(500);
    expect((err as ApiError).message).toBe('Internal server error');
  });

  it('falls back to statusText when body has no message', async () => {
    // Response with non-JSON body — json() will fail, fallback to statusText
    const res = new Response('not json', {
      status: 502,
      statusText: 'Bad Gateway',
    });

    const err = await parseAuthResponse(res).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).statusCode).toBe(502);
    expect((err as ApiError).message).toBe('Bad Gateway');
  });
});
