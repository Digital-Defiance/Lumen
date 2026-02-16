import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { LanguageCodes, createI18nStringKeys } from '@digitaldefiance/i18n-lib';
import { i18nEngine } from '../engine';

/**
 * Test translation components with distinct EN_US and FR strings.
 * We register multiple components so Property 5 can pick from a pool.
 */
const TestAlphaKeys = createI18nStringKeys('test-alpha', {
  Title: 'title',
  Subtitle: 'subtitle',
  Action: 'action',
} as const);

const TestBetaKeys = createI18nStringKeys('test-beta', {
  Header: 'header',
  Footer: 'footer',
} as const);

/** All component/key pairs with distinct EN/FR translations */
const distinctPairs: Array<{ componentId: string; key: string }> = [
  { componentId: 'test-alpha', key: 'title' },
  { componentId: 'test-alpha', key: 'subtitle' },
  { componentId: 'test-alpha', key: 'action' },
  { componentId: 'test-beta', key: 'header' },
  { componentId: 'test-beta', key: 'footer' },
];

/** The two supported language codes configured on the engine */
const supportedLanguages = [LanguageCodes.EN_US, LanguageCodes.FR] as const;

beforeEach(() => {
  // Reset language to EN_US before each test to avoid pollution
  i18nEngine.setLanguage(LanguageCodes.EN_US);

  // Register test components (idempotent)
  i18nEngine.registerComponentIfNotExists({
    component: { id: 'test-alpha', name: 'Test Alpha', stringKeys: TestAlphaKeys },
    strings: {
      [LanguageCodes.EN_US]: {
        title: 'Alpha Title',
        subtitle: 'Alpha Subtitle',
        action: 'Go',
      },
      [LanguageCodes.FR]: {
        title: 'Titre Alpha',
        subtitle: 'Sous-titre Alpha',
        action: 'Aller',
      },
    },
  });

  i18nEngine.registerComponentIfNotExists({
    component: { id: 'test-beta', name: 'Test Beta', stringKeys: TestBetaKeys },
    strings: {
      [LanguageCodes.EN_US]: {
        header: 'Beta Header',
        footer: 'Beta Footer',
      },
      [LanguageCodes.FR]: {
        header: 'En-tête Beta',
        footer: 'Pied de page Beta',
      },
    },
  });
});

describe('i18n Engine Property Tests', () => {
  /**
   * **Validates: Requirements 5.4**
   *
   * Property 5: Language switch changes translation output
   *
   * For any registered translation component and for any string key that has
   * distinct EN_US and FR translations, translating the key after switching to
   * FR SHALL return a different string than translating the key in EN_US.
   */
  it('Property 5: Language switch changes translation output', () => {
    const pairArb = fc.constantFrom(...distinctPairs);

    fc.assert(
      fc.property(pairArb, ({ componentId, key }) => {
        // Translate in EN_US
        i18nEngine.setLanguage(LanguageCodes.EN_US);
        const enResult = i18nEngine.safeTranslate(componentId, key);

        // Switch to FR and translate again
        i18nEngine.setLanguage(LanguageCodes.FR);
        const frResult = i18nEngine.safeTranslate(componentId, key);

        // The two translations must differ for keys with distinct strings
        expect(enResult).not.toBe(frResult);

        // Reset for next iteration
        i18nEngine.setLanguage(LanguageCodes.EN_US);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 6.2**
   *
   * Property 6: setLanguage updates engine state
   *
   * For any supported language code, calling setLanguage(code) on the i18n
   * engine SHALL cause getContext().language to return that same language code.
   */
  it('Property 6: setLanguage updates engine state', () => {
    const langArb = fc.constantFrom(...supportedLanguages);

    fc.assert(
      fc.property(langArb, (lang) => {
        i18nEngine.setLanguage(lang);
        expect(i18nEngine.getContext().language).toBe(lang);
      }),
      { numRuns: 100 },
    );
  });
});
