import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const NodeStatusKeys = createI18nStringKeys('node-status', {
  Title: 'title',
  Health: 'health',
  Healthy: 'healthy',
  Unhealthy: 'unhealthy',
  PartitionMode: 'partitionMode',
  Partitioned: 'partitioned',
  Connected: 'connected',
  DisconnectedPeers: 'disconnectedPeers',
  Uptime: 'uptime',
  Version: 'version',
  Capabilities: 'capabilities',
  LoadingAriaLabel: 'loadingAriaLabel',
  FetchError: 'fetchError',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'node-status',
    name: 'NodeStatusView',
    stringKeys: NodeStatusKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Node Status',
      health: 'Health:',
      healthy: 'Healthy',
      unhealthy: 'Unhealthy',
      partitionMode: 'Partition Mode:',
      partitioned: 'Partitioned',
      connected: 'Connected',
      disconnectedPeers: 'Disconnected Peers:',
      uptime: 'Uptime:',
      version: 'Version:',
      capabilities: 'Capabilities:',
      loadingAriaLabel: 'Loading node status',
      fetchError: 'Failed to fetch node status',
    },
    [LanguageCodes.FR]: {
      title: 'État du nœud',
      health: 'Santé :',
      healthy: 'En bonne santé',
      unhealthy: 'En mauvaise santé',
      partitionMode: 'Mode partition :',
      partitioned: 'Partitionné',
      connected: 'Connecté',
      disconnectedPeers: 'Pairs déconnectés :',
      uptime: 'Temps de fonctionnement :',
      version: 'Version :',
      capabilities: 'Capacités :',
      loadingAriaLabel: "Chargement de l'état du nœud",
      fetchError: "Échec de la récupération de l'état du nœud",
    },
  },
});
