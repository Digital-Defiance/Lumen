import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import type {
  ConnectionConfig,
  ConnectionFormInput,
  ConnectionTestResult,
  ValidationError,
} from '../types/connection';
import { validateConnectionInput } from '../services/validation';
import { createConnectionConfig } from '../services/connectionFactory';
import { ConnectionTester } from '../services/connectionTester';
import { ConnectionStore } from '../services/connectionStore';
import { useAppState } from '../state/AppContext';
import { useAuthState } from '../state/AuthContext';
import { useTranslation } from '../i18n';

const tester = new ConnectionTester();
const store = new ConnectionStore();

export interface ConnectionFormViewProps {
  /** If provided, we're editing an existing connection */
  existingConfig?: ConnectionConfig;
}

export function ConnectionFormView({ existingConfig }: ConnectionFormViewProps) {
  const { t } = useTranslation('connection-form');
  const { dispatch } = useAppState();
  const { authService } = useAuthState();

  const [displayName, setDisplayName] = useState(existingConfig?.displayName ?? '');
  const [host, setHost] = useState(existingConfig?.host ?? 'localhost');
  const [port, setPort] = useState(String(existingConfig?.port ?? 3000));
  const [username, setUsername] = useState(existingConfig?.username ?? '');
  const [password, setPassword] = useState(existingConfig?.password ?? '');
  const [tls, setTls] = useState(existingConfig?.tls ?? false);

  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [saving, setSaving] = useState(false);

  function getInput(): ConnectionFormInput {
    return {
      displayName,
      host,
      port: Number(port),
      username: username || undefined,
      password: password || undefined,
      tls,
    };
  }

  function fieldError(field: keyof ConnectionFormInput): string | undefined {
    return errors.find((e) => e.field === field)?.message;
  }

  async function handleTestConnection() {
    const input = getInput();
    const validationErrors = validateConnectionInput(input);
    setErrors(validationErrors);
    if (validationErrors.length > 0) return;

    setTesting(true);
    setTestResult(null);
    try {
      const config = existingConfig ?? createConnectionConfig(input);
      const result = await tester.test(config, authService, tls);
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  }

  async function handleSave() {
    const input = getInput();
    const validationErrors = validateConnectionInput(input);
    setErrors(validationErrors);
    if (validationErrors.length > 0) return;

    setSaving(true);
    try {
      if (existingConfig) {
        const updated: ConnectionConfig = {
          ...existingConfig,
          ...input,
          modifiedAt: new Date().toISOString(),
        };
        await store.save(updated);
        dispatch({ type: 'UPDATE_CONNECTION', payload: updated });
      } else {
        const config = createConnectionConfig(input);
        await store.save(config);
        dispatch({ type: 'ADD_CONNECTION', payload: config });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Box sx={{ maxWidth: 480 }}>
      <Typography variant="h6" gutterBottom>
        {existingConfig ? t('editConnection') : t('newConnection')}
      </Typography>

      <Stack spacing={2}>
        <TextField
          label={t('displayName')}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          error={!!fieldError('displayName')}
          helperText={fieldError('displayName')}
          fullWidth
          size="small"
        />
        <TextField
          label={t('host')}
          value={host}
          onChange={(e) => setHost(e.target.value)}
          error={!!fieldError('host')}
          helperText={fieldError('host')}
          fullWidth
          size="small"
        />
        <TextField
          label={t('port')}
          value={port}
          onChange={(e) => setPort(e.target.value)}
          error={!!fieldError('port')}
          helperText={fieldError('port')}
          fullWidth
          size="small"
          type="number"
        />
        <TextField
          label={t('username')}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          fullWidth
          size="small"
        />
        <TextField
          label={t('password')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          fullWidth
          size="small"
          type="password"
        />

        <FormControlLabel
          control={
            <Switch
              checked={tls}
              onChange={(e) => setTls(e.target.checked)}
            />
          }
          label={t('tls')}
        />

        <Stack direction="row" spacing={2}>
          <Button
            variant="outlined"
            onClick={handleTestConnection}
            disabled={testing}
            startIcon={testing ? <CircularProgress size={16} /> : undefined}
          >
            {testing ? t('testing') : t('testConnection')}
          </Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? t('saving') : t('save')}
          </Button>
        </Stack>

        {testResult && (
          <Alert severity={testResult.success ? 'success' : 'error'}>
            {testResult.success
              ? `Connected successfully (${testResult.responseTime}ms)`
              : `${testResult.error}${testResult.errorCategory ? ` [${testResult.errorCategory}]` : ''}`}
          </Alert>
        )}
      </Stack>
    </Box>
  );
}
