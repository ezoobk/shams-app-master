import bcrypt from 'bcrypt';
import type { Pool } from 'pg';

export interface SeededVerifyTenants {
  tenantA: { id: string; slug: string };
  tenantB: { id: string; slug: string };
  users: { adminA: string; staffA: string; adminB: string };
}

/**
 * Seeds two isolated PostgreSQL tenants directly via owner Pool for HTTP end-to-end verification.
 */
export async function seedHttpVerifyTenants(
  ownerPool: Pool,
  tenantAId: string,
  tenantBId: string
): Promise<SeededVerifyTenants> {
  const runTag = tenantAId.replace(/-/g, '').slice(0, 8);
  const slugA = `http-verify-a-${runTag}`;
  const slugB = `http-verify-b-${tenantBId.replace(/-/g, '').slice(0, 8)}`;
  const adminA = `admin_a_${runTag}`;
  const staffA = `staff_a_${runTag}`;
  const adminB = `admin_b_${runTag}`;
  const adminPwHash = await bcrypt.hash('PassA@2026', 12);
  const staffPwHash = await bcrypt.hash('StaffA@2026', 12);
  const adminBPwHash = await bcrypt.hash('PassB@2026', 12);

  await ownerPool.query(
    "INSERT INTO public.tenants (id, name, slug, plan, status, max_users) VALUES ($1, $2, $3, 'enterprise', 'active', 1000), ($4, $5, $6, 'enterprise', 'active', 1000)",
    [tenantAId, 'شمس الاختبار أ', slugA, tenantBId, 'مؤسسة الاختبار ب', slugB]
  );

  await ownerPool.query(
    `INSERT INTO public.subscriptions (tenant_id, plan_code, status, billing_cycle, current_period_start, current_period_end)
     VALUES ($1, 'enterprise', 'active', 'monthly', NOW(), NOW() + INTERVAL '365 days'),
            ($2, 'enterprise', 'active', 'monthly', NOW(), NOW() + INTERVAL '365 days')
     ON CONFLICT (tenant_id) DO NOTHING`,
    [tenantAId, tenantBId]
  );

  await ownerPool.query(
    `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
     VALUES
       ($1, 'u-adm-a', $6, 'مدير أ', $2, 'admin', '{}'::jsonb, jsonb_build_object('id','u-adm-a','username',$6::text,'displayName','مدير أ','role','admin','isOwner',true), TRUE, TRUE),
       ($1, 'u-stf-a', $7, 'موظف أ', $3, 'user', '{}'::jsonb, jsonb_build_object('id','u-stf-a','username',$7::text,'displayName','موظف أ','role','user','isOwner',false), TRUE, FALSE),
       ($4, 'u-adm-b', $8, 'مدير ب', $5, 'admin', '{}'::jsonb, jsonb_build_object('id','u-adm-b','username',$8::text,'displayName','مدير ب','role','admin','isOwner',true), TRUE, TRUE)`,
    [tenantAId, adminPwHash, staffPwHash, tenantBId, adminBPwHash, adminA, staffA, adminB]
  );

  await ownerPool.query(
    `INSERT INTO public.store (tenant_id, key, value)
     VALUES
       ($1, 'shams_appSettings', '{"companyName":"مصنع شمس التجريبي أ","phone":"0910000001"}'::jsonb),
       ($1, 'zk_sync_stats', '{"totalLogs":12}'::jsonb),
       ($1, 'zk_last_sync', '"2026-11-25T10:00:00Z"'::jsonb),
       ($2, 'shams_appSettings', '{"companyName":"مصنع ب السري"}'::jsonb)`,
    [tenantAId, tenantBId]
  );

  await ownerPool.query(
    `INSERT INTO public.customers (tenant_id, id, name, phone)
     VALUES ($1, 'CUST-A1', 'عميل المستأجر أ', '0911111111'),
            ($2, 'CUST-B1', 'عميل المستأجر ب السري', '0922222222')`,
    [tenantAId, tenantBId]
  );

  await ownerPool.query(
    `INSERT INTO public.invoices (tenant_id, id, date, customer_name, type, items, total, discount, net_total)
     VALUES
       ($1, 'INV-A1', '2026-11-01', 'أحمد أ', 'نهائية', '[]'::jsonb, 150, 0, 150),
       ($1, 'INV-A2', '2026-11-05', 'بدر أ', 'نهائية', '[]'::jsonb, 420.5, 20.5, 400),
       ($1, 'INV-A3', '2026-11-12', 'جابر أ', 'مبدئية', '[]'::jsonb, 250, 0, 250),
       ($2, 'INV-B1', '2026-11-15', 'سري ب', 'نهائية', '[]'::jsonb, 9999, 0, 9999)`,
    [tenantAId, tenantBId]
  );

  await ownerPool.query(
    `INSERT INTO public.estimates (tenant_id, id, date, description, chassis, length, width, height, sell_price, total_cost, profit_percentage, attachments)
     VALUES ($1, 'EST-A1', '2026-11-10', 'كابينة اختبار', 'C1', '6', '2.5', '2.5', 5000, 3500, 42.85, $2::jsonb)`,
    [tenantAId, JSON.stringify([{ name: 'plan.png', type: 'image/png', data: 'B'.repeat(650) }])]
  );

  await ownerPool.query(
    `INSERT INTO public.work_orders (tenant_id, id, date, customer_name, items)
     VALUES ($1, 'WO-A1', '2026-11-10', 'عميل أ', $2::jsonb)`,
    [tenantAId, JSON.stringify([{ id: '1', desc: 'صنف', attachments: [{ name: 'wo.png', data: 'W'.repeat(600) }] }])]
  );

  await ownerPool.query(
    `INSERT INTO public.audit_logs (tenant_id, id, timestamp, action_type, entity_type, entity_id, user_id, data)
     VALUES ($1, 'AUD-A1', NOW(), 'CREATE', 'invoices', 'INV-A1', 'u-adm-a', '{"id":"AUD-A1","previousState":{"a":1},"nextState":{"a":2}}'::jsonb)`,
    [tenantAId]
  );

  await ownerPool.query(
    `INSERT INTO public.hr_shifts (tenant_id, id, name, start_time, end_time, work_hours, work_days, is_default)
     VALUES ($1, 'SH-1', 'صباحي', '08:00', '16:00', 8, '["Saturday","Sunday","Monday","Tuesday","Wednesday","Thursday"]'::jsonb, TRUE)`,
    [tenantAId]
  );

  await ownerPool.query(
    `INSERT INTO public.hr_employees (tenant_id, id, badge_number, name, shift_id, shift_ids, is_zk_linked, attendance_mode, salary_type, basic_salary, is_active)
     VALUES ($1, 'EMP-A1', '101', 'سالم الموظف', 'SH-1', '["SH-1"]'::jsonb, TRUE, 'biometric', 'monthly', 2600, TRUE)`,
    [tenantAId]
  );

  await ownerPool.query(
    `INSERT INTO public.hr_attendance_logs (tenant_id, id, user_id, badge_number, log_date, check_time, check_type, source)
     VALUES ($1, 'LOG-A1', '101', '101', '2026-11-10', '2026-11-10T08:02:00+02:00', 'I', 'manual'),
            ($1, 'LOG-A2', '101', '101', '2026-11-10', '2026-11-10T16:05:00+02:00', 'O', 'manual')`,
    [tenantAId]
  );

  return {
    tenantA: { id: tenantAId, slug: slugA },
    tenantB: { id: tenantBId, slug: slugB },
    users: { adminA, staffA, adminB },
  };
}
