import { useEffect, useMemo, useState } from 'react';
import {
  AppBar,
  Box,
  Button,
  Drawer,
  IconButton,
  MenuItem,
  Select,
  type SelectChangeEvent,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import AddIcon from '@mui/icons-material/Add';
import { LanguageCodes } from '@digitaldefiance/i18n-lib';
import { NavigationTree } from './NavigationTree';
import { useAppState } from '../state/AppContext';
import { useTranslation } from '../i18n';
import { AuthProvider, useAuthState } from '../state/AuthContext';
import { IntrospectionClient } from '../services/introspectionClient';
import { PoolDataClient } from '../services/poolDataClient';
import { PoolManagementClient } from '../services/poolManagementClient';
import { MockPoolDataAdapter } from '../services/mockPoolDataAdapter';
import { MockPoolManagementAdapter } from '../services/mockPoolManagementAdapter';
import type { IPoolDataAdapter } from '../services/poolDataAdapter';
import type { IPoolManagementAdapter } from '../services/poolManagementAdapter';
import { LoginView } from './LoginView';
import { RegisterView } from './RegisterView';
import { NodeStatusView } from './NodeStatusView';
import { EnergyAccountView } from './EnergyAccountView';
import { EventFeedView } from './EventFeedView';
import { PeerListView } from './PeerListView';
import { StorageStatsView } from './StorageStatsView';
import { PoolListView } from './PoolListView';
import { PoolDiscoveryView } from './PoolDiscoveryView';
import { PoolQueryView } from './PoolQueryView';
import { PoolManagementView } from './PoolManagementView';

const DRAWER_WIDTH = 280;

export interface AppShellProps {
  contentArea?: React.ReactNode;
  onNewConnection?: () => void;
}

export function AppShell(props: AppShellProps) {
  return (
    <AuthProvider>
      <AppShellInner {...props} />
    </AuthProvider>
  );
}

/** Default host/port used for auth when no connection is selected yet. */
const DEFAULT_HOST = 'localhost';
const DEFAULT_PORT = 3000;

function AppShellInner({ contentArea, onNewConnection }: AppShellProps) {
  const { t, language, setLanguage } = useTranslation('app-shell');
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const { state: appState, dispatch } = useAppState();
  const { authService, wsManager, state: authState } = useAuthState();

  const handleDrawerToggle = () => setMobileOpen((prev: boolean) => !prev);

  const handleNewConnection = () => {
    dispatch({ type: 'SELECT_NODE', payload: '__new_connection__' });
    onNewConnection?.();
    if (isMobile) setMobileOpen(false);
  };

  const languageOptions = [
    { value: LanguageCodes.EN_US, label: 'English' },
    { value: LanguageCodes.FR, label: 'Français' },
  ];

  const handleLanguageChange = (event: SelectChangeEvent<string>) => {
    setLanguage(event.target.value);
  };

  // Derive host/port from the active connection (if any)
  const activeConnection = appState.connections.find(
    (c) => c.id === appState.selectedNodeId,
  );
  const host = activeConnection?.host ?? DEFAULT_HOST;
  const port = activeConnection?.port ?? DEFAULT_PORT;
  const tls = activeConnection?.tls ?? false;

  // Memoize IntrospectionClient so it only changes when host/port/tls/authService change
  const introspectionClient = useMemo(
    () => new IntrospectionClient(authService, host, port, tls),
    [authService, host, port, tls],
  );

  // Use mock adapters in dev/test; swap to real clients in production
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const metaEnv = (import.meta as any).env as Record<string, string | boolean> | undefined;
  const useMockAdapters = metaEnv?.DEV === true || metaEnv?.VITE_USE_MOCK_ADAPTERS === 'true';

  const poolDataAdapter = useMemo<IPoolDataAdapter>(() => {
    if (useMockAdapters) return new MockPoolDataAdapter();
    return new PoolDataClient(authService, host, port, tls);
  }, [authService, host, port, tls, useMockAdapters]);

  const poolManagementAdapter = useMemo<IPoolManagementAdapter>(() => {
    if (useMockAdapters) return new MockPoolManagementAdapter();
    return new PoolManagementClient(authService, host, port, tls);
  }, [authService, host, port, tls, useMockAdapters]);

  // Connect/disconnect WebSocket based on auth state
  useEffect(() => {
    if (authState.isAuthenticated && authState.token) {
      wsManager.connect(host, port, authState.token, tls);

      const baseEvents = [
        'pool:changed',
        'pool:created',
        'pool:deleted',
        'energy:updated',
        'auth:token_expiring',
      ];
      const adminEvents = [
        'peer:connected',
        'peer:disconnected',
        'storage:alert',
      ];

      const memberType = authState.memberType;
      const eventTypes =
        memberType === 'Admin' || memberType === 'System'
          ? [...baseEvents, ...adminEvents]
          : baseEvents;

      wsManager.subscribe(eventTypes);
    } else {
      wsManager.disconnect();
    }

    return () => {
      wsManager.disconnect();
    };
  }, [authState.isAuthenticated, authState.token, authState.memberType, host, port, tls, wsManager]);

  const drawerContent = (
    <>
      <Toolbar />
      <NavigationTree
        poolDataAdapter={poolDataAdapter}
        poolManagementAdapter={poolManagementAdapter}
      />
    </>
  );

  return (
    <>
      <AppBar
        position="fixed"
        sx={{ zIndex: (t: { zIndex: { drawer: number } }) => t.zIndex.drawer + 1 }}
      >
        <Toolbar>
          {isMobile && (
            <IconButton
              color="inherit"
              aria-label={t('openDrawer')}
              edge="start"
              onClick={handleDrawerToggle}
              sx={{ mr: 2 }}
            >
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" noWrap sx={{ flexGrow: 1 }}>
            {t('appTitle')}
          </Typography>
          <Select
            value={language}
            onChange={handleLanguageChange}
            size="small"
            variant="standard"
            aria-label={t('languageLabel')}
            sx={{
              color: 'inherit',
              mr: 2,
              '& .MuiSelect-icon': { color: 'inherit' },
              '&::before': { borderColor: 'rgba(255,255,255,0.42)' },
              '&:hover::before': { borderColor: 'rgba(255,255,255,0.87)' },
            }}
          >
            {languageOptions.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>
                {opt.label}
              </MenuItem>
            ))}
          </Select>
          <Button
            color="inherit"
            startIcon={<AddIcon />}
            onClick={handleNewConnection}
          >
            {t('newConnection')}
          </Button>
        </Toolbar>
      </AppBar>

      {isMobile ? (
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{ keepMounted: true }}
          sx={{
            '& .MuiDrawer-paper': {
              width: DRAWER_WIDTH,
              boxSizing: 'border-box',
            },
          }}
        >
          {drawerContent}
        </Drawer>
      ) : (
        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            '& .MuiDrawer-paper': {
              width: DRAWER_WIDTH,
              boxSizing: 'border-box',
            },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
          ml: isMobile ? 0 : `${DRAWER_WIDTH}px`,
        }}
      >
        <Toolbar />
        <AuthAwareContent
          contentArea={contentArea}
          introspectionClient={introspectionClient}
          poolDataAdapter={poolDataAdapter}
          poolManagementAdapter={poolManagementAdapter}
          host={host}
          port={port}
          tls={tls}
        />
      </Box>
    </>
  );
}

interface AuthAwareContentProps {
  contentArea?: React.ReactNode;
  introspectionClient: IntrospectionClient;
  poolDataAdapter: IPoolDataAdapter;
  poolManagementAdapter: IPoolManagementAdapter;
  host: string;
  port: number;
  tls: boolean;
}

function AuthAwareContent({
  contentArea,
  introspectionClient,
  poolDataAdapter,
  poolManagementAdapter,
  host,
  port,
  tls,
}: AuthAwareContentProps) {
  const { state: authState } = useAuthState();
  const { state: appState } = useAppState();
  const [authView, setAuthView] = useState<'login' | 'register'>('login');

  // Unauthenticated: show login/register
  if (!authState.isAuthenticated) {
    if (authView === 'register') {
      return (
        <RegisterView
          host={host}
          port={port}
          tls={tls}
          onSwitchToLogin={() => setAuthView('login')}
        />
      );
    }
    return (
      <LoginView
        host={host}
        port={port}
        tls={tls}
        onSwitchToRegister={() => setAuthView('register')}
      />
    );
  }

  // Authenticated: route based on selectedNodeId
  const { selectedNodeId } = appState;

  switch (selectedNodeId) {
    case 'lumen:status':
      return <NodeStatusView introspectionClient={introspectionClient} />;
    case 'lumen:energy':
      return <EnergyAccountView introspectionClient={introspectionClient} />;
    case 'lumen:events':
      return <EventFeedView />;
    case 'lumen:peers':
      return <PeerListView introspectionClient={introspectionClient} />;
    case 'lumen:pools':
      return <PoolListView introspectionClient={introspectionClient} />;
    case 'lumen:storage':
      return <StorageStatsView introspectionClient={introspectionClient} />;
    case 'lumen:discover':
      return <PoolDiscoveryView introspectionClient={introspectionClient} />;
    case 'lumen:pool-management':
      // Only render for Admin/System
      if (authState.memberType !== 'Admin' && authState.memberType !== 'System') {
        return <>{contentArea}</>;
      }
      return (
        <PoolManagementView
          poolManagementAdapter={poolManagementAdapter}
          introspectionClient={introspectionClient}
        />
      );
    default: {
      // Check if it's a collection route: pool:connId:poolId:collectionName
      if (selectedNodeId) {
        const parts = selectedNodeId.split(':');
        if (parts.length === 4 && parts[0] === 'pool') {
          const [, , poolId, collectionName] = parts;
          return (
            <PoolQueryView
              poolDataAdapter={poolDataAdapter}
              poolId={poolId}
              collection={collectionName}
            />
          );
        }
      }
      return <>{contentArea}</>;
    }
  }
}
