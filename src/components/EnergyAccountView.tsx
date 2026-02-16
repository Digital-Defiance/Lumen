import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { IIntrospectionClient } from '../services/introspectionClient';
import type { IEnergyAccountStatus } from '../types/lumen';
import { ClientEventType } from '../types/lumen';
import { useAuthState } from '../state/AuthContext';
import { useTranslation } from '../i18n';

export interface EnergyAccountViewProps {
  introspectionClient: IIntrospectionClient;
}

export function EnergyAccountView({ introspectionClient }: EnergyAccountViewProps) {
  const { wsManager, state } = useAuthState();
  const { t } = useTranslation('energy-account');

  const [energy, setEnergy] = useState<IEnergyAccountStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Admin lookup state
  const [lookupId, setLookupId] = useState('');
  const [lookupEnergy, setLookupEnergy] = useState<IEnergyAccountStatus | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const isPrivileged = state.memberType === 'Admin' || state.memberType === 'System';

  // Fetch own energy on mount
  useEffect(() => {
    let cancelled = false;

    async function fetchEnergy() {
      try {
        const data = await introspectionClient.getEnergy();
        if (!cancelled) {
          setEnergy(data);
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

    void fetchEnergy();
    return () => { cancelled = true; };
  }, [introspectionClient]);

  // Subscribe to energy:updated events — re-fetch on update
  useEffect(() => {
    const unsubscribe = wsManager.onEvent((event) => {
      if (event.eventType === ClientEventType.EnergyUpdated) {
        void introspectionClient.getEnergy().then(setEnergy).catch(() => {});
      }
    });
    return unsubscribe;
  }, [wsManager, introspectionClient]);

  const handleLookup = async () => {
    const trimmed = lookupId.trim();
    if (!trimmed) return;

    setLookupLoading(true);
    setLookupError(null);
    setLookupEnergy(null);

    try {
      const data = await introspectionClient.getEnergyForMember(trimmed);
      setLookupEnergy(data);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : t('fetchMemberError'));
    } finally {
      setLookupLoading(false);
    }
  };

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

  if (!energy) {
    return null;
  }

  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          {t('title')}
        </Typography>
        <EnergyFields energy={energy} />
      </Paper>

      {isPrivileged && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom>
            {t('lookUpTitle')}
          </Typography>
          <Stack direction="row" spacing={1} alignItems="flex-start" mb={1}>
            <TextField
              label={t('memberIdLabel')}
              size="small"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
            />
            <Button
              variant="contained"
              onClick={() => void handleLookup()}
              disabled={lookupLoading || !lookupId.trim()}
            >
              {t('lookUpButton')}
            </Button>
          </Stack>

          {lookupLoading && <CircularProgress size={24} aria-label={t('loadingMemberAriaLabel')} />}
          {lookupError && <Alert severity="error">{lookupError}</Alert>}
          {lookupEnergy && <EnergyFields energy={lookupEnergy} />}
        </Paper>
      )}
    </Stack>
  );
}

function EnergyFields({ energy }: { energy: IEnergyAccountStatus }) {
  const { t } = useTranslation('energy-account');
  return (
    <Stack spacing={1}>
      <Box>
        <Typography variant="body2" color="text.secondary">{t('balance')}</Typography>
        <Typography variant="body1">{energy.balance}</Typography>
      </Box>
      <Box>
        <Typography variant="body2" color="text.secondary">{t('availableBalance')}</Typography>
        <Typography variant="body1">{energy.availableBalance}</Typography>
      </Box>
      <Box>
        <Typography variant="body2" color="text.secondary">{t('earned')}</Typography>
        <Typography variant="body1">{energy.earned}</Typography>
      </Box>
      <Box>
        <Typography variant="body2" color="text.secondary">{t('spent')}</Typography>
        <Typography variant="body1">{energy.spent}</Typography>
      </Box>
      <Box>
        <Typography variant="body2" color="text.secondary">{t('reserved')}</Typography>
        <Typography variant="body1">{energy.reserved}</Typography>
      </Box>
    </Stack>
  );
}
