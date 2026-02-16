import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Snackbar,
  Stack,
  TablePagination,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import TableRowsIcon from '@mui/icons-material/TableRows';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import type { BsonDocument, FindOptions, FindResult, IPoolDataAdapter } from '../services/poolDataAdapter';
import { QueryBuilder } from './QueryBuilder';
import { DocumentEditor } from './DocumentEditor';
import { DocumentTable } from './DocumentTable';
import { DocumentTree } from './DocumentTree';
import { useTranslation } from '../i18n';
import '../i18n/translations/poolQueryView';

export interface PoolQueryViewProps {
  poolDataAdapter: IPoolDataAdapter;
  poolId: string;
  collection: string;
}

interface EditorState {
  open: boolean;
  doc: BsonDocument | null;
  mode: 'insert' | 'edit';
}

interface SnackbarState {
  open: boolean;
  message: string;
}

const DEFAULT_LIMIT = 20;
const DEFAULT_SKIP = 0;

export function PoolQueryView({ poolDataAdapter, poolId, collection }: PoolQueryViewProps) {
  const { t } = useTranslation('pool-query-view');

  const [queryOptions, setQueryOptions] = useState<FindOptions<BsonDocument>>({
    filter: {},
    limit: DEFAULT_LIMIT,
    skip: DEFAULT_SKIP,
  });
  const [result, setResult] = useState<FindResult<BsonDocument> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'tree' | 'table'>('table');
  const [editorState, setEditorState] = useState<EditorState>({ open: false, doc: null, mode: 'insert' });
  const [snackbar, setSnackbar] = useState<SnackbarState>({ open: false, message: '' });
  const [deleteTarget, setDeleteTarget] = useState<BsonDocument | null>(null);
  const [page, setPage] = useState(0);

  const runQuery = useCallback(async (options: FindOptions<BsonDocument>) => {
    setLoading(true);
    setError(null);
    try {
      const res = await poolDataAdapter.findDocuments(poolId, collection, options);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('fetchError'));
      // preserve current results — do not clear result
    } finally {
      setLoading(false);
    }
  }, [poolDataAdapter, poolId, collection, t]);

  // On mount: fire default query
  useEffect(() => {
    void runQuery({ filter: {}, limit: DEFAULT_LIMIT, skip: DEFAULT_SKIP });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleQuerySubmit(options: FindOptions<BsonDocument>) {
    const newOptions = { ...options, skip: 0 };
    setQueryOptions(newOptions);
    setPage(0);
    void runQuery(newOptions);
  }

  function handleViewModeChange(_: React.MouseEvent<HTMLElement>, newMode: 'tree' | 'table' | null) {
    if (newMode !== null) setViewMode(newMode);
  }

  // --- Pagination ---
  function handlePageChange(_: unknown, newPage: number) {
    const newSkip = newPage * (queryOptions.limit ?? DEFAULT_LIMIT);
    const newOptions = { ...queryOptions, skip: newSkip };
    setQueryOptions(newOptions);
    setPage(newPage);
    void runQuery(newOptions);
  }

  function handleRowsPerPageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const newLimit = parseInt(event.target.value, 10);
    const newOptions = { ...queryOptions, limit: newLimit, skip: 0 };
    setQueryOptions(newOptions);
    setPage(0);
    void runQuery(newOptions);
  }

  // --- Insert ---
  function handleInsertClick() {
    setEditorState({ open: true, doc: null, mode: 'insert' });
  }

  async function handleInsertSubmit(doc: BsonDocument) {
    setEditorState({ open: false, doc: null, mode: 'insert' });
    try {
      const { _id, ...rest } = doc;
      void _id;
      await poolDataAdapter.insertOne(poolId, collection, rest);
      void runQuery(queryOptions);
    } catch (err) {
      setSnackbar({ open: true, message: err instanceof Error ? err.message : 'Insert failed' });
    }
  }

  // --- Edit ---
  function handleEditClick(doc: BsonDocument) {
    setEditorState({ open: true, doc, mode: 'edit' });
  }

  async function handleEditSubmit(doc: BsonDocument) {
    setEditorState({ open: false, doc: null, mode: 'insert' });
    try {
      await poolDataAdapter.replaceOne(poolId, collection, String(doc._id), doc);
      void runQuery(queryOptions);
    } catch (err) {
      setSnackbar({ open: true, message: err instanceof Error ? err.message : 'Update failed' });
    }
  }

  // --- Delete ---
  function handleDeleteClick(doc: BsonDocument) {
    setDeleteTarget(doc);
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await poolDataAdapter.deleteOne(poolId, collection, String(target._id));
      void runQuery(queryOptions);
    } catch (err) {
      setSnackbar({ open: true, message: err instanceof Error ? err.message : 'Delete failed' });
    }
  }

  function handleDeleteCancel() {
    setDeleteTarget(null);
  }

  function handleEditorClose() {
    setEditorState({ open: false, doc: null, mode: 'insert' });
  }

  function handleSnackbarClose() {
    setSnackbar((prev) => ({ ...prev, open: false }));
  }

  const documents = result?.documents ?? [];
  const total = result?.total ?? 0;
  const limit = queryOptions.limit ?? DEFAULT_LIMIT;

  return (
    <Box>
      {/* Query Builder */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <QueryBuilder onSubmit={handleQuerySubmit} loading={loading} />
      </Paper>

      {/* Toolbar: view toggle + insert button */}
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
        <ToggleButtonGroup
          value={viewMode}
          exclusive
          onChange={handleViewModeChange}
          size="small"
          aria-label="view mode"
        >
          <ToggleButton value="table" aria-label={t('tableView')}>
            <Tooltip title={t('tableView')}>
              <TableRowsIcon fontSize="small" />
            </Tooltip>
          </ToggleButton>
          <ToggleButton value="tree" aria-label={t('jsonView')}>
            <Tooltip title={t('jsonView')}>
              <AccountTreeIcon fontSize="small" />
            </Tooltip>
          </ToggleButton>
        </ToggleButtonGroup>

        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleInsertClick}
          size="small"
        >
          {t('insertDocument')}
        </Button>
      </Stack>

      {/* Error alert (fetch errors) */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* Loading indicator */}
      {loading && (
        <Box display="flex" justifyContent="center" p={2}>
          <CircularProgress size={24} aria-label={t('loadingAriaLabel')} />
        </Box>
      )}

      {/* Results area */}
      {!loading && documents.length === 0 && !error && (
        <Typography color="text.secondary" align="center" sx={{ py: 4 }}>
          {t('emptyState')}
        </Typography>
      )}

      {documents.length > 0 && (
        <>
          {viewMode === 'table' ? (
            <DocumentTableWithActions
              documents={documents}
              onEdit={handleEditClick}
              onDelete={handleDeleteClick}
            />
          ) : (
            <DocumentTreeWithActions
              documents={documents}
              onEdit={handleEditClick}
              onDelete={handleDeleteClick}
            />
          )}

          <TablePagination
            component="div"
            count={total}
            page={page}
            onPageChange={handlePageChange}
            rowsPerPage={limit}
            onRowsPerPageChange={handleRowsPerPageChange}
            rowsPerPageOptions={[5, 10, 20, 50, 100]}
            labelRowsPerPage={t('rowsPerPage')}
          />
        </>
      )}

      {/* Document Editor (insert / edit) */}
      {editorState.open && (
        <DocumentEditor
          initialDoc={editorState.doc}
          mode={editorState.mode}
          onSubmit={editorState.mode === 'insert' ? handleInsertSubmit : handleEditSubmit}
          onClose={handleEditorClose}
        />
      )}

      {/* Delete confirmation dialog */}
      <Dialog open={deleteTarget !== null} onClose={handleDeleteCancel}>
        <DialogTitle>{t('confirmDelete')}</DialogTitle>
        <DialogContent>
          <Typography>{t('confirmDeleteMessage')}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleDeleteCancel}>{t('cancel')}</Button>
          <Button variant="contained" color="error" onClick={() => void handleDeleteConfirm()}>
            {t('confirm')}
          </Button>
        </DialogActions>
      </Dialog>

      {/* CRUD error snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={5000}
        onClose={handleSnackbarClose}
        message={snackbar.message}
      />
    </Box>
  );
}

// ---- Helper: DocumentTable with per-row Edit/Delete action buttons ----

interface WithActionsProps {
  documents: BsonDocument[];
  onEdit: (doc: BsonDocument) => void;
  onDelete: (doc: BsonDocument) => void;
}

function DocumentTableWithActions({ documents, onEdit, onDelete }: WithActionsProps) {
  const { t } = useTranslation('pool-query-view');

  return (
    <Box sx={{ overflowX: 'auto' }}>
      <DocumentTable documents={documents} />
      {/* Action buttons rendered as a separate list below the table for simplicity */}
      <Stack spacing={0.5} sx={{ mt: 1 }}>
        {documents.map((doc, idx) => {
          const docId = doc._id != null ? String(doc._id) : `doc-${idx}`;
          return (
            <Stack key={docId} direction="row" alignItems="center" spacing={1}>
              <Typography variant="caption" color="text.secondary" sx={{ minWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {docId}
              </Typography>
              <Tooltip title={t('editDocument')}>
                <IconButton
                  size="small"
                  aria-label={`${t('editDocument')} ${docId}`}
                  onClick={() => onEdit(doc)}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t('deleteDocument')}>
                <IconButton
                  size="small"
                  aria-label={`${t('deleteDocument')} ${docId}`}
                  onClick={() => onDelete(doc)}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
          );
        })}
      </Stack>
    </Box>
  );
}

// ---- Helper: DocumentTree with per-document Edit/Delete action buttons ----

function DocumentTreeWithActions({ documents, onEdit, onDelete }: WithActionsProps) {
  const { t } = useTranslation('pool-query-view');

  return (
    <Stack spacing={1}>
      {documents.map((doc, idx) => {
        const docId = doc._id != null ? String(doc._id) : `doc-${idx}`;
        return (
          <Paper key={docId} variant="outlined" sx={{ p: 1 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
              <Box sx={{ flex: 1, overflow: 'hidden' }}>
                <DocumentTree documents={[doc]} />
              </Box>
              <Stack direction="row" spacing={0.5} sx={{ ml: 1, flexShrink: 0 }}>
                <Tooltip title={t('editDocument')}>
                  <IconButton
                    size="small"
                    aria-label={`${t('editDocument')} ${docId}`}
                    onClick={() => onEdit(doc)}
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title={t('deleteDocument')}>
                  <IconButton
                    size="small"
                    aria-label={`${t('deleteDocument')} ${docId}`}
                    onClick={() => onDelete(doc)}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Stack>
          </Paper>
        );
      })}
    </Stack>
  );
}
