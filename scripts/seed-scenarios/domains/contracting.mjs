import { ROLES } from '../roles.mjs';

/**
 * مقاولات وتشطيبات — شركة تنفذ تشطيب شقق وفلل وأعمال صيانة.
 * "المنتج" هنا حزمة أعمال لموقع محدد (الموقع/الكمية/الوحدة)، وأمر التصنيع يمثّل "أمر تنفيذ" لكل شقة،
 * ومراحله (هيكل ← كهرباء وسباكة ← تشطيب ← تسليم) تُتابَع يومياً.
 * يبرز: الفوترة المرحلية (فاتورة نهائية لكل شقة تُنجز)، دفعات مقدمة على الحساب، الحسابات العامة
 * لمقاولي الباطن والعمالة اليومية وإيجار المعدات، ومراسلات المستخلصات والتمديد.
 */
export default {
  key: 'bunyan',
  industry: 'contracting',
  company: {
    name: 'شركة البنيان المتكامل للمقاولات العامة',
    nameEn: 'Al-Bunyan Integrated Contracting',
    slug: 'demo-bunyan',
    address: 'طرابلس - عين زارة - طريق الشوك',
    phones: '0911230099 - 0213610088',
    email: 'office@bunyan-demo.ly',
    cr: '33019/ط',
    admin: { username: 'bunyan.owner', displayName: 'م. طارق الشريف', jobTitle: 'المدير التنفيذي' },
  },
  defaultTerms: 'دفعة مقدمة 30% على الحساب، وتُصدر فاتورة نهائية لكل وحدة عند إنجازها وتُستحق خلال 15 يوماً. الأسعار لا تشمل الأدوات الصحية الفاخرة ما لم تُذكر.',
  priceStep: 500,
  users: [
    { username: 'bunyan.qs', displayName: 'م. ريم القريتلي', jobTitle: 'مهندسة كميات وتسعير', permissions: { ...ROLES.sales, materials: ['view', 'create', 'edit'] } },
    { username: 'bunyan.site', displayName: 'م. أنس الحاسي', jobTitle: 'مهندس موقع', permissions: { ...ROLES.production, invoices: ['view', 'create', 'print'] } },
    { username: 'bunyan.acc', displayName: 'أ. حسن المحجوب', jobTitle: 'المحاسب', permissions: ROLES.accountant },
  ],

  worksOf: [
    { key: 'struct', name: 'أعمال الهيكل والمباني' },
    { key: 'mep', name: 'الكهرباء والسباكة' },
    { key: 'finish', name: 'أعمال التشطيب' },
    { key: 'handover', name: 'التنظيف والتسليم' },
  ],
  masterItems: [
    { key: 'block', worksOf: 'struct', name: 'البناء بالطوب' },
    { key: 'plaster', worksOf: 'struct', name: 'اللياسة' },
    { key: 'electric', worksOf: 'mep', name: 'التمديدات الكهربائية' },
    { key: 'plumbing', worksOf: 'mep', name: 'السباكة والصحي' },
    { key: 'tiles', worksOf: 'finish', name: 'البلاط والسيراميك' },
    { key: 'paint', worksOf: 'finish', name: 'المعجون والدهان' },
    { key: 'clean', worksOf: 'handover', name: 'التنظيف والتسليم' },
  ],
  materials: [
    { key: 'cement', name: 'إسمنت بورتلاندي', shortName: 'إسمنت', unit: 'كيس', unitCode: 'bag', price: 45, worksOf: ['struct'] },
    { key: 'sand', name: 'رمل بناء', shortName: 'رمل', unit: 'م³', unitCode: 'm3', price: 120, worksOf: ['struct'] },
    { key: 'block', name: 'طوب أسمنتي 20 سم', shortName: 'طوب 20', unit: 'قطعة', unitCode: 'pcs', price: 1.8, worksOf: ['struct'] },
    { key: 'porcelain', name: 'بلاط بورسلان 60×60', shortName: 'بورسلان', unit: 'م²', unitCode: 'm2', price: 65, worksOf: ['finish'],
      tiers: [{ name: 'اقتصادي', price: 65 }, { name: 'ممتاز (إسباني)', price: 110 }] },
    { key: 'ceramic', name: 'سيراميك حوائط', shortName: 'سيراميك', unit: 'م²', unitCode: 'm2', price: 45, worksOf: ['finish'] },
    { key: 'tileglue', name: 'لاصق بلاط', shortName: 'لاصق', unit: 'كيس', unitCode: 'bag', price: 30, worksOf: ['finish'] },
    { key: 'putty', name: 'معجون حوائط', shortName: 'معجون', unit: 'كيس', unitCode: 'bag', price: 35, worksOf: ['finish'] },
    { key: 'paint', name: 'دهان بلاستيك داخلي', shortName: 'دهان', unit: 'لتر', unitCode: 'l', price: 22, worksOf: ['finish'] },
    { key: 'cable', name: 'أسلاك كهرباء 2.5 مم', shortName: 'أسلاك', unit: 'لفة', unitCode: 'roll', price: 140, worksOf: ['mep'] },
    { key: 'ppr', name: 'مواسير PPR 25 مم', shortName: 'PPR', unit: 'متر', unitCode: 'm', price: 6, worksOf: ['mep'] },
    { key: 'sanitary', name: 'طقم أدوات صحية (حمام كامل)', shortName: 'أدوات صحية', unit: 'طقم', unitCode: 'set', price: 1600, worksOf: ['mep'] },
    { key: 'mason', name: 'يومية بنّاء', shortName: 'بنّاء', unit: 'يوم', unitCode: 'day', price: 180, worksOf: ['struct'] },
    { key: 'tiler', name: 'مصنعية تبليط', shortName: 'تبليط', unit: 'م²', unitCode: 'm2', price: 25, worksOf: ['finish'] },
    { key: 'painter', name: 'مصنعية دهان', shortName: 'دهان م²', unit: 'م²', unitCode: 'm2', price: 12, worksOf: ['finish'] },
    { key: 'electrician', name: 'مصنعية كهرباء (نقطة)', shortName: 'نقطة كهرباء', unit: 'بند', unitCode: 'item', price: 45, worksOf: ['mep'] },
  ],
  categories: [
    { key: 'finishing', name: 'تشطيبات داخلية' },
    { key: 'structural', name: 'أعمال إنشائية' },
    { key: 'maintenance', name: 'صيانة وترميم' },
  ],

  estimates: [
    { key: 'apt120', desc: 'تشطيب شقة 120 م² كامل', category: 'finishing', profit: 25,
      specs: { chassis: 'حسب الموقع', length: 120, width: 'م²' },
      lines: [
        { item: 'block', mat: 'block', qty: 900 }, { item: 'block', mat: 'cement', qty: 40 }, { item: 'plaster', mat: 'sand', qty: 8 }, { item: 'plaster', mat: 'mason', qty: 18 },
        { item: 'electric', mat: 'cable', qty: 6 }, { item: 'electric', mat: 'electrician', qty: 45 }, { item: 'plumbing', mat: 'ppr', qty: 90 }, { item: 'plumbing', mat: 'sanitary', qty: 2 },
        { item: 'tiles', mat: 'porcelain', qty: 125 }, { item: 'tiles', mat: 'ceramic', qty: 60 }, { item: 'tiles', mat: 'tileglue', qty: 70 }, { item: 'tiles', mat: 'tiler', qty: 185 },
        { item: 'paint', mat: 'putty', qty: 30 }, { item: 'paint', mat: 'paint', qty: 110 }, { item: 'paint', mat: 'painter', qty: 340 },
        { item: 'clean', mat: 'mason', qty: 2 },
      ] },
    { key: 'bath', desc: 'تجديد حمام كامل', category: 'maintenance', profit: 30,
      specs: { chassis: 'حسب الموقع', length: 1, width: 'مقطوعية' },
      lines: [
        { item: 'plumbing', mat: 'ppr', qty: 25 }, { item: 'plumbing', mat: 'sanitary', qty: 1 }, { item: 'tiles', mat: 'ceramic', qty: 28 },
        { item: 'tiles', mat: 'porcelain', qty: 6 }, { item: 'tiles', mat: 'tileglue', qty: 14 }, { item: 'tiles', mat: 'tiler', qty: 34 },
        { item: 'block', mat: 'mason', qty: 3 }, { item: 'clean', mat: 'mason', qty: 0.5 },
      ] },
    { key: 'shell', desc: 'مباني ولياسة دور أرضي 200 م²', category: 'structural', profit: 22,
      specs: { chassis: 'حسب الموقع', length: 200, width: 'م²' },
      lines: [
        { item: 'block', mat: 'block', qty: 3200 }, { item: 'block', mat: 'cement', qty: 160 }, { item: 'plaster', mat: 'sand', qty: 30 },
        { item: 'block', mat: 'mason', qty: 45 }, { item: 'plaster', mat: 'mason', qty: 35 },
      ] },
    { key: 'paintjob', desc: 'دهان شقة كاملة (معجون + وجهين)', category: 'maintenance', profit: 30,
      specs: { chassis: 'حسب الموقع', length: 350, width: 'م² دهان' },
      lines: [{ item: 'paint', mat: 'putty', qty: 30 }, { item: 'paint', mat: 'paint', qty: 110 }, { item: 'paint', mat: 'painter', qty: 350 }] },
  ],

  customers: [
    { key: 'investor', name: 'المستثمر خالد بن سعود', phone: '0912201133', notes: 'عمارة سكنية - حي الأندلس شارع 12 - تشطيب 4 شقق' },
    { key: 'sharif', name: 'أسرة الشريف', phone: '0925544110', notes: 'فيلا - عين زارة. التواصل مع الابن الأكبر' },
    { key: 'telecom', name: 'شركة المدار للاتصالات - فرع قرجي', phone: '0213337700', notes: 'أعمال صيانة دورية - الدفع بتحويل بعد اعتماد الفاتورة' },
    { key: 'najwa', name: 'السيدة نجوى الفيتوري', phone: '0917766554', notes: 'شقة - النوفليين' },
  ],
  suppliers: [
    { key: 'build', name: 'مؤسسة البناء الحديث لمواد البناء', phone: '0213612200', address: 'طرابلس - طريق الشط', openingBalance: 18000 },
    { key: 'tiles', name: 'معرض السيراميك الإيطالي', phone: '0213400900', address: 'طرابلس - طريق السكة' },
    { key: 'elec', name: 'محلات الضياء للكهرباء والسباكة', phone: '0918811220', address: 'طرابلس - سوق الجمعة' },
  ],
  drivers: [{ key: 'pickup', name: 'مصطفى الككلي', phone: '0926611005', truckNumber: '5-889900', license: 'L-662310' }],
  accounts: [
    { key: 'labor', name: 'العمالة اليومية', kind: 'expense', notes: 'عمّال تحميل وتنظيف بالمواقع' },
    { key: 'equip', name: 'إيجار معدات (خلاطة وسقالات)', kind: 'expense' },
    { key: 'fuel', name: 'وقود السيارات', kind: 'expense' },
    { key: 'subElec', name: 'مقاول باطن - كهرباء (م. عادل)', kind: 'advance', phone: '0915512200', notes: 'يُدفع له على دفعات حسب الإنجاز' },
  ],

  timeline: [
    { type: 'purchase', key: 'p1', day: 100, supplier: 'build', invoiceNumber: 'BH-2210', notes: 'آجل',
      items: [{ mat: 'cement', qty: 400, price: 42 }, { mat: 'sand', qty: 60, price: 110 }, { mat: 'block', qty: 6000, price: 1.6 }] },
    { type: 'voucher', day: 99, account: 'equip', category: 'إيجار', amount: 2500, notes: 'سقالات + خلاطة - شهر' },

    // ── عمارة المستثمر: 4 شقق، أمر تنفيذ لكل شقة، وفاتورة عند إنجاز كل شقة ────
    { type: 'proforma', key: 'invP', day: 96, customer: 'investor', notes: 'عقد تشطيب 4 شقق - المدة 100 يوم',
      lines: [
        { estimate: 'apt120', qty: 1, specs: { chassis: 'حي الأندلس ش12 - شقة 1 (أرضي)' } },
        { estimate: 'apt120', qty: 1, specs: { chassis: 'حي الأندلس ش12 - شقة 2 (أول)' } },
        { estimate: 'apt120', qty: 1, specs: { chassis: 'حي الأندلس ش12 - شقة 3 (ثاني)' } },
        { estimate: 'apt120', qty: 1, specs: { chassis: 'حي الأندلس ش12 - شقة 4 (ثالث)' } },
      ] },
    { type: 'receipt', day: 95, customer: 'investor', ofInvoice: 'invP', share: 0.3, method: 'bank_transfer', reference: 'تحويل مصرف الأمان 50210', notes: 'دفعة مقدمة 30%' },
    { type: 'workOrdersFromProforma', day: 94, proforma: 'invP', prefix: 'apt-' },
    { type: 'progress', day: 80, wo: ['apt-1', 'apt-2'], sections: 1, by: 'م. أنس الحاسي' },
    { type: 'voucher', day: 80, account: 'labor', category: 'رواتب وأجور', amount: 1400, notes: 'عمالة الأسبوع - عمارة الأندلس' },
    { type: 'purchase', key: 'p2', day: 78, supplier: 'elec', invoiceNumber: 'DH-901', items: [{ mat: 'cable', qty: 30, price: 130 }, { mat: 'ppr', qty: 500, price: 5 }, { mat: 'sanitary', qty: 8, price: 1500 }] },
    { type: 'supplierPayment', day: 77, supplier: 'elec', purchase: 'p2', method: 'cash' },
    { type: 'voucher', day: 75, account: 'subElec', category: 'سلفة', amount: 4000, notes: 'دفعة أولى - تمديدات الشقتين 1 و2' },
    { type: 'progress', day: 70, wo: ['apt-1', 'apt-2'], sections: 2, by: 'م. أنس الحاسي' },
    { type: 'progress', day: 70, wo: ['apt-3', 'apt-4'], sections: 1, by: 'م. أنس الحاسي' },
    { type: 'voucher', day: 69, account: 'equip', category: 'إيجار', amount: 2500, notes: 'سقالات + خلاطة - شهر' },
    { type: 'purchase', key: 'p3', day: 68, supplier: 'tiles', invoiceNumber: 'IT-4410', items: [{ mat: 'porcelain', qty: 520, price: 60 }, { mat: 'ceramic', qty: 250, price: 41 }, { mat: 'tileglue', qty: 300, price: 27 }] },
    { type: 'supplierPayment', day: 66, supplier: 'tiles', purchase: 'p3', amount: 25000, method: 'cheque', reference: 'صك 1102', notes: 'دفعة أولى' },
    { type: 'voucher', day: 66, account: 'labor', category: 'رواتب وأجور', amount: 1600, notes: 'عمالة الأسبوع' },
    { type: 'letter', day: 60, customer: 'investor', subject: 'إشعار تمديد مدة التنفيذ - الشقتان 3 و4',
      blocks: [
        { type: 'text', content: 'نحيطكم علماً بأن تأخر وصول شحنة البورسلان من المورد أدى إلى تأخير أعمال التبليط بالشقتين 3 و4، ونطلب تمديد مدة التنفيذ لهما 15 يوماً.' },
        { type: 'list', content: ['الشقتان 1 و2: حسب الجدول.', 'الشقتان 3 و4: موعد التسليم الجديد بعد 15 يوماً من الموعد الأصلي.'] },
      ] },
    { type: 'progress', day: 55, wo: ['apt-1', 'apt-2'], sections: 'all', by: 'م. أنس الحاسي' },
    { type: 'convert', key: 'invF1', day: 54, proforma: 'invP', wos: ['apt-1', 'apt-2'] },
    { type: 'letter', day: 54, customer: 'investor', subject: 'مستخلص رقم 1 - تسليم الشقتين 1 و2',
      blocks: [
        { type: 'text', content: 'مرفق لكم الفاتورة النهائية الخاصة بالشقتين 1 و2 بعد إتمامهما واستلامهما، وقد خُصمت الدفعة المقدمة من المستحق.' },
        { type: 'table', content: { headers: ['الوحدة', 'نسبة الإنجاز'], rows: [['شقة 1', '100%'], ['شقة 2', '100%'], ['شقة 3', '65%'], ['شقة 4', '60%']] } },
      ] },
    { type: 'receipt', day: 45, customer: 'investor', invoice: 'invF1', rest: true, method: 'bank_transfer', reference: 'تحويل 50777', notes: 'سداد المستخلص 1' },
    { type: 'voucher', day: 52, account: 'subElec', category: 'سلفة', amount: 5000, notes: 'دفعة ثانية - الشقتان 3 و4' },
    { type: 'voucher', day: 50, account: 'fuel', category: 'وقود ومواصلات', amount: 350, notes: 'وقود سيارة النقل' },
    { type: 'progress', day: 40, wo: ['apt-3', 'apt-4'], sections: 2, by: 'م. أنس الحاسي' },
    { type: 'voucher', day: 38, account: 'labor', category: 'رواتب وأجور', amount: 1600, notes: 'عمالة الأسبوع' },
    { type: 'voucher', day: 39, account: 'equip', category: 'إيجار', amount: 2500, notes: 'سقالات + خلاطة - شهر' },
    { type: 'progress', day: 20, wo: 'apt-3', sections: 'all', by: 'م. أنس الحاسي' },
    { type: 'progress', day: 20, wo: 'apt-4', sections: 3, by: 'م. أنس الحاسي' },
    { type: 'convert', key: 'invF2', day: 18, proforma: 'invP', wos: ['apt-3'] },
    { type: 'supplierPayment', day: 16, supplier: 'build', amount: 15000, method: 'bank_transfer', reference: 'تحويل 3301', notes: 'دفعة من الحساب' },
    { type: 'voucher', day: 10, account: 'labor', category: 'رواتب وأجور', amount: 1200, notes: 'عمالة الأسبوع' },
    { type: 'voucher', day: 9, account: 'equip', category: 'إيجار', amount: 2500, notes: 'سقالات + خلاطة - شهر' },

    // ── فيلا الشريف: مباني الدور الأرضي، الآن في مرحلة التشطيب ───────────────
    { type: 'proforma', key: 'shP', day: 70, customer: 'sharif',
      lines: [{ estimate: 'shell', qty: 1, specs: { chassis: 'عين زارة - فيلا الشريف - الدور الأرضي' } }, { custom: 'حفر وصب سملات إضافية', price: 6500 }] },
    { type: 'receipt', day: 69, customer: 'sharif', ofInvoice: 'shP', share: 0.3, method: 'cash', notes: 'دفعة مقدمة' },
    { type: 'workOrdersFromProforma', day: 68, proforma: 'shP', prefix: 'sh-' },
    { type: 'shipping', key: 'shS', day: 67, customer: 'sharif', driver: 'pickup', destination: 'عين زارة - فيلا الشريف', wos: [], extraItems: ['3000 طوبة', '150 كيس إسمنت', '25 م³ رمل'] },
    { type: 'progress', day: 30, wo: 'sh-1', sections: 1, by: 'م. أنس الحاسي' },
    { type: 'convert', key: 'shF', day: 29, proforma: 'shP', wos: ['sh-1'], includeOtherLines: true },
    { type: 'receipt', day: 28, customer: 'sharif', invoice: 'shF', amount: 10000, method: 'cash', notes: 'دفعة إنجاز المباني' },
    { type: 'proforma', key: 'shP2', day: 27, customer: 'sharif', notes: 'المرحلة الثانية - تشطيب الدور الأرضي',
      lines: [{ estimate: 'apt120', qty: 1, price: 82000, specs: { chassis: 'عين زارة - فيلا الشريف - تشطيب الدور الأرضي', length: 200 } }] },

    // ── صيانة لشركة اتصالات: فاتورة نهائية مباشرة بخدمات ومواد ───────────────
    { type: 'final', key: 'telF', day: 35, customer: 'telecom', notes: 'صيانة دورية - فرع قرجي - أمر عمل 77/2026',
      lines: [
        { custom: 'معالجة تسرب سقف دورة المياه', price: 1800 },
        { mat: 'paint', qty: 60, price: 30, desc: 'دهان صالة الاستقبال (مواد)' },
        { mat: 'painter', qty: 140, price: 15 },
        { custom: 'تغيير 6 نقاط كهرباء وتركيب كشافات', price: 950 },
      ] },
    { type: 'receipt', day: 21, customer: 'telecom', invoice: 'telF', method: 'bank_transfer', reference: 'تحويل شركة المدار 88410' },

    // ── حمام السيدة نجوى: صغير وسريع ومكتمل ─────────────────────────────────
    { type: 'proforma', key: 'njP', day: 26, customer: 'najwa', lines: [{ estimate: 'bath', qty: 1, specs: { chassis: 'النوفليين - شقة الفيتوري - الحمام الرئيسي' } }] },
    { type: 'receipt', day: 26, customer: 'najwa', ofInvoice: 'njP', share: 0.5, method: 'cash', notes: 'عربون' },
    { type: 'workOrdersFromProforma', day: 25, proforma: 'njP', prefix: 'nj-' },
    { type: 'progress', day: 19, wo: 'nj-1', sections: 2 },
    { type: 'progress', day: 13, wo: 'nj-1', sections: 'all' },
    { type: 'convert', key: 'njF', day: 12, proforma: 'njP', wos: ['nj-1'] },
    { type: 'receipt', day: 12, customer: 'najwa', invoice: 'njF', rest: true, method: 'cash' },

    // ── اليوم: طلب جديد وتسوية ────────────────────────────────────────────────
    { type: 'proforma', key: 'najwa2', day: 3, customer: 'najwa', notes: 'بعد رضاها عن الحمام', lines: [{ estimate: 'paintjob', qty: 1, specs: { chassis: 'النوفليين - شقة الفيتوري' } }] },
    { type: 'voucher', day: 2, account: 'fuel', category: 'وقود ومواصلات', amount: 300, notes: 'وقود' },
  ],
};
