import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const NavigationKeys = createI18nStringKeys('navigation', {
  Status: 'status',
  Energy: 'energy',
  Pools: 'pools',
  Events: 'events',
  Peers: 'peers',
  StorageStats: 'storageStats',
  DiscoverPools: 'discoverPools',
  PoolManagement: 'poolManagement',
  Logout: 'logout',
  NoConnectionsYet: 'noConnectionsYet',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'navigation',
    name: 'NavigationTree',
    stringKeys: NavigationKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      status: 'Status',
      energy: 'Energy',
      pools: 'Pools',
      events: 'Events',
      peers: 'Peers',
      storageStats: 'Storage Stats',
      discoverPools: 'Discover Pools',
      poolManagement: 'Pool Management',
      logout: 'Logout',
      noConnectionsYet: 'No connections yet',
    },
    [LanguageCodes.FR]: {
      status: 'Statut',
      energy: 'Énergie',
      pools: 'Pools',
      events: 'Événements',
      peers: 'Pairs',
      storageStats: 'Statistiques de stockage',
      discoverPools: 'Découvrir les pools',
      poolManagement: 'Gestion des pools',
      logout: 'Déconnexion',
      noConnectionsYet: 'Aucune connexion pour le moment',
    },
  },
});
