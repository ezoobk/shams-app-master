import { seq } from '../engine.mjs';
import { ROLES } from '../roles.mjs';

/**
 * ألمنيوم وزجاج — ورشة تصنيع وتركيب نوافذ وأبواب وواجهات.
 * الدورة: معاينة وأخذ مقاسات ← فاتورة مبدئية ← عربون ← أوامر تصنيع لكل قطعة ← تركيب بالموقع ← فاتورة نهائية ← تحصيل.
 */
export default {
  key: 'alwaha',
  industry: 'aluminum',
  company: {
    name: 'مؤسسة الواحة للألمنيوم والزجاج',
    nameEn: 'Al-Waha Aluminum & Glass',
    slug: 'demo-alwaha',
    address: 'طرابلس - طريق المطار - بجوار جامع الفرجاني',
    phones: '0912345600 - 0923456700',
    email: 'info@alwaha-demo.ly',
    cr: '12345/ط',
    admin: { username: 'alwaha.owner', displayName: 'م. علي الورفلي', jobTitle: 'صاحب المؤسسة' },
  },
  defaultTerms: 'عربون 50% عند الاعتماد، والباقي عند التركيب. ضمان سنة على الإكسسوارات وخمس سنوات على القطاعات.',
  priceStep: 10,
  users: [
    { username: 'alwaha.sales', displayName: 'سارة بن عمران', jobTitle: 'مبيعات ومعاينات', permissions: ROLES.sales },
    { username: 'alwaha.workshop', displayName: 'محمد الككلي', jobTitle: 'مشرف الورشة', permissions: ROLES.production },
    { username: 'alwaha.acc', displayName: 'أ. فاطمة الزنتاني', jobTitle: 'محاسبة', permissions: ROLES.accountant },
  ],

  worksOf: [
    { key: 'cut', name: 'القص والتجميع' },
    { key: 'glass', name: 'تركيب الزجاج' },
    { key: 'site', name: 'التركيب بالموقع' },
  ],
  masterItems: [
    { key: 'frame', worksOf: 'cut', name: 'الإطار والضلف' },
    { key: 'acc', worksOf: 'cut', name: 'الإكسسوارات والأقفال' },
    { key: 'glazing', worksOf: 'glass', name: 'التزجيج والجوانات' },
    { key: 'install', worksOf: 'site', name: 'التركيب والسيليكون' },
  ],
  materials: [
    { key: 'prof_slide', name: 'قطاع سحاب 4500 تركي', shortName: 'قطاع سحاب', unit: 'متر', unitCode: 'm', price: 38, worksOf: ['cut'],
      tiers: [{ name: 'عادي', price: 38 }, { name: 'حراري (Thermal)', price: 62 }] },
    { key: 'prof_hinge', name: 'قطاع مفصلي أوروبي', shortName: 'قطاع مفصلي', unit: 'متر', unitCode: 'm', price: 45, worksOf: ['cut'] },
    { key: 'prof_facade', name: 'قطاع واجهات كرتن وول', shortName: 'قطاع واجهات', unit: 'متر', unitCode: 'm', price: 70, worksOf: ['cut'] },
    { key: 'glass6', name: 'زجاج 6 مم', shortName: 'زجاج 6مم', unit: 'م²', unitCode: 'm2', price: 75, worksOf: ['glass'],
      tiers: [{ name: 'شفاف', price: 75 }, { name: 'عاكس', price: 95 }, { name: 'مقسّى (سيكوريت)', price: 140 }] },
    { key: 'glass_dbl', name: 'زجاج مزدوج 6+12+6', shortName: 'زجاج دبل', unit: 'م²', unitCode: 'm2', price: 210, worksOf: ['glass'] },
    { key: 'rubber', name: 'جوانات مطاط', shortName: 'جوانات', unit: 'متر', unitCode: 'm', price: 3.5, worksOf: ['glass'] },
    { key: 'acc_slide', name: 'إكسسوار سحاب (عجلات + قفل)', shortName: 'إكسسوار سحاب', unit: 'طقم', unitCode: 'set', price: 55, worksOf: ['cut'] },
    { key: 'acc_hinge', name: 'إكسسوار مفصلي (مفصلات + مقبض)', shortName: 'إكسسوار مفصلي', unit: 'طقم', unitCode: 'set', price: 85, worksOf: ['cut'] },
    { key: 'silicone', name: 'سيليكون شفاف', shortName: 'سيليكون', unit: 'علبة', unitCode: 'box', price: 12, worksOf: ['site'] },
    { key: 'screws', name: 'براغي وفيشر', shortName: 'براغي', unit: 'علبة', unitCode: 'box', price: 18, worksOf: ['site'] },
    { key: 'labor', name: 'مصنعية تركيب', shortName: 'تركيب', unit: 'م²', unitCode: 'm2', price: 35, worksOf: ['site'] },
    // Composite (kit): one m² of ready sliding window, priced from its parts.
    { key: 'win_kit', name: 'شباك سحاب جاهز (للمتر المربع)', shortName: 'شباك/م²', unit: 'م²', unitCode: 'm2', worksOf: ['cut', 'glass'],
      kit: { yieldQty: 1, components: [{ mat: 'prof_slide', qty: 4.5 }, { mat: 'glass6', qty: 1 }, { mat: 'rubber', qty: 4 }, { mat: 'acc_slide', qty: 0.5 }] },
      tiers: [{ name: 'أفراد', price: 450 }, { name: 'مقاولين', price: 390 }] },
    { key: 'facade_kit', name: 'واجهة كرتن وول (للمتر المربع)', shortName: 'واجهة/م²', unit: 'م²', unitCode: 'm2', worksOf: ['cut', 'glass', 'site'],
      kit: { yieldQty: 1, components: [{ mat: 'prof_facade', qty: 3.5 }, { mat: 'glass_dbl', qty: 1 }, { mat: 'rubber', qty: 4 }, { mat: 'labor', qty: 1 }] } },
  ],
  categories: [
    { key: 'win', name: 'نوافذ' },
    { key: 'door', name: 'أبواب' },
    { key: 'facade', name: 'واجهات' },
    { key: 'shower', name: 'كبائن استحمام' },
  ],

  estimates: [
    { key: 'win120', desc: 'شباك سحاب 120×120', category: 'win', profit: 35,
      specs: { chassis: 'سحاب 4500', length: 120, width: 120, height: 'أبيض - زجاج 6 مم شفاف' },
      lines: [
        { item: 'frame', mat: 'prof_slide', qty: 5.2 }, { item: 'acc', mat: 'acc_slide', qty: 1 },
        { item: 'glazing', mat: 'glass6', qty: 1.44 }, { item: 'glazing', mat: 'rubber', qty: 5 },
        { item: 'install', mat: 'silicone', qty: 1 }, { item: 'install', mat: 'screws', qty: 0.5 }, { item: 'install', mat: 'labor', qty: 1.44 },
      ] },
    { key: 'win150t', desc: 'شباك سحاب حراري 150×140 زجاج مزدوج', category: 'win', profit: 35,
      specs: { chassis: 'سحاب حراري', length: 150, width: 140, height: 'بني خشبي - زجاج مزدوج' },
      lines: [
        { item: 'frame', mat: 'prof_slide', qty: 6, price: 62 }, { item: 'acc', mat: 'acc_slide', qty: 1 },
        { item: 'glazing', mat: 'glass_dbl', qty: 2.1 }, { item: 'glazing', mat: 'rubber', qty: 6 },
        { item: 'install', mat: 'silicone', qty: 1 }, { item: 'install', mat: 'labor', qty: 2.1 },
      ] },
    { key: 'kitchen80', desc: 'شباك مطبخ مفصلي 80×100', category: 'win', profit: 35,
      specs: { chassis: 'مفصلي', length: 80, width: 100, height: 'أبيض - زجاج شفاف' },
      lines: [
        { item: 'frame', mat: 'prof_hinge', qty: 3.8 }, { item: 'acc', mat: 'acc_hinge', qty: 1 },
        { item: 'glazing', mat: 'glass6', qty: 0.8 }, { item: 'glazing', mat: 'rubber', qty: 4 },
        { item: 'install', mat: 'labor', qty: 0.8 },
      ] },
    { key: 'door100', desc: 'باب ألمنيوم مفصلي 100×220', category: 'door', profit: 40,
      specs: { chassis: 'مفصلي أوروبي', length: 100, width: 220, height: 'رمادي - زجاج سيكوريت' },
      lines: [
        { item: 'frame', mat: 'prof_hinge', qty: 7 }, { item: 'acc', mat: 'acc_hinge', qty: 1 },
        { item: 'glazing', mat: 'glass6', qty: 1.4, price: 140 }, { item: 'glazing', mat: 'rubber', qty: 7 },
        { item: 'install', mat: 'silicone', qty: 1 }, { item: 'install', mat: 'labor', qty: 2.2 },
      ] },
    { key: 'shower', desc: 'كابينة استحمام سيكوريت 90×90×190', category: 'shower', profit: 45,
      specs: { chassis: 'زاوية - مفصلي', length: 90, width: 190, height: 'زجاج سيكوريت 8 مم شفاف' },
      lines: [
        { item: 'glazing', mat: 'glass6', qty: 3.4, price: 140 }, { item: 'acc', mat: 'acc_hinge', qty: 1 },
        { item: 'install', mat: 'silicone', qty: 2 }, { item: 'install', mat: 'labor', qty: 3.4 },
      ] },
  ],

  customers: [
    { key: 'villa', name: 'م. هادي الترهوني', phone: '0912345671', notes: 'فيلا - جنزور الشرقية. يفضّل التواصل مساءً.' },
    { key: 'clinic', name: 'مصحة الرحمة التخصصية', phone: '0213334455', notes: 'واجهة المبنى الرئيسي - التواصل مع إدارة المشتريات' },
    { key: 'contractor', name: 'شركة الإعمار الحديث للمقاولات', phone: '0915556677', notes: 'عميل جملة - أسعار المقاولين', openingBalance: 4500 },
    { key: 'salma', name: 'السيدة سلمى القماطي', phone: '0926667788', notes: 'شقة - حي الأندلس' },
    { key: 'cafe', name: 'مقهى ركن القهوة', phone: '0947778899', notes: 'قرقارش - فرع جديد' },
    { key: 'walkin', name: 'عميل نقدي', notes: 'مبيعات الكاونتر اليومية (قص زجاج وقطع غيار)' },
  ],
  suppliers: [
    { key: 'alum', name: 'شركة الخليج لتوريد الألمنيوم', phone: '0213601122', address: 'طرابلس - السواني', openingBalance: 12000, notes: 'آجل 60 يوم' },
    { key: 'glass', name: 'مصنع الزجاج الوطني', phone: '0512623344', address: 'مصراتة - المنطقة الصناعية' },
    { key: 'acc', name: 'محلات النور للإكسسوارات', phone: '0918889900', address: 'طرابلس - سوق الثلاثاء' },
  ],
  drivers: [{ key: 'hussein', name: 'حسين بالقاسم', phone: '0925554433', truckNumber: '5-123456', license: 'L-778812' }],
  accounts: [
    { key: 'rent', name: 'إيجار الورشة', kind: 'expense', notes: 'يُدفع شهرياً للمالك' },
    { key: 'van', name: 'سيارة النقل - وقود وصيانة', kind: 'expense' },
  ],

  timeline: [
    // ── بداية الموسم: تموين المخزن ─────────────────────────────────────────────
    { type: 'purchase', key: 'p1', day: 88, supplier: 'alum', invoiceNumber: 'KH-5512', notes: 'آجل',
      items: [{ mat: 'prof_slide', qty: 600, price: 34 }, { mat: 'prof_hinge', qty: 300, price: 41 }, { mat: 'prof_facade', qty: 200, price: 66 }] },
    { type: 'purchase', key: 'p2', day: 87, supplier: 'glass', invoiceNumber: 'NG-2290',
      items: [{ mat: 'glass6', qty: 120, price: 68 }, { mat: 'glass_dbl', qty: 60, price: 195 }] },
    { type: 'supplierPayment', day: 87, supplier: 'glass', purchase: 'p2', method: 'bank_transfer', reference: 'تحويل 4471' },
    { type: 'purchase', key: 'p3', day: 86, supplier: 'acc', invoiceNumber: '3381',
      items: [{ mat: 'acc_slide', qty: 40, price: 50 }, { mat: 'acc_hinge', qty: 25, price: 80 }, { mat: 'rubber', qty: 1000, price: 3 }, { mat: 'silicone', qty: 48, price: 10 }, { mat: 'screws', qty: 30, price: 15 }] },
    { type: 'supplierPayment', day: 86, supplier: 'acc', purchase: 'p3', method: 'cash' },
    { type: 'voucher', day: 85, account: 'rent', category: 'إيجار', amount: 3500, notes: 'إيجار الورشة - الشهر الأول' },

    // ── مشروع الفيلا: 16 قطعة، عربون 50%، تصنيع على دفعتين، تركيب وتحصيل ──────
    { type: 'proforma', key: 'villaP', day: 80, customer: 'villa', notes: 'حسب المقاسات المأخوذة بالموقع - المعاينة بواسطة سارة',
      discount: { type: 'fixed', value: 1000 },
      lines: [{ estimate: 'win120', qty: 8 }, { estimate: 'win150t', qty: 4 }, { estimate: 'door100', qty: 2 }, { estimate: 'shower', qty: 2 }] },
    { type: 'receipt', day: 79, customer: 'villa', ofInvoice: 'villaP', share: 0.5, method: 'bank_transfer', reference: 'مصرف الجمهورية 99812', notes: 'عربون 50%' },
    { type: 'workOrdersFromProforma', day: 78, proforma: 'villaP', prefix: 'villa-' },
    { type: 'progress', day: 72, wo: seq('villa-', 1, 8), sections: 1, by: 'محمد الككلي' },
    { type: 'progress', day: 66, wo: seq('villa-', 1, 8), sections: 'all', by: 'محمد الككلي' },
    { type: 'progress', day: 66, wo: seq('villa-', 9, 16), sections: 1, by: 'محمد الككلي' },
    { type: 'voucher', day: 64, account: 'van', category: 'وقود ومواصلات', amount: 180, notes: 'وقود + زيت' },
    { type: 'progress', day: 61, wo: seq('villa-', 9, 16), sections: 'all', by: 'محمد الككلي' },
    { type: 'shipping', key: 'villaS', day: 60, customer: 'villa', driver: 'hussein', destination: 'جنزور الشرقية - فيلا الترهوني', wos: seq('villa-', 1, 16), contents: 'نوافذ وأبواب للتركيب' },
    { type: 'convert', key: 'villaF', day: 58, proforma: 'villaP', wos: seq('villa-', 1, 16) },
    { type: 'supplierPayment', day: 57, supplier: 'alum', amount: 10000, method: 'bank_transfer', reference: 'تحويل 5120', notes: 'دفعة من الحساب' },
    { type: 'voucher', day: 55, account: 'rent', category: 'إيجار', amount: 3500, notes: 'إيجار الورشة - الشهر الثاني' },
    { type: 'receipt', day: 50, customer: 'villa', invoice: 'villaF', ofInvoice: 'villaF', share: 0.3, method: 'cheque', reference: 'صك 00123', notes: 'دفعة بعد التركيب' },
    { type: 'letter', day: 45, customer: 'villa', subject: 'شهادة ضمان أعمال الألمنيوم',
      blocks: [
        { type: 'text', content: 'نفيدكم بأنه تم الانتهاء من تركيب جميع أعمال الألمنيوم والزجاج بالفيلا الخاصة بكم، وتشمل الأعمال المبيّنة أدناه:' },
        { type: 'table', content: { headers: ['البند', 'الكمية', 'مدة الضمان'], rows: [['شبابيك سحاب 120×120', '8', '5 سنوات'], ['شبابيك حرارية 150×140', '4', '5 سنوات'], ['أبواب مفصلية', '2', '5 سنوات'], ['كبائن استحمام', '2', 'سنة']] } },
        { type: 'list', content: ['الضمان لا يشمل الكسر الناتج عن سوء الاستخدام.', 'الإكسسوارات مضمونة لمدة سنة من تاريخ التركيب.'] },
      ] },

    // ── مصحة: واجهة كرتن وول بالمتر المربع (مواد وخدمات بدون أوامر تصنيع) ──────
    { type: 'letter', day: 70, customer: 'clinic', subject: 'عرض فني - واجهة المبنى الرئيسي',
      blocks: [
        { type: 'text', content: 'بالإشارة إلى زيارتنا للموقع، نتقدم لكم بالعرض الفني لواجهة كرتن وول بالمواصفات التالية:' },
        { type: 'list', content: ['قطاعات واجهات معزولة حرارياً.', 'زجاج مزدوج 6+12+6 عاكس.', 'مدة التنفيذ 25 يوم عمل من تاريخ استلام العربون.'] },
      ] },
    { type: 'proforma', key: 'clinicP', day: 69, customer: 'clinic', notes: 'الواجهة الأمامية + الجانبية',
      lines: [
        { mat: 'facade_kit', price: 520, dimensions: [{ width: 800, height: 400, count: 1, label: 'الواجهة الأمامية' }, { width: 600, height: 400, count: 1, label: 'الواجهة الجانبية' }] },
        { custom: 'سقالات ورافعة سلة طوال فترة التركيب', price: 1500 },
      ] },
    { type: 'receipt', day: 68, customer: 'clinic', ofInvoice: 'clinicP', share: 0.4, method: 'cheque', reference: 'صك مصرف الوحدة 7781', notes: 'عربون 40%' },
    { type: 'convert', key: 'clinicF', day: 40, proforma: 'clinicP', includeOtherLines: true },
    { type: 'receipt', day: 38, customer: 'clinic', invoice: 'clinicF', ofInvoice: 'clinicF', share: 0.4, method: 'cheque', reference: 'صك 7802' },
    { type: 'voucher', day: 40, category: 'كهرباء ومياه', partyName: 'الشركة العامة للكهرباء', amount: 420, notes: 'فاتورة كهرباء الورشة' },

    // ── مقاول: شبابيك جاهزة بالمتر المربع بسعر المقاولين ─────────────────────
    { type: 'proforma', key: 'contP', day: 55, customer: 'contractor', notes: 'عمارة 4 أدوار - حي النوفليين',
      lines: [{ mat: 'win_kit', tier: 'مقاولين', dimensions: [{ width: 120, height: 120, count: 20, label: 'غرف' }, { width: 80, height: 100, count: 10, label: 'مطابخ' }] }] },
    { type: 'convert', key: 'contF', day: 30, proforma: 'contP', includeOtherLines: true },
    { type: 'receipt', day: 20, customer: 'contractor', amount: 9000, method: 'bank_transfer', reference: 'تحويل 66120', notes: 'دفعة على الحساب', autoAllocate: true },
    { type: 'voucher', day: 25, account: 'rent', category: 'إيجار', amount: 3500, notes: 'إيجار الورشة - الشهر الثالث' },
    { type: 'purchase', key: 'p4', day: 45, supplier: 'glass', invoiceNumber: 'NG-2417', items: [{ mat: 'glass6', qty: 80, price: 70 }, { mat: 'glass_dbl', qty: 40, price: 198 }] },
    { type: 'supplierPayment', day: 44, supplier: 'glass', purchase: 'p4', method: 'bank_transfer', reference: 'تحويل 4520' },

    // ── شقة: طلب صغير، مكتمل، والباقي ذمّة على العميلة ───────────────────────
    { type: 'proforma', key: 'salmaP', day: 35, customer: 'salma', lines: [{ estimate: 'kitchen80', qty: 1 }, { estimate: 'win120', qty: 2 }] },
    { type: 'receipt', day: 34, customer: 'salma', amount: 1000, method: 'cash', notes: 'عربون' },
    { type: 'workOrdersFromProforma', day: 33, proforma: 'salmaP', prefix: 'salma-' },
    { type: 'progress', day: 25, wo: ['salma-1', 'salma-2'], sections: 'all' },
    { type: 'progress', day: 25, wo: 'salma-3', sections: 2 },
    { type: 'progress', day: 12, wo: 'salma-3', sections: 'all' },
    { type: 'convert', key: 'salmaF', day: 10, proforma: 'salmaP', wos: seq('salma-', 1, 3) },
    { type: 'shipping', key: 'salmaS', day: 9, customer: 'salma', driver: 'hussein', destination: 'حي الأندلس - عمارة 12 - الدور 3', wos: seq('salma-', 1, 3), contents: 'شبابيك للتركيب' },

    // ── إنتاج للمخزن: شباكان جاهزان للبيع المباشر ─────────────────────────────
    { type: 'workOrder', key: 'stock-1', day: 20, estimate: 'win120', notes: 'إنتاج للمخزن (مقاس قياسي)' },
    { type: 'workOrder', key: 'stock-2', day: 20, estimate: 'win120', notes: 'إنتاج للمخزن (مقاس قياسي)' },
    { type: 'progress', day: 14, wo: ['stock-1', 'stock-2'], sections: 'all' },
    { type: 'supplierPayment', day: 15, supplier: 'alum', amount: 8000, method: 'bank_transfer', reference: 'تحويل 5298', notes: 'دفعة من الحساب' },

    // ── مبيعات الكاونتر اليومية: قص زجاج حسب المقاس ─────────────────────────
    { type: 'final', key: 'w1', day: 15, customer: 'walkin', lines: [{ mat: 'glass6', tier: 'عاكس', dimensions: [{ width: 90, height: 60, count: 4 }] }, { mat: 'silicone', qty: 2, price: 18 }] },
    { type: 'receipt', day: 15, customer: 'walkin', invoice: 'w1', method: 'cash' },
    { type: 'final', key: 'w2', day: 5, customer: 'walkin', lines: [{ mat: 'glass6', tier: 'مقسّى (سيكوريت)', dimensions: [{ width: 70, height: 180, count: 1, label: 'باب حمام' }] }, { mat: 'acc_hinge', qty: 1, price: 120 }] },
    { type: 'receipt', day: 5, customer: 'walkin', invoice: 'w2', method: 'card' },
    { type: 'final', key: 'w3', day: 1, customer: 'walkin', lines: [{ wo: 'stock-1', price: 980 }] },
    { type: 'receipt', day: 1, customer: 'walkin', invoice: 'w3', method: 'cash' },

    // ── مقهى: طلب قيد التصنيع الآن ───────────────────────────────────────────
    { type: 'proforma', key: 'cafeP', day: 8, customer: 'cafe', notes: 'واجهة زجاجية + باب دخول',
      lines: [{ estimate: 'door100', qty: 1 }, { mat: 'facade_kit', price: 540, dimensions: [{ width: 400, height: 300, count: 1 }] }] },
    { type: 'receipt', day: 7, customer: 'cafe', ofInvoice: 'cafeP', share: 0.5, method: 'cash', notes: 'عربون 50%' },
    { type: 'workOrdersFromProforma', day: 6, proforma: 'cafeP', prefix: 'cafe-' },
    { type: 'progress', day: 2, wo: 'cafe-1', sections: 1 },
    { type: 'voucher', day: 3, account: 'van', category: 'وقود ومواصلات', amount: 150, notes: 'وقود' },
  ],
};
