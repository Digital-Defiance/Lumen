import { describe, it, expect } from 'vitest';
import { ConnectionStore, PreferencesLike } from '../connectionStore';

// Unit tests for storage error handling
// Requirements: 3.5

describe('ConnectionStore error handling', () => {
  it('returns empty array when storage contains corrupted JSON', async () => {
    const prefs: PreferencesLike = {
      async get() {
        return { value: '{not valid json!!!' };
      },
      async set() {},
    };
    const store = new ConnectionStore(prefs);
    const result = await store.getAll();
    expect(result).toEqual([]);
  });

  it('returns empty array when storage contains a non-array JSON value', async () => {
    const prefs: PreferencesLike = {
      async get() {
        return { value: '{"key": "value"}' };
      },
      async set() {},
    };
    const store = new ConnectionStore(prefs);
    const result = await store.getAll();
    expect(result).toEqual([]);
  });

  it('returns empty array when storage throws an error', async () => {
    const prefs: PreferencesLike = {
      async get() {
        throw new Error('Storage unavailable');
      },
      async set() {},
    };
    const store = new ConnectionStore(prefs);
    const result = await store.getAll();
    expect(result).toEqual([]);
  });

  it('getById returns null when storage is corrupted', async () => {
    const prefs: PreferencesLike = {
      async get() {
        return { value: 'corrupted' };
      },
      async set() {},
    };
    const store = new ConnectionStore(prefs);
    const result = await store.getById('some-id');
    expect(result).toBeNull();
  });
});
