import { useState } from 'react';
import { Box, Collapse, IconButton, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import type { BsonDocument } from '../services/poolDataAdapter';

interface TreeNodeProps {
  label: string;
  value: unknown;
  depth?: number;
}

function isExpandable(value: unknown): value is Record<string, unknown> | unknown[] {
  return value !== null && typeof value === 'object';
}

function TreeNode({ label, value, depth = 0 }: TreeNodeProps) {
  const [open, setOpen] = useState(true);
  const expandable = isExpandable(value);
  const indent = depth * 16;

  if (!expandable) {
    return (
      <Box sx={{ pl: `${indent + 28}px`, py: 0.25 }}>
        <Typography variant="body2" component="span" color="text.secondary">
          {label}:{' '}
        </Typography>
        <Typography variant="body2" component="span">
          {JSON.stringify(value)}
        </Typography>
      </Box>
    );
  }

  const entries = Array.isArray(value)
    ? value.map((v, i) => [String(i), v] as [string, unknown])
    : Object.entries(value as Record<string, unknown>);

  return (
    <Box>
      <Box
        sx={{ pl: `${indent}px`, display: 'flex', alignItems: 'center', cursor: 'pointer' }}
        onClick={() => setOpen((prev) => !prev)}
      >
        <IconButton size="small" tabIndex={-1} aria-label={open ? 'collapse' : 'expand'}>
          {open ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
        </IconButton>
        <Typography variant="body2" component="span" color="text.secondary">
          {label}
        </Typography>
        {!open && (
          <Typography variant="body2" component="span" color="text.disabled" sx={{ ml: 0.5 }}>
            {Array.isArray(value) ? `[${value.length}]` : `{${entries.length}}`}
          </Typography>
        )}
      </Box>
      <Collapse in={open} unmountOnExit>
        {entries.map(([k, v]) => (
          <TreeNode key={k} label={k} value={v} depth={depth + 1} />
        ))}
      </Collapse>
    </Box>
  );
}

export interface DocumentTreeProps {
  documents: BsonDocument[];
}

export function DocumentTree({ documents }: DocumentTreeProps) {
  return (
    <Box>
      {documents.map((doc, idx) => {
        const docId = doc._id != null ? String(doc._id) : `document-${idx}`;
        return (
          <Box key={docId} sx={{ mb: 1, border: 1, borderColor: 'divider', borderRadius: 1, p: 1 }}>
            <TreeNode label={docId} value={doc} depth={0} />
          </Box>
        );
      })}
    </Box>
  );
}
