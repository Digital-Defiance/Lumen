import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { parseEnvelope } from '../apiEnvelope';
import {
  ApiError,
  ValidationError,
  AuthError,
  ForbiddenError,
  NotFoundError,
  ServerError,
} from '../apiErrors';

// Feature: lumen-protocol, Property 6: API envelope parsing round-trip
// **Validates: Requirements 4.2**

/**
 * Arbitrary for JSON-serializable primitive values.
 * Constrained to values that survive JSON round-trip (no undefined, no NaN, etc.).
 */
const jsonPrimitive = fc.oneof(
  fc.string(),
  fc.integer(),
  fc.double({ noNaN: true, noDefaultInfinity: true }),
  fc.boolean(),
  fc.constant(null),
);

/**
 * Arbitrary for JSON-serializable data payloads.
 * Covers objects, arrays, and primitives — all values that survive JSON.stringify/parse.
 */
const jsonSerializableData: fc.Arbitrary<unknown> = fc.letrec((tie) => ({
  tree: fc.oneof(
    { depthSize: 'small', withCrossShrink: true },
    jsonPrimitive,
    fc.array(tie('tree'), { maxLength: 5 }),
    fc.dictionary(fc.string(), tie('tree'), { maxKeys: 5 }),
  ),
})).tree;

/**
 * Helper: create a mock Response that returns the given body as JSON.
 */
function mockResponse(body: unknown, status: number): Response {
  const json = JSON.stringify(body);
  return new Response(json, {
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Arbitrary for error status codes that parseEnvelope handles.
 */
const errorStatusCode = fc.oneof(
  fc.constant(400),
  fc.constant(401),
  fc.constant(403),
  fc.constant(404),
  fc.constant(500),
);

/**
 * Arbitrary for non-empty error messages.
 */
const errorMessage = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0);

describe('Property 6: API envelope parsing round-trip', () => {
  it('success envelope: parseEnvelope returns data equal to the original', async () => {
    await fc.assert(
      fc.asyncProperty(jsonSerializableData, async (data: unknown) => {
        const envelope = { success: true, message: 'ok', data };
        const response = mockResponse(envelope, 200);

        const result = await parseEnvelope(response);
        expect(result).toEqual(data);
      }),
      { numRuns: 100 },
    );
  });

  it('failure envelope: parseEnvelope throws an error containing the envelope message', async () => {
    await fc.assert(
      fc.asyncProperty(
        errorStatusCode,
        errorMessage,
        async (status: number, message: string) => {
          const envelope = { success: false, message, data: null };
          const response = mockResponse(envelope, status);

          try {
            await parseEnvelope(response);
            // Should not reach here
            expect.unreachable('parseEnvelope should have thrown');
          } catch (err) {
            expect(err).toBeInstanceOf(ApiError);
            const apiErr = err as ApiError;
            // For 500, the implementation uses a fixed message 'Internal server error'
            if (status === 500) {
              expect(apiErr.message).toBe('Internal server error');
            } else {
              expect(apiErr.message).toBe(message);
            }
            expect(apiErr.statusCode).toBe(status);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});


// Feature: lumen-wiring-audit, Property 13: Error status code mapping
// Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6

/**
 * Known status codes with their expected error class.
 */
const knownErrorMappings: Array<[number, new (...args: never[]) => ApiError]> = [
  [400, ValidationError],
  [401, AuthError],
  [403, ForbiddenError],
  [404, NotFoundError],
  [500, ServerError],
];

/**
 * Arbitrary for non-success status codes NOT in the known set {400, 401, 403, 404, 500}.
 * These should produce a generic ApiError.
 */
const unknownErrorStatusCode = fc
  .integer({ min: 400, max: 599 })
  .filter((s) => ![400, 401, 403, 404, 500].includes(s));

describe('Property 13: Error status code mapping', () => {
  /**
   * **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**
   *
   * For each known status code, parseEnvelope SHALL throw the corresponding
   * typed error subclass with the correct statusCode.
   */
  it.each(knownErrorMappings)(
    'status %i maps to the correct error subclass',
    async (status, ErrorClass) => {
      await fc.assert(
        fc.asyncProperty(errorMessage, async (message: string) => {
          const envelope = { success: false, message, data: null };
          const response = mockResponse(envelope, status);

          try {
            await parseEnvelope(response);
            expect.unreachable('parseEnvelope should have thrown');
          } catch (err) {
            expect(err).toBeInstanceOf(ErrorClass);
            expect(err).toBeInstanceOf(ApiError);
            const apiErr = err as ApiError;
            expect(apiErr.statusCode).toBe(status);
          }
        }),
        { numRuns: 100 },
      );
    },
  );

  /**
   * **Validates: Requirements 6.6**
   *
   * For any non-success status code NOT in {400, 401, 403, 404, 500},
   * parseEnvelope SHALL throw a generic ApiError carrying that status code.
   */
  it('unknown non-success status codes throw generic ApiError with the status code', async () => {
    await fc.assert(
      fc.asyncProperty(
        unknownErrorStatusCode,
        errorMessage,
        async (status: number, message: string) => {
          const envelope = { success: false, message, data: null };
          const response = mockResponse(envelope, status);

          try {
            await parseEnvelope(response);
            expect.unreachable('parseEnvelope should have thrown');
          } catch (err) {
            expect(err).toBeInstanceOf(ApiError);
            const apiErr = err as ApiError;
            expect(apiErr.statusCode).toBe(status);
            // Should NOT be one of the specific subclasses
            expect(err).not.toBeInstanceOf(ValidationError);
            expect(err).not.toBeInstanceOf(AuthError);
            expect(err).not.toBeInstanceOf(ForbiddenError);
            expect(err).not.toBeInstanceOf(NotFoundError);
            expect(err).not.toBeInstanceOf(ServerError);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
