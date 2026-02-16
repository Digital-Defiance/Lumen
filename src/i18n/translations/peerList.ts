import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const PeerListKeys = createI18nStringKeys('peer-list', {
  Title: 'title',
  NodeId: 'nodeId',
  Status: 'status',
  LastSeen: 'lastSeen',
  LatencyMs: 'latencyMs',
  Connected: 'connected',
  Disconnected: 'disconnected',
  NoPeers: 'noPeers',
  AccessDenied: 'accessDenied',
  LoadingAriaLabel: 'loadingAriaLabel',
  FetchError: 'fetchError',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'peer-list',
    name: 'PeerListView',
    stringKeys: PeerListKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Peers',
      nodeId: 'Node ID',
      status: 'Status',
      lastSeen: 'Last Seen',
      latencyMs: 'Latency (ms)',
      connected: 'Connected',
      disconnected: 'Disconnected',
      noPeers: 'No peers found',
      accessDenied: 'Access denied. Admin or System privileges required.',
      loadingAriaLabel: 'Loading peers',
      fetchError: 'Failed to fetch peers',
    },
    [LanguageCodes.FR]: {
      title: 'Pairs',
      nodeId: 'ID du nœud',
      status: 'Statut',
      lastSeen: 'Dernière connexion',
      latencyMs: 'Latence (ms)',
      connected: 'Connecté',
      disconnected: 'Déconnecté',
      noPeers: 'Aucun pair trouvé',
      accessDenied: "Accès refusé. Privilèges d'administrateur ou système requis.",
      loadingAriaLabel: 'Chargement des pairs',
      fetchError: 'Échec de la récupération des pairs',
    },
  },
});
