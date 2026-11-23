import type {
  Invoice,
  InvoiceItem,
  Estimate,
  Customer,
  MasterMaterial
} from '../../../src/types/index';

/**
 * بيانات اختبارية حقيقية للعملاء
 */
export const FIXTURE_CUSTOMERS: Customer[] = [
  {
    id: 'CUST-001',
    name: 'شركة الأفق للمقاولات العامة',
    phone: '0912345678',
    notes: 'عميل معتمد - دفعات عبر صكوك مصدقة'
  },
  {
    id: 'CUST-002',
    name: 'عبد السلام محمد الفرجاني',
    phone: '0925551234',
    notes: 'فيلا حي دمشق - طرابلس'
  }
];

/**
 * بيانات اختبارية للمواد الأولية المستخدمة في الحسابات والتصنيع
 */
export const FIXTURE_MASTER_MATERIALS: MasterMaterial[] = [
  {
    id: 1,
    name: 'بروفيل ألمنيوم جامبو تركي أبيض',
    shortName: 'بروفيل تركي',
    defaultPrice: 85.000,
    unit: 'بار'
  },
  {
    id: 2,
    name: 'زجاج دبل 24 مم شفاف مفرغ سيكوريت',
    shortName: 'زجاج سيكوريت',
    defaultPrice: 120.000,
    unit: 'متر مربع'
  },
  {
    id: 3,
    name: 'إكسسوارات وعجلات سحاب إيطالية ثقيلة',
    shortName: 'عجلات سحاب',
    defaultPrice: 45.000,
    unit: 'طقم'
  },
  {
    id: 4,
    name: 'سيليكون إنشائي ألماني أسود مقاوم للعوامل',
    shortName: 'سيليكون',
    defaultPrice: 18.500,
    unit: 'علبة'
  }
];

/**
 * نماذج فواتير واقعية تطابق الحقول الفعلية في Shams App
 */
export const FIXTURE_INVOICE_FINAL: Invoice = {
  id: 'INV-2026-0042',
  date: '2026-11-20',
  customerName: 'شركة الأفق للمقاولات العامة',
  customerId: 'CUST-001',
  type: 'نهائية',
  items: [
    {
      id: 'ITEM-1',
      desc: 'باب سحاب واجهة رئيسية قطاع جامبو عازل للصوت مع زجاج دبل 24مم',
      unit: 'متر مربع',
      requestedQty: 12.5,
      sellPrice: 380.000,
      chassis: 'ألمنيوم تركي ثقيل',
      length: 250,
      width: 500,
      height: 12,
      serialNumber: 'SN-W-1001',
      notes: 'اللون رمادي مطفي كود 7016'
    },
    {
      id: 'ITEM-2',
      desc: 'شبابيك قلاب حمامات زجاج مثلج مع شبك حماية من الحشرات',
      unit: 'قطعة',
      requestedQty: 4,
      sellPrice: 220.000,
      chassis: 'قطاع خاص',
      length: 60,
      width: 60,
      height: 8,
      serialNumber: 'SN-W-1002',
      notes: 'زجاج دبل مثلج'
    }
  ],
  total: 5630.000,      // (12.5 * 380) + (4 * 220) = 4750 + 880 = 5630.000
  discount: 130.000,    // خصم نقدي مقطوع
  netTotal: 5500.000,   // الصافي المطلوب دفعه
  notes: 'الأسعار شاملة التوصيل والتركيب في موقع المشروع.\nالدفعة الأولى 50% عند التوقيع.',
  terms: 'مدة الضمان سنة كاملة ضد عيوب التصنيع.\nالبضاعة المباعة تخضع لشروط الفحص والمعاينة قبل الاستلام.'
};

export const FIXTURE_INVOICE_PRELIMINARY: Invoice = {
  id: 'INV-P-2026-0015',
  date: '2026-11-22',
  customerName: 'عبد السلام محمد الفرجاني',
  customerId: 'CUST-002',
  type: 'مبدئية',
  items: [
    {
      id: 'ITEM-P1',
      desc: 'مطابخ ألمنيوم كلادينج فاخر شامل المفصلات الهيدروليكية والرخام الصناعي',
      unit: 'متر طولي',
      requestedQty: 8.0,
      sellPrice: 650.000,
      notes: 'اللون خشابي مع أبيض'
    }
  ],
  total: 5200.000,
  discount: 200.000,
  netTotal: 5000.000,
  notes: 'عرض السعر / الفاتورة المبدئية سارية لمدة 15 يوماً من تاريخ الإصدار.',
  terms: 'الدفعة الأولى 50% عند اعتماد الفاتورة، والمتبقي 50% عند الاستلام.'
};

export const FIXTURE_INVOICE_TECHNICIAN: Invoice = {
  id: 'INV-TECH-2026-0008',
  date: '2026-11-21',
  customerName: 'الأسطى نوري الطرابلسي',
  type: 'إنتاجية',
  items: [
    {
      id: 'ITEM-T1',
      desc: 'مصنعية تجميع وتركيب واجهات سحاب مشروع الأفق',
      unit: 'متر مربع',
      requestedQty: 12.5,
      sellPrice: 45.000,
      technicianName: 'نوري الطرابلسي',
      specialty: 'فني واجهات'
    }
  ],
  total: 562.500,
  discount: 0,
  netTotal: 562.500,
  notes: 'تم فحص استلام العمل بنجاح'
};

/**
 * بيانات اختبار التقديرات وحاسبة تكلفة المتر المربع ونسبة الربح
 */
export const FIXTURE_ESTIMATE_CALCULATION: Estimate = {
  id: 'EST-2026-0031',
  date: '2026-11-18',
  desc: 'شباك سحاب دبل جلاس عازل للحرارة',
  chassis: 'قطاع كالدرا إيطالي',
  length: 200, // سم (2.0 متر)
  width: 150,  // سم (1.5 متر)
  height: 10,  // سم سمك القطاع
  materials: [
    { id: 1, name: 'بروفيل كالدرا', qty: 2.5, price: 90.000, worksOf: 'WO-1' },    // 225.000
    { id: 2, name: 'زجاج دبل 24 مم', qty: 3.0, price: 110.000, worksOf: 'WO-1' },   // 330.000 (المساحة 2.0 * 1.5 = 3.0 م²)
    { id: 3, name: 'طقم عجلات وسكك', qty: 1.0, price: 40.000, worksOf: 'WO-2' },    // 40.000
    { id: 4, name: 'سيليكون ومثبتات', qty: 2.0, price: 15.000, worksOf: 'WO-2' }    // 30.000
  ],
  specs: [
    { label: 'نوع الزجاج', value: 'دبل معالج حرارياً' },
    { label: 'اللون', value: 'فضي شامبين' }
  ],
  totalCost: 625.000,       // مجموع تكلفة المواد = 225 + 330 + 40 + 30 = 625.000
  profitPercentage: 28.0,   // نسبة ربح 28%
  sellPrice: 800.000        // سعر البيع المقدر = 625 * (1 + 0.28) = 800.000
};

/**
 * حالات اختبارية لتفقيط الأرقام باللغة العربية (Dinars & Dirhams)
 */
export const FIXTURE_TAFQEET_CASES = [
  {
    amount: 0,
    expectedWords: 'صفر دينار ليبي'
  },
  {
    amount: 1,
    expectedWords: 'فقط واحد دينار ليبي لا غير'
  },
  {
    amount: 2,
    expectedWords: 'فقط اثنان دينار ليبي لا غير'
  },
  {
    amount: 5,
    expectedWords: 'فقط خمسة دينار ليبي لا غير'
  },
  {
    amount: 15,
    expectedWords: 'فقط خمسة عشر دينار ليبي لا غير'
  },
  {
    amount: 100,
    expectedWords: 'فقط مائة دينار ليبي لا غير'
  },
  {
    amount: 1250,
    expectedWords: 'فقط ألف ومائتان وخمسون دينار ليبي لا غير'
  },
  {
    amount: 5500,
    expectedWords: 'فقط خمسة آلاف وخمسمائة دينار ليبي لا غير'
  },
  {
    amount: 5630.250,
    expectedWords: 'فقط خمسة آلاف وستمائة وثلاثون دينار ليبي ومائتان وخمسون درهم لا غير'
  },
  {
    amount: 0.750,
    expectedWords: 'فقط سبعمائة وخمسون درهم لا غير'
  },
  {
    amount: -350,
    expectedWords: 'فقط سالب ثلاثمائة وخمسون دينار ليبي لا غير'
  }
];
