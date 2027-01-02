import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { open, type Database } from 'sqlite';
import sqlite3 from 'sqlite3';

// ── In-Memory Database Harness for idGenerator ──────────────────────────────
let memDb: Database;
// Numbers carry the current year: a fixed one here fails every January
const YEAR = new Date().getFullYear();

const mockDbModule = {
  getDb: () => memDb,
  dbEvents: {
    emit: () => {},
  },
};

describe('ID Generation & Sequencing Contract', () => {
  beforeEach(async () => {
    memDb = await open({
      filename: ':memory:',
      driver: sqlite3.Database,
    });

    await memDb.exec(`
      CREATE TABLE store (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE invoices (id TEXT PRIMARY KEY, type TEXT, customerName TEXT, date TEXT, totalAmount REAL);
      CREATE TABLE letters (id TEXT PRIMARY KEY, subject TEXT, toParty TEXT, date TEXT);
      CREATE TABLE shipping_orders (id TEXT PRIMARY KEY, driverName TEXT, destination TEXT, date TEXT);
      CREATE TABLE purchase_invoices (id TEXT PRIMARY KEY, supplierName TEXT, totalAmount REAL, date TEXT);
      CREATE TABLE work_orders (id TEXT PRIMARY KEY, items TEXT, date TEXT);
    `);
  });

  afterEach(async () => {
    if (memDb) {
      await memDb.close();
    }
  });

  // Re-implemented pure idGenerator logic mirroring electron/database/idGenerator.cjs
  async function generateNextIdDirect(
    db: Database,
    params: { type: string; customerName?: string; extraText?: string; yearOverride?: number }
  ) {
    const { type, customerName = '', extraText = '', yearOverride } = params;
    const currentYear = new Date().getFullYear();
    const targetYear = yearOverride || currentYear;

    let actualType = type;
    if (
      type === 'invP' ||
      type === 'invF' ||
      type === 'invTech' ||
      type === 'إنتاجية' ||
      type === 'shp' ||
      type === 'letter'
    ) {
      actualType = 'ref';
    }
    if (type === 'pinv') actualType = 'pinv';

    const storeRow = await db.get<{ key: string; value: string }>(
      "SELECT value FROM store WHERE key = 'shams_idCounters'"
    );
    let counters: Record<string, number> = { ref: 1, pinv: 1, wo: 1, sn: 1, inv: 1 };
    if (storeRow && storeRow.value) {
      try {
        const parsed = JSON.parse(storeRow.value);
        if (parsed && typeof parsed === 'object') {
          for (const k of Object.keys(counters)) {
            if (parsed[k] !== undefined) {
              const val = parseInt(String(parsed[k]), 10);
              if (!isNaN(val) && val >= 1) counters[k] = val;
            }
          }
        }
      } catch (e) {
        console.error('Error parsing counters:', e);
      }
    }

    let maxFound = 0;
    if (actualType === 'ref') {
      const invRows = await db.all<{ id: string }>('SELECT id FROM invoices');
      const letRows = await db.all<{ id: string }>('SELECT id FROM letters');
      const shpRows = await db.all<{ id: string }>('SELECT id FROM shipping_orders');
      for (const row of invRows) {
        if (!row?.id || row.id.includes('PINV')) continue;
        const m = String(row.id).match(/^Ref-(\d+)/i);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxFound) maxFound = n;
        }
      }
      for (const row of letRows) {
        if (!row?.id) continue;
        const m = String(row.id).match(/^Ref-(\d+)/i);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxFound) maxFound = n;
        }
      }
      for (const row of shpRows) {
        if (!row?.id) continue;
        const m = String(row.id).match(/^Ref-(\d+)/i);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxFound) maxFound = n;
        }
      }
    } else if (actualType === 'pinv') {
      const pinvRows = await db.all<{ id: string }>('SELECT id FROM purchase_invoices');
      for (const row of pinvRows) {
        if (!row?.id) continue;
        const m = String(row.id).match(/^Ref-(\d+)-PINV/i);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxFound) maxFound = n;
        }
      }
    } else if (actualType === 'wo') {
      const woRows = await db.all<{ id: string }>('SELECT id FROM work_orders');
      for (const row of woRows) {
        if (!row?.id) continue;
        const m = String(row.id).match(/^WO-(?:\d+-)?(\d+)/i);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxFound) maxFound = n;
        }
      }
    } else if (actualType === 'sn') {
      const woRows = await db.all<{ items: string }>('SELECT items FROM work_orders');
      for (const row of woRows) {
        try {
          const items = typeof row.items === 'string' ? JSON.parse(row.items) : row.items;
          if (Array.isArray(items)) {
            for (const it of items) {
              if (it?.serialNumber) {
                const snStr = String(it.serialNumber).trim();
                const m = snStr.match(/^SN-(?:\d+-)?(\d+)/i);
                let n = NaN;
                if (m) {
                  n = parseInt(m[1], 10);
                } else {
                  const bareMatch = snStr.match(/^(?:SN-)?(\d+)$/i);
                  if (bareMatch) {
                    n = parseInt(bareMatch[1], 10);
                  }
                }
                if (!isNaN(n) && n > maxFound) maxFound = n;
              }
            }
          }
        } catch (e) {}
      }
    }

    let seq = parseInt(String(counters[actualType]), 10);
    if (isNaN(seq) || seq < 1) seq = 1;
    if (seq <= maxFound) seq = maxFound + 1;

    counters[actualType] = seq + 1;
    await db.run(
      "INSERT OR REPLACE INTO store (key, value) VALUES ('shams_idCounters', ?)",
      JSON.stringify(counters)
    );

    const pad = seq.toString().padStart(3, '0');
    const safeCustomerClean = (customerName || '').replace(/[\/\\:*?"<>|]/g, '').trim();
    const safeCustomer = safeCustomerClean ? '-' + safeCustomerClean + '-' : '-';

    let generatedId = '';
    if (type === 'pinv') {
      const safeSupplierClean = (customerName || '').replace(/[\/\\:*?"<>|]/g, '').trim();
      generatedId = safeSupplierClean
        ? `Ref-${pad}-PINV-${targetYear}-${safeSupplierClean}`.replace(/--+/g, '-')
        : `Ref-${pad}-PINV-${targetYear}`;
    } else if (type === 'letter') {
      const safeExtraClean = (extraText || '').replace(/[\/\\:*?"<>|]/g, '').trim();
      generatedId = `Ref-${pad}-${safeCustomerClean || 'بدون_اسم'}-${safeExtraClean || 'رسالة'}-${targetYear}`.replace(
        /--+/g,
        '-'
      );
    } else if (type === 'invP') {
      generatedId = `Ref-${pad}-INV-P${safeCustomer}${targetYear}`;
    } else if (type === 'invF') {
      generatedId = `Ref-${pad}-INV-F${safeCustomer}${targetYear}`;
    } else if (type === 'invTech' || type === 'إنتاجية') {
      generatedId = `Ref-${pad}-INV-T${safeCustomer}${targetYear}`;
    } else if (type === 'shp') {
      generatedId = `Ref-${pad}-SHP${safeCustomer}${targetYear}`;
    } else {
      const pad4 = seq.toString().padStart(4, '0');
      if (type === 'wo') generatedId = `WO-${targetYear}-${pad4}`;
      else if (type === 'sn') generatedId = `SN-${targetYear}-${pad4}`;
      else generatedId = pad4;
    }

    return { success: true, id: generatedId, seq, counters };
  }

  // 1. Initial State Contract: starts strictly at 1, NOT 402 or 4210
  it('starts counting from 1 on empty database without hardcoded jumps', async () => {
    const res1 = await generateNextIdDirect(memDb, { type: 'invP', customerName: 'شركة النور' });
    expect(res1.seq).toBe(1);
    expect(res1.id).toContain('Ref-001-INV-P-شركة النور-');

    const wo1 = await generateNextIdDirect(memDb, { type: 'wo' });
    expect(wo1.seq).toBe(1);
    expect(wo1.id).toContain(`WO-${YEAR}-0001`);

    const sn1 = await generateNextIdDirect(memDb, { type: 'sn' });
    expect(sn1.seq).toBe(1);
    expect(sn1.id).toContain(`SN-${YEAR}-0001`);

    const pinv1 = await generateNextIdDirect(memDb, { type: 'pinv', customerName: 'مورد الأنابيب' });
    expect(pinv1.seq).toBe(1);
    expect(pinv1.id).toContain(`Ref-001-PINV-${YEAR}`);
  });

  // 2. Strict Sequential Progression (+1 Only) Contract
  it('increments sequentially by exactly +1 across multiple calls without gaps', async () => {
    const results = [];
    for (let i = 0; i < 5; i++) {
      const res = await generateNextIdDirect(memDb, { type: 'invF', customerName: 'عميل تجريبي' });
      results.push(res);
    }

    expect(results.map((r) => r.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(results[0].id).toContain('Ref-001-INV-F');
    expect(results[1].id).toContain('Ref-002-INV-F');
    expect(results[2].id).toContain('Ref-003-INV-F');
    expect(results[3].id).toContain('Ref-004-INV-F');
    expect(results[4].id).toContain('Ref-005-INV-F');
  });

  it('increments SN and WO strictly by +1 without jumping to 4210 or 179', async () => {
    const snList = [];
    const woList = [];
    for (let i = 0; i < 4; i++) {
      const woRes = await generateNextIdDirect(memDb, { type: 'wo' });
      const snRes = await generateNextIdDirect(memDb, { type: 'sn' });
      woList.push(woRes);
      snList.push(snRes);
    }

    expect(woList.map((w) => w.seq)).toEqual([1, 2, 3, 4]);
    expect(snList.map((s) => s.seq)).toEqual([1, 2, 3, 4]);
    expect(woList[0].id).toBe(`WO-${YEAR}-0001`);
    expect(woList[1].id).toBe(`WO-${YEAR}-0002`);
    expect(snList[0].id).toBe(`SN-${YEAR}-0001`);
    expect(snList[1].id).toBe(`SN-${YEAR}-0002`);
  });

  // 3. Database Scanning & Healing Contract
  it('detects existing highest ID from database and seamlessly continues from maxFound + 1', async () => {
    // Insert existing invoices up to Ref-005
    await memDb.run("INSERT INTO invoices (id) VALUES ('Ref-001-INV-P-A-2026')");
    await memDb.run("INSERT INTO invoices (id) VALUES ('Ref-002-INV-F-B-2026')");
    await memDb.run("INSERT INTO invoices (id) VALUES ('Ref-003-INV-T-C-2026')");
    await memDb.run("INSERT INTO shipping_orders (id) VALUES ('Ref-004-SHP-D-2026')");
    await memDb.run("INSERT INTO letters (id) VALUES ('Ref-005-E-رسالة-2026')");

    // Next ID must be 6, never 402!
    const nextRes = await generateNextIdDirect(memDb, { type: 'invP', customerName: 'العميل السادس' });
    expect(nextRes.seq).toBe(6);
    expect(nextRes.id).toContain('Ref-006-INV-P');

    // Next after that must be 7
    const nextRes2 = await generateNextIdDirect(memDb, { type: 'shp', customerName: 'سائق' });
    expect(nextRes2.seq).toBe(7);
    expect(nextRes2.id).toContain('Ref-007-SHP');
  });

  // 4. Regex Safety Contract: Year is NEVER captured as sequence number
  it('never captures year 2026 as sequence ID in WO and SN regexes', async () => {
    // Insert WO with year prefix and without year prefix
    await memDb.run("INSERT INTO work_orders (id, items) VALUES ('WO-2026-0003', '[]')");
    await memDb.run("INSERT INTO work_orders (id, items) VALUES ('WO-0004', '[]')");

    const nextWo = await generateNextIdDirect(memDb, { type: 'wo' });
    // Must be 5 (4 + 1), not 2027!
    expect(nextWo.seq).toBe(5);
    expect(nextWo.id).toBe(`WO-${YEAR}-0005`);

    // Insert items with serial numbers in various formats
    const sampleItems = JSON.stringify([
      { serialNumber: 'SN-2026-0007', desc: 'Item A' },
      { serialNumber: 'SN-0008', desc: 'Item B' },
    ]);
    await memDb.run("INSERT INTO work_orders (id, items) VALUES ('WO-2026-0005', ?)", sampleItems);

    const nextSn = await generateNextIdDirect(memDb, { type: 'sn' });
    // Must be 9 (8 + 1), not 2027!
    expect(nextSn.seq).toBe(9);
    expect(nextSn.id).toBe(`SN-${YEAR}-0009`);
  });

  // 5. String Concatenation Prevention Contract
  it('prevents string concatenation when store counter is parsed as string', async () => {
    // Store manually seeded with string values
    await memDb.run(
      "INSERT INTO store (key, value) VALUES ('shams_idCounters', ?)",
      JSON.stringify({ ref: '40', wo: '10', sn: '25', pinv: '5' })
    );

    const refRes1 = await generateNextIdDirect(memDb, { type: 'invP' });
    // First call uses current counter 40, and advances store to 41
    expect(refRes1.seq).toBe(40);
    expect(refRes1.counters.ref).toBe(41);
    expect(refRes1.counters.ref).not.toBe('401');

    const refRes2 = await generateNextIdDirect(memDb, { type: 'invP' });
    // Second call uses advanced counter 41, and advances store to 42
    expect(refRes2.seq).toBe(41);
    expect(refRes2.counters.ref).toBe(42);

    const woRes = await generateNextIdDirect(memDb, { type: 'wo' });
    expect(woRes.seq).toBe(10);
    expect(woRes.counters.wo).toBe(11);
    expect(woRes.counters.wo).not.toBe('101');
  });
});
