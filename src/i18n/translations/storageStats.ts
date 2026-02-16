import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const StorageStatsKeys = createI18nStringKeys('storage-stats', {
  Title: 'title',
  TotalCapacity: 'totalCapacity',
  CurrentUsage: 'currentUsage',
  AvailableSpace: 'availableSpace',
  TotalBlocks: 'totalBlocks',
  BlockCountsByType: 'blockCountsByType',
  NoBlockTypeData: 'noBlockTypeData',
  AccessDenied: 'accessDenied',
  LoadingAriaLabel: 'loadingAriaLabel',
  FetchError: 'fetchError',
  StorageAlertReceived: 'storageAlertReceived',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'storage-stats',
    name: 'StorageStatsView',
    stringKeys: StorageStatsKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Storage Stats',
      totalCapacity: 'Total Capacity',
      currentUsage: 'Current Usage',
      availableSpace: 'Available Space',
      totalBlocks: 'Total Blocks',
      blockCountsByType: 'Block Counts by Type',
      noBlockTypeData: 'No block type data available',
      accessDenied: 'Access denied. Admin or System privileges required.',
      loadingAriaLabel: 'Loading storage stats',
      fetchError: 'Failed to fetch storage stats',
      storageAlertReceived: 'Storage alert received',
    },
    [LanguageCodes.FR]: {
      title: 'Statistiques de stockage',
      totalCapacity: 'Capacité totale',
      currentUsage: 'Utilisation actuelle',
      availableSpace: 'Espace disponible',
      totalBlocks: 'Total des blocs',
      blockCountsByType: 'Nombre de blocs par type',
      noBlockTypeData: 'Aucune donnée de type de bloc disponible',
      accessDenied: "Accès refusé. Privilèges d'administrateur ou système requis.",
      loadingAriaLabel: 'Chargement des statistiques de stockage',
      fetchError: 'Échec de la récupération des statistiques de stockage',
      storageAlertReceived: 'Alerte de stockage reçue',
    },
  },
});
