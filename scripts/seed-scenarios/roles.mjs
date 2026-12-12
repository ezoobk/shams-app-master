/**
 * Typical job roles in a workshop, expressed as page permissions (see src/context/authPermissions.ts).
 * The company owner registers as admin and has every permission.
 */

const DASH = ['view'];

export const ROLES = {
  /** Sales / reception: quotes, proformas, customers, deposits. */
  sales: {
    dashboard: [...DASH, 'qa_estimates', 'qa_final_invoices', 'view_recent_activity'],
    estimates: ['view', 'create', 'edit', 'print'],
    invoices: ['view', 'create', 'edit', 'print'],
    customers: ['view', 'create', 'edit'],
    payments: ['view', 'create', 'print'],
    materials: ['view'],
    workOrders: ['view'],
  },
  /** Workshop / production supervisor: work orders and their stages. */
  production: {
    dashboard: [...DASH, 'view_wo_movements', 'qa_work_orders'],
    workOrders: ['view', 'create', 'edit', 'print', 'change_status'],
    estimates: ['view'],
    materials: ['view'],
    worksOf: ['view'],
  },
  /** Accountant: invoices, collections, supplier payments, statements, reports. */
  accountant: {
    dashboard: [...DASH, 'view_stats', 'view_invoices_summary', 'view_purchases_summary', 'qa_final_invoices'],
    invoices: ['view', 'create', 'edit', 'print'],
    customers: ['view', 'create', 'edit'],
    suppliers: ['view', 'create', 'edit'],
    purchases: ['view', 'create', 'edit', 'print'],
    payments: ['view', 'create', 'delete', 'print'],
    reports: ['view', 'view_financials', 'export'],
  },
  /** Storekeeper / buyer: purchases, suppliers, material prices. */
  purchasing: {
    dashboard: [...DASH, 'view_purchases_summary'],
    purchases: ['view', 'create', 'edit', 'print'],
    suppliers: ['view', 'create', 'edit'],
    materials: ['view', 'create', 'edit'],
    payments: ['view'],
  },
  /** Logistics / site coordinator: transport orders, drivers, correspondence. */
  logistics: {
    dashboard: [...DASH, 'qa_shipping', 'qa_letters'],
    invoices: ['view', 'print'],
    drivers: ['view', 'create', 'edit'],
    workOrders: ['view', 'print'],
    customers: ['view'],
  },
};
