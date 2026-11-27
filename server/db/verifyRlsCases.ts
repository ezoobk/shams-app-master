import type { PoolClient } from 'pg';

export async function expectPgErrorCode(
  fn: () => Promise<unknown>,
  expectedCode: string,
  label: string
): Promise<void> {
  let caughtCode: string | undefined;
  try {
    await fn();
  } catch (err: unknown) {
    caughtCode = (err as { code?: string })?.code;
  }
  if (caughtCode !== expectedCode) {
    throw new Error(`${label} expected SQLSTATE ${expectedCode}, got ${caughtCode ?? 'NO_ERROR'}`);
  }
}

export async function verifyCrossTenantNotificationAndTotpInserts(
  appClient: PoolClient,
  tenantB: string,
  userIdB: string
): Promise<void> {
  await appClient.query('SAVEPOINT sp_notif_settings_cross');
  await expectPgErrorCode(
    () =>
      appClient.query(
        'INSERT INTO notification_settings (tenant_id, is_enabled) VALUES ($1, $2)',
        [tenantB, true]
      ),
    '42501',
    'Cross-tenant INSERT into notification_settings'
  );
  await appClient.query('ROLLBACK TO SAVEPOINT sp_notif_settings_cross');

  await appClient.query('SAVEPOINT sp_notif_tpl_cross');
  await expectPgErrorCode(
    () =>
      appClient.query(
        'INSERT INTO notification_templates (tenant_id, event_type, channel, body_template) VALUES ($1, $2, $3, $4)',
        [tenantB, 'invoice_created', 'whatsapp', 'cross']
      ),
    '42501',
    'Cross-tenant INSERT into notification_templates'
  );
  await appClient.query('ROLLBACK TO SAVEPOINT sp_notif_tpl_cross');

  await appClient.query('SAVEPOINT sp_notif_log_cross');
  await expectPgErrorCode(
    () =>
      appClient.query(
        'INSERT INTO notification_logs (tenant_id, event_type, channel, provider_type, recipient_phone, rendered_message) VALUES ($1, $2, $3, $4, $5, $6)',
        [tenantB, 'manual_test', 'sms', 'mock', '+218910000000', 'cross']
      ),
    '42501',
    'Cross-tenant INSERT into notification_logs'
  );
  await appClient.query('ROLLBACK TO SAVEPOINT sp_notif_log_cross');

  await appClient.query('SAVEPOINT sp_totp_cross');
  await expectPgErrorCode(
    () =>
      appClient.query(
        'INSERT INTO user_totp_factors (tenant_id, user_id, encrypted_totp_secret) VALUES ($1, $2, $3)',
        [tenantB, userIdB, 'v1:cross']
      ),
    '42501',
    'Cross-tenant INSERT into user_totp_factors'
  );
  await appClient.query('ROLLBACK TO SAVEPOINT sp_totp_cross');
}
