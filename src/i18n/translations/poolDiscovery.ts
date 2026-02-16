import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const PoolDiscoveryKeys = createI18nStringKeys('pool-discovery', {
  Title: 'title',
  DiscoverButton: 'discoverButton',
  DiscoveredPools: 'discoveredPools',
  QueriedPeers: 'queriedPeers',
  UnreachablePeers: 'unreachablePeers',
  PoolId: 'poolId',
  BlockCount: 'blockCount',
  TotalSize: 'totalSize',
  Members: 'members',
  Encrypted: 'encrypted',
  EncryptedLabel: 'encryptedLabel',
  UnencryptedLabel: 'unencryptedLabel',
  AccessDenied: 'accessDenied',
  LoadingAriaLabel: 'loadingAriaLabel',
  FetchError: 'fetchError',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'pool-discovery',
    name: 'PoolDiscoveryView',
    stringKeys: PoolDiscoveryKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Pool Discovery',
      discoverButton: 'Discover Pools',
      discoveredPools: 'Discovered Pools',
      queriedPeers: 'Queried Peers',
      unreachablePeers: 'Unreachable Peers',
      poolId: 'Pool ID',
      blockCount: 'Block Count',
      totalSize: 'Total Size',
      members: 'Members',
      encrypted: 'Encrypted',
      encryptedLabel: 'Encrypted',
      unencryptedLabel: 'Unencrypted',
      accessDenied: 'Access denied. Admin or System privileges required.',
      loadingAriaLabel: 'Discovering pools',
      fetchError: 'Failed to discover pools',
    },
    [LanguageCodes.FR]: {
      title: 'Découverte de pools',
      discoverButton: 'Découvrir les pools',
      discoveredPools: 'Pools découverts',
      queriedPeers: 'Pairs interrogés',
      unreachablePeers: 'Pairs injoignables',
      poolId: 'ID du pool',
      blockCount: 'Nombre de blocs',
      totalSize: 'Taille totale',
      members: 'Membres',
      encrypted: 'Chiffré',
      encryptedLabel: 'Chiffré',
      unencryptedLabel: 'Non chiffré',
      accessDenied: "Accès refusé. Privilèges d'administrateur ou système requis.",
      loadingAriaLabel: 'Découverte des pools en cours',
      fetchError: 'Échec de la découverte des pools',
    },
  },
});
