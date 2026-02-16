import { Box, Button, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useTranslation } from '../i18n';

export interface WelcomeViewProps {
  onAddConnection?: () => void;
}

export function WelcomeView({ onAddConnection }: WelcomeViewProps) {
  const { t } = useTranslation('welcome');
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        gap: 2,
      }}
    >
      <Typography variant="h5" color="text.secondary">
        {t('title')}
      </Typography>
      <Typography variant="body1" color="text.secondary">
        {t('description')}
      </Typography>
      <Button
        variant="contained"
        startIcon={<AddIcon />}
        onClick={onAddConnection}
      >
        {t('addConnection')}
      </Button>
    </Box>
  );
}
