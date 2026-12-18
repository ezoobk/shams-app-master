import { seq } from '../engine.mjs';
import { ROLES } from '../roles.mjs';

/**
 * نجارة وأثاث — ورشة مطابخ وغرف نوم وأبواب داخلية، مع معرض لبيع القطع الجاهزة.
 * يبرز: المواد المركّبة (وحدات المطبخ الجاهزة)، التحويل الجزئي للفاتورة المبدئية على دفعات تسليم،
 * الإنتاج للمعرض والبيع منه مباشرة، التوصيل بسائق الورشة، وعروض الأسعار المعلّقة.
 */
export default {
  key: 'alarz',
  industry: 'carpentry',
  company: {
    name: 'ورشة الأرز للنجارة والديكور',
    nameEn: 'Al-Arz Carpentry & Decor',
    slug: 'demo-alarz',
    address: 'مصراتة - طريق الزروق - المنطقة الحرفية',
    phones: '0914441200 - 0512614455',
    email: 'sales@alarz-demo.ly',
    cr: '4471/م',
    admin: { username: 'alarz.owner', displayName: 'الحاج يوسف الدبيب', jobTitle: 'صاحب الورشة' },
  },
  defaultTerms: 'عربون 50% لبدء التصنيع، والباقي عند التسليم والتركيب. مدة التسليم 21 يوم عمل.',
  priceStep: 50,
  users: [
    { username: 'alarz.showroom', displayName: 'أسماء الصويعي', jobTitle: 'مسؤولة المعرض والمبيعات', permissions: ROLES.sales },
    { username: 'alarz.foreman', displayName: 'إبراهيم الشيباني', jobTitle: 'رئيس الورشة', permissions: ROLES.production },
    { username: 'alarz.store', displayName: 'عمر بوشعالة', jobTitle: 'أمين المخزن والمشتريات', permissions: ROLES.purchasing },
    { username: 'alarz.delivery', displayName: 'صالح المنقوش', jobTitle: 'منسق التوصيل والتركيب', permissions: ROLES.logistics },
  ],

  worksOf: [
    { key: 'cut', name: 'التقطيع' },
    { key: 'assembly', name: 'التجميع' },
    { key: 'finish', name: 'الدهان والتشطيب' },
    { key: 'install', name: 'التركيب بالموقع' },
  ],
  masterItems: [
    { key: 'carcass', worksOf: 'cut', name: 'الهيكل والجوانب' },
    { key: 'fronts', worksOf: 'cut', name: 'الضلف والواجهات' },
    { key: 'assemble', worksOf: 'assembly', name: 'التجميع الداخلي' },
    { key: 'hardware', worksOf: 'assembly', name: 'الإكسسوارات' },
    { key: 'paint', worksOf: 'finish', name: 'الدهان والورنيش' },
    { key: 'site', worksOf: 'install', name: 'التركيب والتسوية' },
  ],
  materials: [
    { key: 'mdf18', name: 'لوح MDF 18 مم', shortName: 'MDF 18', unit: 'لوح', unitCode: 'sheet', price: 95, worksOf: ['cut'] },
    { key: 'mdf_hg', name: 'لوح MDF هاي جلوس', shortName: 'هاي جلوس', unit: 'لوح', unitCode: 'sheet', price: 165, worksOf: ['cut'] },
    { key: 'beech', name: 'خشب زان أحمر', shortName: 'زان', unit: 'م³', unitCode: 'm3', price: 2400, worksOf: ['cut'] },
    { key: 'ply', name: 'لوح أبلاكاش 4 مم (ظهر)', shortName: 'أبلاكاش', unit: 'لوح', unitCode: 'sheet', price: 45, worksOf: ['cut'] },
    { key: 'edge', name: 'شريط حواف PVC', shortName: 'حواف', unit: 'متر', unitCode: 'm', price: 1.5, worksOf: ['assembly'] },
    { key: 'hinge', name: 'مفصلات هيدروليك', shortName: 'مفصلات', unit: 'قطعة', unitCode: 'pcs', price: 6, worksOf: ['assembly'] },
    { key: 'slide', name: 'مجرى أدراج تلسكوب', shortName: 'مجرى', unit: 'طقم', unitCode: 'set', price: 22, worksOf: ['assembly'] },
    { key: 'handle', name: 'مقبض ألمنيوم', shortName: 'مقبض', unit: 'قطعة', unitCode: 'pcs', price: 8, worksOf: ['assembly'] },
    { key: 'varnish', name: 'ورنيش بولي يوريثان', shortName: 'ورنيش', unit: 'لتر', unitCode: 'l', price: 28, worksOf: ['finish'] },
    { key: 'glue', name: 'غراء خشب', shortName: 'غراء', unit: 'كجم', unitCode: 'kg', price: 12, worksOf: ['assembly'] },
    { key: 'labor', name: 'يوم تركيب (فني + مساعد)', shortName: 'تركيب', unit: 'يوم', unitCode: 'day', price: 150, worksOf: ['install'] },
    { key: 'lower', name: 'وحدة مطبخ سفلية 60 سم (جاهزة)', shortName: 'سفلية 60', unit: 'قطعة', unitCode: 'pcs', worksOf: ['cut', 'assembly'],
      kit: { yieldQty: 1, components: [{ mat: 'mdf18', qty: 0.6 }, { mat: 'ply', qty: 0.25 }, { mat: 'edge', qty: 6 }, { mat: 'hinge', qty: 2 }, { mat: 'handle', qty: 1 }, { mat: 'glue', qty: 0.2 }] },
      tiers: [{ name: 'تجزئة', price: 260 }, { name: 'مصممين ومقاولين', price: 220 }] },
    { key: 'upper', name: 'وحدة مطبخ علوية 60 سم (جاهزة)', shortName: 'علوية 60', unit: 'قطعة', unitCode: 'pcs', worksOf: ['cut', 'assembly'],
      kit: { yieldQty: 1, components: [{ mat: 'mdf18', qty: 0.4 }, { mat: 'ply', qty: 0.2 }, { mat: 'edge', qty: 5 }, { mat: 'hinge', qty: 2 }, { mat: 'handle', qty: 1 }] },
      tiers: [{ name: 'تجزئة', price: 210 }, { name: 'مصممين ومقاولين', price: 175 }] },
  ],
  categories: [
    { key: 'kitchen', name: 'مطابخ' },
    { key: 'bedroom', name: 'غرف نوم' },
    { key: 'doors', name: 'أبواب داخلية' },
    { key: 'office', name: 'أثاث مكتبي' },
  ],

  estimates: [
    { key: 'kitchenL', desc: 'مطبخ حرف L هاي جلوس 3.2×2.4 م', category: 'kitchen', profit: 40,
      specs: { chassis: 'MDF هاي جلوس أبيض', length: 320, width: 240, height: 60 },
      lines: [
        { item: 'carcass', mat: 'mdf18', qty: 9 }, { item: 'carcass', mat: 'ply', qty: 4 }, { item: 'fronts', mat: 'mdf_hg', qty: 6 },
        { item: 'assemble', mat: 'edge', qty: 90 }, { item: 'assemble', mat: 'glue', qty: 2 },
        { item: 'hardware', mat: 'hinge', qty: 24 }, { item: 'hardware', mat: 'slide', qty: 6 }, { item: 'hardware', mat: 'handle', qty: 16 },
        { item: 'site', mat: 'labor', qty: 2 },
      ] },
    { key: 'kitchenI', desc: 'مطبخ مستقيم 2.4 م', category: 'kitchen', profit: 40,
      specs: { chassis: 'MDF مغطى فورمايكا', length: 240, width: 220, height: 60 },
      lines: [
        { item: 'carcass', mat: 'mdf18', qty: 6 }, { item: 'carcass', mat: 'ply', qty: 3 }, { item: 'fronts', mat: 'mdf18', qty: 3 },
        { item: 'assemble', mat: 'edge', qty: 60 }, { item: 'hardware', mat: 'hinge', qty: 14 }, { item: 'hardware', mat: 'slide', qty: 3 },
        { item: 'hardware', mat: 'handle', qty: 10 }, { item: 'site', mat: 'labor', qty: 1 },
      ] },
    { key: 'wardrobe3', desc: 'دولاب 3 ضلف 180×220', category: 'bedroom', profit: 45,
      specs: { chassis: 'MDF بني جوزي', length: 180, width: 220, height: 60 },
      lines: [
        { item: 'carcass', mat: 'mdf18', qty: 5 }, { item: 'carcass', mat: 'ply', qty: 2 }, { item: 'assemble', mat: 'edge', qty: 40 },
        { item: 'hardware', mat: 'hinge', qty: 6 }, { item: 'hardware', mat: 'handle', qty: 3 }, { item: 'assemble', mat: 'glue', qty: 1 },
        { item: 'site', mat: 'labor', qty: 0.5 },
      ] },
    { key: 'wardrobeS', desc: 'دولاب سحاب 240×240 بمرايا', category: 'bedroom', profit: 45,
      specs: { chassis: 'MDF أبيض + مرايا', length: 240, width: 240, height: 65 },
      lines: [
        { item: 'carcass', mat: 'mdf18', qty: 7 }, { item: 'carcass', mat: 'ply', qty: 3 }, { item: 'fronts', mat: 'mdf_hg', qty: 2 },
        { item: 'assemble', mat: 'edge', qty: 55 }, { item: 'hardware', mat: 'slide', qty: 4 }, { item: 'site', mat: 'labor', qty: 1 },
      ] },
    { key: 'bed', desc: 'سرير مزدوج زان 160×200', category: 'bedroom', profit: 45,
      specs: { chassis: 'زان أحمر', length: 200, width: 160, height: 110 },
      lines: [
        { item: 'carcass', mat: 'beech', qty: 0.12 }, { item: 'carcass', mat: 'mdf18', qty: 2 }, { item: 'assemble', mat: 'glue', qty: 1 },
        { item: 'paint', mat: 'varnish', qty: 2 },
      ] },
    { key: 'door', desc: 'باب داخلي زان 90×210', category: 'doors', profit: 40,
      specs: { chassis: 'زان أحمر مصمت', length: 90, width: 210, height: 4.5 },
      lines: [
        { item: 'fronts', mat: 'beech', qty: 0.09 }, { item: 'carcass', mat: 'ply', qty: 1 }, { item: 'paint', mat: 'varnish', qty: 1.5 },
        { item: 'hardware', mat: 'hinge', qty: 3 }, { item: 'hardware', mat: 'handle', qty: 1 }, { item: 'site', mat: 'labor', qty: 0.25 },
      ] },
    { key: 'desk', desc: 'مكتب إداري 160×80 مع أدراج', category: 'office', profit: 35,
      specs: { chassis: 'MDF رمادي', length: 160, width: 80, height: 75 },
      lines: [
        { item: 'carcass', mat: 'mdf18', qty: 2 }, { item: 'assemble', mat: 'edge', qty: 20 }, { item: 'hardware', mat: 'slide', qty: 3 },
        { item: 'hardware', mat: 'handle', qty: 3 },
      ] },
  ],

  customers: [
    { key: 'hotel', name: 'فندق قصر البحر', phone: '0512620011', notes: 'تجديد الطابق الثاني - 12 غرفة. المسؤول: أ. نوري' },
    { key: 'groom', name: 'السيد معاذ الزروق', phone: '0917712233', notes: 'تجهيز شقة الزواج - التسليم قبل موعد الفرح' },
    { key: 'family', name: 'أ. عبد الله المصراتي', phone: '0924455661', notes: 'فيلا - طريق الكورنيش' },
    { key: 'school', name: 'مدرسة الأمل الخاصة', phone: '0512633344', notes: 'تجهيز الإدارة - بانتظار اعتماد مجلس الإدارة' },
    { key: 'designer', name: 'مكتب لمسة للتصميم الداخلي', phone: '0913300440', notes: 'شريك - أسعار المصممين', openingBalance: 2800 },
    { key: 'showroom', name: 'زبون المعرض', notes: 'مبيعات المعرض النقدية' },
  ],
  suppliers: [
    { key: 'wood', name: 'شركة الأخشاب الليبية', phone: '0512611122', address: 'مصراتة - قصر أحمد', openingBalance: 6500 },
    { key: 'hw', name: 'مؤسسة الإتقان للإكسسوارات', phone: '0915566778', address: 'مصراتة - شارع طرابلس' },
    { key: 'paint', name: 'مصنع الدهانات الحديثة', phone: '0512647788', address: 'زليتن' },
  ],
  drivers: [{ key: 'saleh', name: 'صالح المنقوش', phone: '0927788990', truckNumber: '7-445566', license: 'L-551209' }],
  accounts: [
    { key: 'rent', name: 'إيجار الورشة والمعرض', kind: 'expense' },
    { key: 'machines', name: 'صيانة الماكينات والأدوات', kind: 'expense' },
  ],

  timeline: [
    { type: 'purchase', key: 'p1', day: 92, supplier: 'wood', invoiceNumber: 'LW-8812', notes: 'آجل 45 يوم',
      items: [{ mat: 'mdf18', qty: 150, price: 88 }, { mat: 'mdf_hg', qty: 40, price: 155 }, { mat: 'ply', qty: 60, price: 40 }, { mat: 'beech', qty: 2, price: 2250 }] },
    { type: 'purchase', key: 'p2', day: 91, supplier: 'hw', invoiceNumber: '1190',
      items: [{ mat: 'hinge', qty: 400, price: 5 }, { mat: 'slide', qty: 60, price: 19 }, { mat: 'handle', qty: 200, price: 6.5 }, { mat: 'edge', qty: 1500, price: 1.2 }, { mat: 'glue', qty: 40, price: 10 }] },
    { type: 'supplierPayment', day: 91, supplier: 'hw', purchase: 'p2', method: 'cash' },
    { type: 'purchase', key: 'p3', day: 90, supplier: 'paint', invoiceNumber: 'MP-330', items: [{ mat: 'varnish', qty: 60, price: 24 }] },
    { type: 'supplierPayment', day: 90, supplier: 'paint', purchase: 'p3', method: 'cash' },
    { type: 'voucher', day: 89, account: 'rent', category: 'إيجار', amount: 4000, notes: 'إيجار الشهر' },

    // ── فندق: 12 باب، التسليم على دفعتين، وفاتورة نهائية لكل دفعة ──────────
    { type: 'proforma', key: 'hotelP', day: 84, customer: 'hotel', notes: 'أبواب غرف الطابق الثاني', discount: { type: 'percent', value: 7 },
      lines: [{ estimate: 'door', qty: 12 }] },
    { type: 'receipt', day: 83, customer: 'hotel', ofInvoice: 'hotelP', share: 0.3, method: 'cheque', reference: 'صك مصرف التجارة 4410', notes: 'عربون 30%' },
    { type: 'workOrdersFromProforma', day: 82, proforma: 'hotelP', prefix: 'door-' },
    { type: 'progress', day: 74, wo: seq('door-', 1, 12), sections: 1, by: 'إبراهيم الشيباني' },
    { type: 'progress', day: 66, wo: seq('door-', 1, 6), sections: 'all', by: 'إبراهيم الشيباني' },
    { type: 'progress', day: 66, wo: seq('door-', 7, 12), sections: 2, by: 'إبراهيم الشيباني' },
    { type: 'convert', key: 'hotelF1', day: 64, proforma: 'hotelP', wos: seq('door-', 1, 6) },
    { type: 'shipping', key: 'hotelS1', day: 64, customer: 'hotel', driver: 'saleh', destination: 'فندق قصر البحر - الطابق الثاني', wos: seq('door-', 1, 6), contents: 'أبواب + حلوق' },
    { type: 'receipt', day: 58, customer: 'hotel', invoice: 'hotelF1', rest: true, method: 'cheque', reference: 'صك 4471', notes: 'تسديد الدفعة الأولى' },
    { type: 'supplierPayment', day: 55, supplier: 'wood', amount: 12000, method: 'bank_transfer', reference: 'تحويل 7781', notes: 'دفعة من الحساب' },
    { type: 'progress', day: 50, wo: seq('door-', 7, 12), sections: 'all', by: 'إبراهيم الشيباني' },
    { type: 'convert', key: 'hotelF2', day: 48, proforma: 'hotelP', wos: seq('door-', 7, 12) },
    { type: 'shipping', key: 'hotelS2', day: 48, customer: 'hotel', driver: 'saleh', destination: 'فندق قصر البحر - الطابق الثاني', wos: seq('door-', 7, 12), contents: 'أبواب + حلوق' },
    { type: 'letter', day: 47, customer: 'hotel', subject: 'محضر تسليم أبواب الطابق الثاني',
      blocks: [
        { type: 'text', content: 'تم بحمد الله تسليم وتركيب عدد 12 باب زان مصمت بغرف الطابق الثاني على دفعتين، وفق المواصفات المعتمدة بالفاتورة المبدئية.' },
        { type: 'list', content: ['الدفعة الأولى: 6 أبواب.', 'الدفعة الثانية: 6 أبواب.', 'ضمان الصناعة سنتان من تاريخ هذا المحضر.'] },
      ] },
    { type: 'receipt', day: 35, customer: 'hotel', amount: 2000, method: 'bank_transfer', reference: 'تحويل 99120', notes: 'دفعة على الحساب', autoAllocate: true },
    { type: 'voucher', day: 59, account: 'rent', category: 'إيجار', amount: 4000, notes: 'إيجار الشهر' },

    // ── عريس: مطبخ + دولاب + سرير، خصم نسبة، توصيل وتركيب ───────────────────
    { type: 'proforma', key: 'groomP', day: 45, customer: 'groom', discount: { type: 'percent', value: 5 }, notes: 'اللون أبيض مع مقابض ذهبية',
      lines: [{ estimate: 'kitchenL', qty: 1 }, { estimate: 'wardrobe3', qty: 1 }, { estimate: 'bed', qty: 1 }] },
    { type: 'receipt', day: 44, customer: 'groom', ofInvoice: 'groomP', share: 0.5, method: 'cash', notes: 'عربون 50%' },
    { type: 'workOrdersFromProforma', day: 43, proforma: 'groomP', prefix: 'groom-' },
    { type: 'progress', day: 36, wo: seq('groom-', 1, 3), sections: 2 },
    { type: 'progress', day: 26, wo: seq('groom-', 1, 3), sections: 'all' },
    { type: 'shipping', key: 'groomS', day: 24, customer: 'groom', driver: 'saleh', destination: 'مصراتة - الغيران - شقة العريس', wos: seq('groom-', 1, 3), contents: 'مطبخ + غرفة نوم مفككة' },
    { type: 'convert', key: 'groomF', day: 23, proforma: 'groomP', wos: seq('groom-', 1, 3) },
    { type: 'receipt', day: 21, customer: 'groom', invoice: 'groomF', rest: true, method: 'cash', notes: 'تسديد كامل بعد التركيب' },
    { type: 'voucher', day: 30, account: 'machines', category: 'صيانة وإصلاح', amount: 650, notes: 'تغيير سكينة ماكينة الحواف' },
    { type: 'voucher', day: 29, account: 'rent', category: 'إيجار', amount: 4000, notes: 'إيجار الشهر' },

    // ── مصمم شريك: وحدات مطبخ جاهزة بسعر المصممين، آجل ──────────────────────
    { type: 'final', key: 'designF', day: 28, customer: 'designer', notes: 'لمشروع شقة - حي 9 يوليو',
      lines: [{ mat: 'lower', qty: 6, tier: 'مصممين ومقاولين' }, { mat: 'upper', qty: 6, tier: 'مصممين ومقاولين' }] },
    { type: 'receipt', day: 14, customer: 'designer', amount: 2000, method: 'cash', autoAllocate: true, notes: 'دفعة على الحساب' },

    // ── المعرض: إنتاج دولابين للعرض والبيع المباشر ────────────────────────────
    { type: 'workOrder', key: 'show-1', day: 40, estimate: 'wardrobeS', notes: 'للمعرض' },
    { type: 'workOrder', key: 'show-2', day: 40, estimate: 'wardrobeS', notes: 'للمعرض' },
    { type: 'progress', day: 30, wo: ['show-1', 'show-2'], sections: 'all' },
    { type: 'final', key: 'showF', day: 6, customer: 'showroom', lines: [{ wo: 'show-1' }], notes: 'بيع من المعرض' },
    { type: 'receipt', day: 6, customer: 'showroom', invoice: 'showF', method: 'card' },
    { type: 'shipping', key: 'showS', day: 5, customer: 'showroom', driver: 'saleh', destination: 'مصراتة - السكت', wos: ['show-1'], contents: 'دولاب سحاب مفكك' },

    // ── عرض سعر بانتظار الاعتماد + متابعة ────────────────────────────────────
    { type: 'proforma', key: 'schoolP', day: 12, customer: 'school', notes: 'صالحة 30 يوماً', lines: [{ estimate: 'desk', qty: 10 }, { custom: 'نقل وتركيب داخل المدرسة', price: 400 }] },
    { type: 'letter', day: 4, customer: 'school', subject: 'متابعة عرض سعر تجهيز الإدارة',
      blocks: [{ type: 'text', content: 'نود متابعة عرض السعر المرسل إليكم بخصوص تجهيز مكاتب الإدارة (10 مكاتب). نأمل إفادتنا بالاعتماد قبل نهاية الشهر لضمان التسليم مع بداية الفصل الثاني.' }] },

    // ── فيلا: مطبخ قيد التصنيع حالياً ─────────────────────────────────────────
    { type: 'proforma', key: 'famP', day: 10, customer: 'family', lines: [{ estimate: 'kitchenI', qty: 1 }, { estimate: 'door', qty: 3 }] },
    { type: 'receipt', day: 9, customer: 'family', ofInvoice: 'famP', share: 0.5, method: 'bank_transfer', reference: 'تحويل 11290' },
    { type: 'workOrdersFromProforma', day: 8, proforma: 'famP', prefix: 'fam-' },
    { type: 'progress', day: 3, wo: seq('fam-', 1, 4), sections: 1 },
    { type: 'purchase', key: 'p4', day: 7, supplier: 'wood', invoiceNumber: 'LW-9120', items: [{ mat: 'mdf18', qty: 80, price: 90 }, { mat: 'beech', qty: 1, price: 2300 }] },
  ],
};
