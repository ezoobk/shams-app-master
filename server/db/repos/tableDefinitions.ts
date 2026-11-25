import { CORE_TABLE_DEFINITIONS } from './coreTableDefinitions';
import { HR_TABLE_DEFINITIONS } from './hrTableDefinitions';
import type { TableDef } from './tableSchemaTypes';

export type { ColumnKind, ColumnDef, TableDef } from './tableSchemaTypes';

export const TABLE_DEFINITIONS: Readonly<Record<string, TableDef>> = {
  ...CORE_TABLE_DEFINITIONS,
  ...HR_TABLE_DEFINITIONS,
};
