import { useState } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import type { BsonDocument } from '../services/poolDataAdapter';
import { useTranslation } from '../i18n';
import '../i18n/translations/documentEditor';

export interface DocumentEditorProps {
  initialDoc: BsonDocument | null;
  onSubmit: (doc: BsonDocument) => void;
  onClose: () => void;
  mode: 'insert' | 'edit';
}

function initText(doc: BsonDocument | null, mode: 'insert' | 'edit'): string {
  if (doc === null) return '{}';
  if (mode === 'edit') {
    // Omit _id from the editable body; it's shown read-only above
    const { _id, ...rest } = doc;
    void _id;
    return JSON.stringify(rest, null, 2);
  }
  return JSON.stringify(doc, null, 2);
}

export function DocumentEditor({ initialDoc, onSubmit, onClose, mode }: DocumentEditorProps) {
  const { t } = useTranslation('document-editor');

  const [text, setText] = useState(() => initText(initialDoc, mode));

  let parseError = false;
  try {
    JSON.parse(text);
  } catch {
    parseError = true;
  }

  function handleSubmit() {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const doc: BsonDocument =
        mode === 'edit' && initialDoc
          ? { ...parsed, _id: initialDoc._id }
          : (parsed as BsonDocument);
      onSubmit(doc);
    } catch {
      // submit button is disabled when invalid, so this shouldn't happen
    }
  }

  const idValue =
    mode === 'edit' && initialDoc ? String(initialDoc._id) : null;

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="document-editor-title">
      <DialogTitle id="document-editor-title">
        {mode === 'insert' ? t('insertTitle') : t('editTitle')}
      </DialogTitle>
      <DialogContent>
        {idValue !== null && (
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>{t('idLabel')}:</strong> {idValue}
          </Typography>
        )}
        <TextField
          value={text}
          onChange={(e) => setText(e.target.value)}
          multiline
          minRows={8}
          fullWidth
          size="small"
          error={parseError && text.trim() !== ''}
          helperText={parseError && text.trim() !== '' ? t('jsonError') : undefined}
          inputProps={{ 'aria-label': 'document-json-editor' }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('cancelLabel')}</Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={parseError}
        >
          {t('submitLabel')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
