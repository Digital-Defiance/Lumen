import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { isFromEnum } from '@digitaldefiance/branded-enum';
import { MemberType, ClientEventType, ClientEventAccessTier } from '../lumen';

/**
 * Original value definitions (pre-branded) for each enum.
 * Used to verify value preservation after conversion.
 */
const originalMemberType = {
  User: 'User',
  Admin: 'Admin',
  System: 'System',
} as const;

const originalClientEventType = {
  PeerConnected: 'peer:connected',
  PeerDisconnected: 'peer:disconnected',
  PoolChanged: 'pool:changed',
  PoolCreated: 'pool:created',
  PoolDeleted: 'pool:deleted',
  EnergyUpdated: 'energy:updated',
  StorageAlert: 'storage:alert',
  AuthTokenExpiring: 'auth:token_expiring',
} as const;

const originalClientEventAccessTier = {
  Public: 'public',
  Admin: 'admin',
  PoolScoped: 'pool-scoped',
  MemberScoped: 'member-scoped',
} as const;

/** Helper: collect all string values from an enum-like object */
function valueSet(obj: Record<string, string>): Set<string> {
  return new Set(Object.values(obj));
}

const enumConfigs = [
  { name: 'MemberType', brandedEnum: MemberType, original: originalMemberType },
  { name: 'ClientEventType', brandedEnum: ClientEventType, original: originalClientEventType },
  { name: 'ClientEventAccessTier', brandedEnum: ClientEventAccessTier, original: originalClientEventAccessTier },
] as const;

describe('Feature: branded-types-i18n, Property 1: Branded enum membership correctness', () => {
  // **Validates: Requirements 1.3, 2.3, 3.3**

  for (const { name, brandedEnum, original } of enumConfigs) {
    const values = valueSet(original as unknown as Record<string, string>);

    it(`isFromEnum returns true iff string is in ${name} value set`, () => {
      fc.assert(
        fc.property(fc.string(), (s) => {
          const result = isFromEnum(s, brandedEnum);
          const expected = values.has(s);
          expect(result).toBe(expected);
        }),
        { numRuns: 100 },
      );
    });
  }
});

describe('Feature: branded-types-i18n, Property 2: Branded enum value preservation', () => {
  // **Validates: Requirements 7.1, 7.2, 7.3**

  for (const { name, brandedEnum, original } of enumConfigs) {
    const keys = Object.keys(original) as (keyof typeof original)[];

    it(`${name} branded values equal original string values`, () => {
      fc.assert(
        fc.property(fc.constantFrom(...keys), (key) => {
          const brandedValue = (brandedEnum as unknown as Record<string, string>)[key as string];
          const originalValue = (original as unknown as Record<string, string>)[key as string];
          expect(brandedValue).toBe(originalValue);
        }),
        { numRuns: 100 },
      );
    });
  }
});
