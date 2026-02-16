import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { render } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';
import { PoolDetailView } from '../PoolDetailView';
import type { StoragePool } from '../../types/connection';

// Feature: brightchain-db-gui, Property 9: Pool detail rendering completeness
// **Validates: Requirements 6.6**

const theme = createTheme({ palette: { mode: 'dark' } });

// Use alphanumeric strings to avoid DOM text normalization issues with special chars/whitespace
const arbStoragePool: fc.Arbitrary<StoragePool> = fc.record({
  poolId: fc.stringMatching(/^[a-zA-Z0-9_-]{1,64}$/),
  encryptionMode: fc.stringMatching(/^[a-zA-Z0-9]{1,20}$/),
  lifecycleState: fc.stringMatching(/^[a-zA-Z0-9]{1,20}$/),
});

describe('Property 9: Pool detail rendering completeness', () => {
  it('renders poolId, encryptionMode, and lifecycleState as visible text', () => {
    fc.assert(
      fc.property(arbStoragePool, (pool: StoragePool) => {
        const { unmount, getByText } = render(
          <ThemeProvider theme={theme}>
            <PoolDetailView pool={pool} />
          </ThemeProvider>,
        );

        expect(getByText(pool.poolId)).toBeTruthy();
        expect(getByText(pool.encryptionMode)).toBeTruthy();
        expect(getByText(pool.lifecycleState)).toBeTruthy();

        unmount();
      }),
      { numRuns: 100 },
    );
  });
});
