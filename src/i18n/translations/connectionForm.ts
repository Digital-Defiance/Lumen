import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const ConnectionFormKeys = createI18nStringKeys('connection-form', {
  NewConnection: 'newConnection',
  EditConnection: 'editConnection',
  DisplayName: 'displayName',
  Host: 'host',
  Port: 'port',
  Username: 'username',
  Password: 'password',
  TestConnection: 'testConnection',
  Testing: 'testing',
  Save: 'save',
  Saving: 'saving',
  Tls: 'tls',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'connection-form',
    name: 'ConnectionFormView',
    stringKeys: ConnectionFormKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      newConnection: 'New Connection',
      editConnection: 'Edit Connection',
      displayName: 'Display Name',
      host: 'Host',
      port: 'Port',
      username: 'Username',
      password: 'Password',
      testConnection: 'Test Connection',
      testing: 'Testing…',
      save: 'Save',
      saving: 'Saving…',
      tls: 'Use TLS (HTTPS)',
    },
    [LanguageCodes.FR]: {
      newConnection: 'Nouvelle connexion',
      editConnection: 'Modifier la connexion',
      displayName: "Nom d'affichage",
      host: 'Hôte',
      port: 'Port',
      username: "Nom d'utilisateur",
      password: 'Mot de passe',
      testConnection: 'Tester la connexion',
      testing: 'Test en cours…',
      save: 'Enregistrer',
      saving: 'Enregistrement…',
      tls: 'Utiliser TLS (HTTPS)',
    },
  },
});
