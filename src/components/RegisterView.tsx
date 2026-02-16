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
import { ApiError, ValidationError } from '../services/apiErrors';
import { validateRegistration } from '../services/authValidation';
import type { MemberType, ITokenPayload } from '../types/lumen';

export interface RegisterViewProps {
  host: string;
  port: number;
  tls?: boolean;
  onSwitchToLogin: () => void;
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

export function RegisterView({ host, port, tls, onSwitchToLogin }: RegisterViewProps) {
  const { authService, dispatch } = useAuthState();
  const { t } = useTranslation('register');

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validation = validateRegistration(username, email, password);

  // Per-field error lookup for inline display
  const fieldError = (field: string): string | undefined =>
    validation.errors.find((e) => e.field === field)?.message;

  // Only show field errors once the user has typed something
  const usernameError = username ? fieldError('username') : undefined;
  const emailError = email ? fieldError('email') : undefined;
  const passwordError = password ? fieldError('password') : undefined;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validation.valid) return;

    setError(null);
    setSubmitting(true);

    try {
      const result = await authService.register(host, port, username, email, password, tls);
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
      if (err instanceof ValidationError) {
        setError(err.message);
      } else if (err instanceof ApiError && err.statusCode === 409) {
        setError(t('emailAlreadyRegistered'));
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
            error={!!usernameError}
            helperText={usernameError}
            fullWidth
            size="small"
            autoComplete="username"
          />
          <TextField
            label={t('email')}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={!!emailError}
            helperText={emailError}
            fullWidth
            size="small"
            autoComplete="email"
          />
          <TextField
            label={t('password')}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={!!passwordError}
            helperText={passwordError}
            fullWidth
            size="small"
            autoComplete="new-password"
          />

          <Button
            type="submit"
            variant="contained"
            disabled={submitting || !validation.valid}
            startIcon={submitting ? <CircularProgress size={16} /> : undefined}
          >
            {submitting ? t('submitting') : t('submit')}
          </Button>

          {error && <Alert severity="error">{error}</Alert>}

          <Typography variant="body2">
            {t('switchToLogin')}{' '}
            <Link component="button" type="button" onClick={onSwitchToLogin}>
              {t('login')}
            </Link>
          </Typography>
        </Stack>
      </form>
    </Box>
  );
}
