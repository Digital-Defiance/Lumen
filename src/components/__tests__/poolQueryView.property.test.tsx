// Feature: pool-data-gui, Property 11: PoolQueryView renders all returned documents

import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { PoolQueryView } from '../PoolQueryView';
import { MockPoolDataAdapter } from '../../services/mockPoolDataAdapter';
import type { BsonDocument } from '../../services/poolDataAdapter';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/poolQueryView';
import '../../i18n/translations/queryBuilder';
import '../../i18n/translations/documentEditor';

// --- Generators ----------------------------------------------------------

/**
 * Generate a unique _id string with a distinctive prefix to avoid
 * collisions with other rendered text (labels, numbers, etc.).
 */
const docIdArb: fc.Arbitrary<string> = fc
  .stringMatching(/^[a-f0-9]{12}$/)
  .map((hex) => `docid-${hex}`);

/**
 * Generate a single BsonDocument with a unique _id and simple scalar fields.
 * Field values use large offset ranges per document index to avoid collisions.
 */
function bsonDocArb(index: number): fc.Arbitrary<BsonDocument> {
  return fc.record({
    _id: docIdArb,
    value: fc.integer({ min: 1000000 + index * 100000, max: 1099999 + index * 100000 }),
    label: fc.stringMatching(/^lbl-[a-z]{4}$/).map((s) => `${s}-${index}`),
  }) as fc.Arbitrary<BsonDocument>;
}

/**
 * Generate a non-empty array of BsonDocuments (1–5) with unique _ids.
 */
const bsonDocArrayArb: fc.Arbitrary<BsonDocument[]> = fc
  .integer({ min: 1, max: 5 })
  .chain((len) => fc.tuple(...Array.from({ length: len }, (_, i) => bsonDocArb(i))))
  .map((tuple) =>
    tuple.map((doc, i) => ({
      ...doc,
      _id: `${String(doc._id)}-${i}`,
    })),
  );

// --- Helpers -------------------------------------------------------------

function renderPoolQueryView(adapter: MockPoolDataAdapter) {
  return render(
    <I18nProvider>
      <PoolQueryView
        poolDataAdapter={adapter}
        poolId="test-pool"
        collection="test-collection"
      />
    </I18nProvider>,
  );
}

// --- Property Test -------------------------------------------------------

describe('Property 11: PoolQueryView renders all returned documents', () => {
  beforeEach(() => {
    cleanup();
  });

  it('**Validates: Requirements 4.3, 5.2** — every document _id appears in tabular view and tree view', async () => {
    await fc.assert(
      fc.asyncProperty(bsonDocArrayArb, async (docs) => {
        const adapter = new MockPoolDataAdapter();
        adapter.seed('test-pool', 'test-collection', docs);

        const { unmount } = renderPoolQueryView(adapter);

        try {
          // --- Tabular view (default) ---
          // Wait for documents to load (loading spinner disappears and first _id appears)
          await waitFor(() => {
            expect(screen.getAllByText(String(docs[0]._id)).length).toBeGreaterThanOrEqual(1);
          }, { timeout: 3000 });

          // Every document's _id must appear in the rendered output
          for (const doc of docs) {
            const id = String(doc._id);
            // getAllByText to handle multiple occurrences (table cell + action row caption)
            expect(screen.getAllByText(id).length).toBeGreaterThanOrEqual(1);
          }

          // --- Switch to tree view ---
          const treeToggle = screen.getByRole('button', { name: /json/i });
          fireEvent.click(treeToggle);

          // Wait for tree view to render
          await waitFor(() => {
            // The first doc's _id is used as the TreeNode label
            expect(screen.getAllByText(String(docs[0]._id)).length).toBeGreaterThanOrEqual(1);
          }, { timeout: 3000 });

          // Every document's _id must still appear in tree view
          for (const doc of docs) {
            const id = String(doc._id);
            expect(screen.getAllByText(id).length).toBeGreaterThanOrEqual(1);
          }
        } finally {
          unmount();
          cleanup();
        }
      }),
      { numRuns: 100 },
    );
  }, 120000);
});

// Feature: pool-data-gui, Property 15: PoolQueryView auto-executes default query on mount

describe('Property 15: PoolQueryView auto-executes default query on mount', () => {
  beforeEach(() => {
    cleanup();
  });

  it('**Validates: Requirements 9.3** — mounting PoolQueryView calls findDocuments exactly once with default query args', async () => {
    const nonEmptyString = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => s.trim().length > 0);

    await fc.assert(
      fc.asyncProperty(nonEmptyString, nonEmptyString, async (poolId, collectionName) => {
        const adapter = new MockPoolDataAdapter();

        // Wrap findDocuments with a spy to track calls
        const calls: Array<{ filter: unknown; limit: unknown; skip: unknown }> = [];
        const originalFindDocuments = adapter.findDocuments.bind(adapter);
        adapter.findDocuments = async (pid, col, options) => {
          calls.push({
            filter: options?.filter ?? {},
            limit: options?.limit,
            skip: options?.skip,
          });
          return originalFindDocuments(pid, col, options);
        };

        const { unmount } = render(
          <I18nProvider>
            <PoolQueryView
              poolDataAdapter={adapter}
              poolId={poolId}
              collection={collectionName}
            />
          </I18nProvider>,
        );

        try {
          // Wait for the component to settle (initial query completes)
          await waitFor(() => {
            expect(calls.length).toBeGreaterThanOrEqual(1);
          }, { timeout: 3000 });

          // Exactly one call on mount
          expect(calls.length).toBe(1);

          // Must be called with the default query parameters
          expect(calls[0].filter).toEqual({});
          expect(calls[0].limit).toBe(20);
          expect(calls[0].skip).toBe(0);
        } finally {
          unmount();
          cleanup();
        }
      }),
      { numRuns: 100 },
    );
  }, 120000);
});

// Feature: pool-data-gui, Property 16: CRUD error leaves results unchanged

describe('Property 16: CRUD error leaves results unchanged', () => {
  beforeEach(() => {
    cleanup();
  });

  it('**Validates: Requirements 6.6** — after a deleteOne error, the same document IDs remain displayed and a snackbar appears', async () => {
    await fc.assert(
      fc.asyncProperty(bsonDocArrayArb, async (docs) => {
        const adapter = new MockPoolDataAdapter();
        adapter.seed('test-pool', 'test-collection', docs);

        // Override deleteOne to always reject
        adapter.deleteOne = async (_poolId: string, _collection: string, _id: string): Promise<number> => {
          throw new Error('delete-error-injected');
        };

        const { unmount } = renderPoolQueryView(adapter);

        try {
          // Wait for initial results to load
          await waitFor(() => {
            expect(screen.getAllByText(String(docs[0]._id)).length).toBeGreaterThanOrEqual(1);
          }, { timeout: 3000 });

          // Capture the document IDs currently displayed
          const beforeIds = docs.map((d) => String(d._id));

          // Click the delete button for the first document
          const firstDocId = String(docs[0]._id);
          const deleteButton = screen.getByRole('button', { name: new RegExp(`Delete Document ${firstDocId}`, 'i') });
          fireEvent.click(deleteButton);

          // Confirm the delete in the dialog
          const confirmButton = await screen.findByRole('button', { name: /^delete$/i });
          fireEvent.click(confirmButton);

          // Wait for the snackbar error message to appear
          await waitFor(() => {
            expect(screen.getByText('delete-error-injected')).toBeTruthy();
          }, { timeout: 3000 });

          // Assert all original document IDs are still displayed
          for (const id of beforeIds) {
            expect(screen.getAllByText(id).length).toBeGreaterThanOrEqual(1);
          }
        } finally {
          unmount();
          cleanup();
        }
      }),
      { numRuns: 50 },
    );
  }, 120000);
});
