import { seq } from '../engine.mjs';
import { ROLES } from '../roles.mjs';

/**
 * حدادة وهياكل معدنية — مصنع هناجر وبوابات وحمايات.
 * يبرز: مشاريع طويلة متعددة المراحل، مشتريات حديد ثقيلة بالآجل مع سداد جزئي للمورد،
 * نقل الهياكل بشاحنات ومقطورات، مراسلات رسمية (إشعار بدء أعمال، محضر استلام، عرض سعر لجهة عامة)،
 * وإيراد عام من بيع الخردة.
 */
export default {
  key: 'steel',
  industry: 'blacksmith',
  company: {
    name: 'مصنع الصلب الحديث للهياكل المعدنية',
    nameEn: 'Modern Steel Structures Factory',
    slug: 'demo-steel',
    address: 'بنغازي - المنطقة الصناعية الهواري',
    phones: '0612245500 - 0914450066',
    email: 'projects@modernsteel-demo.ly',
    cr: '20871/ب',
    admin: { username: 'steel.owner', displayName: 'م. عادل البرعصي', jobTitle: 'المدير العام' },
  },
  defaultTerms: 'دفعة مقدمة 40%، و40% عند توريد الهيكل للموقع، و20% بعد الاستلام النهائي. الأسعار تشمل الدهان والتركيب ما لم يُذكر خلاف ذلك.',
  priceStep: 100,
  users: [
    { username: 'steel.eng', displayName: 'م. حنان العوامي', jobTitle: 'مهندسة المشاريع والتسعير', permissions: { ...ROLES.sales, estimates: ['view', 'create', 'edit', 'delete', 'print'] } },
    { username: 'steel.plant', displayName: 'رجب المسماري', jobTitle: 'مدير الإنتاج', permissions: ROLES.production },
    { username: 'steel.buyer', displayName: 'ونيس الفاخري', jobTitle: 'مسؤول المشتريات', permissions: ROLES.purchasing },
    { username: 'steel.acc', displayName: 'أ. منى الدرسي', jobTitle: 'المحاسب الرئيسي', permissions: ROLES.accountant },
    { username: 'steel.site', displayName: 'خالد بوقعيقيص', jobTitle: 'منسق المواقع والنقل', permissions: { ...ROLES.logistics, invoices: ['view', 'create', 'print'] } },
  ],

  worksOf: [
    { key: 'weld', name: 'القص واللحام' },
    { key: 'paint', name: 'التجليخ والدهان' },
    { key: 'install', name: 'التركيب بالموقع' },
  ],
  masterItems: [
    { key: 'frame', worksOf: 'weld', name: 'الهيكل الرئيسي' },
    { key: 'clad', worksOf: 'weld', name: 'التكسية والصاج' },
    { key: 'coat', worksOf: 'paint', name: 'الدهان' },
    { key: 'erect', worksOf: 'install', name: 'التركيب والتثبيت' },
  ],
  materials: [
    { key: 'ipe', name: 'كمرة حديد IPE 200', shortName: 'IPE200', unit: 'متر', unitCode: 'm', price: 95, worksOf: ['weld'] },
    { key: 'box40', name: 'حديد مربع 40×40 (6 م)', shortName: 'مربع 40', unit: 'قطعة', unitCode: 'pcs', price: 48, worksOf: ['weld'] },
    { key: 'box60', name: 'حديد مستطيل 60×40 (6 م)', shortName: 'مستطيل 60', unit: 'قطعة', unitCode: 'pcs', price: 62, worksOf: ['weld'] },
    { key: 'sheet', name: 'صاج 2 مم (125×250)', shortName: 'صاج 2مم', unit: 'لوح', unitCode: 'sheet', price: 210, worksOf: ['weld'] },
    { key: 'panel', name: 'ساندوتش بانل 5 سم', shortName: 'ساندوتش', unit: 'م²', unitCode: 'm2', price: 85, worksOf: ['weld', 'install'] },
    { key: 'pipe', name: 'ماسورة 2 بوصة (6 م)', shortName: 'ماسورة 2"', unit: 'قطعة', unitCode: 'pcs', price: 55, worksOf: ['weld'] },
    { key: 'rod', name: 'أسلاك لحام', shortName: 'لحام', unit: 'كجم', unitCode: 'kg', price: 14, worksOf: ['weld'] },
    { key: 'primer', name: 'دهان أساس (برايمر)', shortName: 'برايمر', unit: 'لتر', unitCode: 'l', price: 18, worksOf: ['paint'] },
    { key: 'paintF', name: 'دهان زيتي نهائي', shortName: 'دهان', unit: 'لتر', unitCode: 'l', price: 24, worksOf: ['paint'] },
    { key: 'bolts', name: 'براغي تثبيت ومسامير شد', shortName: 'براغي', unit: 'علبة', unitCode: 'box', price: 35, worksOf: ['install'] },
    { key: 'crane', name: 'رافعة (كرين)', shortName: 'كرين', unit: 'ساعة', unitCode: 'hour', price: 180, worksOf: ['install'] },
    { key: 'labor', name: 'فريق تركيب (يوم)', shortName: 'تركيب', unit: 'يوم', unitCode: 'day', price: 200, worksOf: ['install'] },
  ],
  categories: [
    { key: 'gates', name: 'أبواب وبوابات' },
    { key: 'hangars', name: 'هناجر ومخازن' },
    { key: 'guards', name: 'درابزين وحمايات' },
    { key: 'shades', name: 'مظلات' },
  ],

  estimates: [
    { key: 'gate', desc: 'بوابة حديد مزدوجة 4×2.2 م', category: 'gates', profit: 35,
      specs: { chassis: 'صاج 2 مم + مستطيل 60×40', length: 400, width: 10, height: 220 },
      lines: [
        { item: 'frame', mat: 'box60', qty: 10 }, { item: 'clad', mat: 'sheet', qty: 4 }, { item: 'frame', mat: 'rod', qty: 6 },
        { item: 'coat', mat: 'primer', qty: 4 }, { item: 'coat', mat: 'paintF', qty: 5 }, { item: 'erect', mat: 'bolts', qty: 1 }, { item: 'erect', mat: 'labor', qty: 1 },
      ] },
    { key: 'door', desc: 'باب حديد مفرد 1×2.1 م', category: 'gates', profit: 40,
      specs: { chassis: 'صاج 2 مم', length: 100, width: 5, height: 210 },
      lines: [
        { item: 'frame', mat: 'box40', qty: 3 }, { item: 'clad', mat: 'sheet', qty: 1 }, { item: 'frame', mat: 'rod', qty: 2 },
        { item: 'coat', mat: 'primer', qty: 1 }, { item: 'coat', mat: 'paintF', qty: 1.5 }, { item: 'erect', mat: 'labor', qty: 0.5 },
      ] },
    { key: 'hangar', desc: 'هنجر 10×20 م ساندوتش بانل', category: 'hangars', profit: 25,
      specs: { chassis: 'كمرات IPE 200 + ساندوتش 5 سم', length: 2000, width: 1000, height: 600 },
      lines: [
        { item: 'frame', mat: 'ipe', qty: 140 }, { item: 'frame', mat: 'box40', qty: 60 }, { item: 'frame', mat: 'rod', qty: 60 },
        { item: 'clad', mat: 'panel', qty: 480 }, { item: 'coat', mat: 'primer', qty: 40 }, { item: 'coat', mat: 'paintF', qty: 50 },
        { item: 'erect', mat: 'bolts', qty: 12 }, { item: 'erect', mat: 'crane', qty: 16 }, { item: 'erect', mat: 'labor', qty: 20 },
      ] },
    { key: 'guard', desc: 'حماية شباك 120×120', category: 'guards', profit: 45,
      specs: { chassis: 'مربع 40 + زخرفة', length: 120, width: 3, height: 120 },
      lines: [{ item: 'frame', mat: 'box40', qty: 1.5 }, { item: 'frame', mat: 'rod', qty: 1 }, { item: 'coat', mat: 'paintF', qty: 1 }, { item: 'erect', mat: 'labor', qty: 0.25 }] },
    { key: 'railing', desc: 'درابزين درج داخلي 6 م.ط', category: 'guards', profit: 40,
      specs: { chassis: 'ماسورة 2" + مربع 40', length: 600, width: 5, height: 100 },
      lines: [{ item: 'frame', mat: 'pipe', qty: 3 }, { item: 'frame', mat: 'box40', qty: 4 }, { item: 'frame', mat: 'rod', qty: 3 }, { item: 'coat', mat: 'paintF', qty: 3 }, { item: 'erect', mat: 'labor', qty: 1 }] },
    { key: 'shade', desc: 'مظلة سيارات 5×6 م', category: 'shades', profit: 30,
      specs: { chassis: 'ماسورة 4" + قماش PVC', length: 600, width: 500, height: 300 },
      lines: [
        { item: 'frame', mat: 'ipe', qty: 18 }, { item: 'frame', mat: 'pipe', qty: 6 }, { item: 'frame', mat: 'rod', qty: 8 },
        { item: 'coat', mat: 'primer', qty: 6 }, { item: 'coat', mat: 'paintF', qty: 8 }, { item: 'erect', mat: 'crane', qty: 2 }, { item: 'erect', mat: 'labor', qty: 2 },
      ] },
  ],

  customers: [
    { key: 'farm', name: 'مزرعة الأمل للدواجن', phone: '0925561122', notes: 'سلوق - الكيلو 12. المسؤول: الحاج صالح' },
    { key: 'factory', name: 'مصنع البركة للمواد الغذائية', phone: '0612290044', notes: 'توسعة المخازن - المنطقة الصناعية بنينا' },
    { key: 'villa', name: 'السيد فرج العبيدي', phone: '0913345566', notes: 'فيلا - الهواري' },
    { key: 'muni', name: 'بلدية بنغازي - إدارة المرافق', phone: '0612223300', notes: 'جهة عامة - تتطلب عروض أسعار رسمية بالمراسلات' },
    { key: 'contractor', name: 'شركة السرايا للمقاولات', phone: '0917788112', notes: 'مقاول باطن متكرر', openingBalance: 9000 },
  ],
  suppliers: [
    { key: 'steelco', name: 'الشركة الليبية للحديد والصلب - وكيل بنغازي', phone: '0612267700', address: 'بنغازي - جليانة', openingBalance: 25000, notes: 'آجل 90 يوم' },
    { key: 'panels', name: 'مصنع الشرق للساندوتش بانل', phone: '0614430022', address: 'المرج' },
    { key: 'paints', name: 'محلات الأمانة للدهانات والعدد', phone: '0918899001', address: 'بنغازي - الفويهات' },
  ],
  drivers: [
    { key: 'truck1', name: 'سالم الزوي', phone: '0926612233', truckNumber: '8-221100', license: 'H-33210', trailerNumber: 'TR-5521' },
    { key: 'truck2', name: 'عبد السلام المغربي', phone: '0915523344', truckNumber: '8-331144', license: 'H-41123', trailerNumber: 'TR-6610' },
  ],
  accounts: [
    { key: 'generator', name: 'مولد الكهرباء - ديزل وصيانة', kind: 'expense' },
    { key: 'rent', name: 'إيجار أرض المصنع', kind: 'expense' },
    { key: 'scrap', name: 'مبيعات الخردة', kind: 'revenue' },
  ],

  timeline: [
    { type: 'purchase', key: 'p1', day: 95, supplier: 'steelco', invoiceNumber: 'LISCO-77120', notes: 'آجل 90 يوم',
      items: [{ mat: 'ipe', qty: 400, price: 88 }, { mat: 'box40', qty: 250, price: 44 }, { mat: 'box60', qty: 120, price: 58 }, { mat: 'pipe', qty: 80, price: 50 }, { mat: 'sheet', qty: 40, price: 195 }] },
    { type: 'purchase', key: 'p2', day: 94, supplier: 'paints', invoiceNumber: '5512',
      items: [{ mat: 'primer', qty: 120, price: 16 }, { mat: 'paintF', qty: 150, price: 21 }, { mat: 'rod', qty: 200, price: 12.5 }, { mat: 'bolts', qty: 30, price: 30 }] },
    { type: 'supplierPayment', day: 94, supplier: 'paints', purchase: 'p2', method: 'cash' },
    { type: 'voucher', day: 93, account: 'rent', category: 'إيجار', amount: 6000, notes: 'إيجار الربع الأول' },

    // ── هنجر المزرعة: مشروع طويل بمراحل ودفعات ────────────────────────────────
    { type: 'proforma', key: 'farmP', day: 90, customer: 'farm', notes: 'هنجر دواجن - الأرضية الخرسانية على العميل',
      lines: [{ estimate: 'hangar', qty: 1 }, { custom: 'فتحات تهوية ومراوح شفط (توريد وتركيب)', qty: 6, price: 850, unit: 'قطعة' }] },
    { type: 'receipt', day: 88, customer: 'farm', ofInvoice: 'farmP', share: 0.4, method: 'cheque', reference: 'صك مصرف الصحاري 22019', notes: 'دفعة مقدمة 40%' },
    { type: 'purchase', key: 'p3', day: 87, supplier: 'panels', invoiceNumber: 'SP-1022', items: [{ mat: 'panel', qty: 500, price: 80 }] },
    { type: 'supplierPayment', day: 86, supplier: 'panels', purchase: 'p3', amount: 20000, method: 'bank_transfer', reference: 'تحويل 8811', notes: 'دفعة أولى' },
    { type: 'workOrdersFromProforma', day: 86, proforma: 'farmP', prefix: 'farm-' },
    { type: 'progress', day: 70, wo: 'farm-1', sections: 1, by: 'رجب المسماري' },
    { type: 'letter', day: 66, customer: 'farm', subject: 'إشعار بتوريد الهيكل وبدء أعمال التركيب',
      blocks: [
        { type: 'text', content: 'نحيطكم علماً بأنه تم الانتهاء من تصنيع ودهان الهيكل المعدني للهنجر، وسيتم توريده للموقع وبدء أعمال التركيب اعتباراً من يوم الأحد القادم.' },
        { type: 'list', content: ['يرجى تجهيز مدخل للشاحنات والرافعة.', 'يرجى التأكد من جاهزية القواعد الخرسانية ومسامير التثبيت.', 'تستحق الدفعة الثانية (40%) عند وصول الهيكل للموقع.'] },
      ] },
    { type: 'progress', day: 64, wo: 'farm-1', sections: 2, by: 'رجب المسماري' },
    { type: 'shipping', key: 'farmS', day: 63, customer: 'farm', driver: 'truck1', destination: 'سلوق - مزرعة الأمل - الكيلو 12', wos: ['farm-1'], contents: 'كمرات وأعمدة الهيكل', extraItems: ['ألواح ساندوتش بانل (الدفعة الأولى)'] },
    { type: 'receipt', day: 62, customer: 'farm', ofInvoice: 'farmP', share: 0.4, method: 'cheque', reference: 'صك 22088', notes: 'الدفعة الثانية عند التوريد' },
    { type: 'voucher', day: 60, account: 'generator', category: 'وقود ومواصلات', amount: 900, notes: 'ديزل المولد' },
    { type: 'progress', day: 50, wo: 'farm-1', sections: 'all', by: 'خالد بوقعيقيص' },
    { type: 'convert', key: 'farmF', day: 48, proforma: 'farmP', wos: ['farm-1'], includeOtherLines: true },
    { type: 'letter', day: 47, customer: 'farm', subject: 'محضر استلام نهائي - هنجر الدواجن',
      blocks: [
        { type: 'text', content: 'إنه في يوم الاستلام، تمت معاينة الهنجر المنفذ بمزرعة الأمل بحضور ممثل العميل ومنسق الموقع، وتبيّن مطابقته للمواصفات.' },
        { type: 'table', content: { headers: ['البند', 'الحالة'], rows: [['الهيكل المعدني', 'مطابق'], ['التكسية ساندوتش بانل', 'مطابق'], ['فتحات التهوية والمراوح (6)', 'مطابق'], ['الدهان', 'مطابق']] } },
      ] },
    { type: 'receipt', day: 40, customer: 'farm', invoice: 'farmF', rest: true, method: 'cheque', reference: 'صك 22140', notes: 'الدفعة الأخيرة بعد الاستلام' },
    { type: 'supplierPayment', day: 45, supplier: 'steelco', amount: 30000, method: 'bank_transfer', reference: 'تحويل 9120', notes: 'دفعة من الحساب' },
    { type: 'voucher', day: 44, account: 'scrap', direction: 'in', category: 'بيع خردة', amount: 1350, notes: 'بيع قصاصات حديد (850 كجم)' },

    // ── مصنع البركة: هنجر + بوابتان، البوابات تُسلَّم أولاً ────────────────────
    { type: 'proforma', key: 'facP', day: 42, customer: 'factory', discount: { type: 'percent', value: 3 },
      lines: [{ estimate: 'hangar', qty: 1 }, { estimate: 'gate', qty: 2 }] },
    { type: 'receipt', day: 40, customer: 'factory', ofInvoice: 'facP', share: 0.4, method: 'bank_transfer', reference: 'تحويل 33019', notes: 'دفعة مقدمة' },
    { type: 'workOrdersFromProforma', day: 39, proforma: 'facP', prefix: 'fac-' },
    { type: 'progress', day: 30, wo: ['fac-2', 'fac-3'], sections: 'all' },
    { type: 'convert', key: 'facF1', day: 28, proforma: 'facP', wos: ['fac-2', 'fac-3'] },
    { type: 'shipping', key: 'facS1', day: 27, customer: 'factory', driver: 'truck2', destination: 'بنينا - مصنع البركة', wos: ['fac-2', 'fac-3'], contents: 'بوابتان للمدخل الرئيسي' },
    { type: 'progress', day: 18, wo: 'fac-1', sections: 1, by: 'رجب المسماري' },
    { type: 'purchase', key: 'p4', day: 20, supplier: 'steelco', invoiceNumber: 'LISCO-78410', items: [{ mat: 'ipe', qty: 160, price: 90 }, { mat: 'box40', qty: 80, price: 45 }] },
    { type: 'supplierPayment', day: 6, supplier: 'steelco', amount: 25000, method: 'cheque', reference: 'صك 5521', notes: 'دفعة من الحساب' },
    { type: 'voucher', day: 15, account: 'generator', category: 'صيانة وإصلاح', amount: 1200, notes: 'صيانة دورية للمولد' },

    // ── فيلا: بوابة + حمايات + درابزين، مكتمل ومسدد ──────────────────────────
    { type: 'proforma', key: 'villaP', day: 36, customer: 'villa', lines: [{ estimate: 'gate', qty: 1 }, { estimate: 'guard', qty: 4 }, { estimate: 'railing', qty: 1 }] },
    { type: 'receipt', day: 36, customer: 'villa', ofInvoice: 'villaP', share: 0.5, method: 'cash', notes: 'عربون' },
    { type: 'workOrdersFromProforma', day: 35, proforma: 'villaP', prefix: 'villa-' },
    { type: 'progress', day: 26, wo: seq('villa-', 1, 6), sections: 2 },
    { type: 'progress', day: 22, wo: seq('villa-', 1, 6), sections: 'all' },
    { type: 'convert', key: 'villaF', day: 22, proforma: 'villaP', wos: seq('villa-', 1, 6) },
    { type: 'shipping', key: 'villaS', day: 21, customer: 'villa', driver: 'truck2', destination: 'الهواري - فيلا العبيدي', wos: seq('villa-', 1, 6), contents: 'بوابة وحمايات ودرابزين' },
    { type: 'receipt', day: 19, customer: 'villa', invoice: 'villaF', rest: true, method: 'cash' },

    // ── مقاول باطن: أبواب حديد مباشرة على الحساب ──────────────────────────────
    { type: 'final', key: 'contF', day: 16, customer: 'contractor', notes: 'أبواب خدمة لعمارة السرايا',
      lines: [{ custom: 'باب حديد مفرد 1×2.1 م (تصنيع فقط بدون تركيب)', qty: 8, price: 650, unit: 'قطعة' }] },
    { type: 'receipt', day: 9, customer: 'contractor', amount: 6000, method: 'bank_transfer', reference: 'تحويل 70120', autoAllocate: true, notes: 'دفعة على الحساب' },

    // ── جهة عامة: عرض سعر رسمي بانتظار الترسية ────────────────────────────────
    { type: 'proforma', key: 'muniP', day: 11, customer: 'muni', notes: 'مظلات مواقف مبنى البلدية - العرض صالح 60 يوماً', lines: [{ estimate: 'shade', qty: 3 }] },
    { type: 'letter', day: 11, customer: 'muni', subject: 'عرض سعر - مظلات مواقف السيارات',
      blocks: [
        { type: 'text', content: 'بالإشارة إلى طلبكم، نتشرف بتقديم عرض سعر لتوريد وتركيب عدد 3 مظلات سيارات مقاس 5×6 م بمواقف مبنى البلدية، مرفق به الفاتورة المبدئية.' },
        { type: 'list', content: ['مدة التنفيذ: 20 يوم عمل من تاريخ أمر التكليف.', 'الضمان: سنتان على الهيكل والدهان.', 'يشمل السعر النقل والتركيب والرافعة.'] },
      ] },
    { type: 'letter', day: 2, customer: 'muni', subject: 'متابعة عرض السعر المقدم',
      blocks: [{ type: 'text', content: 'نأمل التكرم بإفادتنا بما تم بخصوص عرض السعر المقدم لمظلات المواقف، علماً بأن أسعار الحديد مثبتة لدينا حتى نهاية الشهر الجاري.' }] },
  ],
};
