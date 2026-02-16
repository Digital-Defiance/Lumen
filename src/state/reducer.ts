import type { ConnectionConfig, StoragePool } from '../types/connection';

export interface AppState {
  connections: ConnectionConfig[];
  activeConnectionPools: Record<string, StoragePool[]>;
  activeCollections: Record<string, Record<string, string[]>>;
  expandedNodes: Set<string>;
  selectedNodeId: string | null;
  loading: boolean;
  error: string | null;
}

export type AppAction =
  | { type: 'SET_CONNECTIONS'; payload: ConnectionConfig[] }
  | { type: 'ADD_CONNECTION'; payload: ConnectionConfig }
  | { type: 'UPDATE_CONNECTION'; payload: ConnectionConfig }
  | { type: 'DELETE_CONNECTION'; payload: string }
  | { type: 'SET_POOLS'; payload: { connectionId: string; pools: StoragePool[] } }
  | { type: 'SET_COLLECTIONS'; payload: { connectionId: string; poolId: string; collections: string[] } }
  | { type: 'ADD_COLLECTION'; payload: { connectionId: string; poolId: string; name: string } }
  | { type: 'REMOVE_COLLECTION'; payload: { connectionId: string; poolId: string; name: string } }
  | { type: 'TOGGLE_EXPAND'; payload: string }
  | { type: 'SELECT_NODE'; payload: string | null }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null };

export const initialState: AppState = {
  connections: [],
  activeConnectionPools: {},
  activeCollections: {},
  expandedNodes: new Set(),
  selectedNodeId: null,
  loading: false,
  error: null,
};

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_CONNECTIONS':
      return { ...state, connections: action.payload };

    case 'ADD_CONNECTION':
      return { ...state, connections: [...state.connections, action.payload] };

    case 'UPDATE_CONNECTION':
      return {
        ...state,
        connections: state.connections.map((c) =>
          c.id === action.payload.id ? action.payload : c
        ),
      };

    case 'DELETE_CONNECTION': {
      const { [action.payload]: _, ...remainingPools } = state.activeConnectionPools;
      const expandedNodes = new Set(state.expandedNodes);
      expandedNodes.delete(action.payload);
      return {
        ...state,
        connections: state.connections.filter((c) => c.id !== action.payload),
        activeConnectionPools: remainingPools,
        expandedNodes,
        selectedNodeId:
          state.selectedNodeId === action.payload ? null : state.selectedNodeId,
      };
    }

    case 'SET_POOLS':
      return {
        ...state,
        activeConnectionPools: {
          ...state.activeConnectionPools,
          [action.payload.connectionId]: action.payload.pools,
        },
      };

    case 'SET_COLLECTIONS':
      return {
        ...state,
        activeCollections: {
          ...state.activeCollections,
          [action.payload.connectionId]: {
            ...state.activeCollections[action.payload.connectionId],
            [action.payload.poolId]: action.payload.collections,
          },
        },
      };

    case 'ADD_COLLECTION': {
      const connCollections = state.activeCollections[action.payload.connectionId] ?? {};
      const poolCollections = connCollections[action.payload.poolId] ?? [];
      if (poolCollections.includes(action.payload.name)) return state;
      return {
        ...state,
        activeCollections: {
          ...state.activeCollections,
          [action.payload.connectionId]: {
            ...connCollections,
            [action.payload.poolId]: [...poolCollections, action.payload.name],
          },
        },
      };
    }

    case 'REMOVE_COLLECTION': {
      const connCollections = state.activeCollections[action.payload.connectionId] ?? {};
      const poolCollections = connCollections[action.payload.poolId] ?? [];
      return {
        ...state,
        activeCollections: {
          ...state.activeCollections,
          [action.payload.connectionId]: {
            ...connCollections,
            [action.payload.poolId]: poolCollections.filter((n) => n !== action.payload.name),
          },
        },
      };
    }

    case 'TOGGLE_EXPAND': {
      const expandedNodes = new Set(state.expandedNodes);
      if (expandedNodes.has(action.payload)) {
        expandedNodes.delete(action.payload);
      } else {
        expandedNodes.add(action.payload);
      }
      return { ...state, expandedNodes };
    }

    case 'SELECT_NODE':
      return { ...state, selectedNodeId: action.payload };

    case 'SET_LOADING':
      return { ...state, loading: action.payload };

    case 'SET_ERROR':
      return { ...state, error: action.payload };

    default:
      return state;
  }
}
