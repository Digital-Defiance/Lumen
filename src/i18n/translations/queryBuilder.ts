import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const QueryBuilderKeys = createI18nStringKeys('query-builder', {
  FilterLabel: 'filterLabel',
  SortLabel: 'sortLabel',
  ProjectionLabel: 'projectionLabel',
  LimitLabel: 'limitLabel',
  SkipLabel: 'skipLabel',
  SubmitLabel: 'submitLabel',
  FilterError: 'filterError',
  LoadingAriaLabel: 'loadingAriaLabel',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'query-builder',
    name: 'QueryBuilder',
    stringKeys: QueryBuilderKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      filterLabel: 'Filter (JSON)',
      sortLabel: 'Sort (JSON)',
      projectionLabel: 'Projection (JSON)',
      limitLabel: 'Limit',
      skipLabel: 'Skip',
      submitLabel: 'Run Query',
      filterError: 'Invalid JSON: filter must be a valid JSON object',
      loadingAriaLabel: 'Query running',
    },
    [LanguageCodes.FR]: {
      filterLabel: 'Filtre (JSON)',
      sortLabel: 'Tri (JSON)',
      projectionLabel: 'Projection (JSON)',
      limitLabel: 'Limite',
      skipLabel: 'Décalage',
      submitLabel: 'Exécuter la requête',
      filterError: 'JSON invalide : le filtre doit être un objet JSON valide',
      loadingAriaLabel: 'Requête en cours',
    },
  },
});
