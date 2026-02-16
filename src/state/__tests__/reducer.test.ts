import { describe, it, expect } from 'vitest';
import { appReducer, initialState } from '../reducer';

describe('appReducer — activeCollections', () => {
  it('initialState has empty activeCollections', () => {
    expect(initialState.activeCollections).toEqual({});
  });

  describe('SET_COLLECTIONS', () => {
    it('sets collections for a connection/pool', () => {
      const next = appReducer(initialState, {
        type: 'SET_COLLECTIONS',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', collections: ['col-a', 'col-b'] },
      });
      expect(next.activeCollections['conn-1']['pool-1']).toEqual(['col-a', 'col-b']);
    });

    it('overwrites existing collections for the same pool', () => {
      const state = appReducer(initialState, {
        type: 'SET_COLLECTIONS',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', collections: ['old'] },
      });
      const next = appReducer(state, {
        type: 'SET_COLLECTIONS',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', collections: ['new-1', 'new-2'] },
      });
      expect(next.activeCollections['conn-1']['pool-1']).toEqual(['new-1', 'new-2']);
    });

    it('preserves other pools when setting collections for one pool', () => {
      const state = appReducer(initialState, {
        type: 'SET_COLLECTIONS',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', collections: ['col-a'] },
      });
      const next = appReducer(state, {
        type: 'SET_COLLECTIONS',
        payload: { connectionId: 'conn-1', poolId: 'pool-2', collections: ['col-b'] },
      });
      expect(next.activeCollections['conn-1']['pool-1']).toEqual(['col-a']);
      expect(next.activeCollections['conn-1']['pool-2']).toEqual(['col-b']);
    });
  });

  describe('ADD_COLLECTION', () => {
    it('adds a collection to an existing pool', () => {
      const state = appReducer(initialState, {
        type: 'SET_COLLECTIONS',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', collections: ['col-a'] },
      });
      const next = appReducer(state, {
        type: 'ADD_COLLECTION',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', name: 'col-b' },
      });
      expect(next.activeCollections['conn-1']['pool-1']).toEqual(['col-a', 'col-b']);
    });

    it('creates the connection/pool entry if it does not exist', () => {
      const next = appReducer(initialState, {
        type: 'ADD_COLLECTION',
        payload: { connectionId: 'conn-new', poolId: 'pool-new', name: 'col-x' },
      });
      expect(next.activeCollections['conn-new']['pool-new']).toEqual(['col-x']);
    });

    it('does not add a duplicate collection name', () => {
      const state = appReducer(initialState, {
        type: 'SET_COLLECTIONS',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', collections: ['col-a'] },
      });
      const next = appReducer(state, {
        type: 'ADD_COLLECTION',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', name: 'col-a' },
      });
      expect(next.activeCollections['conn-1']['pool-1']).toEqual(['col-a']);
      // returns same state reference when no change
      expect(next).toBe(state);
    });
  });

  describe('REMOVE_COLLECTION', () => {
    it('removes a collection from a pool', () => {
      const state = appReducer(initialState, {
        type: 'SET_COLLECTIONS',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', collections: ['col-a', 'col-b'] },
      });
      const next = appReducer(state, {
        type: 'REMOVE_COLLECTION',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', name: 'col-a' },
      });
      expect(next.activeCollections['conn-1']['pool-1']).toEqual(['col-b']);
    });

    it('is a no-op when the collection does not exist', () => {
      const state = appReducer(initialState, {
        type: 'SET_COLLECTIONS',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', collections: ['col-a'] },
      });
      const next = appReducer(state, {
        type: 'REMOVE_COLLECTION',
        payload: { connectionId: 'conn-1', poolId: 'pool-1', name: 'col-missing' },
      });
      expect(next.activeCollections['conn-1']['pool-1']).toEqual(['col-a']);
    });

    it('handles remove on unknown connection/pool gracefully', () => {
      const next = appReducer(initialState, {
        type: 'REMOVE_COLLECTION',
        payload: { connectionId: 'ghost', poolId: 'ghost-pool', name: 'col-x' },
      });
      expect(next.activeCollections['ghost']['ghost-pool']).toEqual([]);
    });
  });
});
