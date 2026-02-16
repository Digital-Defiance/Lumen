// Feature: pool-data-gui, Property 10: QueryBuilder rejects invalid filter JSON

import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { QueryBuilder } from '../QueryBuilder';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/queryBuilder';

// --- Generators ----------------------------------------------------------

/**
 * Generates strings that are NOT valid JSON.
 * Covers: plain words, partial objects, trailing commas, unquoted keys, etc.
 */
const invalidJsonArb: fc.Arbitrary<string> = fc.oneof(
  // Plain words / identifiers (not valid JSON values)
  fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_]{1,15}$/).filter((s) => {
    // Exclude the three JSON literals that ARE valid JSON
    return s !== 'true' && s !== 'false' && s !== 'null';
  }),
  // Partial/malformed objects
  fc.constantFrom(
    '{',
    '{key: value}',
    '{"key": }',
    '{"key": "value",}',
    '{key: "value"}',
    '{"a": 1, "b":}',
    '[',
    '[1, 2,]',
    '{}{}',
    '1 2',
    'undefined',
    'NaN',
  ),
);

/**
 * Generates strings that ARE valid JSON objects (the expected filter type).
 */
const validJsonObjectArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant('{}'),
  fc.record({
    key: fc.stringMatching(/^[a-z]{1,8}$/),
    value: fc.oneof(fc.integer(), fc.boolean(), fc.constant(null)),
  }).map(({ key, value }) => JSON.stringify({ [key]: value })),
  fc.record({
    a: fc.integer({ min: 0, max: 100 }),
    b: fc.string({ minLength: 1, maxLength: 5 }),
  }).map((obj) => JSON.stringify(obj)),
);

// --- Helpers -------------------------------------------------------------

function renderQueryBuilder(onSubmit = vi.fn()) {
  return render(
    <I18nProvider>
      <QueryBuilder onSubmit={onSubmit} loading={false} />
    </I18nProvider>,
  );
}

function getFilterInput() {
  // The filter textarea is the first multiline input
  return screen.getAllByRole('textbox')[0];
}

function getSubmitButton() {
  return screen.getByRole('button', { name: /run query/i });
}

// --- Property Tests ------------------------------------------------------

describe('Property 10: QueryBuilder rejects invalid filter JSON', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('**Validates: Requirements 4.8** — invalid JSON filter shows error and onSubmit is NOT called', () => {
    fc.assert(
      fc.property(invalidJsonArb, (invalidJson) => {
        const onSubmit = vi.fn();
        const { unmount } = renderQueryBuilder(onSubmit);

        const filterInput = getFilterInput();
        fireEvent.change(filterInput, { target: { value: invalidJson } });
        fireEvent.click(getSubmitButton());

        // onSubmit must NOT be called
        expect(onSubmit).not.toHaveBeenCalled();

        // A validation error must be visible
        expect(screen.getByText(/invalid json/i)).toBeTruthy();

        unmount();
        cleanup();
      }),
      { numRuns: 100 },
    );
  }, 60000);

  it('**Validates: Requirements 4.8** — valid JSON object filter calls onSubmit and shows no error', () => {
    fc.assert(
      fc.property(validJsonObjectArb, (validJson) => {
        const onSubmit = vi.fn();
        const { unmount } = renderQueryBuilder(onSubmit);

        const filterInput = getFilterInput();
        fireEvent.change(filterInput, { target: { value: validJson } });
        fireEvent.click(getSubmitButton());

        // onSubmit MUST be called once
        expect(onSubmit).toHaveBeenCalledOnce();

        // No filter error should be visible
        expect(screen.queryByText(/invalid json/i)).toBeNull();

        unmount();
        cleanup();
      }),
      { numRuns: 100 },
    );
  }, 60000);
});
