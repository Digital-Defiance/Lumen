import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const DocumentEditorKeys = createI18nStringKeys('document-editor', {
  InsertTitle: 'insertTitle',
  EditTitle: 'editTitle',
  IdLabel: 'idLabel',
  SubmitLabel: 'submitLabel',
  CancelLabel: 'cancelLabel',
  JsonError: 'jsonError',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'document-editor',
    name: 'DocumentEditor',
    stringKeys: DocumentEditorKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      insertTitle: 'Insert Document',
      editTitle: 'Edit Document',
      idLabel: 'ID',
      submitLabel: 'Submit',
      cancelLabel: 'Cancel',
      jsonError: 'Invalid JSON',
    },
    [LanguageCodes.FR]: {
      insertTitle: 'Insérer un document',
      editTitle: 'Modifier le document',
      idLabel: 'ID',
      submitLabel: 'Soumettre',
      cancelLabel: 'Annuler',
      jsonError: 'JSON invalide',
    },
  },
});
