-- ============================================================================
-- Shams SaaS - Migration 001: Multi-Tenant PostgreSQL 17 Schema
-- Covers: _migrations, tenants, tenant_counters, and all 25 operational tables
-- from electron/database/schema.cjs with strict multi-tenant composite keys.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. System migration registry
CREATE TABLE IF NOT EXISTS _migrations (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL UNIQUE,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tenants root table
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL DEFAULT 'starter'
    CHECK (plan IN ('starter', 'pro', 'enterprise')),
  status TEXT NOT NULL DEFAULT 'trial'
    CHECK (status IN ('trial', 'active', 'past_due', 'suspended', 'cancelled')),
  trial_ends_at TIMESTAMPTZ,
  max_users INTEGER NOT NULL DEFAULT 3,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants (status);
CREATE INDEX IF NOT EXISTS idx_tenants_settings_gin ON tenants USING GIN (settings);

-- 3. Atomic sequence counters per tenant (replaces mutable JSON store counter races)
CREATE TABLE IF NOT EXISTS tenant_counters (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  counter_key TEXT NOT NULL,
  current_value BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, counter_key)
);

-- ─── Operational Tables (25 Tables Matching electron/database/schema.cjs) ─────

-- 4. Customers
CREATE TABLE IF NOT EXISTS customers (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_customers_tenant_name ON customers (tenant_id, name);

-- 5. Drivers
CREATE TABLE IF NOT EXISTS drivers (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  truck_number TEXT,
  license TEXT,
  trailer_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_drivers_tenant_name ON drivers (tenant_id, name);

-- 6. Master Materials
CREATE TABLE IF NOT EXISTS master_materials (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  short_name TEXT,
  default_price NUMERIC(14,3) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT '',
  works_of_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_master_materials_tenant_name ON master_materials (tenant_id, name);
CREATE INDEX IF NOT EXISTS idx_master_materials_works_of_gin ON master_materials USING GIN (works_of_ids);

-- 7. Works Of (Departments / Sections)
CREATE TABLE IF NOT EXISTS works_of (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_works_of_tenant_order ON works_of (tenant_id, order_index, id);

-- 8. Master Items
CREATE TABLE IF NOT EXISTS master_items (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  works_of_id TEXT,
  name TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_master_items_tenant_section ON master_items (tenant_id, works_of_id, order_index, id);

-- 9. Estimate Categories
CREATE TABLE IF NOT EXISTS estimate_categories (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

-- 10. Estimates (SQLite column `desc` mapped to `description` to avoid SQL keyword collision)
CREATE TABLE IF NOT EXISTS estimates (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date DATE,
  description TEXT,
  chassis TEXT,
  length TEXT,
  width TEXT,
  height TEXT,
  sell_price NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14,3) NOT NULL DEFAULT 0,
  profit_percentage NUMERIC(14,3) NOT NULL DEFAULT 0,
  category_id TEXT,
  materials JSONB NOT NULL DEFAULT '[]'::jsonb,
  specs JSONB NOT NULL DEFAULT '[]'::jsonb,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  last_updated TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_estimates_tenant_date ON estimates (tenant_id, date DESC, id);
CREATE INDEX IF NOT EXISTS idx_estimates_tenant_category ON estimates (tenant_id, category_id);
CREATE INDEX IF NOT EXISTS idx_estimates_materials_gin ON estimates USING GIN (materials);
CREATE INDEX IF NOT EXISTS idx_estimates_specs_gin ON estimates USING GIN (specs);
CREATE INDEX IF NOT EXISTS idx_estimates_attachments_gin ON estimates USING GIN (attachments);

-- 11. Work Orders
CREATE TABLE IF NOT EXISTS work_orders (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date DATE,
  customer_name TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_work_orders_tenant_date ON work_orders (tenant_id, date DESC, id);
CREATE INDEX IF NOT EXISTS idx_work_orders_tenant_customer ON work_orders (tenant_id, customer_name);
CREATE INDEX IF NOT EXISTS idx_work_orders_items_gin ON work_orders USING GIN (items);
CREATE INDEX IF NOT EXISTS idx_work_orders_attachments_gin ON work_orders USING GIN (attachments);

-- 12. Invoices
CREATE TABLE IF NOT EXISTS invoices (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date DATE,
  customer_name TEXT,
  customer_id TEXT,
  type TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total NUMERIC(14,3) NOT NULL DEFAULT 0,
  discount NUMERIC(14,3) NOT NULL DEFAULT 0,
  discount_type TEXT,
  discount_value NUMERIC(14,3) DEFAULT 0,
  net_total NUMERIC(14,3) NOT NULL DEFAULT 0,
  notes TEXT,
  terms TEXT,
  created_by JSONB,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_invoices_tenant_date ON invoices (tenant_id, date DESC, id);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_type_date ON invoices (tenant_id, type, date DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_customer ON invoices (tenant_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_items_gin ON invoices USING GIN (items);
CREATE INDEX IF NOT EXISTS idx_invoices_attachments_gin ON invoices USING GIN (attachments);

-- 13. Deleted Invoices
CREATE TABLE IF NOT EXISTS deleted_invoices (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date DATE,
  customer_name TEXT,
  customer_id TEXT,
  type TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total NUMERIC(14,3) NOT NULL DEFAULT 0,
  discount NUMERIC(14,3) NOT NULL DEFAULT 0,
  discount_type TEXT,
  discount_value NUMERIC(14,3) DEFAULT 0,
  net_total NUMERIC(14,3) NOT NULL DEFAULT 0,
  notes TEXT,
  terms TEXT,
  created_by JSONB,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_deleted_invoices_tenant_date ON deleted_invoices (tenant_id, date DESC, id);
CREATE INDEX IF NOT EXISTS idx_deleted_invoices_items_gin ON deleted_invoices USING GIN (items);

-- 14. Letters
CREATE TABLE IF NOT EXISTS letters (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date DATE,
  to_name TEXT,
  subject TEXT,
  blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  customer_id TEXT,
  sender_user_id TEXT,
  sender_name TEXT,
  sender_title TEXT,
  sender_signature TEXT,
  sender_stamp TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_letters_tenant_date ON letters (tenant_id, date DESC, id);
CREATE INDEX IF NOT EXISTS idx_letters_tenant_archived ON letters (tenant_id, is_archived, date DESC);
CREATE INDEX IF NOT EXISTS idx_letters_blocks_gin ON letters USING GIN (blocks);
CREATE INDEX IF NOT EXISTS idx_letters_data_gin ON letters USING GIN (data);

-- 15. Shipping Orders
CREATE TABLE IF NOT EXISTS shipping_orders (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date DATE,
  destination TEXT,
  customer_name TEXT,
  driver_id TEXT,
  driver_name TEXT,
  truck_number TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_shipping_orders_tenant_date ON shipping_orders (tenant_id, date DESC, id);
CREATE INDEX IF NOT EXISTS idx_shipping_orders_data_gin ON shipping_orders USING GIN (data);

-- 16. Store (Key-Value per tenant)
CREATE TABLE IF NOT EXISTS store (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, key)
);

CREATE INDEX IF NOT EXISTS idx_store_value_gin ON store USING GIN (value);

-- 17. Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_suppliers_tenant_name ON suppliers (tenant_id, name);

-- 18. Purchase Invoices
CREATE TABLE IF NOT EXISTS purchase_invoices (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date DATE,
  supplier_name TEXT,
  supplier_id TEXT,
  invoice_number TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total NUMERIC(14,3) NOT NULL DEFAULT 0,
  discount NUMERIC(14,3) NOT NULL DEFAULT 0,
  net_total NUMERIC(14,3) NOT NULL DEFAULT 0,
  notes TEXT,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT DEFAULT 'completed',
  created_by TEXT,
  created_by_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_purchase_invoices_tenant_date ON purchase_invoices (tenant_id, date DESC, id);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_tenant_supplier ON purchase_invoices (tenant_id, supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_tenant_status ON purchase_invoices (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_items_gin ON purchase_invoices USING GIN (items);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_attachments_gin ON purchase_invoices USING GIN (attachments);

-- 19. Users (tenant-scoped users + global super_admin readiness)
CREATE TABLE IF NOT EXISTS users (
  uid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  job_title TEXT,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_users_tenant_role CHECK (
    (role = 'super_admin' AND tenant_id IS NULL)
    OR (role <> 'super_admin' AND tenant_id IS NOT NULL)
  ),
  CONSTRAINT uq_users_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT uq_users_tenant_username UNIQUE (tenant_id, username)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_super_admin_username
  ON users (username) WHERE tenant_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_super_admin_id
  ON users (id) WHERE tenant_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_tenant_role ON users (tenant_id, role);
CREATE INDEX IF NOT EXISTS idx_users_permissions_gin ON users USING GIN (permissions);
CREATE INDEX IF NOT EXISTS idx_users_data_gin ON users USING GIN (data);

-- 20. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL,
  action_type TEXT,
  entity_type TEXT,
  entity_id TEXT,
  user_id TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_ts ON audit_logs (tenant_id, timestamp DESC, id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_entity ON audit_logs (tenant_id, entity_type, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_action ON audit_logs (tenant_id, action_type, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_data_gin ON audit_logs USING GIN (data);

-- 21. HR Shifts
CREATE TABLE IF NOT EXISTS hr_shifts (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  start_time TEXT NOT NULL DEFAULT '08:00',
  end_time TEXT NOT NULL DEFAULT '17:00',
  late_grace_minutes INTEGER NOT NULL DEFAULT 10,
  early_grace_minutes INTEGER NOT NULL DEFAULT 10,
  min_overtime_minutes INTEGER,
  max_daily_overtime_hours NUMERIC(6,2),
  missing_punch_penalty_hours NUMERIC(6,2),
  is_split_shift BOOLEAN NOT NULL DEFAULT FALSE,
  split_break_start TEXT DEFAULT '13:00',
  split_break_end TEXT DEFAULT '14:00',
  work_hours NUMERIC(6,2) NOT NULL DEFAULT 8,
  work_days JSONB NOT NULL DEFAULT '[]'::jsonb,
  color TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_hr_shifts_tenant_start ON hr_shifts (tenant_id, start_time);
CREATE INDEX IF NOT EXISTS idx_hr_shifts_work_days_gin ON hr_shifts USING GIN (work_days);

-- 22. HR Employees
CREATE TABLE IF NOT EXISTS hr_employees (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  badge_number TEXT,
  name TEXT NOT NULL,
  phone TEXT,
  ssn TEXT,
  dept_id TEXT,
  dept_name TEXT,
  job_title TEXT,
  shift_id TEXT,
  shift_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_zk_linked BOOLEAN NOT NULL DEFAULT TRUE,
  attendance_mode TEXT NOT NULL DEFAULT 'auto_present',
  salary_type TEXT NOT NULL DEFAULT 'monthly',
  basic_salary NUMERIC(14,3) NOT NULL DEFAULT 0,
  daily_rate NUMERIC(14,3) NOT NULL DEFAULT 0,
  hourly_rate NUMERIC(14,3) NOT NULL DEFAULT 0,
  overtime_mode TEXT NOT NULL DEFAULT 'general',
  overtime_percent NUMERIC(8,2) NOT NULL DEFAULT 125,
  overtime_fixed_amount NUMERIC(14,3) NOT NULL DEFAULT 0,
  hire_date DATE,
  termination_date DATE,
  termination_reason TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_hr_employees_tenant_badge ON hr_employees (tenant_id, badge_number);
CREATE INDEX IF NOT EXISTS idx_hr_employees_tenant_active_name ON hr_employees (tenant_id, is_active, name);
CREATE INDEX IF NOT EXISTS idx_hr_employees_shift_ids_gin ON hr_employees USING GIN (shift_ids);

-- 23. HR Attendance Logs
CREATE TABLE IF NOT EXISTS hr_attendance_logs (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  badge_number TEXT,
  log_date DATE NOT NULL,
  check_time TIMESTAMPTZ NOT NULL,
  check_type TEXT,
  verify_code TEXT,
  sn TEXT,
  source TEXT NOT NULL DEFAULT 'zkteco',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_hr_att_tenant_log_date_user ON hr_attendance_logs (tenant_id, log_date, user_id);
CREATE INDEX IF NOT EXISTS idx_hr_att_tenant_user_time ON hr_attendance_logs (tenant_id, user_id, check_time DESC);

-- 24. HR Transactions (Advances, Deductions, Bonuses, Allowances)
CREATE TABLE IF NOT EXISTS hr_transactions (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  employee_name TEXT,
  type TEXT NOT NULL,
  amount NUMERIC(14,3) NOT NULL DEFAULT 0,
  date DATE NOT NULL,
  month TEXT,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_hr_trans_tenant_month_emp ON hr_transactions (tenant_id, month, employee_id);
CREATE INDEX IF NOT EXISTS idx_hr_trans_tenant_date ON hr_transactions (tenant_id, date DESC);

-- 25. HR Leaves
CREATE TABLE IF NOT EXISTS hr_leaves (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  employee_name TEXT,
  type TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  hours NUMERIC(8,2) NOT NULL DEFAULT 0,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'approved',
  approved_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_hr_leaves_tenant_emp_dates ON hr_leaves (tenant_id, employee_id, start_date DESC, end_date);

-- 26. HR Payroll Records
CREATE TABLE IF NOT EXISTS hr_payroll_records (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  month TEXT NOT NULL,
  start_date DATE,
  end_date DATE,
  generated_at TIMESTAMPTZ NOT NULL,
  approved_at TIMESTAMPTZ,
  approved_by TEXT,
  notes TEXT,
  payout_date DATE,
  payment_method TEXT,
  data JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_base NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_overtime NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_bonuses NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_advances NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_delay_deductions NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_net NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_deductions NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_additions NUMERIC(14,3) NOT NULL DEFAULT 0,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_hr_payroll_tenant_month ON hr_payroll_records (tenant_id, month DESC);
CREATE INDEX IF NOT EXISTS idx_hr_payroll_data_gin ON hr_payroll_records USING GIN (data);

-- 27. HR End-of-Service Settlements
CREATE TABLE IF NOT EXISTS hr_settlements (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  badge_number TEXT,
  dept_name TEXT,
  job_title TEXT,
  settlement_date DATE NOT NULL,
  month TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT NOT NULL,
  reason_details TEXT,
  salary_type TEXT,
  base_salary_or_rate NUMERIC(14,3) NOT NULL DEFAULT 0,
  actual_work_days NUMERIC(10,2) NOT NULL DEFAULT 0,
  absent_days NUMERIC(10,2) NOT NULL DEFAULT 0,
  earned_salary NUMERIC(14,3) NOT NULL DEFAULT 0,
  overtime_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
  overtime_amount NUMERIC(14,3) NOT NULL DEFAULT 0,
  bonuses NUMERIC(14,3) NOT NULL DEFAULT 0,
  allowances NUMERIC(14,3) NOT NULL DEFAULT 0,
  leave_balance_payout NUMERIC(14,3) NOT NULL DEFAULT 0,
  end_of_service_gratuity NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_additions NUMERIC(14,3) NOT NULL DEFAULT 0,
  late_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
  early_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
  delay_deduction NUMERIC(14,3) NOT NULL DEFAULT 0,
  advances NUMERIC(14,3) NOT NULL DEFAULT 0,
  deductions NUMERIC(14,3) NOT NULL DEFAULT 0,
  other_deductions NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_deductions NUMERIC(14,3) NOT NULL DEFAULT 0,
  net_payable NUMERIC(14,3) NOT NULL DEFAULT 0,
  payment_method TEXT DEFAULT 'نقداً',
  payout_date DATE,
  notes TEXT,
  approved_at TIMESTAMPTZ,
  approved_by TEXT,
  is_settled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_hr_settlements_tenant_date ON hr_settlements (tenant_id, settlement_date DESC);
CREATE INDEX IF NOT EXISTS idx_hr_settlements_tenant_emp_month ON hr_settlements (tenant_id, employee_id, month);

-- 28. HR Overtime Records
CREATE TABLE IF NOT EXISTS hr_overtime_records (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  employee_name TEXT,
  badge_number TEXT,
  date DATE NOT NULL,
  period_type TEXT NOT NULL,
  period_label TEXT,
  punch_range TEXT,
  actual_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
  hours NUMERIC(10,2) NOT NULL DEFAULT 0,
  hourly_rate NUMERIC(14,3) NOT NULL DEFAULT 0,
  overtime_rate NUMERIC(14,3) NOT NULL DEFAULT 0,
  amount NUMERIC(14,3) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  reason TEXT,
  rejection_reason TEXT,
  notes TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_hr_overtime_tenant_date_emp ON hr_overtime_records (tenant_id, date DESC, employee_id);
