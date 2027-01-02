/**
 * Scenario seed engine: builds a realistic company in Duha by calling the platform's own HTTP API,
 * the same way the web app does (register → onboarding → catalog → documents → payments).
 *
 * Each domain file (./domains/*.mjs) is declarative: catalog data plus a chronological `timeline`
 * of daily operations. Dates are written as "days ago" so the demo always looks current.
 */

/** Shared password of every demo account (local / staging demo data only). */
export const DEMO_PASSWORD = 'Duha@Demo2026';

const round3 = (n) => Math.round((Number(n) || 0) * 1000) / 1000;

/** Keys `prefix+from` … `prefix+to`, e.g. seq('villa-', 1, 3) → ['villa-1', 'villa-2', 'villa-3']. */
export function seq(prefix, from, to) {
  const out = [];
  for (let i = from; i <= to; i++) out.push(`${prefix}${i}`);
  return out;
}

const SPEC_KEYS = ['desc', 'chassis', 'length', 'width', 'height'];
function pickSpecs(src) {
  const out = {};
  for (const k of SPEC_KEYS) if (src && src[k] !== undefined) out[k] = src[k];
  return out;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Date `daysAgo` days before today, as YYYY-MM-DD. */
export function dayISO(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Local date-time `daysAgo` days before today at `hour`, as YYYY-MM-DDTHH:mm (work order timestamps). */
function dateTimeISO(daysAgo, hour = 10) {
  return `${dayISO(daysAgo)}T${pad2(hour)}:00`;
}

function fullTimeISO(daysAgo, hour = 10) {
  const d = new Date(`${dayISO(daysAgo)}T${pad2(hour)}:00:00`);
  return d.toISOString();
}

// ---------------------------------------------------------------------------------------------
// HTTP client
// ---------------------------------------------------------------------------------------------

class Api {
  constructor(baseUrl) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.token = null;
  }

  async request(method, path, body) {
    const res = await fetch(`${this.baseUrl}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let json = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { status: res.status, ok: res.ok && json?.success !== false, json };
  }

  async must(method, path, body) {
    const r = await this.request(method, path, body);
    if (!r.ok) {
      const msg = r.json?.error || r.json?.message || `HTTP ${r.status}`;
      throw new Error(`${method} ${path} → ${msg}`);
    }
    return r.json;
  }

  upsert(table, items) {
    return this.must('POST', `/collection/${table}/upsert`, items);
  }

  async generateId(type, customerName = '', extraText = '') {
    const r = await this.must('POST', '/generate-id', { type, customerName, extraText });
    return r.id ?? r.data?.id;
  }
}

// ---------------------------------------------------------------------------------------------
// Seed context
// ---------------------------------------------------------------------------------------------

class Ctx {
  constructor(domain, api, log) {
    this.domain = domain;
    this.api = api;
    this.log = log;
    this.admin = null;
    this.worksOf = new Map();
    this.masterItems = new Map();
    this.materials = new Map();
    this.categories = new Map();
    this.customers = new Map();
    this.suppliers = new Map();
    this.drivers = new Map();
    this.accounts = new Map();
    this.estimates = new Map();
    this.workOrders = new Map();
    this.invoices = new Map();
    this.purchases = new Map();
    this.stats = { invoices: 0, workOrders: 0, purchases: 0, payments: 0, shipping: 0, letters: 0 };
  }

  get(map, key, label) {
    const v = map.get(key);
    if (!v) throw new Error(`[${this.domain.key}] ${label} غير معرّف: "${key}"`);
    return v;
  }

  creator() {
    return {
      id: this.admin.id,
      name: this.admin.displayName,
      jobTitle: this.admin.jobTitle || '',
      signature: '',
      stamp: '',
    };
  }
}

// ---------------------------------------------------------------------------------------------
// Tenant bootstrap
// ---------------------------------------------------------------------------------------------

async function registerOrLogin(ctx) {
  const { company } = ctx.domain;
  const reg = await ctx.api.request('POST', '/auth/register', {
    phone: '0912345678',
    companyName: company.name,
    companyNameEn: company.nameEn,
    slug: company.slug,
    adminDisplayName: company.admin.displayName,
    adminJobTitle: company.admin.jobTitle,
    adminUsername: company.admin.username,
    adminPassword: DEMO_PASSWORD,
    invoicePrefix: 'Ref',
    currency: company.currency || 'د.ل',
    industry: ctx.domain.industry,
  });

  if (reg.ok) {
    ctx.api.token = reg.json.token;
    ctx.admin = reg.json.user;
    return { created: true };
  }
  if (reg.status !== 409) {
    throw new Error(`تسجيل الشركة ${company.slug} فشل: ${reg.json?.error || reg.status}`);
  }

  const login = await ctx.api.request('POST', '/auth/login', {
    username: company.admin.username,
    password: DEMO_PASSWORD,
    tenantSlug: company.slug,
  });
  if (!login.ok) {
    throw new Error(`الشركة ${company.slug} موجودة مسبقاً وتعذر الدخول بحساب مديرها: ${login.json?.error || login.status}`);
  }
  ctx.api.token = login.json.token ?? login.json.data?.token;
  ctx.admin = login.json.user ?? login.json.data?.user;
  return { created: false };
}

async function hasExistingData(ctx) {
  const r = await ctx.api.request('GET', '/collection/customers');
  const rows = r.json?.data?.items ?? r.json?.data ?? [];
  // Every company is created with its own cash customer.
  return Array.isArray(rows) && rows.some((c) => !c.isCash);
}

async function setupCompany(ctx) {
  const { company, productFields } = ctx.domain;
  await ctx.api.must('PUT', '/tenant/onboarding', {
    companyName: company.name,
    companyNameEn: company.nameEn,
    address: company.address,
    phones: company.phones,
    email: company.email,
    cr: company.cr,
    markCompleted: true,
  });

  if (productFields) {
    const cur = await ctx.api.must('GET', '/store/shams_appSettings');
    const settings = cur.data && typeof cur.data === 'object' ? cur.data : {};
    await ctx.api.must('POST', '/store/shams_appSettings', {
      ...settings,
      industry: ctx.domain.industry,
      productFields,
    });
  }
}

async function seedUsers(ctx) {
  const users = (ctx.domain.users || []).map((u) => ({
    id: `user-${u.username}`,
    username: u.username,
    displayName: u.displayName,
    jobTitle: u.jobTitle,
    role: 'user',
    password: DEMO_PASSWORD,
    permissions: u.permissions,
    isActive: true,
  }));
  if (users.length) await ctx.api.upsert('users', users);
}

// ---------------------------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------------------------

async function seedCatalog(ctx) {
  const d = ctx.domain;
  const slug = d.key;

  const worksOf = d.worksOf.map((w, i) => ({ id: `wo-sec-${slug}-${i + 1}`, name: w.name, orderIndex: i + 1 }));
  d.worksOf.forEach((w, i) => ctx.worksOf.set(w.key, worksOf[i]));
  await ctx.api.upsert('works_of', worksOf);

  const items = d.masterItems.map((m, i) => ({
    id: `mi-${slug}-${i + 1}`,
    worksOfId: ctx.get(ctx.worksOf, m.worksOf, 'قسم').id,
    name: m.name,
    orderIndex: i + 1,
  }));
  d.masterItems.forEach((m, i) => ctx.masterItems.set(m.key, items[i]));
  await ctx.api.upsert('master_items', items);

  // Simple materials first, kits after (kit prices are rolled up server-side from their parts).
  const ordered = [...d.materials].sort((a, b) => Number(Boolean(a.kit)) - Number(Boolean(b.kit)));
  let n = 0;
  const materials = ordered.map((m) => {
    n += 1;
    const row = {
      id: `mat-${slug}-${n}`,
      name: m.name,
      shortName: m.shortName || m.name,
      defaultPrice: m.price ?? 0,
      unit: m.unit,
      unitCode: m.unitCode ?? null,
      worksOfIds: (m.worksOf || []).map((k) => ctx.get(ctx.worksOf, k, 'قسم').id),
      kind: m.kit ? 'kit' : 'simple',
      components: [],
      yieldQty: m.kit?.yieldQty ?? 1,
      priceTiers: m.tiers || [],
    };
    ctx.materials.set(m.key, row);
    return row;
  });
  for (const m of ordered) {
    if (!m.kit) continue;
    const row = ctx.materials.get(m.key);
    row.components = m.kit.components.map((c) => ({
      materialId: ctx.get(ctx.materials, c.mat, 'مادة').id,
      qty: c.qty,
    }));
    row.defaultPrice = round3(
      m.kit.components.reduce((s, c) => s + ctx.materials.get(c.mat).defaultPrice * c.qty, 0) / (m.kit.yieldQty || 1)
    );
  }
  await ctx.api.upsert('master_materials', materials);

  const cats = d.categories.map((c, i) => ({ id: `cat-${slug}-${i + 1}`, name: c.name }));
  d.categories.forEach((c, i) => ctx.categories.set(c.key, cats[i]));
  await ctx.api.upsert('estimate_categories', cats);
}

async function seedParties(ctx) {
  const d = ctx.domain;
  const slug = d.key;

  const customers = d.customers.map((c, i) => ({
    id: `cust-${slug}-${i + 1}`,
    name: c.name,
    phone: c.phone,
    notes: c.notes,
    openingBalance: c.openingBalance ?? 0,
  }));
  d.customers.forEach((c, i) => ctx.customers.set(c.key, customers[i]));
  // «عميل نقدي» already exists in every company: use it instead of adding a second one.
  const saved = await ctx.api.request('GET', '/collection/customers');
  const cash = (saved.json?.data?.items ?? saved.json?.data ?? []).find((c) => c.isCash);
  const own = customers.find((c) => cash && c.name === cash.name);
  if (own) own.id = cash.id;
  await ctx.api.upsert('customers', customers);

  const suppliers = d.suppliers.map((s, i) => ({
    id: `sup-${slug}-${i + 1}`,
    name: s.name,
    phone: s.phone,
    address: s.address,
    notes: s.notes,
    openingBalance: s.openingBalance ?? 0,
  }));
  d.suppliers.forEach((s, i) => ctx.suppliers.set(s.key, suppliers[i]));
  await ctx.api.upsert('suppliers', suppliers);

  const drivers = (d.drivers || []).map((dr, i) => ({
    id: `drv-${slug}-${i + 1}`,
    name: dr.name,
    phone: dr.phone,
    truckNumber: dr.truckNumber,
    license: dr.license,
    trailerNumber: dr.trailerNumber,
  }));
  (d.drivers || []).forEach((dr, i) => ctx.drivers.set(dr.key, drivers[i]));
  if (drivers.length) await ctx.api.upsert('drivers', drivers);

  for (const a of d.accounts || []) {
    const r = await ctx.api.must('POST', '/general-accounts', {
      name: a.name,
      kind: a.kind,
      phone: a.phone,
      notes: a.notes,
      openingBalance: a.openingBalance ?? 0,
    });
    ctx.accounts.set(a.key, r.data);
  }
}

function roundPrice(n, step) {
  return Math.ceil(n / step) * step;
}

async function seedEstimates(ctx) {
  const d = ctx.domain;
  const rows = d.estimates.map((e, i) => {
    const materials = e.lines.map((l, j) => {
      const item = ctx.get(ctx.masterItems, l.item, 'بند');
      const mat = ctx.get(ctx.materials, l.mat, 'مادة');
      const price = l.price ?? mat.defaultPrice;
      return {
        id: `${i + 1}-${j + 1}`,
        itemName: item.name,
        name: mat.shortName,
        fullName: mat.name,
        qty: l.qty,
        unit: mat.unit,
        worksOf: item.worksOfId,
        price,
        masterId: mat.id,
        isVisible: true,
      };
    });
    const totalCost = round3(materials.reduce((s, m) => s + Number(m.qty) * Number(m.price), 0));
    const sellPrice = e.sellPrice ?? roundPrice(totalCost * (1 + (e.profit ?? 30) / 100), d.priceStep ?? 10);
    const profitPercentage = totalCost > 0 ? round3(((sellPrice - totalCost) / totalCost) * 100) : 0;
    const row = {
      id: `EST-${d.key.toUpperCase()}-${String(i + 1).padStart(3, '0')}`,
      date: dayISO(e.day ?? 120),
      lastUpdated: fullTimeISO(e.day ?? 120),
      desc: e.desc,
      chassis: e.specs?.chassis ?? '',
      length: e.specs?.length ?? '',
      width: e.specs?.width ?? '',
      height: e.specs?.height ?? '',
      notes: e.notes ?? '',
      sellPrice,
      totalCost,
      profitPercentage,
      materials,
      specs: [],
      attachments: [],
      categoryId: e.category ? ctx.get(ctx.categories, e.category, 'تصنيف').id : undefined,
    };
    ctx.estimates.set(e.key, row);
    return row;
  });
  await ctx.api.upsert('estimates', rows);
}

// ---------------------------------------------------------------------------------------------
// Document builders
// ---------------------------------------------------------------------------------------------

function estimateLine(ctx, l) {
  const est = ctx.get(ctx.estimates, l.estimate, 'تقدير');
  const { attachments: _a, specs: _s, ...rest } = est;
  return {
    ...rest,
    ...pickSpecs(l.specs),
    estimateId: est.id,
    requestedQty: l.qty ?? 1,
    sellPrice: l.price ?? est.sellPrice,
    notes: l.notes ?? est.notes,
  };
}

function materialLine(ctx, l, idx) {
  const mat = ctx.get(ctx.materials, l.mat, 'مادة');
  let price = l.price ?? mat.defaultPrice;
  if (l.tier) {
    const tier = (mat.priceTiers || []).find((t) => t.name === l.tier);
    if (tier) price = tier.price;
  }
  let qty = l.qty ?? 1;
  if (Array.isArray(l.dimensions) && l.dimensions.length) {
    const isLength = mat.unitCode === 'm';
    qty = round3(
      l.dimensions.reduce(
        (s, dRow) => s + (isLength ? dRow.width / 100 : (dRow.width * (dRow.height ?? 0)) / 10000) * (dRow.count || 1),
        0
      )
    );
  }
  return {
    id: `line-m-${idx}-${mat.id}`,
    isMaterial: true,
    materialId: mat.id,
    desc: l.desc ?? mat.name,
    name: mat.name,
    unit: mat.unit,
    unitCode: mat.unitCode ?? null,
    priceTier: l.tier,
    dimensions: l.dimensions,
    requestedQty: qty,
    sellPrice: price,
    notes: l.notes,
  };
}

function customLine(l, idx) {
  return {
    id: `line-c-${idx}`,
    isCustom: true,
    desc: l.custom,
    unit: l.unit ?? 'بند',
    requestedQty: l.qty ?? 1,
    sellPrice: l.price,
    notes: l.notes,
  };
}

function buildLines(ctx, lines) {
  return lines.map((l, idx) => {
    if (l.estimate) return estimateLine(ctx, l);
    if (l.mat) return materialLine(ctx, l, idx);
    if (l.custom) return customLine(l, idx);
    if (l.wo) return woLine(ctx, l);
    throw new Error(`[${ctx.domain.key}] بند فاتورة غير مفهوم: ${JSON.stringify(l)}`);
  });
}

function totals(items, discount) {
  const total = round3(items.reduce((s, it) => s + Number(it.sellPrice || 0) * Number(it.requestedQty || 1), 0));
  const type = discount?.type ?? 'fixed';
  const value = discount?.value ?? 0;
  const disc = round3(type === 'percent' ? (total * value) / 100 : value);
  return { total, discount: disc, discountType: type, discountValue: value, netTotal: round3(total - disc) };
}

function woItemOf(ctx, key) {
  const wo = ctx.get(ctx.workOrders, key, 'أمر تصنيع');
  return { wo, item: wo.items[0] };
}

function woLine(ctx, l) {
  const { wo, item } = woItemOf(ctx, l.wo);
  const est = ctx.estimates.get(item._estimateKey);
  const { sectionStatuses: _s, _estimateKey: _k, ...rest } = item;
  return {
    ...rest,
    id: item.estimateId,
    woId: wo.id,
    requestedQty: 1,
    sellPrice: l.price ?? item.sellPrice ?? est?.sellPrice ?? 0,
  };
}

async function saveWorkOrders(ctx, keys) {
  const list = [...new Set(keys)].map((k) => {
    const wo = ctx.get(ctx.workOrders, k, 'أمر تصنيع');
    return { ...wo, items: wo.items.map(({ _estimateKey: _k, ...it }) => it) };
  });
  if (list.length) await ctx.api.upsert('work_orders', list);
}

async function createWorkOrder(ctx, { key, day, customer, estimate, notes, price, specs }) {
  const est = ctx.get(ctx.estimates, estimate, 'تقدير');
  const customerName = customer ? ctx.get(ctx.customers, customer, 'عميل').name : '';
  const id = await ctx.api.generateId('wo');
  const serialNumber = await ctx.api.generateId('sn');
  const { attachments: _a, specs: _s, id: _id, date: _d, lastUpdated: _l, ...rest } = est;
  const wo = {
    id,
    date: fullTimeISO(day, 8),
    customerName,
    notes: notes ?? '',
    attachments: [],
    items: [
      {
        ...rest,
        ...pickSpecs(specs),
        estimateId: est.id,
        _estimateKey: estimate,
        serialNumber,
        status: 'قيد التصنيع',
        mfgStatus: 'قيد التصنيع',
        customerName,
        sellPrice: price ?? est.sellPrice,
        sectionStatuses: [],
      },
    ],
  };
  ctx.workOrders.set(key, wo);
  ctx.stats.workOrders += 1;
  return wo;
}

function sectionsOf(ctx, item) {
  const ids = [];
  for (const m of item.materials || []) {
    if (m.worksOf && !ids.includes(m.worksOf)) ids.push(m.worksOf);
  }
  const all = [...ctx.worksOf.values()].sort((a, b) => a.orderIndex - b.orderIndex);
  return all.filter((w) => ids.includes(w.id));
}

// ---------------------------------------------------------------------------------------------
// Timeline steps
// ---------------------------------------------------------------------------------------------

const STEPS = {
  async purchase(ctx, s) {
    const sup = ctx.get(ctx.suppliers, s.supplier, 'مورد');
    const id = await ctx.api.generateId('pinv', sup.name);
    const items = s.items.map((it, i) => {
      const mat = it.mat ? ctx.get(ctx.materials, it.mat, 'مادة') : null;
      const unitPrice = it.price ?? mat?.defaultPrice ?? 0;
      return {
        id: `p-${i + 1}`,
        itemName: it.name ?? mat.name,
        qty: it.qty,
        unit: it.unit ?? mat?.unit ?? '',
        unitPrice,
        price: unitPrice,
        totalPrice: round3(unitPrice * it.qty),
        notes: it.notes,
      };
    });
    const total = round3(items.reduce((sum, it) => sum + it.totalPrice, 0));
    const discount = s.discount ?? 0;
    const row = {
      id,
      date: dayISO(s.day),
      supplierName: sup.name,
      supplierId: sup.id,
      invoiceNumber: s.invoiceNumber,
      items,
      total,
      discount,
      netTotal: round3(total - discount),
      notes: s.notes,
      attachments: [],
      status: s.status ?? 'completed',
      createdBy: ctx.admin.displayName,
      createdById: ctx.admin.id,
    };
    await ctx.api.upsert('purchase_invoices', [row]);
    ctx.purchases.set(s.key, row);
    ctx.stats.purchases += 1;
  },

  async supplierPayment(ctx, s) {
    const sup = ctx.get(ctx.suppliers, s.supplier, 'مورد');
    const purchase = s.purchase ? ctx.get(ctx.purchases, s.purchase, 'فاتورة شراء') : null;
    await ctx.api.must('POST', '/payments', {
      partyType: 'supplier',
      partyId: sup.id,
      partyName: sup.name,
      purchaseInvoiceId: purchase?.id ?? null,
      amount: s.amount ?? purchase?.netTotal,
      method: s.method ?? 'cash',
      reference: s.reference,
      date: dayISO(s.day),
      notes: s.notes,
      autoAllocate: purchase ? undefined : s.autoAllocate ?? true,
    });
    ctx.stats.payments += 1;
  },

  async proforma(ctx, s) {
    const cust = ctx.get(ctx.customers, s.customer, 'عميل');
    const id = await ctx.api.generateId('invP', cust.name);
    const items = buildLines(ctx, s.lines);
    const inv = {
      id,
      date: dayISO(s.day),
      customerName: cust.name,
      customerId: cust.id,
      type: 'مبدئية',
      items,
      ...totals(items, s.discount),
      notes: s.notes,
      terms: s.terms ?? ctx.domain.defaultTerms,
      createdBy: ctx.creator(),
      attachments: [],
      convertedTo: [],
    };
    await ctx.api.upsert('invoices', [inv]);
    ctx.invoices.set(s.key, inv);
    ctx.stats.invoices += 1;
  },

  /** Final invoice issued directly (walk-in sale, sale of a ready stock product, service). */
  async final(ctx, s) {
    const cust = ctx.get(ctx.customers, s.customer, 'عميل');
    const id = await ctx.api.generateId('invF', cust.name);
    const items = buildLines(ctx, s.lines);
    const inv = {
      id,
      date: dayISO(s.day),
      customerName: cust.name,
      customerId: cust.id,
      type: 'نهائية',
      items,
      ...totals(items, s.discount),
      notes: s.notes,
      terms: s.terms ?? ctx.domain.defaultTerms,
      createdBy: ctx.creator(),
      attachments: [],
    };
    await ctx.api.upsert('invoices', [inv]);
    ctx.invoices.set(s.key, inv);
    ctx.stats.invoices += 1;
    await markSold(ctx, s.lines);
  },

  /** Work orders for the estimate lines of a proforma (one product per unit). */
  async workOrdersFromProforma(ctx, s) {
    const inv = ctx.get(ctx.invoices, s.proforma, 'فاتورة مبدئية');
    const custKey = [...ctx.customers.entries()].find(([, c]) => c.id === inv.customerId)?.[0];
    const keys = [];
    let n = 0;
    for (const line of inv.items) {
      if (!line.estimateId) continue;
      const estKey = [...ctx.estimates.entries()].find(([, e]) => e.id === line.estimateId)?.[0];
      for (let i = 0; i < Math.ceil(Number(line.requestedQty) || 1); i++) {
        n += 1;
        const key = `${s.prefix}${n}`;
        await createWorkOrder(ctx, {
          key,
          day: s.day,
          customer: custKey,
          estimate: estKey,
          price: line.sellPrice,
          specs: line,
          notes: `من الفاتورة المبدئية ${inv.id}`,
        });
        keys.push(key);
      }
    }
    await saveWorkOrders(ctx, keys);
  },

  async workOrder(ctx, s) {
    await createWorkOrder(ctx, s);
    await saveWorkOrders(ctx, [s.key]);
  },

  /** Marks production sections done; `sections: 'all'` makes the product ready (جاهز). */
  async progress(ctx, s) {
    const keys = Array.isArray(s.wo) ? s.wo : [s.wo];
    for (const key of keys) {
      const { wo, item } = woItemOf(ctx, key);
      const secs = sectionsOf(ctx, item);
      const doneCount = s.sections === 'all' ? secs.length : Math.min(s.sections, secs.length);
      const start = new Date(wo.date).getTime();
      const prev = new Map((item.sectionStatuses || []).map((x) => [x.sectionId, x]));
      item.sectionStatuses = secs.map((sec, i) => {
        const done = i < doneCount;
        const existing = prev.get(sec.id);
        if (existing?.isCompleted) return existing;
        if (!done) return { sectionId: sec.id, sectionName: sec.name, isCompleted: false };
        const at = dateTimeISO(s.day, 14 + (i % 3));
        return {
          sectionId: sec.id,
          sectionName: sec.name,
          isCompleted: true,
          completedAt: at,
          completedBy: s.by ?? ctx.admin.displayName,
          durationDays: Math.max(0, Math.round((new Date(at).getTime() - start) / 86400000)),
        };
      });
      if (doneCount === secs.length) {
        const completedAt = dateTimeISO(s.day, 16);
        item.mfgStatus = 'جاهز';
        if (item.status !== 'مباع') item.status = 'جاهز';
        item.completedAt = completedAt;
        item.completionDays = Math.max(1, Math.round((new Date(completedAt).getTime() - start) / 86400000));
      }
    }
    await saveWorkOrders(ctx, keys);
  },

  /** Converts (part of) a proforma into a final invoice, linking finished products by serial. */
  async convert(ctx, s) {
    const proforma = ctx.get(ctx.invoices, s.proforma, 'فاتورة مبدئية');
    const lines = [];
    const items = proforma.items.map((it) => ({ ...it }));
    const open = (it) => (Number(it.requestedQty) || 1) - (Number(it.convertedQty) || 0);
    for (const key of s.wos || []) {
      const l = woLine(ctx, { wo: key });
      lines.push(l);
      // Consume the proforma line of this product (same site/spec first when lines repeat an estimate).
      const target =
        items.find((it) => it.estimateId === l.estimateId && it.chassis === l.chassis && open(it) > 0) ||
        items.find((it) => it.estimateId === l.estimateId && open(it) > 0);
      if (target) target.convertedQty = (Number(target.convertedQty) || 0) + 1;
    }
    // Non-product lines (materials, services) move over in full the first time.
    if (s.includeOtherLines) {
      for (const it of items) {
        if (!it.estimateId && !(it.convertedQty > 0)) {
          lines.push({ ...it, convertedQty: undefined });
          it.convertedQty = Number(it.requestedQty) || 1;
        }
      }
    }
    const isPercent = proforma.discountType === 'percent';
    const partTotal = lines.reduce((sum, it) => sum + Number(it.sellPrice || 0) * Number(it.requestedQty || 1), 0);
    const discount = isPercent
      ? { type: 'percent', value: proforma.discountValue }
      : { type: 'fixed', value: round3((proforma.discount || 0) * Math.min(1, partTotal / (proforma.total || 1))) };

    const cust = { id: proforma.customerId, name: proforma.customerName };
    const id = await ctx.api.generateId('invF', cust.name);
    const finalInv = {
      id,
      date: dayISO(s.day),
      customerName: cust.name,
      customerId: cust.id,
      type: 'نهائية',
      items: lines,
      ...totals(lines, discount),
      notes: proforma.notes,
      terms: proforma.terms,
      createdBy: ctx.creator(),
      attachments: [],
      sourceProformaId: proforma.id,
    };
    proforma.items = items;
    proforma.convertedTo = [...(proforma.convertedTo || []), id];
    await ctx.api.upsert('invoices', [finalInv, proforma]);
    ctx.invoices.set(s.key, finalInv);
    ctx.stats.invoices += 1;
    await markSold(ctx, (s.wos || []).map((wo) => ({ wo })));
  },

  async receipt(ctx, s) {
    const cust = ctx.get(ctx.customers, s.customer, 'عميل');
    const inv = s.invoice ? ctx.get(ctx.invoices, s.invoice, 'فاتورة') : null;
    // `share` of a document (e.g. 0.5 of the proforma = a 50% deposit), rounded to whole units.
    const base = s.ofInvoice ? ctx.get(ctx.invoices, s.ofInvoice, 'فاتورة') : inv;
    let amount = s.amount ?? (s.share && base ? Math.round(base.netTotal * s.share) : inv?.netTotal);
    if (s.rest && inv) {
      // Whatever is still open on the invoice after deposits / earlier receipts were applied.
      const rows = (await ctx.api.must('GET', '/collection/invoices')).data || [];
      const live = rows.find((r) => r.id === inv.id);
      amount = round3(Number(live?.netTotal ?? inv.netTotal) - Number(live?.paidAmount ?? 0));
      if (amount <= 0) return;
    }
    await ctx.api.must('POST', '/payments', {
      partyType: 'customer',
      partyId: cust.id,
      partyName: cust.name,
      invoiceId: inv?.id ?? null,
      amount,
      method: s.method ?? 'cash',
      reference: s.reference,
      date: dayISO(s.day),
      notes: s.notes,
      autoAllocate: inv ? undefined : s.autoAllocate ?? true,
    });
    ctx.stats.payments += 1;
  },

  /** General voucher: an expense / income not tied to a customer or supplier. */
  async voucher(ctx, s) {
    const account = s.account ? ctx.get(ctx.accounts, s.account, 'حساب عام') : null;
    await ctx.api.must('POST', '/payments', account
      ? {
          partyType: 'account',
          partyId: account.id,
          partyName: account.name,
          direction: s.direction ?? 'out',
          category: s.category,
          amount: s.amount,
          method: s.method ?? 'cash',
          reference: s.reference,
          date: dayISO(s.day),
          notes: s.notes,
        }
      : {
          partyType: 'other',
          direction: s.direction ?? 'out',
          category: s.category,
          partyName: s.partyName,
          amount: s.amount,
          method: s.method ?? 'cash',
          reference: s.reference,
          date: dayISO(s.day),
          notes: s.notes,
        });
    ctx.stats.payments += 1;
  },

  async shipping(ctx, s) {
    const cust = ctx.get(ctx.customers, s.customer, 'عميل');
    const drv = ctx.get(ctx.drivers, s.driver, 'سائق');
    const id = await ctx.api.generateId('shp', '');
    const date = dayISO(s.day);
    const items = (s.wos || []).map((key) => {
      const { wo, item } = woItemOf(ctx, key);
      item.shippingStatus = 'منقولة';
      item.shippingOrderId = id;
      item.shippingOrderDate = date;
      return {
        id: item.serialNumber,
        serialNumber: item.serialNumber,
        desc: item.desc,
        chassis: item.chassis,
        length: item.length,
        width: item.width,
        height: item.height,
        contents: s.contents,
        customerName: cust.name,
        workOrderId: wo.id,
      };
    });
    for (const extra of s.extraItems || []) {
      items.push({ id: `extra-${items.length + 1}`, desc: extra, contents: extra, customerName: cust.name });
    }
    const order = {
      id,
      date,
      destination: s.destination,
      customerName: cust.name,
      driverId: drv.id,
      driverName: drv.name,
      truckNumber: drv.truckNumber,
      driver: { id: drv.id, name: drv.name, phone: drv.phone, truckNumber: drv.truckNumber },
      items,
      attachments: [],
      issuedBy: { id: ctx.admin.id, name: ctx.admin.displayName, jobTitle: ctx.admin.jobTitle || '' },
    };
    await ctx.api.upsert('shipping_orders', [order]);
    await saveWorkOrders(ctx, s.wos || []);
    ctx.stats.shipping += 1;
  },

  async letter(ctx, s) {
    const cust = s.customer ? ctx.get(ctx.customers, s.customer, 'عميل') : null;
    const to = s.to ?? cust?.name ?? '';
    const id = await ctx.api.generateId('letter', to, s.subject);
    const blocks = s.blocks.map((b, i) => ({ id: `b${i + 1}`, ...b }));
    await ctx.api.upsert('letters', [
      {
        id,
        date: dayISO(s.day),
        to,
        customerName: cust?.name,
        customerId: cust?.id,
        subject: s.subject,
        blocks,
        isArchived: Boolean(s.archived),
        senderUserId: ctx.admin.id,
        senderName: ctx.admin.displayName,
        senderTitle: ctx.admin.jobTitle || '',
        lastUpdated: fullTimeISO(s.day),
      },
    ]);
    ctx.stats.letters += 1;
  },
};

async function markSold(ctx, lines) {
  const keys = [];
  for (const l of lines) {
    if (!l.wo) continue;
    const { item } = woItemOf(ctx, l.wo);
    item.mfgStatus = item.mfgStatus || 'جاهز';
    item.status = 'مباع';
    keys.push(l.wo);
  }
  await saveWorkOrders(ctx, keys);
}

// ---------------------------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------------------------

export async function seedDomain(domain, { baseUrl, force = false, log = console.log }) {
  const api = new Api(baseUrl);
  const ctx = new Ctx(domain, api, log);

  const { created } = await registerOrLogin(ctx);
  if (!created && !force && (await hasExistingData(ctx))) {
    log(`  ⏭  ${domain.company.name}: موجودة ولديها بيانات، تم التخطي (استخدم --force للإضافة فوقها).`);
    return { skipped: true };
  }

  await setupCompany(ctx);
  await seedUsers(ctx);
  await seedCatalog(ctx);
  await seedParties(ctx);
  await seedEstimates(ctx);

  for (const [i, step] of domain.timeline.entries()) {
    const fn = STEPS[step.type];
    if (!fn) throw new Error(`[${domain.key}] خطوة غير معروفة: ${step.type}`);
    try {
      await fn(ctx, step);
    } catch (err) {
      throw new Error(`[${domain.key}] الخطوة #${i + 1} (${step.type}${step.key ? ` ${step.key}` : ''}): ${err.message}`);
    }
  }

  return { skipped: false, stats: ctx.stats, tenant: domain.company.slug };
}
