import { useEffect, useState } from 'react';
import {
  Box,
  FormControl,
  InputLabel,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Typography,
} from '@mui/material';
import type { IClientEvent } from '../types/lumen';
import { useAuthState } from '../state/AuthContext';
import { useTranslation } from '../i18n';

const ALL_FILTER = '__ALL__';
const PAYLOAD_MAX_LENGTH = 100;

function formatPayload(payload: unknown): string {
  const raw = JSON.stringify(payload);
  if (raw.length <= PAYLOAD_MAX_LENGTH) return raw;
  return raw.slice(0, PAYLOAD_MAX_LENGTH) + '…';
}

export function EventFeedView() {
  const { wsManager } = useAuthState();
  const { t } = useTranslation('event-feed');
  const [events, setEvents] = useState<IClientEvent[]>([]);
  const [filter, setFilter] = useState<string>(ALL_FILTER);

  // Register as event listener on mount, cleanup on unmount
  useEffect(() => {
    const unsubscribe = wsManager.onEvent((event: IClientEvent) => {
      setEvents((prev) => [event, ...prev]);
    });
    return unsubscribe;
  }, [wsManager]);

  // Derive unique event types seen so far
  const eventTypes = Array.from(new Set(events.map((e) => e.eventType)));

  const displayed = filter === ALL_FILTER
    ? events
    : events.filter((e) => e.eventType === filter);

  return (
    <Paper sx={{ p: 2, display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Typography variant="h6" gutterBottom>
        {t('title')}
      </Typography>

      <FormControl size="small" sx={{ mb: 2, minWidth: 200 }}>
        <InputLabel id="event-type-filter-label">{t('filterByType')}</InputLabel>
        <Select
          labelId="event-type-filter-label"
          value={filter}
          label={t('filterByType')}
          onChange={(e) => setFilter(e.target.value)}
        >
          <MenuItem value={ALL_FILTER}>{t('filterAll')}</MenuItem>
          {eventTypes.map((evtType) => (
            <MenuItem key={evtType} value={evtType}>{evtType}</MenuItem>
          ))}
        </Select>
      </FormControl>

      <Box sx={{ flex: 1, overflow: 'auto' }}>
        <List dense>
          {displayed.map((event, idx) => (
            <ListItem key={`${event.correlationId}-${idx}`} divider>
              <ListItemText
                primary={event.eventType}
                secondary={
                  <>
                    {new Date(event.timestamp).toLocaleString()}
                    {' — '}
                    {formatPayload(event.payload)}
                  </>
                }
              />
            </ListItem>
          ))}
          {displayed.length === 0 && (
            <ListItem>
              <ListItemText secondary={t('noEvents')} />
            </ListItem>
          )}
        </List>
      </Box>
    </Paper>
  );
}
