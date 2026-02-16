// Feature: pool-data-gui, Property 13: DocumentEditor disables submit on invalid JSON

import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { DocumentEditor } from '../DocumentEditor';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/documentEditor';

/**
 * Arbitrary that generates strings that are NOT valid JSON.
 */
const invalidJsonArb: fc.Arbitrary<string> = fc
  .string({ minLength: 1 })
  .filter((s) => {
    try {
      JSON.parse(s);
      return false; // valid JSON — skip
    } catch {
      return true; // invalid JSON — keep
    }
  });

describe('Feature: pool-data-gui, Property 13: DocumentEditor disables submit on invalid JSON', () => {
  it('**Validates: Requirements 6.7** — submit button is disabled for any invalid JSON string', async () => {
    await fc.assert(
      fc.asyncProperty(invalidJsonArb, async (invalidJson) => {
        const { unmount } = render(
          <I18nProvider>
            <DocumentEditor
              initialDoc={null}
              onSubmit={vi.fn()}
              onClose={vi.fn()}
              mode="insert"
            />
          </I18nProvider>,
        );

        try {
          const textarea = screen.getByRole('textbox', { name: 'document-json-editor' });
          fireEvent.change(textarea, { target: { value: invalidJson } });

          const submitBtn = screen.getByRole('button', { name: 'Submit' });
          expect(submitBtn).toHaveProperty('disabled', true);
        } finally {
          unmount();
          cleanup();
        }
      }),
      { numRuns: 100 },
    );
  }, 30000);
});
