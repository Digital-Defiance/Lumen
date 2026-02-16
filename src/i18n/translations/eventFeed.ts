import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const EventFeedKeys = createI18nStringKeys('event-feed', {
  Title: 'title',
  FilterByType: 'filterByType',
  FilterAll: 'filterAll',
  NoEvents: 'noEvents',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'event-feed',
    name: 'EventFeedView',
    stringKeys: EventFeedKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Event Feed',
      filterByType: 'Filter by type',
      filterAll: 'All',
      noEvents: 'No events yet.',
    },
    [LanguageCodes.FR]: {
      title: 'Flux d\'événements',
      filterByType: 'Filtrer par type',
      filterAll: 'Tous',
      noEvents: 'Aucun événement pour le moment.',
    },
  },
});
