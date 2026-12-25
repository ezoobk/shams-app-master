import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { canUseStoreKey, canUseTable, readsForQuickSaleOnly, type TableAction } from '../../src/config/tablePermissions';
import { txQuery } from '../db/tenantContext';
import { quickSaleRow } from '../services/quickSaleRows';

export class PermissionDeniedError extends Error {
  readonly statusCode = 403;
  readonly code = 'PERMISSION_DENIED';

  constructor(message = 'غير مصرح: لا تملك صلاحية تنفيذ هذه العملية.') {
    super(message);
    this.name = 'PermissionDeniedError';
  }
}

type RequestUser = NonNullable<Request['user']>;

/**
 * The signed-in user with the permissions saved now, so a page a manager opens or closes counts at once
 * instead of at the next sign-in. Users without a row in this company keep what their token says.
 */
export async function currentUserInTx(req: Request): Promise<RequestUser | null> {
  const user = req.user;
  const tenantId = req.tenantContext?.tenantId ?? user?.tenantId;
  if (!user || !tenantId || user.role === 'super_admin') return user ?? null;
  const res = await txQuery<{ role: string; permissions: Record<string, string[]> | null }>(
    'SELECT role, permissions FROM public.users WHERE tenant_id = $1 AND id = $2 LIMIT 1',
    [tenantId, user.id]
  );
  const row = res.rows[0];
  return row ? { ...user, role: row.role, permissions: row.permissions ?? {} } : user;
}

export async function hasTablePermissionInTx(req: Request, table: string, action: TableAction): Promise<boolean> {
  return canUseTable(await currentUserInTx(req), table, action);
}

export async function assertTablePermissionInTx(req: Request, table: string, action: TableAction): Promise<void> {
  if (!(await hasTablePermissionInTx(req, table, action))) throw new PermissionDeniedError();
}

type Row = Record<string, unknown>;

/** Checks reading a table and returns how each row is sent: whole, or only what quick sale needs. */
export async function tableRowReaderInTx(req: Request, table: string): Promise<(row: Row) => Row> {
  const user = await currentUserInTx(req);
  if (!canUseTable(user, table, 'read')) throw new PermissionDeniedError();
  return readsForQuickSaleOnly(user, table) ? (row) => quickSaleRow(table, row) : (row) => row;
}

/**
 * Checks a batch save row by row: new rows need `create`, rows that exist need `edit`. Returns the rows to
 * save: for the audit log, rows already written are left as they are instead of refusing the new ones.
 */
export async function filterPermittedUpsertInTx(
  req: Request,
  table: string,
  items: Array<Record<string, unknown>>
): Promise<Array<Record<string, unknown>>> {
  const user = await currentUserInTx(req);
  const mayCreate = canUseTable(user, table, 'create');
  const mayEdit = canUseTable(user, table, 'edit');
  if (mayCreate && mayEdit) return items;
  if (!mayCreate && !mayEdit) throw new PermissionDeniedError();

  // `table` was checked against TABLE_DEFINITIONS by the route. Estimates are saved without a trailing «.0».
  const savedId = (item: Record<string, unknown>) => {
    const id = String(item?.id ?? '');
    return table === 'estimates' ? id.replace(/\.0$/, '') : id;
  };
  const res = await txQuery<{ id: string }>(`SELECT id FROM public.${table} WHERE id = ANY($1::text[])`, [
    items.map(savedId),
  ]);
  const existing = new Set(res.rows.map((r) => r.id));
  if (table === 'audit_logs') return items.filter((item) => !existing.has(savedId(item)));
  if (items.some((item) => (existing.has(savedId(item)) ? !mayEdit : !mayCreate))) throw new PermissionDeniedError();
  return items;
}

export async function hasStorePermissionInTx(req: Request, key: string, action: 'read' | 'write'): Promise<boolean> {
  return canUseStoreKey(await currentUserInTx(req), key, action);
}

/** For routes outside a tenant transaction: checks a table rule against the session token. */
export function requireTablePermission(table: string, action: TableAction): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    next(canUseTable(req.user, table, action) ? undefined : new PermissionDeniedError());
  };
}
