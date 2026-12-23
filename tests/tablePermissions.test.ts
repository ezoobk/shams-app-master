import { describe, expect, it } from 'vitest';
import { canUseStoreKey, canUseTable, TABLE_PERMISSIONS, type TableAction } from '../src/config/tablePermissions';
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
