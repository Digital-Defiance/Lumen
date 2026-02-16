import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import type { IIntrospectionClient } from '../services/introspectionClient';
import type { IPoolDiscoveryResult } from '../types/lumen';
import { useAuthState } from '../state/AuthContext';
import { useTranslation } from '../i18n';

export interface PoolDiscoveryViewProps {
  introspectionClient: IIntrospectionClient;
}

export function PoolDiscoveryView({ introspectionClient }: PoolDiscoveryViewProps) {
  const { state } = useAuthState();
  const { t } = useTranslation('pool-discovery');

  const isPrivileged = state.memberType === 'Admin' || state.memberType === 'System';

  const [result, setResult] = useState<IPoolDiscoveryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Access control — non-admin users see an access-denied message
  if (!isPrivileged) {
    return <Alert severity="warning">{t('accessDenied')}</Alert>;
  }

  async function handleDiscover() {
    setLoading(true);
    setError(null);
    try {
      const data = await introspectionClient.discoverPools();
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('fetchError'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        {t('title')}
      </Typography>

      <Box sx={{ mb: 2 }}>
        <Button
          variant="contained"
          onClick={handleDiscover}
          disabled={loading}
        >
          {t('discoverButton')}
        </Button>
      </Box>

      {loading && (
        <Box display="flex" justifyContent="center" alignItems="center" p={4}>
          <CircularProgress aria-label={t('loadingAriaLabel')} />
        </Box>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {result && !loading && (
        <>
          <Box display="grid" gridTemplateColumns="1fr 1fr 1fr" gap={2} sx={{ mb: 2 }}>
            <Box>
              <Typography variant="body2" color="text.secondary">{t('discoveredPools')}</Typography>
              <Typography variant="h6">{result.pools.length}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary">{t('queriedPeers')}</Typography>
              <Typography variant="h6">{result.queriedPeers.length}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary">{t('unreachablePeers')}</Typography>
              <Typography variant="h6">{result.unreachablePeers.length}</Typography>
            </Box>
          </Box>

          {result.pools.length > 0 && (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{t('poolId')}</TableCell>
                    <TableCell>{t('blockCount')}</TableCell>
                    <TableCell>{t('totalSize')}</TableCell>
                    <TableCell>{t('members')}</TableCell>
                    <TableCell>{t('encrypted')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {result.pools.map((pool) => (
                    <TableRow key={pool.poolId}>
                      <TableCell>{pool.poolId}</TableCell>
                      <TableCell>{pool.blockCount}</TableCell>
                      <TableCell>{pool.totalSize}</TableCell>
                      <TableCell>{pool.memberCount}</TableCell>
                      <TableCell>
                        <Chip
                          label={pool.encrypted ? t('encryptedLabel') : t('unencryptedLabel')}
                          color={pool.encrypted ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </>
      )}
    </Paper>
  );
}
