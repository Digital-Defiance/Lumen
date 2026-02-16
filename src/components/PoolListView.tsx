import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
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
import type { IPoolInfo } from '../types/lumen';
import { useTranslation } from '../i18n';

export interface PoolListViewProps {
  introspectionClient: IIntrospectionClient;
}

export function PoolListView({ introspectionClient }: PoolListViewProps) {
  const { t } = useTranslation('pool-list');
  const [pools, setPools] = useState<IPoolInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchPools() {
      try {
        const data = await introspectionClient.getPools();
        if (!cancelled) {
          setPools(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('fetchError'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchPools();
    return () => { cancelled = true; };
  }, [introspectionClient]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" p={4}>
        <CircularProgress aria-label={t('loadingAriaLabel')} />
      </Box>
    );
  }

  if (error) {
    return <Alert severity="error">{error}</Alert>;
  }

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        {t('title')}
      </Typography>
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
            {pools.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} align="center">
                  {t('noPools')}
                </TableCell>
              </TableRow>
            ) : (
              pools.map((pool) => (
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
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}
