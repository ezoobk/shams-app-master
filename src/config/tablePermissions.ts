import type { User } from '../types';
import { evaluateUserPermission } from '../context/authPermissions';

/**
 * Which page permissions open each `/api/collection/:table` table inside a company. The menu only hides a
 * page; this is what the server enforces. A rule is a list of `page.action` grants and any one is enough,
 * because records are also used from other pages: an invoice picks or adds a customer, a sale marks a
 * product of a work order as sold. Company admins pass every rule.
 *
 * A table without a rule is refused to everyone but admins (`tests/tablePermissions.test.ts` checks that
 * every table has one). `'any'` = every signed-in user of the company.
 */
type Grants = readonly string[] | 'any';
export type TableAction = 'read' | 'create' | 'edit' | 'delete';
type TableRule = Record<TableAction, Grants>;

/** Dashboard cards that show documents of these tables. */
const DASH_ACTIVITY = 'dashboard.view_recent_activity';
const DASH_WORK = ['dashboard.view_stats', 'dashboard.view_wo_movements', DASH_ACTIVITY];
const DASH_SALES = ['dashboard.view_invoices_summary', ...DASH_WORK];
const DASH_HR = ['dashboard.view_hr_card', 'dashboard.view_hr_shortcuts'];

const ESTIMATE_WRITE = ['estimates.create', 'estimates.edit', 'workOrders.create', 'workOrders.edit'];
const HR_WRITE = ['hr.create', 'hr.edit', 'hr.sync', 'hr.payroll'];

const hrRule = (read: readonly string[], extraDelete: readonly string[] = []): TableRule => ({
  read: ['hr.view', ...read],
  create: HR_WRITE,
  // Deleting a payroll or a settlement reopens its transactions and its employee.
  edit: [...HR_WRITE, 'hr.delete'],
  delete: ['hr.delete', ...extraDelete],
});

export const TABLE_PERMISSIONS: Record<string, TableRule> = {
  customers: {
    read: ['customers.view', 'payments.view', 'invoices.view', 'pos.view', 'pos.sell', 'estimates.view', 'workOrders.view', 'dashboard.view_stats'],
    create: ['customers.create', 'invoices.create', 'invoices.edit', 'workOrders.create', 'workOrders.edit'],
    edit: ['customers.edit'],
    delete: ['customers.delete'],
  },
  suppliers: {
    read: ['suppliers.view', 'purchases.view', 'payments.view'],
    create: ['suppliers.create', 'purchases.create', 'purchases.edit'],
    edit: ['suppliers.edit'],
    delete: ['suppliers.delete'],
  },
  drivers: {
    read: ['drivers.view', 'invoices.view', 'workOrders.view', 'reports.view'],
    create: ['drivers.create'],
    edit: ['drivers.edit'],
    delete: ['drivers.delete'],
  },
  master_materials: {
    read: ['materials.view', 'worksOf.view', 'estimates.view', 'workOrders.view', 'invoices.view', 'purchases.view', 'pos.view', 'pos.sell', 'reports.view', 'settings.manage'],
    create: ['materials.create', 'settings.manage', ...ESTIMATE_WRITE],
    edit: ['materials.edit', ...ESTIMATE_WRITE],
    delete: ['materials.delete'],
  },
  material_categories: {
    read: ['materials.view', 'purchases.view'],
    create: ['materials.create'],
    edit: ['materials.edit'],
    delete: ['materials.delete'],
  },
  works_of: {
    read: ['worksOf.view', 'materials.view', 'estimates.view', 'workOrders.view', 'invoices.view', 'purchases.view', 'pos.view', 'pos.sell', 'reports.view', 'settings.manage'],
    create: ['worksOf.create', 'settings.manage', ...ESTIMATE_WRITE],
    edit: ['worksOf.edit'],
    delete: ['worksOf.delete'],
  },
  master_items: {
    read: ['worksOf.view', 'materials.view', 'estimates.view', 'workOrders.view', 'invoices.view', 'purchases.view', 'pos.view', 'pos.sell', 'reports.view', 'settings.manage'],
    create: ['worksOf.create', 'settings.manage', ...ESTIMATE_WRITE],
    edit: ['worksOf.edit', ...ESTIMATE_WRITE],
    delete: ['worksOf.delete'],
  },
  estimate_categories: {
    read: ['estimateCategories.view', 'estimates.view', 'workOrders.view', 'reports.view', 'settings.manage'],
    create: ['estimateCategories.create', 'settings.manage'],
    edit: ['estimateCategories.edit'],
    delete: ['estimateCategories.delete'],
  },
  // Work templates were removed (migration 042); the rows are kept as history.
  work_templates: { read: ['estimates.view'], create: [], edit: [], delete: [] },
  estimates: {
    read: ['estimates.view', 'workOrders.view', 'invoices.view', 'reports.view', ...DASH_WORK],
    create: ['estimates.create'],
    edit: ['estimates.edit'],
    delete: ['estimates.delete'],
  },
  work_orders: {
    read: ['workOrders.view', 'estimates.view', 'invoices.view', 'pos.view', 'pos.sell', 'reports.view', ...DASH_SALES],
    create: ['workOrders.create'],
    // Invoices and shipping orders mark the linked products as sold / shipped, and undo it.
    edit: ['workOrders.edit', 'workOrders.change_status', 'workOrders.create', 'invoices.create', 'invoices.edit', 'invoices.delete'],
    delete: ['workOrders.delete'],
  },
  invoices: {
    read: ['invoices.view', 'workOrders.view', 'payments.view', 'pos.view', 'pos.sell', 'reports.view', ...DASH_SALES],
    // Opening balances (work orders page) add the sold products' invoices.
    create: ['invoices.create', 'workOrders.create'],
    // Turning a proforma into a final invoice updates the proforma.
    edit: ['invoices.edit', 'invoices.create'],
    delete: ['invoices.delete'],
  },
  deleted_invoices: {
    read: ['invoices.view', 'reports.view'],
    create: ['invoices.delete'],
    edit: ['invoices.delete'],
    delete: ['invoices.delete'],
  },
  letters: {
    read: ['invoices.view', DASH_ACTIVITY],
    create: ['invoices.create'],
    // A new letter is saved twice: by the editor, then by the list it is added to.
    edit: ['invoices.edit', 'invoices.create'],
    delete: ['invoices.delete'],
  },
  shipping_orders: {
    read: ['invoices.view', 'workOrders.view', 'drivers.view', 'reports.view', 'dashboard.view_wo_movements', DASH_ACTIVITY],
    create: ['invoices.create'],
    edit: ['invoices.edit', 'invoices.create', 'invoices.delete', 'workOrders.edit'],
    // Renumbering an order removes its old number; cancelling the last product removes the order.
    delete: ['invoices.delete', 'invoices.edit', 'workOrders.edit'],
  },
  purchase_invoices: {
    read: ['purchases.view', 'suppliers.view', 'payments.view', 'reports.view', 'dashboard.view_purchases_summary', DASH_ACTIVITY],
    create: ['purchases.create'],
    edit: ['purchases.edit'],
    delete: ['purchases.delete'],
  },
  // The layouts hold the limits a cashier sells under, so only someone who may arrange them writes them.
  pos_layouts: {
    read: ['pos.view', 'pos.sell', 'pos.configure'],
    create: ['pos.configure'],
    edit: ['pos.configure'],
    delete: ['pos.configure'],
  },
  // The users page is for company admins only (admins pass every rule).
  users: { read: [], create: [], edit: [], delete: [] },
  // Every action is logged by whoever does it; the log itself is append-only for everyone but its managers.
  audit_logs: {
    read: ['auditLog.view', 'reports.view', 'dashboard.view_wo_movements'],
    create: 'any',
    edit: ['auditLog.manage'],
    delete: [],
  },
  hr_employees: hrRule(['reports.view', ...DASH_HR]),
  hr_shifts: hrRule(DASH_HR),
  // Correcting a day replaces its punches.
  hr_attendance_logs: hrRule(DASH_HR, ['hr.create', 'hr.edit']),
  hr_leaves: hrRule(['reports.view', ...DASH_HR]),
  hr_transactions: hrRule(['reports.view', ...DASH_HR]),
  hr_payroll_records: hrRule(['reports.view_financials']),
  hr_settlements: hrRule(['reports.view_financials']),
  // Undoing an approved overtime period removes its record.
  hr_overtime_records: hrRule([], ['hr.create', 'hr.edit', 'hr.payroll']),
};

type PermissionUser = { role: string; permissions?: Record<string, string[]> };

function holdsAny(user: PermissionUser | null | undefined, grants: Grants): boolean {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'super_admin') return true;
  if (grants === 'any') return true;
  return grants.some((grant) => {
    const [page, action] = grant.split('.');
    return evaluateUserPermission(user as unknown as User, page, action);
  });
}

export function canUseTable(user: PermissionUser | null | undefined, table: string, action: TableAction): boolean {
  return holdsAny(user, TABLE_PERMISSIONS[table]?.[action] ?? []);
}

/**
 * Costs, profits and material prices of products. The estimates and work orders pages show them, and the
 * financial reports. Reading invoices, or a dashboard card, does not: those rows are sent without them.
 */
export function canSeeCosts(user: PermissionUser | null | undefined): boolean {
  return holdsAny(user, [...ESTIMATE_WRITE, 'estimates.view', 'workOrders.view', 'reports.view_financials']);
}

/** Salaries, rates and amounts of advances. The dashboard's HR card counts people, so it gets none of them. */
export function canSeeSalaries(user: PermissionUser | null | undefined): boolean {
  return holdsAny(user, [...HR_WRITE, 'hr.view', 'hr.delete', 'reports.view_financials']);
}

/** Quantities in stock: the stock page, and every page that sells, buys or uses materials. */
export function canSeeStockQuantities(user: PermissionUser | null | undefined): boolean {
  return holdsAny(user, [
    'inventory.view', 'materials.view', 'pos.sell', 'invoices.create', 'invoices.edit', 'purchases.create', 'purchases.edit',
    'workOrders.view', ...ESTIMATE_WRITE,
  ]);
}

/** Average costs and stock value. Whoever prices estimates needs the average, as they see material costs already. */
export function canSeeStockCosts(user: PermissionUser | null | undefined): boolean {
  return holdsAny(user, ['inventory.view_costs', 'estimates.create', 'estimates.edit']);
}

const QUICK_SALE_GRANTS = ['pos.view', 'pos.sell'];

/**
 * True when only the quick sale page opens this table to the user. The server then sends just what that
 * page needs (server/services/quickSaleRows.ts): no costs, profits, totals or customers.
 */
export function readsForQuickSaleOnly(user: PermissionUser | null | undefined, table: string): boolean {
  if (table !== 'invoices' && table !== 'work_orders') return false;
  const grants = TABLE_PERMISSIONS[table].read as readonly string[];
  return holdsAny(user, QUICK_SALE_GRANTS) && !holdsAny(user, grants.filter((g) => !QUICK_SALE_GRANTS.includes(g)));
}

/**
 * `/api/store/:key` values that belong to one page. Other keys (saved notes, print counts, the estimate
 * cart, document counters) are shared by the whole company.
 */
export const STORE_PERMISSIONS: Record<string, { read: Grants; write: Grants }> = {
  shams_appSettings: { read: 'any', write: ['settings.manage'] },
  shams_hr_settings: { read: ['hr.view', ...DASH_HR], write: ['hr.edit'] },
  zk_sync_stats: { read: ['hr.view'], write: [] },
  zk_last_sync: { read: ['hr.view'], write: [] },
  shams_backup_config: { read: ['settings.manage'], write: [] },
};

export function canUseStoreKey(user: PermissionUser | null | undefined, key: string, action: 'read' | 'write'): boolean {
  return holdsAny(user, STORE_PERMISSIONS[key]?.[action] ?? 'any');
}
