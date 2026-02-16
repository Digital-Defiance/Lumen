import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { I18nProvider, useTranslation } from '../I18nContext';
import { i18nEngine } from '../engine';
import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';

const TestKeys = createI18nStringKeys('test-comp', {
  Greeting: 'greeting',
  Farewell: 'farewell',
} as const);

// Register a test component for translation lookups
beforeEach(() => {
  i18nEngine.registerComponentIfNotExists({
    component: {
      id: 'test-comp',
      name: 'Test Component',
      stringKeys: TestKeys,
    },
    strings: {
      [LanguageCodes.EN_US]: {
        greeting: 'Hello',
        farewell: 'Goodbye',
      },
      [LanguageCodes.FR]: {
        greeting: 'Bonjour',
        farewell: 'Au revoir',
      },
    },
  });
  // Reset to default language
  i18nEngine.setLanguage(LanguageCodes.EN_US);
});

describe('I18nProvider', () => {
  it('provides translation context to children', () => {
    function TestChild() {
      const { t } = useTranslation('test-comp');
      return <span>{t('greeting')}</span>;
    }

    render(
      <I18nProvider>
        <TestChild />
      </I18nProvider>,
    );

    expect(screen.getByText('Hello')).toBeTruthy();
  });

  it('provides current language', () => {
    function TestChild() {
      const { language } = useTranslation('test-comp');
      return <span data-testid="lang">{language}</span>;
    }

    render(
      <I18nProvider>
        <TestChild />
      </I18nProvider>,
    );

    expect(screen.getByTestId('lang').textContent).toBe(LanguageCodes.EN_US);
  });

  it('re-renders consumers when language changes', () => {
    function TestChild() {
      const { t, setLanguage } = useTranslation('test-comp');
      return (
        <div>
          <span data-testid="text">{t('greeting')}</span>
          <button onClick={() => setLanguage(LanguageCodes.FR)}>Switch</button>
        </div>
      );
    }

    render(
      <I18nProvider>
        <TestChild />
      </I18nProvider>,
    );

    expect(screen.getByTestId('text').textContent).toBe('Hello');

    act(() => {
      screen.getByText('Switch').click();
    });

    expect(screen.getByTestId('text').textContent).toBe('Bonjour');
  });
});

describe('useTranslation', () => {
  it('throws when used outside I18nProvider', () => {
    function BadChild() {
      useTranslation('test-comp');
      return null;
    }

    expect(() => render(<BadChild />)).toThrow(
      'useTranslation must be used within I18nProvider',
    );
  });

  it('scopes t() to the given componentId', () => {
    function TestChild() {
      const { t } = useTranslation('test-comp');
      return <span>{t('farewell')}</span>;
    }

    render(
      <I18nProvider>
        <TestChild />
      </I18nProvider>,
    );

    expect(screen.getByText('Goodbye')).toBeTruthy();
  });

  it('returns a placeholder for unregistered keys', () => {
    function TestChild() {
      const { t } = useTranslation('test-comp');
      return <span data-testid="missing">{t('nonexistent')}</span>;
    }

    render(
      <I18nProvider>
        <TestChild />
      </I18nProvider>,
    );

    // safeTranslate returns a placeholder like "[test-comp.nonexistent]"
    const text = screen.getByTestId('missing').textContent ?? '';
    expect(text).toContain('nonexistent');
  });
});
