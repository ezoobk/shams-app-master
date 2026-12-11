export type ColumnKind =
  | 'text'
  | 'numeric'
  | 'int'
  | 'boolean'
  | 'date'
  | 'timestamptz'
  | 'json_array'
  | 'json_object'
  | 'jsonb';

export interface ColumnDef {
  pgCol: string;
  apiKey: string;
  kind: ColumnKind;
  defaultVal?: unknown;
  /** Server-maintained column: returned to clients but never written by collection upserts. */
  readOnly?: boolean;
}

export interface TableDef {
  table: string;
  columns: readonly ColumnDef[];
  defaultOrderBy: string;
  allowedSortCols: Readonly<Record<string, string>>;
  searchCols: readonly string[];
  dateFilterCol?: string;
  typeFilterCol?: string;
  statusFilterCol?: string;
}

export const colDef = (
  pgCol: string,
  apiKey: string,
  kind: ColumnKind,
  defaultVal?: unknown
): ColumnDef => ({
  pgCol,
  apiKey,
  kind,
  defaultVal,
});
