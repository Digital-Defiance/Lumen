import { useState } from 'react';
import { Box, Button, CircularProgress, Stack, TextField } from '@mui/material';
import type { BsonDocument } from '../services/poolDataAdapter';
import type { FindOptions } from '../services/poolDataAdapter';
import { useTranslation } from '../i18n';
import '../i18n/translations/queryBuilder';

export interface QueryBuilderProps {
  onSubmit: (options: FindOptions<BsonDocument>) => void;
  loading: boolean;
}

export function QueryBuilder({ onSubmit, loading }: QueryBuilderProps) {
  const { t } = useTranslation('query-builder');

  const [filterText, setFilterText] = useState('');
  const [sortText, setSortText] = useState('');
  const [projectionText, setProjectionText] = useState('');
  const [limit, setLimit] = useState(20);
  const [skip, setSkip] = useState(0);
  const [filterError, setFilterError] = useState<string | null>(null);

  function handleSubmit() {
    // Parse filter — empty string treated as {}
    let filter: Record<string, unknown> = {};
    const trimmed = filterText.trim();
    if (trimmed !== '') {
      try {
        filter = JSON.parse(trimmed);
      } catch {
        setFilterError(t('filterError'));
        return;
      }
    }
    setFilterError(null);

    const options: FindOptions<BsonDocument> = { filter, limit, skip };

    const sortTrimmed = sortText.trim();
    if (sortTrimmed !== '') {
      try {
        options.sort = JSON.parse(sortTrimmed);
      } catch {
        // ignore invalid sort silently — only filter is validated per spec
      }
    }

    const projTrimmed = projectionText.trim();
    if (projTrimmed !== '') {
      try {
        options.projection = JSON.parse(projTrimmed);
      } catch {
        // ignore invalid projection silently
      }
    }

    onSubmit(options);
  }

  return (
    <Box>
      <Stack spacing={2}>
        <TextField
          label={t('filterLabel')}
          value={filterText}
          onChange={(e) => {
            setFilterText(e.target.value);
            if (filterError) setFilterError(null);
          }}
          error={!!filterError}
          helperText={filterError ?? undefined}
          multiline
          minRows={2}
          fullWidth
          size="small"
          placeholder="{}"
        />
        <TextField
          label={t('sortLabel')}
          value={sortText}
          onChange={(e) => setSortText(e.target.value)}
          multiline
          minRows={2}
          fullWidth
          size="small"
          placeholder="{}"
        />
        <TextField
          label={t('projectionLabel')}
          value={projectionText}
          onChange={(e) => setProjectionText(e.target.value)}
          multiline
          minRows={2}
          fullWidth
          size="small"
          placeholder="{}"
        />
        <Stack direction="row" spacing={2}>
          <TextField
            label={t('limitLabel')}
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            type="number"
            size="small"
            inputProps={{ min: 1 }}
          />
          <TextField
            label={t('skipLabel')}
            value={skip}
            onChange={(e) => setSkip(Number(e.target.value))}
            type="number"
            size="small"
            inputProps={{ min: 0 }}
          />
          <Button
            variant="contained"
            onClick={handleSubmit}
            disabled={loading}
            startIcon={loading ? <CircularProgress size={16} aria-label={t('loadingAriaLabel')} /> : undefined}
          >
            {t('submitLabel')}
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
