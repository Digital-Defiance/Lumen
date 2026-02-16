import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const PoolListKeys = createI18nStringKeys('pool-list', {
  Title: 'title',
  PoolId: 'poolId',
  BlockCount: 'blockCount',
  TotalSize: 'totalSize',
  Members: 'members',
  Encrypted: 'encrypted',
  EncryptedLabel: 'encryptedLabel',
  UnencryptedLabel: 'unencryptedLabel',
  NoPools: 'noPools',
  LoadingAriaLabel: 'loadingAriaLabel',
  FetchError: 'fetchError',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'pool-list',
    name: 'PoolListView',
    stringKeys: PoolListKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Pools',
      poolId: 'Pool ID',
      blockCount: 'Block Count',
      totalSize: 'Total Size',
      members: 'Members',
      encrypted: 'Encrypted',
      encryptedLabel: 'Encrypted',
      unencryptedLabel: 'Unencrypted',
      noPools: 'No pools found',
      loadingAriaLabel: 'Loading pools',
      fetchError: 'Failed to fetch pools',
    },
    [LanguageCodes.FR]: {
      title: 'Pools',
      poolId: 'ID du pool',
      blockCount: 'Nombre de blocs',
      totalSize: 'Taille totale',
      members: 'Membres',
      encrypted: 'Chiffré',
      encryptedLabel: 'Chiffré',
      unencryptedLabel: 'Non chiffré',
      noPools: 'Aucun pool trouvé',
      loadingAriaLabel: 'Chargement des pools',
      fetchError: 'Échec de la récupération des pools',
    },
  },
});
