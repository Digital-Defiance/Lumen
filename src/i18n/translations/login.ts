import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const LoginKeys = createI18nStringKeys('login', {
  Title: 'title',
  Username: 'username',
  Password: 'password',
  Submit: 'submit',
  Submitting: 'submitting',
  SwitchToRegister: 'switchToRegister',
  Register: 'register',
  InvalidCredentials: 'invalidCredentials',
  UnexpectedError: 'unexpectedError',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'login',
    name: 'LoginView',
    stringKeys: LoginKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Login',
      username: 'Username',
      password: 'Password',
      submit: 'Login',
      submitting: 'Logging in…',
      switchToRegister: "Don't have an account?",
      register: 'Register',
      invalidCredentials: 'Invalid credentials',
      unexpectedError: 'An unexpected error occurred. Please try again.',
    },
    [LanguageCodes.FR]: {
      title: 'Connexion',
      username: "Nom d'utilisateur",
      password: 'Mot de passe',
      submit: 'Connexion',
      submitting: 'Connexion en cours…',
      switchToRegister: "Vous n'avez pas de compte ?",
      register: "S'inscrire",
      invalidCredentials: 'Identifiants invalides',
      unexpectedError: 'Une erreur inattendue est survenue. Veuillez réessayer.',
    },
  },
});
