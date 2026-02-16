import { useCallback, useContext, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Snackbar,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import StorageIcon from '@mui/icons-material/Storage';
import TableChartIcon from '@mui/icons-material/TableChart';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import DashboardIcon from '@mui/icons-material/Dashboard';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import PeopleIcon from '@mui/icons-material/People';
import StorageRoundedIcon from '@mui/icons-material/StorageRounded';
import EventNoteIcon from '@mui/icons-material/EventNote';
import LayersIcon from '@mui/icons-material/Layers';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import LogoutIcon from '@mui/icons-material/Logout';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import { useAppState } from '../state/AppContext';
import { ConnectionConfig, ConnectionStatus, StoragePool } from '../types/connection';
import { AuthContext } from '../state/AuthContext';
import { PoolBrowser } from '../services/poolBrowser';
import { useTranslation } from '../i18n';
import type { IPoolDataAdapter } from '../services/poolDataAdapter';
import type { IPoolManagementAdapter } from '../services/poolManagementAdapter';
import { isValidCollectionName } from '../services/validation';

interface PoolFetchState {
  loading: boolean;
  error: string | null;
}

interface CollectionFetchState {
  loading: boolean;
  error: string | null;
}

function connectionStatusIcon(status: ConnectionStatus) {
  switch (status) {
    case ConnectionStatus.Connected:
      return <CloudDoneIcon fontSize="small" color="success" />;
    case ConnectionStatus.Connecting:
      return <CloudQueueIcon fontSize="small" color="info" />;
    case ConnectionStatus.Error:
      return <ErrorOutlineIcon fontSize="small" color="error" />;
    default:
      return <CloudOffIcon fontSize="small" color="disabled" />;
  }
}

function getConnectionStatus(
  connectionId: string,
  pools: Record<string, StoragePool[]>,
  fetchStates: Record<string, PoolFetchState>,
): ConnectionStatus {
  if (fetchStates[connectionId]?.loading) return ConnectionStatus.Connecting;
  if (fetchStates[connectionId]?.error) return ConnectionStatus.Error;
  if (pools[connectionId]) return ConnectionStatus.Connected;
  return ConnectionStatus.Disconnected;
}

export interface NavigationTreeProps {
  poolBrowserOverride?: { listPools(config: ConnectionConfig): Promise<StoragePool[]> };
  poolDataAdapter?: IPoolDataAdapter;
  poolManagementAdapter?: IPoolManagementAdapter;
}

export function NavigationTree({ poolBrowserOverride, poolDataAdapter, poolManagementAdapter }: NavigationTreeProps = {}) {
  const { t } = useTranslation('navigation');
  const { state, dispatch } = useAppState();
  const { connections, activeConnectionPools, activeCollections, expandedNodes, selectedNodeId } = state;
  const [fetchStates, setFetchStates] = useState<Record<string, PoolFetchState>>({});
  const [collectionFetchStates, setCollectionFetchStates] = useState<Record<string, CollectionFetchState>>({});

  // Context menu state for pool nodes
  const [poolContextMenu, setPoolContextMenu] = useState<{
    anchorEl: HTMLElement;
    connId: string;
    pool: StoragePool;
  } | null>(null);

  // Inline create-collection state
  const [createCollectionState, setCreateCollectionState] = useState<{
    connId: string;
    poolId: string;
    name: string;
    error: string | null;
  } | null>(null);

  // Delete pool confirmation dialog state
  const [deletePoolDialog, setDeletePoolDialog] = useState<{
    connId: string;
    pool: StoragePool;
  } | null>(null);

  // Context menu state for collection nodes
  const [collectionContextMenu, setCollectionContextMenu] = useState<{
    anchorEl: HTMLElement;
    connId: string;
    poolId: string;
    collectionName: string;
  } | null>(null);

  // Drop collection confirmation dialog state
  const [dropCollectionDialog, setDropCollectionDialog] = useState<{
    connId: string;
    poolId: string;
    collectionName: string;
  } | null>(null);

  // Snackbar error message
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  // Auth context is null when AuthProvider is not mounted
  const authCtx = useContext(AuthContext);
  const isAuthenticated = authCtx?.state.isAuthenticated ?? false;
  const memberType = authCtx?.state.memberType ?? null;
  const isAdmin = memberType === 'Admin' || memberType === 'System';

  const browser = poolBrowserOverride ?? (authCtx ? new PoolBrowser(authCtx.authService) : null);

  const handleToggleExpand = useCallback(
    async (connection: ConnectionConfig) => {
      const isExpanded = expandedNodes.has(connection.id);
      dispatch({ type: 'TOGGLE_EXPAND', payload: connection.id });

      if (!isExpanded && !activeConnectionPools[connection.id] && browser) {
        setFetchStates((prev) => ({
          ...prev,
          [connection.id]: { loading: true, error: null },
        }));
        try {
          const pools = await browser.listPools(connection);
          dispatch({ type: 'SET_POOLS', payload: { connectionId: connection.id, pools } });
          setFetchStates((prev) => ({
            ...prev,
            [connection.id]: { loading: false, error: null },
          }));
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          setFetchStates((prev) => ({
            ...prev,
            [connection.id]: { loading: false, error: message },
          }));
        }
      }
    },
    [expandedNodes, activeConnectionPools, browser, dispatch],
  );

  const handleSelectNode = useCallback(
    (nodeId: string) => {
      dispatch({ type: 'SELECT_NODE', payload: nodeId });
    },
    [dispatch],
  );

  const handleTogglePoolExpand = useCallback(
    async (connId: string, pool: StoragePool) => {
      const poolNodeId = `pool:${connId}:${pool.poolId}`;
      const isExpanded = expandedNodes.has(poolNodeId);
      dispatch({ type: 'TOGGLE_EXPAND', payload: poolNodeId });

      const alreadyLoaded = activeCollections[connId]?.[pool.poolId] !== undefined;
      if (!isExpanded && !alreadyLoaded && poolDataAdapter) {
        const key = `${connId}:${pool.poolId}`;
        setCollectionFetchStates((prev) => ({
          ...prev,
          [key]: { loading: true, error: null },
        }));
        try {
          const collections = await poolDataAdapter.listCollections(pool.poolId);
          dispatch({
            type: 'SET_COLLECTIONS',
            payload: { connectionId: connId, poolId: pool.poolId, collections },
          });
          setCollectionFetchStates((prev) => ({
            ...prev,
            [key]: { loading: false, error: null },
          }));
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          setCollectionFetchStates((prev) => ({
            ...prev,
            [key]: { loading: false, error: message },
          }));
        }
      }
    },
    [expandedNodes, activeCollections, poolDataAdapter, dispatch],
  );

  const handlePoolContextMenu = useCallback(
    (e: React.MouseEvent<HTMLElement>, connId: string, pool: StoragePool) => {
      e.preventDefault();
      e.stopPropagation();
      setPoolContextMenu({ anchorEl: e.currentTarget, connId, pool });
    },
    [],
  );

  const handleClosePoolContextMenu = useCallback(() => {
    setPoolContextMenu(null);
  }, []);

  const handleOpenCreateCollection = useCallback(() => {
    if (!poolContextMenu) return;
    setCreateCollectionState({
      connId: poolContextMenu.connId,
      poolId: poolContextMenu.pool.poolId,
      name: '',
      error: null,
    });
    setPoolContextMenu(null);
  }, [poolContextMenu]);

  const handleConfirmCreateCollection = useCallback(async () => {
    if (!createCollectionState || !poolDataAdapter) return;
    const { connId, poolId, name } = createCollectionState;
    if (!isValidCollectionName(name)) {
      setCreateCollectionState((prev) =>
        prev ? { ...prev, error: 'Name must be non-empty and contain only letters, digits, _ or -' } : prev,
      );
      return;
    }
    try {
      await poolDataAdapter.createCollection(poolId, name);
      dispatch({ type: 'ADD_COLLECTION', payload: { connectionId: connId, poolId, name } });
      setCreateCollectionState(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setCreateCollectionState((prev) => (prev ? { ...prev, error: message } : prev));
    }
  }, [createCollectionState, poolDataAdapter, dispatch]);

  const handleOpenDeletePool = useCallback(() => {
    if (!poolContextMenu) return;
    setDeletePoolDialog({ connId: poolContextMenu.connId, pool: poolContextMenu.pool });
    setPoolContextMenu(null);
  }, [poolContextMenu]);

  const handleConfirmDeletePool = useCallback(async () => {
    if (!deletePoolDialog || !poolManagementAdapter) return;
    const { connId, pool } = deletePoolDialog;
    try {
      await poolManagementAdapter.deletePool(pool.poolId);
      // Remove pool from state by filtering it out via SET_POOLS
      const remaining = (activeConnectionPools[connId] ?? []).filter(
        (p) => p.poolId !== pool.poolId,
      );
      dispatch({ type: 'SET_POOLS', payload: { connectionId: connId, pools: remaining } });
      setDeletePoolDialog(null);
    } catch (err: unknown) {
      // Close dialog even on error — caller can see the pool still exists
      setDeletePoolDialog(null);
    }
  }, [deletePoolDialog, poolManagementAdapter, activeConnectionPools, dispatch]);

  const handleCollectionContextMenu = useCallback(
    (e: React.MouseEvent<HTMLElement>, connId: string, poolId: string, collectionName: string) => {
      e.preventDefault();
      e.stopPropagation();
      setCollectionContextMenu({ anchorEl: e.currentTarget, connId, poolId, collectionName });
    },
    [],
  );

  const handleCloseCollectionContextMenu = useCallback(() => {
    setCollectionContextMenu(null);
  }, []);

  const handleOpenDropCollection = useCallback(() => {
    if (!collectionContextMenu) return;
    setDropCollectionDialog({
      connId: collectionContextMenu.connId,
      poolId: collectionContextMenu.poolId,
      collectionName: collectionContextMenu.collectionName,
    });
    setCollectionContextMenu(null);
  }, [collectionContextMenu]);

  const handleConfirmDropCollection = useCallback(async () => {
    if (!dropCollectionDialog || !poolDataAdapter) return;
    const { connId, poolId, collectionName } = dropCollectionDialog;
    try {
      await poolDataAdapter.dropCollection(poolId, collectionName);
      dispatch({ type: 'REMOVE_COLLECTION', payload: { connectionId: connId, poolId, name: collectionName } });
      setDropCollectionDialog(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setSnackbarMessage(message);
      setDropCollectionDialog(null);
    }
  }, [dropCollectionDialog, poolDataAdapter, dispatch]);

  const handleLogout = useCallback(() => {
    if (!authCtx) return;
    authCtx.dispatch({ type: 'LOGOUT' });
    authCtx.authService.logout();
    authCtx.wsManager.disconnect();
  }, [authCtx]);

  if (connections.length === 0 && !isAuthenticated) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography variant="body2" color="text.secondary">
          {t('noConnectionsYet')}
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Auth-aware Lumen navigation items */}
      {isAuthenticated && (
        <>
          <List dense disablePadding>
            <ListItemButton
              selected={selectedNodeId === 'lumen:status'}
              onClick={() => handleSelectNode('lumen:status')}
            >
              <ListItemIcon sx={{ minWidth: 32 }}>
                <DashboardIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={t('status')}
                primaryTypographyProps={{ variant: 'body2' }}
              />
            </ListItemButton>

            <ListItemButton
              selected={selectedNodeId === 'lumen:energy'}
              onClick={() => handleSelectNode('lumen:energy')}
            >
              <ListItemIcon sx={{ minWidth: 32 }}>
                <AccountBalanceIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={t('energy')}
                primaryTypographyProps={{ variant: 'body2' }}
              />
            </ListItemButton>

            <ListItemButton
              selected={selectedNodeId === 'lumen:pools'}
              onClick={() => handleSelectNode('lumen:pools')}
            >
              <ListItemIcon sx={{ minWidth: 32 }}>
                <LayersIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={t('pools')}
                primaryTypographyProps={{ variant: 'body2' }}
              />
            </ListItemButton>

            <ListItemButton
              selected={selectedNodeId === 'lumen:events'}
              onClick={() => handleSelectNode('lumen:events')}
            >
              <ListItemIcon sx={{ minWidth: 32 }}>
                <EventNoteIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={t('events')}
                primaryTypographyProps={{ variant: 'body2' }}
              />
            </ListItemButton>

            {isAdmin && (
              <>
                <ListItemButton
                  selected={selectedNodeId === 'lumen:peers'}
                  onClick={() => handleSelectNode('lumen:peers')}
                >
                  <ListItemIcon sx={{ minWidth: 32 }}>
                    <PeopleIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText
                    primary={t('peers')}
                    primaryTypographyProps={{ variant: 'body2' }}
                  />
                </ListItemButton>

                <ListItemButton
                  selected={selectedNodeId === 'lumen:storage'}
                  onClick={() => handleSelectNode('lumen:storage')}
                >
                  <ListItemIcon sx={{ minWidth: 32 }}>
                    <StorageRoundedIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText
                    primary={t('storageStats')}
                    primaryTypographyProps={{ variant: 'body2' }}
                  />
                </ListItemButton>

                <ListItemButton
                  selected={selectedNodeId === 'lumen:discover'}
                  onClick={() => handleSelectNode('lumen:discover')}
                >
                  <ListItemIcon sx={{ minWidth: 32 }}>
                    <TravelExploreIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText
                    primary={t('discoverPools')}
                    primaryTypographyProps={{ variant: 'body2' }}
                  />
                </ListItemButton>

                <ListItemButton
                  selected={selectedNodeId === 'lumen:pool-management'}
                  onClick={() => handleSelectNode('lumen:pool-management')}
                >
                  <ListItemIcon sx={{ minWidth: 32 }}>
                    <AdminPanelSettingsIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText
                    primary={t('poolManagement')}
                    primaryTypographyProps={{ variant: 'body2' }}
                  />
                </ListItemButton>
              </>
            )}
          </List>
          <Divider />
        </>
      )}

      {/* Existing connection tree */}
      <Box sx={{ flexGrow: 1, overflow: 'auto' }}>
        {connections.length === 0 ? (
          <Box sx={{ p: 2 }}>
            <Typography variant="body2" color="text.secondary">
              {t('noConnectionsYet')}
            </Typography>
          </Box>
        ) : (
          <List dense disablePadding>
            {connections.map((conn) => {
              const isExpanded = expandedNodes.has(conn.id);
              const pools = activeConnectionPools[conn.id] ?? [];
              const fetchState = fetchStates[conn.id];
              const status = getConnectionStatus(conn.id, activeConnectionPools, fetchStates);

              return (
                <Box key={conn.id}>
                  <ListItemButton
                    selected={selectedNodeId === conn.id}
                    onClick={() => handleSelectNode(conn.id)}
                    sx={{ pl: 1 }}
                  >
                    <ListItemIcon sx={{ minWidth: 32 }}>
                      {isExpanded ? (
                        <ExpandMoreIcon
                          fontSize="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleExpand(conn);
                          }}
                          sx={{ cursor: 'pointer' }}
                        />
                      ) : (
                        <ChevronRightIcon
                          fontSize="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleExpand(conn);
                          }}
                          sx={{ cursor: 'pointer' }}
                        />
                      )}
                    </ListItemIcon>
                    <ListItemIcon sx={{ minWidth: 28 }}>
                      {connectionStatusIcon(status)}
                    </ListItemIcon>
                    <ListItemText
                      primary={conn.displayName}
                      primaryTypographyProps={{ noWrap: true, variant: 'body2' }}
                    />
                    {fetchState?.error && (
                      <Tooltip title={fetchState.error}>
                        <ErrorOutlineIcon fontSize="small" color="error" />
                      </Tooltip>
                    )}
                  </ListItemButton>

                  <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                    {fetchState?.loading ? (
                      <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
                        <CircularProgress size={20} />
                      </Box>
                    ) : (
                      <List dense disablePadding>
                        {pools.map((pool) => {
                          const poolNodeId = `pool:${conn.id}:${pool.poolId}`;
                          const isPoolExpanded = expandedNodes.has(poolNodeId);
                          const collKey = `${conn.id}:${pool.poolId}`;
                          const collFetchState = collectionFetchStates[collKey];
                          const collections = activeCollections[conn.id]?.[pool.poolId];

                          return (
                            <Box key={pool.poolId}>
                              <ListItemButton
                                selected={selectedNodeId === poolNodeId}
                                onClick={() => handleSelectNode(poolNodeId)}
                                onContextMenu={(e) => handlePoolContextMenu(e, conn.id, pool)}
                                sx={{ pl: 6 }}
                              >
                                <ListItemIcon sx={{ minWidth: 24 }}>
                                  {isPoolExpanded ? (
                                    <ExpandMoreIcon
                                      fontSize="small"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleTogglePoolExpand(conn.id, pool);
                                      }}
                                      sx={{ cursor: 'pointer' }}
                                    />
                                  ) : (
                                    <ChevronRightIcon
                                      fontSize="small"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleTogglePoolExpand(conn.id, pool);
                                      }}
                                      sx={{ cursor: 'pointer' }}
                                    />
                                  )}
                                </ListItemIcon>
                                <ListItemIcon sx={{ minWidth: 28 }}>
                                  {collFetchState?.error ? (
                                    <Tooltip title={collFetchState.error}>
                                      <ErrorOutlineIcon fontSize="small" color="error" />
                                    </Tooltip>
                                  ) : (
                                    <StorageIcon fontSize="small" />
                                  )}
                                </ListItemIcon>
                                <ListItemText
                                  primary={pool.poolId}
                                  primaryTypographyProps={{ noWrap: true, variant: 'body2' }}
                                />
                              </ListItemButton>

                              <Collapse in={isPoolExpanded} timeout="auto" unmountOnExit>
                                {collFetchState?.loading ? (
                                  <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
                                    <CircularProgress size={16} />
                                  </Box>
                                ) : (
                                  <List dense disablePadding>
                                    {(collections ?? []).map((collectionName) => (
                                      <ListItemButton
                                        key={collectionName}
                                        selected={selectedNodeId === `pool:${conn.id}:${pool.poolId}:${collectionName}`}
                                        onClick={() => handleSelectNode(`pool:${conn.id}:${pool.poolId}:${collectionName}`)}
                                        onContextMenu={(e) => handleCollectionContextMenu(e, conn.id, pool.poolId, collectionName)}
                                        sx={{ pl: 9 }}
                                      >
                                        <ListItemIcon sx={{ minWidth: 28 }}>
                                          <TableChartIcon fontSize="small" />
                                        </ListItemIcon>
                                        <ListItemText
                                          primary={collectionName}
                                          primaryTypographyProps={{ noWrap: true, variant: 'body2' }}
                                        />
                                      </ListItemButton>
                                    ))}
                                  </List>
                                )}
                              </Collapse>

                              {/* Inline create-collection input */}
                              {createCollectionState?.connId === conn.id &&
                                createCollectionState.poolId === pool.poolId && (
                                  <Box sx={{ pl: 9, pr: 1, py: 0.5 }}>
                                    <TextField
                                      size="small"
                                      fullWidth
                                      autoFocus
                                      placeholder="Collection name"
                                      value={createCollectionState.name}
                                      error={!!createCollectionState.error}
                                      helperText={createCollectionState.error ?? undefined}
                                      onChange={(e) =>
                                        setCreateCollectionState((prev) =>
                                          prev ? { ...prev, name: e.target.value, error: null } : prev,
                                        )
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleConfirmCreateCollection();
                                        if (e.key === 'Escape') setCreateCollectionState(null);
                                      }}
                                      InputProps={{
                                        endAdornment: (
                                          <InputAdornment position="end">
                                            <CheckIcon
                                              fontSize="small"
                                              sx={{ cursor: 'pointer', mr: 0.5 }}
                                              onClick={handleConfirmCreateCollection}
                                              aria-label="Confirm create collection"
                                            />
                                            <CloseIcon
                                              fontSize="small"
                                              sx={{ cursor: 'pointer' }}
                                              onClick={() => setCreateCollectionState(null)}
                                              aria-label="Cancel create collection"
                                            />
                                          </InputAdornment>
                                        ),
                                      }}
                                    />
                                  </Box>
                                )}
                            </Box>
                          );
                        })}
                      </List>
                    )}
                  </Collapse>
                </Box>
              );
            })}
          </List>
        )}
      </Box>

      {/* Logout button when authenticated */}
      {isAuthenticated && (
        <>
          <Divider />
          <List dense disablePadding>
            <ListItemButton onClick={handleLogout}>
              <ListItemIcon sx={{ minWidth: 32 }}>
                <LogoutIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={t('logout')}
                primaryTypographyProps={{ variant: 'body2' }}
              />
            </ListItemButton>
          </List>
        </>
      )}

      {/* Pool node context menu */}
      <Menu
        open={!!poolContextMenu}
        anchorEl={poolContextMenu?.anchorEl ?? null}
        onClose={handleClosePoolContextMenu}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <MenuItem onClick={handleOpenCreateCollection}>Create Collection</MenuItem>
        {isAdmin && (
          <MenuItem onClick={handleOpenDeletePool} sx={{ color: 'error.main' }}>
            Delete Pool
          </MenuItem>
        )}
      </Menu>

      {/* Delete pool confirmation dialog */}
      <Dialog open={!!deletePoolDialog} onClose={() => setDeletePoolDialog(null)}>
        <DialogTitle>Delete Pool</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete pool &quot;{deletePoolDialog?.pool.poolId}&quot;? This action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeletePoolDialog(null)}>Cancel</Button>
          <Button
            onClick={handleConfirmDeletePool}
            color="error"
            variant="contained"
            disabled={!poolManagementAdapter}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Collection node context menu */}
      <Menu
        open={!!collectionContextMenu}
        anchorEl={collectionContextMenu?.anchorEl ?? null}
        onClose={handleCloseCollectionContextMenu}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <MenuItem onClick={handleOpenDropCollection} sx={{ color: 'error.main' }}>
          Drop Collection
        </MenuItem>
      </Menu>

      {/* Drop collection confirmation dialog */}
      <Dialog open={!!dropCollectionDialog} onClose={() => setDropCollectionDialog(null)}>
        <DialogTitle>Drop Collection</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to drop collection &quot;{dropCollectionDialog?.collectionName}&quot;? This action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDropCollectionDialog(null)}>Cancel</Button>
          <Button
            onClick={handleConfirmDropCollection}
            color="error"
            variant="contained"
            disabled={!poolDataAdapter}
          >
            Drop
          </Button>
        </DialogActions>
      </Dialog>

      {/* Error snackbar */}
      <Snackbar
        open={!!snackbarMessage}
        autoHideDuration={4000}
        onClose={() => setSnackbarMessage(null)}
        message={snackbarMessage}
      />
    </Box>
  );
}
