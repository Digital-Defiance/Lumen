import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useAuthState } from '../state/AuthContext';
import { useTranslation } from '../i18n';
import { AuthError } from '../services/apiErrors';
import type { MemberType, ITokenPayload } from '../types/lumen';

export interface LoginViewProps {
  host: string;
  port: number;
  tls?: boolean;
  onSwitchToRegister: () => void;
}

/** Decode the payload section of a JWT (header.payload.signature). */
function decodeTokenPayload(token: string): ITokenPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid JWT format');
  }
  const json = atob(parts[1]);
  return JSON.parse(json) as ITokenPayload;
}

export function LoginView({ host, port, tls, onSwitchToRegister }: LoginViewProps) {
  const { authService, dispatch } = useAuthState();
  const { t } = useTranslation('login');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result = await authService.login(host, port, username, password, tls);
      const payload = decodeTokenPayload(result.token);
      dispatch({
        type: 'LOGIN_SUCCESS',
        payload: {
          token: result.token,
          memberId: result.memberId,
          memberType: payload.type as MemberType,
          energyBalance: result.energyBalance,
        },
      });
    } catch (err) {
      if (err instanceof AuthError) {
        setError(t('invalidCredentials'));
      } else {
        setError(t('unexpectedError'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Box sx={{ maxWidth: 400 }}>
      <Typography variant="h6" gutterBottom>
        {t('title')}
      </Typography>

      <form onSubmit={handleSubmit}>
        <Stack spacing={2}>
          <TextField
            label={t('username')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            fullWidth
            size="small"
            autoComplete="username"
          />
          <TextField
            label={t('password')}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            fullWidth
            size="small"
            autoComplete="current-password"
          />

          <Button
            type="submit"
            variant="contained"
            disabled={submitting || !username || !password}
            startIcon={submitting ? <CircularProgress size={16} /> : undefined}
          >
            {submitting ? t('submitting') : t('submit')}
          </Button>

          {error && <Alert severity="error">{error}</Alert>}

          <Typography variant="body2">
            {t('switchToRegister')}{' '}
            <Link component="button" type="button" onClick={onSwitchToRegister}>
              {t('register')}
            </Link>
          </Typography>
        </Stack>
      </form>
    </Box>
  );
}
