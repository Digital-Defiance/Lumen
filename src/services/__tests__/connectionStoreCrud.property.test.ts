import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ConnectionStore, PreferencesLike } from '../connectionStore';
import { ConnectionConfig, ConnectionFormInput } from '../../types/connection';

// Feature: brightchain-db-gui, Properties 4, 5, 6: Store CRUD operations
// **Validates: Requirements 3.1, 3.2, 3.3, 3.4**

function createInMemoryPreferences(): PreferencesLike {
  const store = new Map<string, string>();
  return {
    async get({ key }: { key: string }) {
      return { value: store.get(key) ?? null };
    },
    async set({ key, value }: { key: string; value: string }) {
      store.set(key, value);
    },
  };
}

// Use integer timestamps to avoid fc.date() shrinking issues with invalid Date values
const isoTimestamp = fc
  .integer({ min: 946684800000, max: 4102444799999 }) // 2000-01-01 to 2099-12-31
  .map((ms) => new Date(ms).toISOString());

const arbitraryConnectionConfig: fc.Arbitrary<ConnectionConfig> = fc.record({
  id: fc.uuid(),
  displayName: fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
  host: fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
  port: fc.integer({ min: 1, max: 65535 }),
  username: fc.option(fc.string(), { nil: undefined }),
  password: fc.option(fc.string(), { nil: undefined }),
  createdAt: isoTimestamp,
  modifiedAt: isoTimestamp,
});

const arbitraryValidFormInput: fc.Arbitrary<ConnectionFormInput> = fc.record({
  displayName: fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
  host: fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
  port: fc.integer({ min: 1, max: 65535 }),
  username: fc.option(fc.string(), { nil: undefined }),
  password: fc.option(fc.string(), { nil: undefined }),
});

describe('Property 4: Connection persistence round-trip', () => {
  it('save then getAll includes the saved config', () => {
    fc.assert(
      fc.asyncProperty(arbitraryConnectionConfig, async (config: ConnectionConfig) => {
        const store = new ConnectionStore(createInMemoryPreferences());
        await store.save(config);
        const all = await store.getAll();
        const found = all.find((c) => c.id === config.id);
        expect(found).toEqual(config);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Property 5: Connection deletion removes from store', () => {
  it('delete then getAll excludes the deleted config', () => {
    fc.assert(
      fc.asyncProperty(
        fc.array(arbitraryConnectionConfig, { minLength: 1, maxLength: 10 })
          .filter((arr) => new Set(arr.map((c) => c.id)).size === arr.length),
        fc.nat(),
        async (configs: ConnectionConfig[], idxRaw: number) => {
          const prefs = createInMemoryPreferences();
          const store = new ConnectionStore(prefs);

          for (const c of configs) {
            await store.save(c);
          }

          const idx = idxRaw % configs.length;
          const target = configs[idx];
          await store.delete(target.id);

          const all = await store.getAll();
          expect(all.find((c) => c.id === target.id)).toBeUndefined();
          expect(all.length).toBe(configs.length - 1);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('Property 6: Connection update persists changes', () => {
  it('update then getById reflects new values with updated modifiedAt', () => {
    fc.assert(
      fc.asyncProperty(
        arbitraryConnectionConfig,
        arbitraryValidFormInput,
        async (original: ConnectionConfig, edits: ConnectionFormInput) => {
          const prefs = createInMemoryPreferences();
          const store = new ConnectionStore(prefs);

          await store.save(original);

          const updatedModifiedAt = new Date(
            Date.parse(original.modifiedAt) + 1000,
          ).toISOString();

          const updated: ConnectionConfig = {
            ...original,
            displayName: edits.displayName,
            host: edits.host,
            port: edits.port,
            username: edits.username,
            password: edits.password,
            modifiedAt: updatedModifiedAt,
          };

          await store.save(updated);

          const retrieved = await store.getById(original.id);
          expect(retrieved).not.toBeNull();
          expect(retrieved!.displayName).toBe(edits.displayName);
          expect(retrieved!.host).toBe(edits.host);
          expect(retrieved!.port).toBe(edits.port);
          expect(retrieved!.modifiedAt).toBe(updatedModifiedAt);
          expect(Date.parse(retrieved!.modifiedAt)).toBeGreaterThanOrEqual(
            Date.parse(original.modifiedAt),
          );
        },
      ),
      { numRuns: 100 },
    );
  });
});
