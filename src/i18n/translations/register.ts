import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

export const RegisterKeys = createI18nStringKeys('register', {
  Title: 'title',
  Username: 'username',
  Email: 'email',
  Password: 'password',
  Submit: 'submit',
  Submitting: 'submitting',
  SwitchToLogin: 'switchToLogin',
  Login: 'login',
  EmailAlreadyRegistered: 'emailAlreadyRegistered',
  UnexpectedError: 'unexpectedError',
} as const);

i18nEngine.registerComponentIfNotExists({
  component: {
    id: 'register',
    name: 'RegisterView',
    stringKeys: RegisterKeys,
  },
  strings: {
    [LanguageCodes.EN_US]: {
      title: 'Register',
      username: 'Username',
      email: 'Email',
      password: 'Password',
      submit: 'Register',
      submitting: 'Registering…',
      switchToLogin: 'Already have an account?',
      login: 'Login',
      emailAlreadyRegistered: 'Email is already registered',
      unexpectedError: 'An unexpected error occurred. Please try again.',
    },
    [LanguageCodes.FR]: {
      title: 'Inscription',
      username: "Nom d'utilisateur",
      email: 'E-mail',
      password: 'Mot de passe',
      submit: "S'inscrire",
      submitting: 'Inscription en cours…',
      switchToLogin: 'Vous avez déjà un compte ?',
      login: 'Connexion',
      emailAlreadyRegistered: "L'adresse e-mail est déjà enregistrée",
      unexpectedError: 'Une erreur inattendue est survenue. Veuillez réessayer.',
    },
  },
});
