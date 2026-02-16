import { render, screen, waitFor, cleanup, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PoolManagementView } from '../PoolManagementView';
import { MockPoolManagementAdapter } from '../../services/mockPoolManagementAdapter';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/poolManagementView';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderView(adapter: MockPoolManagementAdapter) {
  // IIntrospectionClient is accepted as a prop but not used by the component
  // itself — pass a minimal stub.
  const stubIntrospection = {} as Parameters<typeof PoolManagementView>[0]['introspectionClient'];

  return render(
    <I18nProvider>
      <PoolManagementView
        poolManagementAdapter={adapter}
        introspectionClient={stubIntrospection}
      />
    </I18nProvider>,
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('PoolManagementView unit tests', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  // -------------------------------------------------------------------------
  // Requirement 8.1 / 8.8 — component renders correctly (access control is
  // enforced by AppShell, not by the component itself; see task 15).
  // We verify the component shows both tabs when rendered.
  // -------------------------------------------------------------------------

  it('renders "Create Pool" and "Manage ACL" tabs', () => {
    const adapter = new MockPoolManagementAdapter();
    renderView(adapter);

    expect(screen.getByRole('tab', { name: /create pool/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /manage acl/i })).toBeTruthy();
  });

  it('renders the Pool Management title', () => {
    const adapter = new MockPoolManagementAdapter();
    renderView(adapter);

    expect(screen.getByText('Pool Management')).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // Requirement 8.3 — create pool form calls createPool with correct args
  // -------------------------------------------------------------------------

  it('calls createPool with correct args on form submission', async () => {
    const adapter = new MockPoolManagementAdapter();
    const spy = vi.spyOn(adapter, 'createPool');

    renderView(adapter);

    // Fill in pool name
    const nameInput = screen.getByRole('textbox', { name: /pool name/i });
    await userEvent.type(nameInput, 'test-pool');

    // Submit — encrypted/publicRead/publicWrite default to false
    const createBtn = screen.getByRole('button', { name: /create pool/i });
    await act(async () => {
      fireEvent.click(createBtn);
    });

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(1);
    });

    expect(spy).toHaveBeenCalledWith({
      name: 'test-pool',
      encrypted: false,
      publicRead: false,
      publicWrite: false,
    });
  });

  // -------------------------------------------------------------------------
  // Requirement 8.7 — error display when createPool rejects
  // -------------------------------------------------------------------------

  it('displays error alert when createPool rejects', async () => {
    const adapter = new MockPoolManagementAdapter();
    vi.spyOn(adapter, 'createPool').mockRejectedValue(new Error('create-failed'));

    renderView(adapter);

    const nameInput = screen.getByRole('textbox', { name: /pool name/i });
    await userEvent.type(nameInput, 'bad-pool');

    const createBtn = screen.getByRole('button', { name: /create pool/i });
    await act(async () => {
      fireEvent.click(createBtn);
    });

    await waitFor(() => {
      expect(screen.getByText('create-failed')).toBeTruthy();
    });

    // MUI Alert renders with role="alert"
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('leaves pool name unchanged after createPool rejects', async () => {
    const adapter = new MockPoolManagementAdapter();
    vi.spyOn(adapter, 'createPool').mockRejectedValue(new Error('server-error'));

    renderView(adapter);

    const nameInput = screen.getByRole('textbox', { name: /pool name/i });
    await userEvent.type(nameInput, 'my-pool');

    const createBtn = screen.getByRole('button', { name: /create pool/i });
    await act(async () => {
      fireEvent.click(createBtn);
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    // Pool name field should still contain the entered value (state unchanged)
    expect((nameInput as HTMLInputElement).value).toBe('my-pool');
  });
});
