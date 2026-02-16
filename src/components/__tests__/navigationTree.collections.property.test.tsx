// Feature: pool-data-gui, Property: NavigationTree renders one child node per collection
// **Validates: Requirements 7.1, 9.1**

import { useEffect } from 'react';
import { describe, it, beforeEach } from 'vitest';
import fc from 'fast-check';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';
import { NavigationTree } from '../NavigationTree';
import { AppProvider, useAppState } from '../../state/AppContext';
import { MockPoolDataAdapter } from '../../services/mockPoolDataAdapter';
import type { StoragePool, ConnectionConfig } from '../../types/connection';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/navigation';

const theme = createTheme({ palette: { mode: 'dark' } });

const CONN_ID = 'test-conn-collections';
const POOL_ID = 'test-pool-1';

function makeConnection(): ConnectionConfig {
  return {
    id: CONN_ID,
    displayName: 'Test Connection',
    host: 'localhost',
    port: 3000,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString(),
  };
}

function makePool(): StoragePool {
  return {
    poolId: POOL_ID,
    encryptionMode: 'None',
    lifecycleState: 'Active',
  };
}

function StateInjector({ adapter }: { adapter: MockPoolDataAdapter }) {
  const { dispatch } = useAppState();

  useEffect(() => {
    dispatch({ type: 'SET_CONNECTIONS', payload: [makeConnection()] });
    dispatch({ type: 'SET_POOLS', payload: { connectionId: CONN_ID, pools: [makePool()] } });
  }, [dispatch]);

  return <NavigationTree poolDataAdapter={adapter} />;
}

function renderWithAdapter(adapter: MockPoolDataAdapter) {
  return render(
    <I18nProvider>
      <ThemeProvider theme={theme}>
        <AppProvider>
          <StateInjector adapter={adapter} />
        </AppProvider>
      </ThemeProvider>
    </I18nProvider>,
  );
}

// Generator: non-empty array of unique collection names matching the allowed pattern
const collectionNamesArb = fc
  .array(fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_-]{0,19}$/), { minLength: 1, maxLength: 5 })
  .filter((names) => new Set(names).size === names.length); // unique names

describe('NavigationTree renders one child node per collection', () => {
  beforeEach(() => {
    cleanup();
  });

  it('**Validates: Requirements 7.1, 9.1** — renders exactly one list item per collection name', async () => {
    await fc.assert(
      fc.asyncProperty(collectionNamesArb, async (collectionNames) => {
        try {
          // 1. Create MockPoolDataAdapter seeded with the generated collection names
          const adapter = new MockPoolDataAdapter();
          for (const name of collectionNames) {
            await adapter.createCollection(POOL_ID, name);
          }

          // 2. Render NavigationTree with a connection and pool in state
          renderWithAdapter(adapter);

          // 3. Expand the connection node (click the chevron icon next to the connection)
          const expandConnectionBtn = screen.getByText('Test Connection');
          const connRow = expandConnectionBtn.closest('li') ?? expandConnectionBtn.closest('[role="button"]') ?? expandConnectionBtn.parentElement!;
          // Find the ChevronRight icon within the connection row and click it
          const chevrons = connRow.querySelectorAll('svg');
          if (chevrons.length > 0) {
            fireEvent.click(chevrons[0]);
          } else {
            fireEvent.click(expandConnectionBtn);
          }

          // 4. Wait for the pool node to appear, then expand it
          await waitFor(() => screen.getByText(POOL_ID));

          const poolText = screen.getByText(POOL_ID);
          const poolRow = poolText.closest('li') ?? poolText.closest('[role="button"]') ?? poolText.parentElement!;
          const poolChevrons = poolRow.querySelectorAll('svg');
          if (poolChevrons.length > 0) {
            fireEvent.click(poolChevrons[0]);
          } else {
            fireEvent.click(poolText);
          }

          // 5. Wait for collections to load and appear
          await waitFor(() => {
            for (const name of collectionNames) {
              screen.getByText(name);
            }
          });

          // 6. Assert each collection name appears exactly once
          for (const name of collectionNames) {
            const nodes = screen.getAllByText(name);
            if (nodes.length !== 1) {
              throw new Error(
                `Expected exactly 1 node for collection "${name}", but found ${nodes.length}`,
              );
            }
          }
        } finally {
          cleanup();
        }
      }),
      { numRuns: 50 },
    );
  });
});
