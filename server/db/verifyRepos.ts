import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createPool } from './pool';
import { loadLocalEnvIfPresent } from './migrate';
import { runInTenantTransaction } from './tenantContext';
import {
  deleteFromCollection,
  getById,
  getCollection,
  getCollectionPaginated,
  getStoreObject,
  setStoreObject,
  upsertCollection,
} from './repos/collectionRepo';
import { generateNextIdInTx } from './repos/idGeneratorRepo';

/**
 * Verifies collectionRepo CRUD, NUMERIC(14,3) -> number coercion, estimates `desc` mapping,
 * whitelist enforcement, pagination/search/date filtering, and concurrent idGeneratorRepo sequencing
 * via the restricted `shams_app` Pool with complete tenant cleanup.
 */
export async function verifyRepos(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());

  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured in .env');
  assert.ok(appUrl, 'DATABASE_URL must be configured in .env');

  const ownerPool = createPool(migrationUrl);
  const appPool = createPool(appUrl);

  const testTenantId = crypto.randomUUID();
  const slug = `repo-verify-${testTenantId.slice(0, 8)}`;
  const ctx = {
    tenantId: testTenantId,
    isSuperAdmin: false,
    userId: 'u-repo-verify',
    role: 'admin',
  };

  try {
    await ownerPool.query('INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3)', [
      testTenantId,
      'شركة فحص المستودعات',
      slug,
    ]);

    // 1. Verify whitelist blocks SQL injection attempts
    await assert.rejects(
      async () =>
        runInTenantTransaction(
          async () => getCollection('customers; DROP TABLE invoices;--'),
          { pool: appPool, context: ctx }
        ),
      /جدول غير مصرح به/
    );

    // 2. Verify estimates (`description` <-> `desc`) + NUMERIC(14,3) coerced to JS number + .toFixed()
    await runInTenantTransaction(
      async () => {
        await upsertCollection('estimates', [
          {
            id: 'EST-101.0',
            date: '2026-11-25',
            desc: 'بيت متنقل 12x3',
            chassis: 'HEA-180',
            length: '12',
            width: '3',
            height: '2.8',
            sellPrice: 12500.375,
            totalCost: 9000.125,
            profitPercentage: 38.891,
            materials: [{ id: 1, name: 'حديد', qty: 10, price: 25.5 }],
            specs: [{ label: 'عزل', value: 'صوف صخري' }],
            attachments: [{ name: 'sketch.png', type: 'image/png', data: 'x'.repeat(600) }],
          },
        ]);

        const list = await getCollection('estimates');
        assert.equal(list.length, 1);
        const row = list[0];
        assert.equal(row.id, 'EST-101');
        assert.equal(row.desc, 'بيت متنقل 12x3');
        assert.equal(row.date, '2026-11-25');
        assert.equal(typeof row.sellPrice, 'number', 'NUMERIC(14,3) must be returned as JS number');
        assert.equal(typeof row.totalCost, 'number');
        assert.equal((row.sellPrice as number).toFixed(3), '12500.375');
        assert.equal((row.totalCost as number).toFixed(3), '9000.125');

        // List mode trims >500 chars attachments while getById returns full data
        const listAtt = (row.attachments as Array<Record<string, unknown>>)[0];
        assert.equal(listAtt.hasData, true);
        assert.equal(listAtt.data, undefined);

        const single = await getById('estimates', 'EST-101');
        assert.ok(single);
        const fullAtt = (single.attachments as Array<Record<string, unknown>>)[0];
        assert.equal(typeof fullAtt.data, 'string');
      },
      { pool: appPool, context: ctx }
    );

    // 3. Verify Pagination, Search, Date filtering, limit cap <= 200, Store & Delete
    await runInTenantTransaction(
      async () => {
        await upsertCollection('invoices', [
          { id: 'INV-1', date: '2026-11-01', customerName: 'أحمد الليبي', type: 'نهائية', total: 100, discount: 0, netTotal: 100, items: [] },
          { id: 'INV-2', date: '2026-11-10', customerName: 'شركة النور', type: 'نهائية', total: 350.5, discount: 10.5, netTotal: 340, items: [] },
          { id: 'INV-3', date: '2026-11-20', customerName: 'مؤسسة النور الحديثة', type: 'مبدئية', total: 500, discount: 0, netTotal: 500, items: [] },
          { id: 'INV-4', date: '2026-11-25', customerName: 'عميل رابع', type: 'نهائية', total: 220, discount: 0, netTotal: 220, items: [] },
        ]);

        const paged = await getCollectionPaginated('invoices', {
          page: 1,
          limit: 2,
          sortBy: 'netTotal',
          sortDir: 'desc',
        });
        assert.equal(paged.total, 4);
        assert.equal(paged.totalPages, 2);
        assert.equal(paged.items.length, 2);
        assert.equal(paged.items[0].id, 'INV-3');
        assert.equal(typeof paged.items[0].netTotal, 'number');

        const searched = await getCollectionPaginated('invoices', {
          page: 1,
          limit: 500, // Exceeds MAX_PAGE_LIMIT -> must clamp to 200
          search: 'النور',
          type: 'نهائية',
          startDate: '2026-11-05',
          endDate: '2026-11-15',
        });
        assert.equal(searched.limit, 200);
        assert.equal(searched.total, 1);
        assert.equal(searched.items[0].id, 'INV-2');
        assert.equal((searched.items[0].netTotal as number).toFixed(2), '340.00');

        const deleted = await deleteFromCollection('invoices', ['INV-4']);
        assert.equal(deleted, 1);

        await setStoreObject('test_cfg', { tax: 0, currency: 'LYD' });
        const cfg = await getStoreObject<{ currency: string }>('test_cfg');
        assert.equal(cfg?.currency, 'LYD');
      },
      { pool: appPool, context: ctx }
    );

    // 4. Verify concurrent atomic ID generation with 0 collisions
    const idPromises = Array.from({ length: 12 }, (_, idx) =>
      runInTenantTransaction(
        async () => generateNextIdInTx({ type: 'invP', customerName: `عميل-${idx}`, yearOverride: 2026 }),
        { pool: appPool, context: ctx }
      )
    );
    const idResults = await Promise.all(idPromises);
    const seqSet = new Set(idResults.map((r) => r.seq));
    const idSet = new Set(idResults.map((r) => r.id));
    assert.equal(seqSet.size, 12, 'Parallel sequence numbers must be 100% distinct');
    assert.equal(idSet.size, 12, 'Parallel generated IDs must be 100% distinct');
    assert.deepEqual(
      Array.from(seqSet).sort((a, b) => a - b),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    );

    // Finals, proformas and each year count on their own; the customer's name stays out of the number
    const nextId = async (type: string, yearOverride = 2026) =>
      (await runInTenantTransaction(async () => generateNextIdInTx({ type, customerName: 'عميل', yearOverride }), { pool: appPool, context: ctx })).id;
    assert.ok(idSet.has('INV-P-2026-0012'));
    assert.equal(await nextId('invF'), 'INV-2026-0001');
    assert.equal(await nextId('invP'), 'INV-P-2026-0013');
    assert.equal(await nextId('invTech'), 'INV-T-2026-0001');
    assert.equal(await nextId('invF', 2027), 'INV-2027-0001');
    // A number already on a saved invoice (imported, or typed) is never given again
    await runInTenantTransaction(
      async () => upsertCollection('invoices', [{ id: 'INV-2026-0040', date: '2026-11-01', customerName: 'عميل', type: 'نهائية', total: 1, discount: 0, netTotal: 1, items: [] }]),
      { pool: appPool, context: ctx }
    );
    assert.equal(await nextId('invF'), 'INV-2026-0041');

    const woRes = await runInTenantTransaction(
      async () => generateNextIdInTx({ type: 'wo', yearOverride: 2026 }),
      { pool: appPool, context: ctx }
    );
    assert.equal(woRes.id, 'WO-2026-0001');

    console.log(
      '[Repos Verify] PASSED: Whitelist enforced, estimates desc+NUMERIC number coercion verified, Pagination+limit<=200 verified, 12 concurrent IDs [1..12] generated with 0 collisions.'
    );
  } finally {
    await ownerPool.query('DELETE FROM tenants WHERE id = $1', [testTenantId]);
    await appPool.end();
    await ownerPool.end();
  }
}

export async function verifyReposCLI(): Promise<void> {
  try {
    await verifyRepos();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[Repos Verify] Failed: ${msg}`);
    process.exitCode = 1;
  }
}
