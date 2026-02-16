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
import type { IPeerInfo } from '../types/lumen';
import { ClientEventType } from '../types/lumen';
import { useAuthState } from '../state/AuthContext';
import { useTranslation } from '../i18n';

export interface PeerListViewProps {
  introspectionClient: IIntrospectionClient;
}

export function PeerListView({ introspectionClient }: PeerListViewProps) {
  const { wsManager, state } = useAuthState();
  const { t } = useTranslation('peer-list');

  const isPrivileged = state.memberType === 'Admin' || state.memberType === 'System';

  const [peers, setPeers] = useState<IPeerInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch peers on mount (skip if not privileged)
  useEffect(() => {
    if (!isPrivileged) return;
    let cancelled = false;

    async function fetchPeers() {
      try {
        const data = await introspectionClient.getPeers();
        if (!cancelled) {
          setPeers(data.peers);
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

    void fetchPeers();
    return () => { cancelled = true; };
  }, [introspectionClient, isPrivileged]);

  // Subscribe to peer events — re-fetch on connect/disconnect
  useEffect(() => {
    if (!isPrivileged) return;

    const peerEventTypes = new Set<string>([
      ClientEventType.PeerConnected,
      ClientEventType.PeerDisconnected,
    ]);

    const unsubscribe = wsManager.onEvent((event) => {
      if (peerEventTypes.has(event.eventType)) {
        void introspectionClient.getPeers().then((data) => setPeers(data.peers)).catch(() => {});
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
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>{t('nodeId')}</TableCell>
              <TableCell>{t('status')}</TableCell>
              <TableCell>{t('lastSeen')}</TableCell>
              <TableCell>{t('latencyMs')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {peers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} align="center">
                  {t('noPeers')}
                </TableCell>
              </TableRow>
            ) : (
              peers.map((peer) => (
                <TableRow key={peer.nodeId}>
                  <TableCell>{peer.nodeId}</TableCell>
                  <TableCell>
                    <Chip
                      label={peer.connected ? t('connected') : t('disconnected')}
                      color={peer.connected ? 'success' : 'default'}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>{peer.lastSeen}</TableCell>
                  <TableCell>{peer.latencyMs}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}
