import { useContext, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import type { StoragePool } from '../types/connection';
import type { IPoolDetail } from '../types/lumen';
import type { IIntrospectionClient } from '../services/introspectionClient';
import { AuthContext } from '../state/AuthContext';

export interface PoolDetailViewProps {
  pool: StoragePool;
  introspectionClient?: IIntrospectionClient;
}

export function PoolDetailView({ pool, introspectionClient }: PoolDetailViewProps) {
  const authCtx = useContext(AuthContext);
  const isAuthenticated = authCtx?.state.isAuthenticated ?? false;

  const [poolDetail, setPoolDetail] = useState<IPoolDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !introspectionClient) {
      setPoolDetail(null);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    async function fetchDetail() {
      try {
        const detail = await introspectionClient!.getPoolDetail(pool.poolId);
        if (!cancelled) {
          setPoolDetail(detail);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to fetch pool details');
          setPoolDetail(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchDetail();
    return () => { cancelled = true; };
  }, [isAuthenticated, introspectionClient, pool.poolId]);

  // Loading state while fetching Lumen detail
  if (loading) {
    return (
      <Card sx={{ maxWidth: 480 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Pool Details
          </Typography>
          <Box display="flex" justifyContent="center" p={2}>
            <CircularProgress aria-label="Loading pool details" />
          </Box>
        </CardContent>
      </Card>
    );
  }

  // Authenticated with Lumen detail available
  if (isAuthenticated && introspectionClient && poolDetail) {
    return (
      <Card sx={{ maxWidth: 480 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Pool Details
          </Typography>

          <Stack spacing={1}>
            <Box>
              <Typography variant="body2" color="text.secondary">Pool ID</Typography>
              <Typography variant="body1">{poolDetail.poolId}</Typography>
            </Box>

            <Box>
              <Typography variant="body2" color="text.secondary">Encryption Mode</Typography>
              <Typography variant="body1">{poolDetail.encrypted ? 'Encrypted' : 'None'}</Typography>
            </Box>

            <Box>
              <Typography variant="body2" color="text.secondary">Lifecycle State</Typography>
              <Typography variant="body1">{pool.lifecycleState}</Typography>
            </Box>

            <Box>
              <Typography variant="body2" color="text.secondary">Block Count</Typography>
              <Typography variant="body1">{poolDetail.blockCount}</Typography>
            </Box>

            <Box>
              <Typography variant="body2" color="text.secondary">Total Size</Typography>
              <Typography variant="body1">{poolDetail.totalSize}</Typography>
            </Box>

            <Box>
              <Typography variant="body2" color="text.secondary">Owner</Typography>
              <Typography variant="body1">{poolDetail.owner}</Typography>
            </Box>

            <Box>
              <Typography variant="body2" color="text.secondary">Member Count</Typography>
              <Typography variant="body1">{poolDetail.memberCount}</Typography>
            </Box>

            {poolDetail.hostingNodes.length > 0 && (
              <Box>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Hosting Nodes
                </Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                  {poolDetail.hostingNodes.map((node) => (
                    <Chip key={node} label={node} size="small" variant="outlined" />
                  ))}
                </Stack>
              </Box>
            )}
          </Stack>

          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>
          )}
        </CardContent>
      </Card>
    );
  }

  // Error state (authenticated but fetch failed)
  if (error) {
    return (
      <Card sx={{ maxWidth: 480 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Pool Details
          </Typography>
          <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
          <Typography variant="body2" color="text.secondary">Pool ID</Typography>
          <Typography variant="body1" gutterBottom>{pool.poolId}</Typography>
          <Typography variant="body2" color="text.secondary">Encryption Mode</Typography>
          <Typography variant="body1" gutterBottom>{pool.encryptionMode}</Typography>
          <Typography variant="body2" color="text.secondary">Lifecycle State</Typography>
          <Typography variant="body1">{pool.lifecycleState}</Typography>
        </CardContent>
      </Card>
    );
  }

  // Fallback: not authenticated or no introspectionClient — existing behavior
  return (
    <Card sx={{ maxWidth: 480 }}>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Pool Details
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Pool ID
        </Typography>
        <Typography variant="body1" gutterBottom>
          {pool.poolId}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Encryption Mode
        </Typography>
        <Typography variant="body1" gutterBottom>
          {pool.encryptionMode}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Lifecycle State
        </Typography>
        <Typography variant="body1">
          {pool.lifecycleState}
        </Typography>
      </CardContent>
    </Card>
  );
}
