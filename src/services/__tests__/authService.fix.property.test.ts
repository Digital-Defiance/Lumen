import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { parseAuthResponse } from '../authService';
import {
  ApiError,
  AuthError,
  ConflictError,
  ValidationError,
} from '../apiErrors';

// Feature: lumen-protocol-fixes, Property 1: Auth response direct parsing
// Feature: lumen-protocol-fixes, Property 2: Auth error status mapping
// **Validates: Requirements 1.1, 1.2, 1.3**

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

const validToken = fc.string({ minLength: 1, maxLength: 100 }).filter((s) => s.trim().length > 0);

const validMemberId = fc.uuid();

const validEnergyBalance = fc.double({ min: 0, max: 1_000_000, noNaN: true, noDefaultInfinity: true });

const validAuthResponseArb = fc.record({
  token: validToken,
  memberId: validMemberId,
  energyBalance: validEnergyBalance,
});

const errorStatusArb = fc.constantFrom(400 as const, 401 as const, 409 as const);

const errorMessageArb = fc.string({ minLength: 1, maxLength: 200 }).filter((s) => s.trim().length > 0);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const statusToErrorClass: Record<number, new (...args: any[]) => ApiError> = {
  400: ValidationError,
  401: AuthError,
  409: ConflictError,
};

// ---------------------------------------------------------------------------
// Property 1: Auth response direct parsing
// ---------------------------------------------------------------------------

describe('Feature: lumen-protocol-fixes, Property 1: Auth response direct parsing', () => {
  it('for any valid IAuthResponse, parseAuthResponse() round-trips correctly — **Validates: Requirements 1.1, 1.2**', async () => {
    await fc.assert(
      fc.asyncProperty(validAuthResponseArb, async (authData) => {
        const response = jsonResponse(200, authData);
        const result = await parseAuthResponse(response);

        expect(result.token).toBe(authData.token);
        expect(result.memberId).toBe(authData.memberId);
        expect(result.energyBalance).toBe(authData.energyBalance);
      }),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 2: Auth error status mapping
// ---------------------------------------------------------------------------

describe('Feature: lumen-protocol-fixes, Property 2: Auth error status mapping', () => {
  it('for any error status in {400, 401, 409}, the correct error subclass is thrown with the original message — **Validates: Requirements 1.3**', async () => {
    await fc.assert(
      fc.asyncProperty(errorStatusArb, errorMessageArb, async (status, message) => {
        const response = jsonResponse(status, { message });
        const err = await parseAuthResponse(response).catch((e: unknown) => e);

        const ExpectedClass = statusToErrorClass[status];
        expect(err).toBeInstanceOf(ExpectedClass);
        expect((err as ApiError).message).toContain(message);
        expect((err as ApiError).statusCode).toBe(status);
      }),
      { numRuns: 100 },
    );
  });
});
