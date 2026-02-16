import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Paper,
} from '@mui/material';
import type { BsonDocument } from '../services/poolDataAdapter';

export interface DocumentTableProps {
  documents: BsonDocument[];
}

/**
 * Derive the union of all top-level keys across all documents,
 * preserving insertion order (first-seen wins for ordering).
 */
function deriveColumns(documents: BsonDocument[]): string[] {
  const seen = new Set<string>();
  for (const doc of documents) {
    for (const key of Object.keys(doc)) {
      seen.add(key);
    }
  }
  return Array.from(seen);
}

/**
 * Format a cell value for display.
 * Nested objects/arrays are truncated to 40 chars + '…' with a tooltip.
 * Primitives are rendered as-is (stringified for consistency).
 */
function formatCell(value: unknown): { display: string; full: string | null } {
  if (value === null || value === undefined) {
    return { display: String(value), full: null };
  }
  if (typeof value === 'object') {
    const full = JSON.stringify(value);
    const display = full.length > 40 ? full.slice(0, 40) + '…' : full;
    return { display, full: full.length > 40 ? full : null };
  }
  return { display: String(value), full: null };
}

export function DocumentTable({ documents }: DocumentTableProps) {
  const columns = deriveColumns(documents);

  return (
    <TableContainer component={Paper}>
      <Table size="small">
        <TableHead>
          <TableRow>
            {columns.map((col) => (
              <TableCell key={col}>{col}</TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {documents.map((doc, rowIdx) => (
            <TableRow key={doc._id ?? rowIdx}>
              {columns.map((col) => {
                const { display, full } = formatCell(doc[col]);
                return (
                  <TableCell key={col}>
                    {full !== null ? (
                      <Tooltip title={full} arrow>
                        <span>{display}</span>
                      </Tooltip>
                    ) : (
                      display
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
