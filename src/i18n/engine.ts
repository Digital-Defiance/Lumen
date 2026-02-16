import { PluginI18nEngine, LanguageCodes } from '@digitaldefiance/i18n-lib';

export const i18nEngine = PluginI18nEngine.createInstance('brightchain-gui', [
  { id: LanguageCodes.EN_US, name: 'English (US)', code: 'en-US', isDefault: true },
  { id: LanguageCodes.FR, name: 'Français', code: 'fr' },
]);
