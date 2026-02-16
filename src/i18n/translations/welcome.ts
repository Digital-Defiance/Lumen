import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const WelcomeKeys = createI18nStringKeys('welcome', {
  Title: 'title',
  Description: 'description',
  AddConnection: 'addConnection',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'welcome',
    name: 'WelcomeView',
    stringKeys: WelcomeKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'No connections yet',
      description: 'Get started by adding a connection to a BrightChain-DB node.',
      addConnection: 'Add Connection',
    },
    [LanguageCodes.FR]: {
      title: 'Aucune connexion pour le moment',
      description: 'Commencez par ajouter une connexion à un nœud BrightChain-DB.',
      addConnection: 'Ajouter une connexion',
    },
  },
});
