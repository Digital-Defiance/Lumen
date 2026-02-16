import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const AppShellKeys = createI18nStringKeys('app-shell', {
  AppTitle: 'appTitle',
  NewConnection: 'newConnection',
  OpenDrawer: 'openDrawer',
  LanguageLabel: 'languageLabel',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'app-shell',
    name: 'AppShell',
    stringKeys: AppShellKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      appTitle: 'BrightChain-DB',
      newConnection: 'New Connection',
      openDrawer: 'open drawer',
      languageLabel: 'Language',
    },
    [LanguageCodes.FR]: {
      appTitle: 'BrightChain-DB',
      newConnection: 'Nouvelle connexion',
      openDrawer: 'ouvrir le menu',
      languageLabel: 'Langue',
    },
  },
});
