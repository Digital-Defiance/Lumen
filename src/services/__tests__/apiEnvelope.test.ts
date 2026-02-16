import { describe, it, expect } from 'vitest';
import { parseEnvelope } from '../apiEnvelope';
import {
  ApiError,
  ValidationError,
  AuthError,
  ForbiddenError,
  NotFoundError,
  ServerError,
} from '../apiErrors';

/** Helper to create a mock Response with a JSON body. */
function mockResponse(
  status: number,
  body: unknown,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('parseEnvelope', () => {
  it('returns data on 200 success envelope', async () => {
    const res = mockResponse(200, {
      success: true,
      message: 'ok',
      data: { id: 1, name: 'test' },
    });
    const data = await parseEnvelope<{ id: number; name: string }>(res);
    expect(data).toEqual({ id: 1, name: 'test' });
  });

  it('throws ValidationError on 400', async () => {
    const res = mockResponse(400, {
      success: false,
      message: 'email is invalid',
    });
    await expect(parseEnvelope(res)).rejects.toThrow(ValidationError);
    try {
      await parseEnvelope(mockResponse(400, { success: false, message: 'bad field' }));
    } catch (e) {
      expect(e).toBeInstanceOf(ValidationError);
      expect((e as ValidationError).message).toBe('bad field');
    }
  });

  it('throws AuthError on 401', async () => {
    const res = mockResponse(401, {
      success: false,
      message: 'invalid credentials',
    });
    await expect(parseEnvelope(res)).rejects.toThrow(AuthError);
  });

  it('throws ForbiddenError on 403', async () => {
    const res = mockResponse(403, {
      success: false,
      message: 'insufficient permissions',
    });
    await expect(parseEnvelope(res)).rejects.toThrow(ForbiddenError);
  });

  it('throws NotFoundError on 404', async () => {
    const res = mockResponse(404, {
      success: false,
      message: 'resource not found',
    });
    await expect(parseEnvelope(res)).rejects.toThrow(NotFoundError);
  });

  it('throws ServerError with generic message on 500', async () => {
    const res = mockResponse(500, {
      success: false,
      message: 'something broke',
    });
    await expect(parseEnvelope(res)).rejects.toThrow(ServerError);
    try {
      await parseEnvelope(mockResponse(500, { success: false, message: 'db crash' }));
    } catch (e) {
      // Design says: generic message for 500
      expect((e as ServerError).message).toBe('Internal server error');
    }
  });

  it('throws base ApiError for unknown status codes', async () => {
    const res = mockResponse(418, {
      success: false,
      message: 'I am a teapot',
    });
    await expect(parseEnvelope(res)).rejects.toThrow(ApiError);
    try {
      await parseEnvelope(mockResponse(418, { success: false, message: 'I am a teapot' }));
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).statusCode).toBe(418);
    }
  });

  it('throws when success is false even on 200 status', async () => {
    const res = mockResponse(200, {
      success: false,
      message: 'logical error',
    });
    // 200 but success:false → falls to default case with status 200
    await expect(parseEnvelope(res)).rejects.toThrow(ApiError);
  });

  it('throws when data is undefined on 200 success envelope', async () => {
    const res = mockResponse(200, {
      success: true,
      message: 'ok',
      // no data field
    });
    await expect(parseEnvelope(res)).rejects.toThrow(ApiError);
  });
});
