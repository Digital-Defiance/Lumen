import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import type { IIntrospectionClient } from '../services/introspectionClient';
import type { INodeStatus } from '../types/lumen';
import { ClientEventType } from '../types/lumen';
import { useAuthState } from '../state/AuthContext';
import { useTranslation } from '../i18n';

export interface NodeStatusViewProps {
  introspectionClient: IIntrospectionClient;
  onPoolsChanged?: () => void;
}

/** Format seconds into a human-readable uptime string. */
function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

export function NodeStatusView({ introspectionClient, onPoolsChanged }: NodeStatusViewProps) {
  const { wsManager, state: authState } = useAuthState();
  const { t } = useTranslation('node-status');

  const [status, setStatus] = useState<INodeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch status on mount
  useEffect(() => {
    let cancelled = false;

    async function fetchStatus() {
      try {
        const data = await introspectionClient.getStatus();
        if (!cancelled) {
          setStatus(data);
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

    void fetchStatus();
    return () => { cancelled = true; };
  }, [introspectionClient]);

  // Subscribe to pool events for nav tree refresh
  useEffect(() => {
    const poolEventTypes = new Set<string>([
      ClientEventType.PoolChanged,
      ClientEventType.PoolCreated,
      ClientEventType.PoolDeleted,
    ]);

    const unsubscribe = wsManager.onEvent((event) => {
      if (poolEventTypes.has(event.eventType)) {
        onPoolsChanged?.();
      }
    });

    return unsubscribe;
  }, [wsManager, onPoolsChanged]);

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

  if (!status) {
    return null;
  }

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        {t('title')}
      </Typography>

      <Stack spacing={1.5}>
        <Box display="flex" alignItems="center" gap={1}>
          <Typography variant="body2" color="text.secondary">{t('health')}</Typography>
          <Chip
            label={status.healthy ? t('healthy') : t('unhealthy')}
            color={status.healthy ? 'success' : 'error'}
            size="small"
          />
        </Box>

        <Box display="flex" alignItems="center" gap={1}>
          <Typography variant="body2" color="text.secondary">{t('partitionMode')}</Typography>
          <Chip
            label={status.partitionMode ? t('partitioned') : t('connected')}
            color={status.partitionMode ? 'warning' : 'success'}
            size="small"
          />
        </Box>

        {status.partitionMode &&
          (authState.memberType === 'Admin' || authState.memberType === 'System') &&
          status.disconnectedPeers &&
          status.disconnectedPeers.length > 0 && (
            <Box>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                {t('disconnectedPeers')}
              </Typography>
              <List dense disablePadding>
                {status.disconnectedPeers.map((peerId) => (
                  <ListItem key={peerId} disableGutters sx={{ py: 0 }}>
                    <ListItemText
                      primary={peerId}
                      primaryTypographyProps={{ variant: 'body2', fontFamily: 'monospace' }}
                    />
                  </ListItem>
                ))}
              </List>
            </Box>
          )}

        <Box>
          <Typography variant="body2" color="text.secondary">{t('uptime')}</Typography>
          <Typography variant="body1">{formatUptime(status.uptime)}</Typography>
        </Box>

        <Box>
          <Typography variant="body2" color="text.secondary">{t('version')}</Typography>
          <Typography variant="body1">{status.version}</Typography>
        </Box>

        {status.capabilities.length > 0 && (
          <Box>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              {t('capabilities')}
            </Typography>
            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
              {status.capabilities.map((cap) => (
                <Chip key={cap} label={cap} size="small" variant="outlined" />
              ))}
            </Stack>
          </Box>
        )}
      </Stack>
    </Paper>
  );
}
