import { render, screen, waitFor, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PoolQueryView } from '../PoolQueryView';
import { MockPoolDataAdapter } from '../../services/mockPoolDataAdapter';
import type { BsonDocument } from '../../services/poolDataAdapter';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/poolQueryView';
import '../../i18n/translations/queryBuilder';
import '../../i18n/translations/documentEditor';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderView(adapter: MockPoolDataAdapter) {
  return render(
    <I18nProvider>
      <PoolQueryView
        poolDataAdapter={adapter}
        poolId="test-pool"
        collection="test-col"
      />
    </I18nProvider>,
  );
}

function makeDocs(count: number): BsonDocument[] {
  return Array.from({ length: count }, (_, i) => ({
    _id: `doc-${i}`,
    value: i,
  }));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('PoolQueryView unit tests', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  // -------------------------------------------------------------------------
  // Requirement 4.4 — empty state message
  // -------------------------------------------------------------------------

  it('displays empty-state message when findDocuments returns []', async () => {
    const adapter = new MockPoolDataAdapter();
    adapter.seed('test-pool', 'test-col', []);

    renderView(adapter);

    await waitFor(() => {
      expect(screen.getByText('No documents found.')).toBeTruthy();
    });
  });

  // -------------------------------------------------------------------------
  // Requirement 4.5 — error alert when findDocuments rejects
  // -------------------------------------------------------------------------

  it('displays error alert when findDocuments rejects', async () => {
    const adapter = new MockPoolDataAdapter();
    adapter.findDocuments = vi.fn().mockRejectedValue(new Error('fetch-failed'));

    renderView(adapter);

    await waitFor(() => {
      expect(screen.getByText('fetch-failed')).toBeTruthy();
    });

    // Should be rendered as an MUI Alert (role="alert")
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('preserves last successful result when findDocuments rejects on re-query', async () => {
    const adapter = new MockPoolDataAdapter();
    const docs = makeDocs(2);
    adapter.seed('test-pool', 'test-col', docs);

    renderView(adapter);

    // Wait for initial successful load
    await waitFor(() => {
      expect(screen.getAllByText('doc-0').length).toBeGreaterThanOrEqual(1);
    });

    // Now make findDocuments reject on the next call
    adapter.findDocuments = vi.fn().mockRejectedValue(new Error('network-error'));

    // Submit the query builder to trigger a re-query
    const submitBtn = screen.getByRole('button', { name: /run query/i });
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    await waitFor(() => {
      expect(screen.getByText('network-error')).toBeTruthy();
    });

    // Previous results should still be visible
    expect(screen.getAllByText('doc-0').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('doc-1').length).toBeGreaterThanOrEqual(1);
  });

  // -------------------------------------------------------------------------
  // Requirement 4.6 — pagination calls findDocuments with updated skip
  // -------------------------------------------------------------------------

  it('calls findDocuments with updated skip when navigating to next page', async () => {
    const adapter = new MockPoolDataAdapter();
    // Seed 25 docs so there is a second page with default limit=20
    adapter.seed('test-pool', 'test-col', makeDocs(25));

    const spy = vi.spyOn(adapter, 'findDocuments');

    renderView(adapter);

    // Wait for initial load (page 1, skip=0)
    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(1);
    });

    // Click the "next page" button in TablePagination
    const nextPageBtn = screen.getByRole('button', { name: /next page/i });
    await act(async () => {
      fireEvent.click(nextPageBtn);
    });

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(2);
    });

    const secondCallOptions = spy.mock.calls[1][2];
    expect(secondCallOptions.skip).toBe(20);
  });

  // -------------------------------------------------------------------------
  // Requirement 4.7 — limit change resets to page 1 (skip=0)
  // -------------------------------------------------------------------------

  it('resets to page 1 (skip=0) when limit changes', async () => {
    const adapter = new MockPoolDataAdapter();
    adapter.seed('test-pool', 'test-col', makeDocs(30));

    const spy = vi.spyOn(adapter, 'findDocuments');

    renderView(adapter);

    // Wait for initial load
    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(1);
    });

    // Navigate to page 2 (skip=20)
    const nextPageBtn = screen.getByRole('button', { name: /next page/i });
    await act(async () => {
      fireEvent.click(nextPageBtn);
    });

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(2);
    });
    expect(spy.mock.calls[1][2].skip).toBe(20);

    // Change rows-per-page to 10 via the MUI Select dropdown
    const rowsPerPageSelect = screen.getByRole('combobox');
    // Open the dropdown
    await act(async () => {
      fireEvent.mouseDown(rowsPerPageSelect);
    });
    // Click the "10" option in the listbox
    const option10 = await screen.findByRole('option', { name: '10' });
    await act(async () => {
      fireEvent.click(option10);
    });

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(3);
    });

    const thirdCallOptions = spy.mock.calls[2][2];
    expect(thirdCallOptions.skip).toBe(0);
    expect(thirdCallOptions.limit).toBe(10);
  });

  // -------------------------------------------------------------------------
  // Requirement 5.5 — view mode toggle persists across result refresh
  // -------------------------------------------------------------------------

  it('preserves tree view mode after query refresh', async () => {
    const adapter = new MockPoolDataAdapter();
    adapter.seed('test-pool', 'test-col', makeDocs(3));

    renderView(adapter);

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getAllByText('doc-0').length).toBeGreaterThanOrEqual(1);
    });

    // Switch to tree (JSON) view
    const treeToggle = screen.getByRole('button', { name: /json/i });
    fireEvent.click(treeToggle);

    // Verify tree toggle is now selected (aria-pressed="true")
    await waitFor(() => {
      expect(treeToggle.getAttribute('aria-pressed')).toBe('true');
    });

    // Re-submit the query to trigger a refresh
    const submitBtn = screen.getByRole('button', { name: /run query/i });
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    // Wait for results to reload
    await waitFor(() => {
      expect(screen.getAllByText('doc-0').length).toBeGreaterThanOrEqual(1);
    });

    // Tree view toggle should still be selected
    expect(treeToggle.getAttribute('aria-pressed')).toBe('true');
  });
});
