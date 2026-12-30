import { describe, expect, it } from 'vitest';
import { canSeeCosts, canSeeSalaries, canUseStoreKey, canUseTable, readsForQuickSaleOnly, TABLE_PERMISSIONS, type TableAction } from '../src/config/tablePermissions';
import { templatePermissions } from '../src/config/userRoleTemplates';
import { PAGE_PERMISSIONS } from '../src/context/authPermissions';
import { TABLE_DEFINITIONS } from '../server/db/repos/tableDefinitions';

const role = (template: string) => ({ role: 'user', permissions: templatePermissions(template) });
const only = (page: string, ...actions: string[]) => ({ role: 'user', permissions: { [page]: actions } });

describe('table permissions', () => {
  it('every collection table has a rule, made of permissions that exist', () => {
    expect(Object.keys(TABLE_PERMISSIONS).sort()).toEqual(Object.keys(TABLE_DEFINITIONS).sort());
    for (const rule of Object.values(TABLE_PERMISSIONS)) {
      for (const grants of Object.values(rule)) {
        if (grants === 'any') continue;
        for (const grant of grants) {
          const [page, action] = grant.split('.');
          expect(PAGE_PERMISSIONS[page]?.actions, grant).toContain(action);
        }
      }
    }
  });

  it('a sales user cannot change suppliers, purchases, HR or materials', () => {
    const sales = role('sales');
    for (const action of ['create', 'edit', 'delete'] as TableAction[]) {
      for (const table of ['suppliers', 'purchase_invoices', 'hr_employees', 'users', 'pos_layouts', 'drivers']) {
        expect(canUseTable(sales, table, action), `${table} ${action}`).toBe(false);
      }
    }
    expect(canUseTable(sales, 'master_materials', 'delete')).toBe(false);
    expect(canUseTable(sales, 'hr_payroll_records', 'read')).toBe(false);
    expect(canUseTable(sales, 'audit_logs', 'read')).toBe(false);
  });

  it('opening the dashboard alone, or a cashier role, opens no company figures', () => {
    for (const user of [only('dashboard', 'view'), role('cashier'), { role: 'user', permissions: { ...templatePermissions('cashier'), dashboard: ['view'] } }]) {
      for (const table of ['estimates', 'purchase_invoices', 'hr_employees', 'hr_transactions', 'audit_logs', 'letters']) {
        expect(canUseTable(user, table, 'read'), table).toBe(false);
      }
    }
    expect(canUseTable(only('dashboard', 'view'), 'invoices', 'read')).toBe(false);
    expect(canUseTable(only('dashboard', 'view', 'view_hr_card'), 'hr_employees', 'read')).toBe(true);
  });

  it('a cashier reads invoices and work orders for quick sale only', () => {
    for (const table of ['invoices', 'work_orders']) {
      expect(readsForQuickSaleOnly(role('cashier'), table), table).toBe(true);
      expect(readsForQuickSaleOnly(role('sales'), table), table).toBe(false);
      expect(readsForQuickSaleOnly({ role: 'admin' }, table), table).toBe(false);
    }
    expect(readsForQuickSaleOnly(role('cashier'), 'customers')).toBe(false);
  });

  it('costs and salaries go only to the pages that show them', () => {
    for (const user of [only('invoices', 'view', 'create', 'edit'), only('dashboard', 'view', 'view_stats', 'view_wo_movements', 'view_recent_activity'), only('reports', 'view'), role('cashier'), null]) {
      expect(canSeeCosts(user)).toBe(false);
    }
    for (const user of [only('estimates', 'view'), only('workOrders', 'view'), only('reports', 'view', 'view_financials'), role('sales'), role('production'), { role: 'admin' }]) {
      expect(canSeeCosts(user)).toBe(true);
    }
    for (const user of [only('dashboard', 'view', 'view_hr_card', 'view_hr_shortcuts'), only('reports', 'view'), role('sales'), null]) {
      expect(canSeeSalaries(user)).toBe(false);
    }
    for (const user of [only('hr', 'view'), role('hr'), { role: 'admin' }]) expect(canSeeSalaries(user)).toBe(true);
  });

  it('a sales user keeps their own work', () => {
    const sales = role('sales');
    expect(canUseTable(sales, 'estimates', 'create')).toBe(true);
    expect(canUseTable(sales, 'invoices', 'create')).toBe(true);
    expect(canUseTable(sales, 'customers', 'create')).toBe(true);
    expect(canUseTable(sales, 'audit_logs', 'create')).toBe(true);
    // Issuing a final invoice marks the linked product of the work order as sold.
    expect(canUseTable(sales, 'work_orders', 'read')).toBe(true);
    expect(canUseTable(sales, 'work_orders', 'edit')).toBe(true);
    expect(canUseTable(sales, 'work_orders', 'create')).toBe(false);
  });

  it('records needed from another page stay reachable there', () => {
    expect(canUseTable(only('purchases', 'view', 'create'), 'suppliers', 'create')).toBe(true);
    expect(canUseTable(only('purchases', 'view', 'create'), 'suppliers', 'delete')).toBe(false);
    expect(canUseTable(only('invoices', 'view', 'create'), 'customers', 'create')).toBe(true);
    expect(canUseTable(only('invoices', 'view', 'create'), 'customers', 'edit')).toBe(false);
  });

  it('a view-only user changes nothing but adds to the audit log', () => {
    const viewer = role('viewer');
    for (const [table, rule] of Object.entries(TABLE_PERMISSIONS)) {
      expect(Object.keys(rule).filter((a) => a !== 'read' && canUseTable(viewer, table, a as TableAction)), table).toEqual(
        table === 'audit_logs' ? ['create'] : []
      );
    }
  });

  it('admins pass, no user or an unknown table is refused', () => {
    expect(canUseTable({ role: 'admin' }, 'suppliers', 'delete')).toBe(true);
    expect(canUseTable(null, 'customers', 'read')).toBe(false);
    expect(canUseTable(role('sales'), 'no_such_table', 'read')).toBe(false);
  });

  it('company settings are written by their managers only', () => {
    expect(canUseStoreKey(role('sales'), 'shams_appSettings', 'read')).toBe(true);
    expect(canUseStoreKey(role('sales'), 'shams_appSettings', 'write')).toBe(false);
    expect(canUseStoreKey(only('settings', 'view', 'manage'), 'shams_appSettings', 'write')).toBe(true);
    expect(canUseStoreKey(role('sales'), 'shams_hr_settings', 'read')).toBe(false);
    expect(canUseStoreKey(role('sales'), 'shams_savedNotes', 'write')).toBe(true);
  });
});
