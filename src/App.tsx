import { useEffect, useCallback, Component, type ReactNode, type ErrorInfo } from 'react';
import { Box, CssBaseline, ThemeProvider, createTheme } from '@mui/material';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return (
        <Box sx={{ p: 4, color: 'error.main', fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
          <strong>App crashed:</strong>{'\n'}{String(this.state.error)}
        </Box>
      );
    }
    return this.props.children;
  }
}
import { AppProvider, useAppState } from './state/AppContext';
import { AppShell } from './components/AppShell';
import { WelcomeView } from './components/WelcomeView';
import { ConnectionFormView } from './components/ConnectionFormView';
import { PoolDetailView } from './components/PoolDetailView';
import { ConnectionStore } from './services/connectionStore';
import { I18nProvider } from './i18n';
import './i18n/translations';

const theme = createTheme({
  palette: {
    mode: 'dark',
  },
});

const store = new ConnectionStore();

function AppContent() {
  const { state, dispatch } = useAppState();
  const { selectedNodeId, connections, activeConnectionPools } = state;

  useEffect(() => {
    store.getAll().then((configs) => {
      dispatch({ type: 'SET_CONNECTIONS', payload: configs });
    }).catch(() => {
      dispatch({ type: 'SET_ERROR', payload: 'Unable to load saved connections' });
    });
  }, [dispatch]);

  const handleNewConnection = useCallback(() => {
    dispatch({ type: 'SELECT_NODE', payload: '__new_connection__' });
  }, [dispatch]);

  const renderContent = () => {
    if (selectedNodeId === '__new_connection__') {
      return <ConnectionFormView />;
    }

    if (selectedNodeId?.startsWith('pool:')) {
      const parts = selectedNodeId.split(':');
      const connectionId = parts[1];
      const poolId = parts.slice(2).join(':');
      const pools = activeConnectionPools[connectionId];
      const pool = pools?.find((p) => p.poolId === poolId);
      if (pool) {
        return <PoolDetailView pool={pool} />;
      }
    }

    if (selectedNodeId) {
      const connection = connections.find((c) => c.id === selectedNodeId);
      if (connection) {
        return <ConnectionFormView existingConfig={connection} key={connection.id} />;
      }
    }

    return <WelcomeView onAddConnection={handleNewConnection} />;
  };

  return (
    <Box sx={{ display: 'flex', height: '100vh' }}>
      <AppShell
        contentArea={renderContent()}
        onNewConnection={handleNewConnection}
      />
    </Box>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <ErrorBoundary>
          <I18nProvider>
            <ErrorBoundary>
              <AppProvider>
                <AppContent />
              </AppProvider>
            </ErrorBoundary>
          </I18nProvider>
        </ErrorBoundary>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
