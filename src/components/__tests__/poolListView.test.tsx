import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PoolListView } from '../PoolListView';
import type { IIntrospectionClient } from '../../services/introspectionClient';
import type { IPoolInfo } from '../../types/lumen';
import { I18nProvider } from '../../i18n';
import '../../i18n/translations/poolList';

// --- Helpers -------------------------------------------------------------

function makeClient(overrides: Partial<IIntrospectionClient> = {}): IIntrospectionClient {
  return {
    getStatus: vi.fn(),
    getPeers: vi.fn(),
    getPools: vi.fn().mockResolvedValue([]),
    getPoolDetail: vi.fn(),
    getStats: vi.fn(),
    getEnergy: vi.fn(),
    getEnergyForMember: vi.fn(),
    discoverPools: vi.fn(),
    ...overrides,
  };
}

const samplePools: IPoolInfo[] = [
  {
    poolId: 'pool-abc-123',
    blockCount: 42,
    totalSize: 1048576,
    memberCount: 3,
    encrypted: true,
    publicRead: false,
    publicWrite: false,
    hostingNodes: ['node-1'],
  },
  {
    poolId: 'pool-def-456',
    blockCount: 0,
    totalSize: 0,
    memberCount: 1,
    encrypted: false,
    publicRead: true,
    publicWrite: false,
    hostingNodes: [],
  },
];

// --- Tests ---------------------------------------------------------------

describe('PoolListView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading indicator while fetching', () => {
    const client = makeClient({
      getPools: vi.fn(() => new Promise<IPoolInfo[]>(() => {})), // never resolves
    });

    render(<I18nProvider><PoolListView introspectionClient={client} /></I18nProvider>);

    expect(screen.getByLabelText('Loading pools')).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('renders pool data in a table after successful fetch', async () => {
    const client = makeClient({
      getPools: vi.fn().mockResolvedValue(samplePools),
    });

    render(<I18nProvider><PoolListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Pools')).toBeTruthy();
    });

    // First pool
    expect(screen.getByText('pool-abc-123')).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('1048576')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();

    // Encrypted chip for first pool (header + chip both contain "Encrypted")
    const encryptedChip = screen.getAllByText('Encrypted');
    expect(encryptedChip.length).toBeGreaterThanOrEqual(2); // header + chip

    // Second pool
    expect(screen.getByText('pool-def-456')).toBeTruthy();
    expect(screen.getByText('Unencrypted')).toBeTruthy();

    // Table headers
    expect(screen.getByText('Pool ID')).toBeTruthy();
    expect(screen.getByText('Block Count')).toBeTruthy();
    expect(screen.getByText('Total Size')).toBeTruthy();
    expect(screen.getByText('Members')).toBeTruthy();
  });

  it('shows error alert on fetch failure', async () => {
    const client = makeClient({
      getPools: vi.fn().mockRejectedValue(new Error('Connection refused')),
    });

    render(<I18nProvider><PoolListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('Connection refused')).toBeTruthy();
    });

    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('shows "No pools found" when pools array is empty', async () => {
    const client = makeClient({
      getPools: vi.fn().mockResolvedValue([]),
    });

    render(<I18nProvider><PoolListView introspectionClient={client} /></I18nProvider>);

    await waitFor(() => {
      expect(screen.getByText('No pools found')).toBeTruthy();
    });
  });
});
