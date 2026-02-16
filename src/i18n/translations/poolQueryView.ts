import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const PoolQueryViewKeys = createI18nStringKeys('pool-query-view', {
  Title: 'title',
  InsertDocument: 'insertDocument',
  EditDocument: 'editDocument',
  DeleteDocument: 'deleteDocument',
  ConfirmDelete: 'confirmDelete',
  ConfirmDeleteMessage: 'confirmDeleteMessage',
  Cancel: 'cancel',
  Confirm: 'confirm',
  JsonView: 'jsonView',
  TableView: 'tableView',
  EmptyState: 'emptyState',
  FetchError: 'fetchError',
  LoadingAriaLabel: 'loadingAriaLabel',
  Page: 'page',
  RowsPerPage: 'rowsPerPage',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'pool-query-view',
    name: 'PoolQueryView',
    stringKeys: PoolQueryViewKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Query Documents',
      insertDocument: 'Insert Document',
      editDocument: 'Edit Document',
      deleteDocument: 'Delete Document',
      confirmDelete: 'Confirm Delete',
      confirmDeleteMessage: 'Are you sure you want to delete this document? This action cannot be undone.',
      cancel: 'Cancel',
      confirm: 'Delete',
      jsonView: 'JSON',
      tableView: 'Table',
      emptyState: 'No documents found.',
      fetchError: 'Failed to fetch documents',
      loadingAriaLabel: 'Loading documents',
      page: 'Page',
      rowsPerPage: 'Rows per page',
    },
    [LanguageCodes.FR]: {
      title: 'Interroger les documents',
      insertDocument: 'Insérer un document',
      editDocument: 'Modifier le document',
      deleteDocument: 'Supprimer le document',
      confirmDelete: 'Confirmer la suppression',
      confirmDeleteMessage: 'Êtes-vous sûr de vouloir supprimer ce document ? Cette action est irréversible.',
      cancel: 'Annuler',
      confirm: 'Supprimer',
      jsonView: 'JSON',
      tableView: 'Tableau',
      emptyState: 'Aucun document trouvé.',
      fetchError: 'Échec du chargement des documents',
      loadingAriaLabel: 'Chargement des documents',
      page: 'Page',
      rowsPerPage: 'Lignes par page',
    },
  },
});
