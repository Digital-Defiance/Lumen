import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  Snackbar,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import type { IPoolManagementAdapter, AclEntry } from '../services/poolManagementAdapter';
import type { IIntrospectionClient } from '../services/introspectionClient';
import { useTranslation } from '../i18n';
import '../i18n/translations/poolManagementView';

export interface PoolManagementViewProps {
  poolManagementAdapter: IPoolManagementAdapter;
  introspectionClient: IIntrospectionClient;
}

type Permission = 'Read' | 'Write' | 'Admin';
const ALL_PERMISSIONS: Permission[] = ['Read', 'Write', 'Admin'];

export function PoolManagementView({
  poolManagementAdapter,
}: PoolManagementViewProps) {
  const { t } = useTranslation('pool-management-view');
  const [activeTab, setActiveTab] = useState(0);

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        {t('title')}
      </Typography>
      <Tabs value={activeTab} onChange={(_, v: number) => setActiveTab(v)}>
        <Tab label={t('createPoolTab')} />
        <Tab label={t('manageAclTab')} />
      </Tabs>
      <Box sx={{ mt: 2 }}>
        {activeTab === 0 && (
          <CreatePoolTab poolManagementAdapter={poolManagementAdapter} />
        )}
        {activeTab === 1 && (
          <ManageAclTab poolManagementAdapter={poolManagementAdapter} />
        )}
      </Box>
    </Paper>
  );
}

// ─── Create Pool Tab ────────────────────────────────────────────────────────

interface CreatePoolTabProps {
  poolManagementAdapter: IPoolManagementAdapter;
}

function CreatePoolTab({ poolManagementAdapter }: CreatePoolTabProps) {
  const { t } = useTranslation('pool-management-view');

  const [poolName, setPoolName] = useState('');
  const [encrypted, setEncrypted] = useState(false);
  const [publicRead, setPublicRead] = useState(false);
  const [publicWrite, setPublicWrite] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successOpen, setSuccessOpen] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await poolManagementAdapter.createPool({
        name: poolName.trim(),
        encrypted,
        publicRead,
        publicWrite,
      });
      setSuccessOpen(true);
      setPoolName('');
      setEncrypted(false);
      setPublicRead(false);
      setPublicWrite(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorPrefix'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Stack spacing={2} maxWidth={480}>
      {error && <Alert severity="error">{error}</Alert>}

      <TextField
        label={t('poolNameLabel')}
        value={poolName}
        onChange={(e) => setPoolName(e.target.value)}
        required
        fullWidth
      />

      <FormControlLabel
        control={
          <Switch
            checked={encrypted}
            onChange={(e) => setEncrypted(e.target.checked)}
          />
        }
        label={t('encryptedLabel')}
      />

      <FormControlLabel
        control={
          <Switch
            checked={publicRead}
            onChange={(e) => setPublicRead(e.target.checked)}
          />
        }
        label={t('publicReadLabel')}
      />

      <FormControlLabel
        control={
          <Switch
            checked={publicWrite}
            onChange={(e) => setPublicWrite(e.target.checked)}
          />
        }
        label={t('publicWriteLabel')}
      />

      <Button
        variant="contained"
        onClick={() => void handleSubmit()}
        disabled={submitting || !poolName.trim()}
      >
        {t('createButton')}
      </Button>

      <Snackbar
        open={successOpen}
        autoHideDuration={3000}
        onClose={() => setSuccessOpen(false)}
        message={t('successCreated')}
      />
    </Stack>
  );
}

// ─── Manage ACL Tab ─────────────────────────────────────────────────────────

interface ManageAclTabProps {
  poolManagementAdapter: IPoolManagementAdapter;
}

function ManageAclTab({ poolManagementAdapter }: ManageAclTabProps) {
  const { t } = useTranslation('pool-management-view');

  const [poolId, setPoolId] = useState('');
  const [aclEntries, setAclEntries] = useState<AclEntry[]>([]);
  const [loadingAcl, setLoadingAcl] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add-entry form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newMemberId, setNewMemberId] = useState('');
  const [newPermissions, setNewPermissions] = useState<Permission[]>([]);

  const handleLoadAcl = async () => {
    if (!poolId.trim()) return;
    setLoadingAcl(true);
    setError(null);
    try {
      const entries = await poolManagementAdapter.getAcl(poolId.trim());
      setAclEntries(entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorPrefix'));
    } finally {
      setLoadingAcl(false);
    }
  };

  const handleRemoveEntry = async (memberId: string) => {
    setError(null);
    try {
      await poolManagementAdapter.removeAclEntry(poolId.trim(), memberId);
      setAclEntries((prev) => prev.filter((e) => e.memberId !== memberId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorPrefix'));
    }
  };

  const handleAddEntry = async () => {
    if (!newMemberId.trim() || newPermissions.length === 0) return;
    const entry: AclEntry = { memberId: newMemberId.trim(), permissions: newPermissions };
    setError(null);
    try {
      await poolManagementAdapter.addAclEntry(poolId.trim(), entry);
      setAclEntries((prev) => [...prev, entry]);
      setNewMemberId('');
      setNewPermissions([]);
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorPrefix'));
    }
  };

  const togglePermission = (perm: Permission) => {
    setNewPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  return (
    <Stack spacing={2} maxWidth={560}>
      {error && <Alert severity="error">{error}</Alert>}

      <Stack direction="row" spacing={1} alignItems="flex-start">
        <TextField
          label={t('poolIdLabel')}
          value={poolId}
          onChange={(e) => setPoolId(e.target.value)}
          size="small"
          sx={{ flexGrow: 1 }}
        />
        <Button
          variant="outlined"
          onClick={() => void handleLoadAcl()}
          disabled={loadingAcl || !poolId.trim()}
        >
          {t('loadAclButton')}
        </Button>
      </Stack>

      {aclEntries.length === 0 && poolId && !loadingAcl ? (
        <Typography variant="body2" color="text.secondary">
          {t('noAclEntries')}
        </Typography>
      ) : (
        <List dense>
          {aclEntries.map((entry) => (
            <ListItem
              key={entry.memberId}
              secondaryAction={
                <IconButton
                  edge="end"
                  aria-label={t('removeEntryButton')}
                  onClick={() => void handleRemoveEntry(entry.memberId)}
                >
                  <DeleteIcon />
                </IconButton>
              }
            >
              <ListItemText
                primary={entry.memberId}
                secondary={
                  <Stack direction="row" spacing={0.5} component="span">
                    {entry.permissions.map((perm) => (
                      <Chip key={perm} label={perm} size="small" />
                    ))}
                  </Stack>
                }
              />
            </ListItem>
          ))}
        </List>
      )}

      {!showAddForm ? (
        <Button
          variant="outlined"
          onClick={() => setShowAddForm(true)}
          disabled={!poolId.trim()}
        >
          {t('addEntryButton')}
        </Button>
      ) : (
        <Stack spacing={1} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2 }}>
          <TextField
            label={t('aclMemberIdLabel')}
            value={newMemberId}
            onChange={(e) => setNewMemberId(e.target.value)}
            size="small"
            fullWidth
          />
          <Typography variant="body2">{t('aclPermissionsLabel')}</Typography>
          <Stack direction="row">
            {ALL_PERMISSIONS.map((perm) => (
              <FormControlLabel
                key={perm}
                control={
                  <Checkbox
                    checked={newPermissions.includes(perm)}
                    onChange={() => togglePermission(perm)}
                    size="small"
                  />
                }
                label={perm}
              />
            ))}
          </Stack>
          <Stack direction="row" spacing={1}>
            <Button
              variant="contained"
              size="small"
              onClick={() => void handleAddEntry()}
              disabled={!newMemberId.trim() || newPermissions.length === 0}
            >
              {t('saveButton')}
            </Button>
            <Button
              variant="text"
              size="small"
              onClick={() => {
                setShowAddForm(false);
                setNewMemberId('');
                setNewPermissions([]);
              }}
            >
              {t('cancelButton')}
            </Button>
          </Stack>
        </Stack>
      )}
    </Stack>
  );
}
