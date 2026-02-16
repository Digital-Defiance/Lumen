import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { safeParseInterface } from '@digitaldefiance/branded-interface';
import {
  BrandedAuthResponse,
  BrandedNodeStatus,
  BrandedEnergyAccountStatus,
  BrandedPoolInfo,
  BrandedBlockStoreStats,
  BrandedNetworkTopology,
  BrandedPoolDiscoveryResult,
} from '../brandedInterfaces';

/**
 * Schema metadata for each branded interface, used to generate valid and
 * invalid objects for property-based testing.
 */
interface FieldMeta {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  optional?: boolean;
}

interface InterfaceConfig {
  name: string;
  definition: typeof BrandedAuthResponse;
  fields: FieldMeta[];
}

const interfaceConfigs: InterfaceConfig[] = [
  {
    name: 'IAuthResponse',
    definition: BrandedAuthResponse,
    fields: [
      { name: 'token', type: 'string' },
      { name: 'memberId', type: 'string' },
      { name: 'energyBalance', type: 'number' },
    ],
  },
  {
    name: 'INodeStatus',
    definition: BrandedNodeStatus as unknown as typeof BrandedAuthResponse,
    fields: [
      { name: 'nodeId', type: 'string' },
      { name: 'healthy', type: 'boolean' },
      { name: 'uptime', type: 'number' },
      { name: 'version', type: 'string' },
      { name: 'capabilities', type: 'array' },
      { name: 'partitionMode', type: 'boolean' },
      { name: 'disconnectedPeers', type: 'array', optional: true },
    ],
  },
  {
    name: 'IEnergyAccountStatus',
    definition: BrandedEnergyAccountStatus as unknown as typeof BrandedAuthResponse,
    fields: [
      { name: 'memberId', type: 'string' },
      { name: 'balance', type: 'number' },
      { name: 'availableBalance', type: 'number' },
      { name: 'earned', type: 'number' },
      { name: 'spent', type: 'number' },
      { name: 'reserved', type: 'number' },
    ],
  },
];

/** All interface configs for Property 4 (serialization round-trip) */
const allInterfaceConfigs: InterfaceConfig[] = [
  ...interfaceConfigs,
  {
    name: 'IPoolInfo',
    definition: BrandedPoolInfo as unknown as typeof BrandedAuthResponse,
    fields: [
      { name: 'poolId', type: 'string' },
      { name: 'blockCount', type: 'number' },
      { name: 'totalSize', type: 'number' },
      { name: 'memberCount', type: 'number' },
      { name: 'encrypted', type: 'boolean' },
      { name: 'publicRead', type: 'boolean' },
      { name: 'publicWrite', type: 'boolean' },
      { name: 'hostingNodes', type: 'array' },
    ],
  },
  {
    name: 'IBlockStoreStats',
    definition: BrandedBlockStoreStats as unknown as typeof BrandedAuthResponse,
    fields: [
      { name: 'totalCapacity', type: 'number' },
      { name: 'currentUsage', type: 'number' },
      { name: 'availableSpace', type: 'number' },
      { name: 'blockCounts', type: 'object' },
      { name: 'totalBlocks', type: 'number' },
    ],
  },
  {
    name: 'INetworkTopology',
    definition: BrandedNetworkTopology as unknown as typeof BrandedAuthResponse,
    fields: [
      { name: 'localNodeId', type: 'string' },
      { name: 'peers', type: 'array' },
      { name: 'totalConnected', type: 'number' },
    ],
  },
  {
    name: 'IPoolDiscoveryResult',
    definition: BrandedPoolDiscoveryResult as unknown as typeof BrandedAuthResponse,
    fields: [
      { name: 'pools', type: 'array' },
      { name: 'queriedPeers', type: 'array' },
      { name: 'unreachablePeers', type: 'array' },
      { name: 'timestamp', type: 'string' },
    ],
  },
];

/** Generate a valid value for a given field type */
function arbForType(type: FieldMeta['type']): fc.Arbitrary<unknown> {
  switch (type) {
    case 'string':
      return fc.string();
    case 'number':
      return fc.double({ noNaN: true, noDefaultInfinity: true });
    case 'boolean':
      return fc.boolean();
    case 'array':
      return fc.array(fc.string(), { maxLength: 3 });
    case 'object':
      return fc.dictionary(fc.string({ minLength: 1, maxLength: 5 }), fc.double({ noNaN: true, noDefaultInfinity: true }));
  }
}

/** Generate a value of a WRONG type for a given field type */
function wrongTypeArbForType(type: FieldMeta['type']): fc.Arbitrary<unknown> {
  switch (type) {
    case 'string':
      return fc.double({ noNaN: true, noDefaultInfinity: true }); // number instead of string
    case 'number':
      return fc.string(); // string instead of number
    case 'boolean':
      return fc.string(); // string instead of boolean
    case 'array':
      return fc.string(); // string instead of array
    case 'object':
      return fc.string(); // string instead of object
  }
}

/** Build a valid object arbitrary for a given interface config */
function validObjectArb(config: InterfaceConfig): fc.Arbitrary<Record<string, unknown>> {
  const entries: Record<string, fc.Arbitrary<unknown>> = {};
  for (const field of config.fields) {
    if (!field.optional) {
      entries[field.name] = arbForType(field.type);
    }
  }
  return fc.record(entries);
}

describe('Feature: branded-types-i18n, Property 3: Branded interface validation rejects invalid data', () => {
  // **Validates: Requirements 4.4**

  for (const config of interfaceConfigs) {
    const requiredFields = config.fields.filter((f) => !f.optional);

    it(`safeParseInterface rejects objects with a missing required field for ${config.name}`, () => {
      fc.assert(
        fc.property(
          validObjectArb(config),
          fc.constantFrom(...requiredFields),
          (validObj, fieldToRemove) => {
            // Remove one required field
            const invalidObj = { ...validObj };
            delete invalidObj[fieldToRemove.name];

            const result = safeParseInterface(invalidObj, config.definition);
            expect(result.success).toBe(false);
            if (!result.success) {
              expect(result.error.message).toContain(config.name);
            }
          },
        ),
        { numRuns: 100 },
      );
    });

    it(`safeParseInterface rejects objects with a wrong-type field for ${config.name}`, () => {
      fc.assert(
        fc.property(
          validObjectArb(config),
          fc.constantFrom(...requiredFields),
          (validObj, fieldToCorrupt) => {
            // Replace one field with a wrong-type value
            const invalidObj = { ...validObj };
            const wrongValue = fc.sample(wrongTypeArbForType(fieldToCorrupt.type), 1)[0];
            invalidObj[fieldToCorrupt.name] = wrongValue;

            const result = safeParseInterface(invalidObj, config.definition);
            expect(result.success).toBe(false);
            if (!result.success) {
              expect(result.error.message).toContain(config.name);
            }
          },
        ),
        { numRuns: 100 },
      );
    });
  }
});

describe('Feature: branded-types-i18n, Property 4: Branded interface serialization round-trip', () => {
  // **Validates: Requirements 4.5, 7.4**

  for (const config of allInterfaceConfigs) {
    it(`JSON.stringify(definition.create(obj)) equals JSON.stringify(obj) for ${config.name}`, () => {
      fc.assert(
        fc.property(validObjectArb(config), (validObj) => {
          const branded = config.definition.create(
            validObj as unknown as { token: string; memberId: string; energyBalance: number },
          );
          expect(JSON.stringify(branded)).toBe(JSON.stringify(validObj));
        }),
        { numRuns: 100 },
      );
    });
  }
});
