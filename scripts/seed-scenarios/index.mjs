#!/usr/bin/env node
/**
 * Seeds five demo companies from different industries into a running Duha API.
 *
 *   npm run seed:scenarios                       # all five, against http://localhost:3112
 *   npm run seed:scenarios -- --only=alwaha      # one domain (comma-separated keys allowed)
 *   npm run seed:scenarios -- --url=https://staging.example.com
 *   npm run seed:scenarios -- --force            # add data even if the company already has some
 *
 * Every company registers through the public sign-up endpoint (limited to 5 per 15 minutes per IP
 * by default; raise REGISTER_RATE_LIMIT_MAX on the server when re-running often).
 * Accounts and the shared demo password are listed in docs/scenarios/README.md.
 */
import { seedDomain, DEMO_PASSWORD } from './engine.mjs';
import aluminum from './domains/aluminum.mjs';
import carpentry from './domains/carpentry.mjs';
import steel from './domains/steel.mjs';
import contracting from './domains/contracting.mjs';
import signage from './domains/signage.mjs';

const DOMAINS = [aluminum, carpentry, steel, contracting, signage].filter(Boolean);

function arg(name) {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return undefined;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : true;
}

const baseUrl = String(arg('url') || process.env.SEED_API_URL || 'http://localhost:3112');
const force = Boolean(arg('force'));
const only = typeof arg('only') === 'string' ? String(arg('only')).split(',').map((s) => s.trim()) : null;

const suffix = typeof arg('suffix') === 'string' ? String(arg('suffix')).toLowerCase() : '';

/** `--suffix=t1` seeds an independent copy (slug demo-alwaha-t1, users t1.alwaha.owner …). */
function withSuffix(d) {
  if (!suffix) return d;
  const u = (name) => `${suffix}.${name}`;
  return {
    ...d,
    company: {
      ...d.company,
      name: `${d.company.name} (${suffix})`,
      slug: `${d.company.slug}-${suffix}`,
      admin: { ...d.company.admin, username: u(d.company.admin.username) },
    },
    users: (d.users || []).map((x) => ({ ...x, username: u(x.username) })),
  };
}

const selected = (only ? DOMAINS.filter((d) => only.includes(d.key)) : DOMAINS).map(withSuffix);
if (selected.length === 0) {
  console.error(`لا يوجد مجال بهذا المفتاح. المتاح: ${DOMAINS.map((d) => d.key).join(', ')}`);
  process.exit(1);
}

const health = await fetch(`${baseUrl}/api/health`).then((r) => r.ok).catch(() => false);
if (!health) {
  console.error(`الخادم غير متاح على ${baseUrl} — شغّل npm run server:start أولاً.`);
  process.exit(1);
}

console.log(`زرع سيناريوهات العمل على ${baseUrl}\n`);
let failed = 0;
for (const domain of selected) {
  console.log(`▶ ${domain.company.name} (${domain.industry})`);
  try {
    const r = await seedDomain(domain, { baseUrl, force });
    if (!r.skipped) {
      const s = r.stats;
      console.log(
        `  ✔ ${s.invoices} فاتورة، ${s.workOrders} أمر تصنيع، ${s.purchases} فاتورة شراء، ${s.payments} سند، ${s.shipping} أمر نقل، ${s.letters} مراسلة`
      );
      console.log(`  الدخول: ${domain.company.admin.username} @ ${domain.company.slug}`);
    }
  } catch (err) {
    failed += 1;
    console.error(`  ✖ ${err.message}`);
  }
}

console.log(`\nكلمة المرور الموحدة لحسابات العرض مذكورة في scripts/seed-scenarios/engine.mjs (DEMO_PASSWORD).`);
void DEMO_PASSWORD;
process.exit(failed ? 1 : 0);
