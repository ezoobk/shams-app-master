import { seq } from '../engine.mjs';
import { ROLES } from '../roles.mjs';

/**
 * دعاية وإعلان ولوحات — مجال غير مدرج في القطاعات الجاهزة، يُشغَّل عبر "ورشة / مصنع عام"
 * مع تخصيص حقول المنتج من الإعدادات (نوع اللوحة / العرض / الارتفاع / الإضاءة).
 * يبرز: دورة سريعة جداً (أيام لا أسابيع)، مبيعات طباعة يومية بالمتر المربع حسب المقاس وبثلاث شرائح أسعار
 * (تجزئة / جملة / وكالات)، حساب آجل لوكالة معارض يُسدَّد دورياً، وتركيب لوحات لفروع متعددة بأوامر نقل منفصلة.
 */
export default {
  key: 'daw',
  industry: 'general',
  productFields: [
    { key: 'chassis', label: 'نوع اللوحة', type: 'text', enabled: true, required: true, showInPrint: true, placeholder: 'مثال: لايت بوكس / حروف بارزة / ألوكوبوند' },
    { key: 'length', label: 'العرض (سم)', type: 'number', enabled: true, required: false, showInPrint: true },
    { key: 'width', label: 'الارتفاع (سم)', type: 'number', enabled: true, required: false, showInPrint: true },
    { key: 'height', label: 'الإضاءة', type: 'text', enabled: true, required: false, showInPrint: true, placeholder: 'LED داخلية / كشافات / بدون' },
  ],
  company: {
    name: 'مؤسسة ضوء للدعاية والإعلان',
    nameEn: 'Daw Advertising & Signage',
    slug: 'demo-daw',
    address: 'طرابلس - شارع الجمهورية - مقابل البريد',
    phones: '0910090011 - 0920090022',
    email: 'print@daw-demo.ly',
    cr: '51120/ط',
    admin: { username: 'daw.owner', displayName: 'أ. مروان الطرابلسي', jobTitle: 'المدير' },
  },
  defaultTerms: 'الطباعة نقداً عند الاستلام. اللوحات: عربون 50% واعتماد التصميم قبل التنفيذ، والباقي بعد التركيب.',
  priceStep: 10,
  users: [
    { username: 'daw.design', displayName: 'نور الهدى بن حليم', jobTitle: 'مصممة واستقبال الطلبات', permissions: { ...ROLES.sales, workOrders: ['view', 'change_status'] } },
    { username: 'daw.print', displayName: 'أيمن الغرياني', jobTitle: 'فني الطباعة والتصنيع', permissions: ROLES.production },
    { username: 'daw.install', displayName: 'ناصر بوزيد', jobTitle: 'فريق التركيب', permissions: { ...ROLES.logistics, invoices: ['view', 'create', 'print'] } },
  ],

  worksOf: [
    { key: 'design', name: 'التصميم والطباعة' },
    { key: 'fab', name: 'التصنيع والتجميع' },
    { key: 'install', name: 'التركيب بالموقع' },
  ],
  masterItems: [
    { key: 'artwork', worksOf: 'design', name: 'التصميم والاعتماد' },
    { key: 'print', worksOf: 'design', name: 'الطباعة' },
    { key: 'frame', worksOf: 'fab', name: 'الهيكل والإطار' },
    { key: 'face', worksOf: 'fab', name: 'الواجهة والحروف' },
    { key: 'light', worksOf: 'fab', name: 'الإضاءة والكهرباء' },
    { key: 'mount', worksOf: 'install', name: 'التركيب والتشغيل' },
  ],
  materials: [
    { key: 'flex', name: 'بنر فليكس مطبوع', shortName: 'فليكس', unit: 'م²', unitCode: 'm2', price: 18, worksOf: ['design'],
      tiers: [{ name: 'تجزئة', price: 35 }, { name: 'جملة', price: 25 }, { name: 'وكالات', price: 20 }] },
    { key: 'vinyl', name: 'ستيكر فينيل مطبوع', shortName: 'فينيل', unit: 'م²', unitCode: 'm2', price: 22, worksOf: ['design'],
      tiers: [{ name: 'تجزئة', price: 45 }, { name: 'جملة', price: 35 }, { name: 'وكالات', price: 30 }] },
    { key: 'oneway', name: 'ستيكر ون واي فيجن (زجاج)', shortName: 'ون واي', unit: 'م²', unitCode: 'm2', price: 28, worksOf: ['design'],
      tiers: [{ name: 'تجزئة', price: 60 }, { name: 'جملة', price: 48 }] },
    { key: 'acrylic', name: 'لوح أكريليك 3 مم', shortName: 'أكريليك', unit: 'لوح', unitCode: 'sheet', price: 180, worksOf: ['fab'] },
    { key: 'acp', name: 'لوح ألوكوبوند (ACP)', shortName: 'ألوكوبوند', unit: 'لوح', unitCode: 'sheet', price: 260, worksOf: ['fab'] },
    { key: 'led', name: 'وحدات LED', shortName: 'LED', unit: 'قطعة', unitCode: 'pcs', price: 3.5, worksOf: ['fab'] },
    { key: 'psu', name: 'محول كهرباء 12 فولت', shortName: 'محول', unit: 'قطعة', unitCode: 'pcs', price: 45, worksOf: ['fab'] },
    { key: 'tube', name: 'حديد مربع 25 مم (6 م)', shortName: 'حديد 25', unit: 'قطعة', unitCode: 'pcs', price: 28, worksOf: ['fab'] },
    { key: 'spot', name: 'كشاف LED 50 واط', shortName: 'كشاف', unit: 'قطعة', unitCode: 'pcs', price: 65, worksOf: ['fab'] },
    { key: 'rollup', name: 'قاعدة رول أب 85×200', shortName: 'رول أب', unit: 'قطعة', unitCode: 'pcs', price: 55, worksOf: ['fab'],
      tiers: [{ name: 'تجزئة', price: 140 }, { name: 'جملة', price: 110 }, { name: 'وكالات', price: 95 }] },
    { key: 'designH', name: 'ساعة تصميم جرافيك', shortName: 'تصميم', unit: 'ساعة', unitCode: 'hour', price: 40, worksOf: ['design'] },
    { key: 'installH', name: 'ساعة تركيب', shortName: 'تركيب', unit: 'ساعة', unitCode: 'hour', price: 50, worksOf: ['install'] },
    { key: 'lift', name: 'رافعة سلة', shortName: 'رافعة', unit: 'ساعة', unitCode: 'hour', price: 150, worksOf: ['install'] },
  ],
  categories: [
    { key: 'fronts', name: 'واجهات محلات' },
    { key: 'lit', name: 'لوحات مضيئة' },
    { key: 'office', name: 'لوحات داخلية' },
  ],

  estimates: [
    { key: 'front', desc: 'واجهة محل ألوكوبوند مع حروف بارزة مضيئة', category: 'fronts', profit: 45,
      specs: { chassis: 'ألوكوبوند + حروف أكريليك', length: 600, width: 120, height: 'LED داخلية' },
      lines: [
        { item: 'artwork', mat: 'designH', qty: 4 }, { item: 'frame', mat: 'tube', qty: 6 }, { item: 'face', mat: 'acp', qty: 5 },
        { item: 'face', mat: 'acrylic', qty: 3 }, { item: 'light', mat: 'led', qty: 220 }, { item: 'light', mat: 'psu', qty: 3 },
        { item: 'mount', mat: 'installH', qty: 8 }, { item: 'mount', mat: 'lift', qty: 4 },
      ] },
    { key: 'lightbox', desc: 'لوحة مضيئة (لايت بوكس) 100×70 وجهين', category: 'lit', profit: 50,
      specs: { chassis: 'لايت بوكس ألمنيوم + فليكس', length: 100, width: 70, height: 'LED داخلية' },
      lines: [
        { item: 'artwork', mat: 'designH', qty: 1 }, { item: 'print', mat: 'flex', qty: 1.4 }, { item: 'frame', mat: 'tube', qty: 2 },
        { item: 'light', mat: 'led', qty: 60 }, { item: 'light', mat: 'psu', qty: 1 }, { item: 'mount', mat: 'installH', qty: 2 },
      ] },
    { key: 'cross', desc: 'علامة صيدلية مضيئة 60×60', category: 'lit', profit: 50,
      specs: { chassis: 'أكريليك أخضر', length: 60, width: 60, height: 'LED متحركة' },
      lines: [
        { item: 'face', mat: 'acrylic', qty: 1 }, { item: 'light', mat: 'led', qty: 80 }, { item: 'light', mat: 'psu', qty: 1 },
        { item: 'mount', mat: 'installH', qty: 2 },
      ] },
    { key: 'deskSign', desc: 'لافتة مكتب أكريليك 60×40', category: 'office', profit: 60,
      specs: { chassis: 'أكريليك شفاف + فينيل', length: 60, width: 40, height: 'بدون' },
      lines: [{ item: 'artwork', mat: 'designH', qty: 0.5 }, { item: 'face', mat: 'acrylic', qty: 0.25 }, { item: 'print', mat: 'vinyl', qty: 0.3 }] },
  ],

  customers: [
    { key: 'pharmacy', name: 'صيدلية الشفاء', phone: '0913311224', notes: 'سوق الجمعة - بجوار المصرف' },
    { key: 'restaurant', name: 'مطعم أطياف الشام', phone: '0924455112', notes: 'جرابة - افتتاح قريب' },
    { key: 'chain', name: 'سلسلة أسواق المختار', phone: '0213345566', notes: '3 فروع: قرقارش، الظهرة، تاجوراء' },
    { key: 'agency', name: 'شركة مدى لتنظيم المعارض', phone: '0915566442', notes: 'وكالة - أسعار الوكالات، تسوية كل أسبوعين', openingBalance: 3200 },
    { key: 'clinic', name: 'عيادات الياسمين لطب الأسنان', phone: '0927788221', notes: 'بانتظار اعتماد التصميم' },
    { key: 'school', name: 'مدارس المنارة الخاصة', phone: '0213380090', notes: 'حفلات التخرج والفعاليات' },
    { key: 'walkin', name: 'زبون نقدي', notes: 'طباعة الكاونتر' },
  ],
  suppliers: [
    { key: 'inks', name: 'شركة الألوان لمستلزمات الطباعة الرقمية', phone: '0213620011', address: 'طرابلس - الدهماني', notes: 'فليكس، فينيل، أحبار' },
    { key: 'facades', name: 'مؤسسة الواجهات الحديثة', phone: '0918822004', address: 'طرابلس - طريق المطار', notes: 'ألوكوبوند وأكريليك', openingBalance: 4800 },
    { key: 'lights', name: 'محلات الإضاءة الذكية', phone: '0925500112', address: 'طرابلس - شارع الرشيد' },
  ],
  drivers: [{ key: 'van', name: 'ناصر بوزيد', phone: '0912280033', truckNumber: '5-772211', license: 'L-990012' }],
  accounts: [
    { key: 'rent', name: 'إيجار المحل والمشغل', kind: 'expense' },
    { key: 'printer', name: 'صيانة ماكينة الطباعة', kind: 'expense' },
    { key: 'software', name: 'اشتراكات برامج التصميم', kind: 'expense' },
  ],

  timeline: [
    { type: 'purchase', key: 'p1', day: 60, supplier: 'inks', invoiceNumber: 'CL-3301',
      items: [{ mat: 'flex', qty: 300, price: 15 }, { mat: 'vinyl', qty: 150, price: 19 }, { mat: 'oneway', qty: 50, price: 25 }, { name: 'أحبار طباعة (طقم 4 ألوان)', qty: 2, price: 650, unit: 'طقم' }] },
    { type: 'supplierPayment', day: 60, supplier: 'inks', purchase: 'p1', method: 'cash' },
    { type: 'purchase', key: 'p2', day: 58, supplier: 'facades', invoiceNumber: 'MF-220', items: [{ mat: 'acp', qty: 20, price: 245 }, { mat: 'acrylic', qty: 15, price: 170 }] },
    { type: 'purchase', key: 'p3', day: 58, supplier: 'lights', invoiceNumber: '8812', items: [{ mat: 'led', qty: 1500, price: 3 }, { mat: 'psu', qty: 20, price: 40 }, { mat: 'spot', qty: 10, price: 58 }, { mat: 'rollup', qty: 20, price: 50 }] },
    { type: 'supplierPayment', day: 58, supplier: 'lights', purchase: 'p3', method: 'cash' },
    { type: 'voucher', day: 57, account: 'rent', category: 'إيجار', amount: 2800, notes: 'إيجار الشهر' },
    { type: 'voucher', day: 56, account: 'software', category: 'اتصالات وإنترنت', amount: 380, method: 'card', notes: 'اشتراك سنوي لبرنامج التصميم' },

    // ── الوكالة: طلبات طباعة متكررة بسعر الوكالات على الحساب، تسوية دورية ──
    { type: 'final', key: 'ag1', day: 52, customer: 'agency', notes: 'معرض البناء الدولي - جناح 4',
      lines: [{ mat: 'flex', tier: 'وكالات', dimensions: [{ width: 500, height: 300, count: 4, label: 'خلفيات الأجنحة' }, { width: 300, height: 100, count: 6, label: 'لافتات' }] }, { mat: 'rollup', qty: 10, tier: 'وكالات' }] },
    { type: 'final', key: 'ag2', day: 38, customer: 'agency', notes: 'مؤتمر الصحة - فندق المهاري',
      lines: [{ mat: 'flex', tier: 'وكالات', dimensions: [{ width: 600, height: 300, count: 2 }] }, { mat: 'vinyl', tier: 'وكالات', dimensions: [{ width: 100, height: 100, count: 12, label: 'ملصقات أرضية' }] }, { mat: 'rollup', qty: 6, tier: 'وكالات' }] },
    { type: 'receipt', day: 36, customer: 'agency', amount: 4000, method: 'bank_transfer', reference: 'تحويل 44012', autoAllocate: true, notes: 'تسوية نصف شهرية' },
    { type: 'final', key: 'ag3', day: 22, customer: 'agency', notes: 'معرض الكتاب',
      lines: [{ mat: 'flex', tier: 'وكالات', dimensions: [{ width: 400, height: 250, count: 8 }] }] },
    { type: 'receipt', day: 20, customer: 'agency', amount: 3500, method: 'bank_transfer', reference: 'تحويل 44190', autoAllocate: true, notes: 'تسوية نصف شهرية' },
    { type: 'final', key: 'ag4', day: 6, customer: 'agency', notes: 'ملتقى رواد الأعمال',
      lines: [{ mat: 'rollup', qty: 8, tier: 'وكالات' }, { mat: 'oneway', tier: 'جملة', dimensions: [{ width: 200, height: 150, count: 3 }] }] },

    // ── صيدلية: علامة + لايت بوكس، تنفيذ خلال 5 أيام ──────────────────────────
    { type: 'proforma', key: 'phP', day: 47, customer: 'pharmacy', lines: [{ estimate: 'cross', qty: 1 }, { estimate: 'lightbox', qty: 1 }] },
    { type: 'receipt', day: 47, customer: 'pharmacy', ofInvoice: 'phP', share: 0.5, method: 'cash', notes: 'عربون + اعتماد التصميم' },
    { type: 'workOrdersFromProforma', day: 46, proforma: 'phP', prefix: 'ph-' },
    { type: 'progress', day: 44, wo: seq('ph-', 1, 2), sections: 1, by: 'أيمن الغرياني' },
    { type: 'progress', day: 42, wo: seq('ph-', 1, 2), sections: 'all', by: 'ناصر بوزيد' },
    { type: 'convert', key: 'phF', day: 42, proforma: 'phP', wos: seq('ph-', 1, 2) },
    { type: 'shipping', key: 'phS', day: 42, customer: 'pharmacy', driver: 'van', destination: 'سوق الجمعة - صيدلية الشفاء', wos: seq('ph-', 1, 2), contents: 'تركيب وتشغيل' },
    { type: 'receipt', day: 41, customer: 'pharmacy', invoice: 'phF', rest: true, method: 'cash' },

    // ── مطعم: واجهة كاملة + ون واي على الزجاج ───────────────────────────────
    { type: 'proforma', key: 'rsP', day: 30, customer: 'restaurant', discount: { type: 'fixed', value: 300 },
      lines: [{ estimate: 'front', qty: 1 }, { mat: 'oneway', tier: 'تجزئة', dimensions: [{ width: 250, height: 220, count: 2, label: 'زجاج المدخل' }] }, { mat: 'spot', qty: 4, price: 120 }] },
    { type: 'receipt', day: 29, customer: 'restaurant', ofInvoice: 'rsP', share: 0.5, method: 'cash', notes: 'عربون' },
    { type: 'workOrdersFromProforma', day: 28, proforma: 'rsP', prefix: 'rs-' },
    { type: 'progress', day: 24, wo: 'rs-1', sections: 2, by: 'أيمن الغرياني' },
    { type: 'progress', day: 19, wo: 'rs-1', sections: 'all', by: 'ناصر بوزيد' },
    { type: 'convert', key: 'rsF', day: 19, proforma: 'rsP', wos: ['rs-1'], includeOtherLines: true },
    { type: 'shipping', key: 'rsS', day: 19, customer: 'restaurant', driver: 'van', destination: 'جرابة - مطعم أطياف الشام', wos: ['rs-1'], contents: 'واجهة + حروف', extraItems: ['ستيكر ون واي للزجاج', '4 كشافات'] },
    { type: 'receipt', day: 16, customer: 'restaurant', invoice: 'rsF', amount: 2000, method: 'cash', notes: 'دفعة بعد الافتتاح' },
    { type: 'voucher', day: 27, account: 'rent', category: 'إيجار', amount: 2800, notes: 'إيجار الشهر' },
    { type: 'voucher', day: 25, account: 'printer', category: 'صيانة وإصلاح', amount: 900, notes: 'تغيير رأس الطباعة' },
    { type: 'supplierPayment', day: 24, supplier: 'facades', amount: 6000, method: 'bank_transfer', reference: 'تحويل 7712', autoAllocate: true },

    // ── سلسلة أسواق: 3 لايت بوكس لثلاثة فروع، تركيب فرع بفرع ─────────────────
    { type: 'proforma', key: 'chP', day: 14, customer: 'chain', notes: 'لوحة موحدة للفروع حسب الهوية', lines: [{ estimate: 'lightbox', qty: 3, price: 1100 }] },
    { type: 'receipt', day: 14, customer: 'chain', ofInvoice: 'chP', share: 0.5, method: 'bank_transfer', reference: 'تحويل 10021' },
    { type: 'workOrdersFromProforma', day: 13, proforma: 'chP', prefix: 'ch-' },
    { type: 'progress', day: 9, wo: seq('ch-', 1, 3), sections: 2 },
    { type: 'progress', day: 7, wo: ['ch-1', 'ch-2'], sections: 'all' },
    { type: 'convert', key: 'chF1', day: 7, proforma: 'chP', wos: ['ch-1', 'ch-2'] },
    { type: 'shipping', key: 'chS1', day: 7, customer: 'chain', driver: 'van', destination: 'فرع قرقارش', wos: ['ch-1'], contents: 'لايت بوكس + تركيب' },
    { type: 'shipping', key: 'chS2', day: 6, customer: 'chain', driver: 'van', destination: 'فرع الظهرة', wos: ['ch-2'], contents: 'لايت بوكس + تركيب' },

    // ── عرض بانتظار اعتماد التصميم ────────────────────────────────────────────
    { type: 'proforma', key: 'clP', day: 4, customer: 'clinic', notes: 'بانتظار اعتماد التصميم النهائي من الإدارة', lines: [{ estimate: 'front', qty: 1, specs: { length: 450 } }, { estimate: 'deskSign', qty: 6 }] },
    { type: 'letter', day: 4, customer: 'clinic', subject: 'نماذج التصميم المقترحة للواجهة',
      blocks: [
        { type: 'text', content: 'نرفق لكم ثلاثة نماذج تصميم للواجهة ولافتات العيادات الداخلية، نأمل اختيار أحدها أو إبداء ملاحظاتكم لنبدأ التنفيذ.' },
        { type: 'list', content: ['النموذج (أ): حروف بارزة بيضاء على خلفية فيروزية.', 'النموذج (ب): شعار مضيء مع حروف معدنية.', 'النموذج (ج): لايت بوكس كامل بعرض الواجهة.'] },
      ] },

    // ── الكاونتر اليومي: طباعة بالمتر حسب المقاس بسعر التجزئة / الجملة ────────
    { type: 'final', key: 'w1', day: 33, customer: 'walkin', lines: [{ mat: 'flex', tier: 'تجزئة', dimensions: [{ width: 300, height: 100, count: 1, label: 'تهنئة نجاح' }] }] },
    { type: 'receipt', day: 33, customer: 'walkin', invoice: 'w1', method: 'cash' },
    { type: 'final', key: 'w2', day: 26, customer: 'walkin', lines: [{ mat: 'vinyl', tier: 'تجزئة', dimensions: [{ width: 120, height: 80, count: 2 }] }, { mat: 'rollup', qty: 1, tier: 'تجزئة' }] },
    { type: 'receipt', day: 26, customer: 'walkin', invoice: 'w2', method: 'card' },
    { type: 'final', key: 'sc1', day: 17, customer: 'school', notes: 'حفل التخرج', lines: [{ mat: 'flex', tier: 'جملة', dimensions: [{ width: 600, height: 300, count: 1 }, { width: 200, height: 80, count: 10 }] }, { mat: 'rollup', qty: 4, tier: 'جملة' }] },
    { type: 'receipt', day: 15, customer: 'school', invoice: 'sc1', method: 'cheque', reference: 'صك 3390' },
    { type: 'final', key: 'w3', day: 11, customer: 'walkin', lines: [{ mat: 'flex', tier: 'تجزئة', dimensions: [{ width: 200, height: 100, count: 3 }] }] },
    { type: 'receipt', day: 11, customer: 'walkin', invoice: 'w3', method: 'cash' },
    { type: 'final', key: 'w4', day: 2, customer: 'walkin', lines: [{ mat: 'oneway', tier: 'تجزئة', dimensions: [{ width: 180, height: 120, count: 1 }] }, { mat: 'designH', qty: 1, price: 60 }] },
    { type: 'receipt', day: 2, customer: 'walkin', invoice: 'w4', method: 'cash' },
    { type: 'final', key: 'w5', day: 0, customer: 'walkin', lines: [{ mat: 'flex', tier: 'تجزئة', dimensions: [{ width: 400, height: 120, count: 1, label: 'افتتاح محل' }] }] },
    { type: 'receipt', day: 0, customer: 'walkin', invoice: 'w5', method: 'cash' },
  ],
};
