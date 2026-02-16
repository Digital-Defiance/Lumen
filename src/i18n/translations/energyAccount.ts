import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const EnergyAccountKeys = createI18nStringKeys('energy-account', {
  Title: 'title',
  Balance: 'balance',
  AvailableBalance: 'availableBalance',
  Earned: 'earned',
  Spent: 'spent',
  Reserved: 'reserved',
  LookUpTitle: 'lookUpTitle',
  MemberIdLabel: 'memberIdLabel',
  LookUpButton: 'lookUpButton',
  LoadingAriaLabel: 'loadingAriaLabel',
  LoadingMemberAriaLabel: 'loadingMemberAriaLabel',
  FetchError: 'fetchError',
  FetchMemberError: 'fetchMemberError',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'energy-account',
    name: 'EnergyAccountView',
    stringKeys: EnergyAccountKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Energy Account',
      balance: 'Balance:',
      availableBalance: 'Available Balance:',
      earned: 'Earned:',
      spent: 'Spent:',
      reserved: 'Reserved:',
      lookUpTitle: 'Look Up Member Energy',
      memberIdLabel: 'Member ID',
      lookUpButton: 'Look Up',
      loadingAriaLabel: 'Loading energy account',
      loadingMemberAriaLabel: 'Loading member energy',
      fetchError: 'Failed to fetch energy',
      fetchMemberError: 'Failed to fetch member energy',
    },
    [LanguageCodes.FR]: {
      title: "Compte d'énergie",
      balance: 'Solde :',
      availableBalance: 'Solde disponible :',
      earned: 'Gagné :',
      spent: 'Dépensé :',
      reserved: 'Réservé :',
      lookUpTitle: "Rechercher l'énergie d'un membre",
      memberIdLabel: 'ID du membre',
      lookUpButton: 'Rechercher',
      loadingAriaLabel: "Chargement du compte d'énergie",
      loadingMemberAriaLabel: "Chargement de l'énergie du membre",
      fetchError: "Échec de la récupération de l'énergie",
      fetchMemberError: "Échec de la récupération de l'énergie du membre",
    },
  },
});
