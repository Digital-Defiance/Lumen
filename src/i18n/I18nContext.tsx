import { useI18n, I18nProvider as PackageI18nProvider } from '@digitaldefiance/express-suite-react-components';
import { i18nEngine } from './engine';
import type { ReactNode } from 'react';

export function I18nProvider({ children }: { children: ReactNode }) {
  return (
    <PackageI18nProvider i18nEngine={i18nEngine}>
      {children}
    </PackageI18nProvider>
  );
}

export { useI18n };

export function useTranslation(componentId: string) {
  const { tComponent, changeLanguage, currentLanguage } = useI18n();
  return {
    t: (key: string, vars?: Record<string, string | number>) => tComponent(componentId, key, vars),
    language: currentLanguage,
    setLanguage: changeLanguage,
  };
}
