import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  CircularProgress,
  Paper,
  Typography,
} from '@mui/material';
import type { IIntrospectionClient } from '../services/introspectionClient';
import type { IBlockStoreStats } from '../types/lumen';
import { ClientEventType } from '../types/lumen';
import { useAuthState } from '../state/AuthContext';
import { useTranslation } from '../i18n';

export interface StorageStatsViewProps {
  introspectionClient: IIntrospectionClient;
}

export function StorageStatsView({ introspectionClient }: StorageStatsViewProps) {
  const { wsManager, state } = useAuthState();
  const { t } = useTranslation('storage-stats');

  const isPrivileged = state.memberType === 'Admin' || state.memberType === 'System';

  const [stats, setStats] = useState<IBlockStoreStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);

  // Fetch stats on mount (skip if not privileged)
  useEffect(() => {
    if (!isPrivileged) return;
    let cancelled = false;

    async function fetchStats() {
      try {
        const data = await introspectionClient.getStats();
        if (!cancelled) {
          setStats(data);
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

    void fetchStats();
    return () => { cancelled = true; };
  }, [introspectionClient, isPrivileged]);

  // Subscribe to storage:alert events — show notification and re-fetch stats
  useEffect(() => {
    if (!isPrivileged) return;

    const unsubscribe = wsManager.onEvent((event) => {
      if (event.eventType === ClientEventType.StorageAlert) {
        setAlert(typeof event.payload === 'string' ? event.payload : t('storageAlertReceived'));
        void introspectionClient.getStats().then((data) => setStats(data)).catch(() => {});
      }
    });

    return unsubscribe;
  }, [wsManager, introspectionClient, isPrivileged]);

  // Access control — non-admin users see an access-denied message
  if (!isPrivileged) {
    return <Alert severity="warning">{t('accessDenied')}</Alert>;
  }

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
      {alert && (
        <Alert severity="info" sx={{ mb: 2 }} onClose={() => setAlert(null)}>
          {alert}
        </Alert>
      )}
      {stats && (
        <>
          <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
            <Box>
              <Typography variant="body2" color="text.secondary">{t('totalCapacity')}</Typography>
              <Typography variant="h6">{stats.totalCapacity}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary">{t('currentUsage')}</Typography>
              <Typography variant="h6">{stats.currentUsage}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary">{t('availableSpace')}</Typography>
              <Typography variant="h6">{stats.availableSpace}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary">{t('totalBlocks')}</Typography>
              <Typography variant="h6">{stats.totalBlocks}</Typography>
            </Box>
          </Box>
          <Box sx={{ mt: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              {t('blockCountsByType')}
            </Typography>
            {Object.keys(stats.blockCounts).length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                {t('noBlockTypeData')}
              </Typography>
            ) : (
              <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
                {Object.entries(stats.blockCounts).map(([typeName, count]) => (
                  <Box key={typeName}>
                    <Typography variant="body2" color="text.secondary">{typeName}</Typography>
                    <Typography variant="h6">{count}</Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </>
      )}
    </Paper>
  );
}
