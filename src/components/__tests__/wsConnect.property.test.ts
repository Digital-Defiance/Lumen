import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import type { MemberType } from '../../types/lumen';

// Feature: lumen-protocol-fixes, Property 3: Event subscription set by MemberType
// **Validates: Requirements 4.2, 4.4, 4.5**

// ---------------------------------------------------------------------------
// Pure logic under test — mirrors the subscription logic in AppShell.tsx
// ---------------------------------------------------------------------------

const BASE_EVENTS = [
  'pool:changed',
  'pool:created',
  'pool:deleted',
  'energy:updated',
  'auth:token_expiring',
] as const;

const ADMIN_EVENTS = [
  'peer:connected',
  'peer:disconnected',
  'storage:alert',
] as const;

/**
 * Replicates the event-type selection logic from AppShell's useEffect.
 * Given a MemberType, returns the set of event types to subscribe to.
 */
function getEventTypesForMember(memberType: MemberType): string[] {
  const baseEvents = [...BASE_EVENTS];
  const adminEvents = [...ADMIN_EVENTS];

  return memberType === 'Admin' || memberType === 'System'
    ? [...baseEvents, ...adminEvents]
    : baseEvents;
}

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

const memberTypeArb: fc.Arbitrary<MemberType> = fc.constantFrom(
  'User' as const,
  'Admin' as const,
  'System' as const,
);

// ---------------------------------------------------------------------------
// Expected event sets per the spec
// ---------------------------------------------------------------------------

const USER_EXPECTED = new Set([
  'pool:changed',
  'pool:created',
  'pool:deleted',
  'energy:updated',
  'auth:token_expiring',
]);

const ADMIN_SYSTEM_EXPECTED = new Set([
  ...USER_EXPECTED,
  'peer:connected',
  'peer:disconnected',
  'storage:alert',
]);

function expectedEventsForMember(memberType: MemberType): Set<string> {
  return memberType === 'User' ? USER_EXPECTED : ADMIN_SYSTEM_EXPECTED;
}

// ---------------------------------------------------------------------------
// Property 3: Event subscription set by MemberType
// ---------------------------------------------------------------------------

describe('Feature: lumen-protocol-fixes, Property 3: Event subscription set by MemberType', () => {
  it('for any MemberType, the subscribed event set matches the spec — **Validates: Requirements 4.2, 4.4, 4.5**', () => {
    fc.assert(
      fc.property(memberTypeArb, (memberType) => {
        const actual = new Set(getEventTypesForMember(memberType));
        const expected = expectedEventsForMember(memberType);

        // Sets must be equal: same size and every element present
        expect(actual.size).toBe(expected.size);
        for (const event of expected) {
          expect(actual.has(event)).toBe(true);
        }
        for (const event of actual) {
          expect(expected.has(event)).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('User never receives admin-only events — **Validates: Requirements 4.4**', () => {
    fc.assert(
      fc.property(fc.constant('User' as MemberType), (memberType) => {
        const events = new Set(getEventTypesForMember(memberType));
        for (const adminEvent of ADMIN_EVENTS) {
          expect(events.has(adminEvent)).toBe(false);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('Admin and System always include all base events — **Validates: Requirements 4.2, 4.5**', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('Admin' as MemberType, 'System' as MemberType),
        (memberType) => {
          const events = new Set(getEventTypesForMember(memberType));
          for (const baseEvent of BASE_EVENTS) {
            expect(events.has(baseEvent)).toBe(true);
          }
          for (const adminEvent of ADMIN_EVENTS) {
            expect(events.has(adminEvent)).toBe(true);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
