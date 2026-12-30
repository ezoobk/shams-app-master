/**
 * First-use guide texts. Each step points at a real element marked `data-guide="…"`; a step whose element is
 * not on screen is skipped, so a user never reads about a button their permissions or plan do not give them.
 */
export interface GuideContext {
  can: (page: string, action: string) => boolean;
  /** The company has no work sections yet, so an estimate has nowhere to put materials. */
  noSections: boolean;
}

export interface GuideAction {
  label: string;
  /** Page to open. */
  tab: string;
}

export interface GuideStep {
  /** `data-guide` name; with several, the first one on screen (desktop, then mobile). None: shown in the middle. */
  target?: string | string[];
  title: string;
  text: string;
  when?: (ctx: GuideContext) => boolean;
  action?: GuideAction;
}

/** Key of the welcome and the general tour in `GuideState.seen`. */
export const WELCOME_KEY = 'welcome';

export const TOUR_STEPS: GuideStep[] = [
  {
    target: ['nav', 'menu-button'],
    title: 'القائمة',
    text: 'من هنا تفتح كل صفحات النظام. تظهر لك الصفحات المتاحة لحسابك فقط.',
  },
  {
    target: 'search',
    title: 'البحث السريع',
    text: 'اكتب اسم أي صفحة أو قسم لتنتقل إليه مباشرة. على الحاسوب يفتحه الاختصار Ctrl + K.',
  },
  {
    target: 'customize-menu',
    title: 'تخصيص القائمة',
    text: 'أخفِ الصفحات التي لا تستعملها لتبقى القائمة قصيرة. يمكنك إظهارها متى شئت، ولا يتأثر بقية المستخدمين.',
  },
  {
    target: ['account', 'sidebar-account'],
    title: 'حسابك',
    text: 'اسمك وصفتك في النظام. تُسجَّل العمليات باسمك، فلا تعمل بحساب شخص آخر.',
  },
  {
    target: 'help',
    title: 'زر المساعدة',
    text: 'يعيد شرح الصفحة المفتوحة في أي وقت، ومنه تعيد هذه الجولة أو توقف الشرح التلقائي.',
  },
];

const canManageSettings = (ctx: GuideContext) => ctx.can('settings', 'manage');

/** Shown first where an estimate is made: without sections the calculator has no place for materials. */
const NO_SECTIONS_STEPS: GuideStep[] = [
  {
    title: 'قبل أول تقدير',
    text: 'لا توجد أقسام أعمال في شركتك بعد، ومن دونها لا مكان للمواد في الحاسبة. اضغط «تحميل البيانات الأولية» داخل الحاسبة، أو من «الإعدادات العامة»، ثم أدخل أسعارك في «المواد والأصناف».',
    when: (ctx) => ctx.noSections && canManageSettings(ctx),
    action: { label: 'افتح الإعدادات', tab: 'settings' },
  },
  {
    title: 'قبل أول تقدير',
    text: 'لا توجد أقسام أعمال في شركتك بعد، ومن دونها لا مكان للمواد في الحاسبة. اطلب من مدير الشركة تحميل البيانات الأولية من «الإعدادات العامة».',
    when: (ctx) => ctx.noSections && !canManageSettings(ctx),
  },
];

export const PAGE_GUIDES: Record<string, { label: string; steps: GuideStep[] }> = {
  dashboard: {
    label: 'لوحة التحكم',
    steps: [
      {
        target: 'page-title',
        title: 'لوحة التحكم',
        text: 'ملخص عمل الشركة. تبدأ الأرقام من الصفر وتتحدّث وحدها كلما أصدرت فاتورة أو أمر تصنيع.',
      },
      {
        target: 'dash-quick',
        title: 'اختصارات الإنشاء',
        text: 'تبدأ بها مستنداً جديداً مباشرة. الفاتورة المبدئية عرض سعر للعميل، والنهائية بيع يُحسب عليه.',
      },
      {
        target: 'dash-stats',
        title: 'أرقام سريعة',
        text: 'ما هو قيد التصنيع، وما صار جاهزاً للبيع، وعدد الفواتير والعملاء. اضغط أي بطاقة لتفتح صفحتها.',
      },
      {
        target: 'dash-finance',
        title: 'المبيعات والمشتريات',
        text: 'مجموع فواتير هذا العام. هذه قيمة الفواتير لا النقد المقبوض. المقبوض تجده في «الخزينة والسندات».',
      },
    ],
  },
  estimates: {
    label: 'التقديرات والعروض',
    steps: [
      ...NO_SECTIONS_STEPS,
      {
        target: 'page-title',
        title: 'التقديرات',
        text: 'هنا تحسب تكلفة كل منتج وربحه وسعر بيعه، ثم تستعمل التقدير في عروض الأسعار وأوامر التصنيع.',
      },
      {
        target: 'est-new',
        title: 'تقدير جديد',
        text: 'يفتح حاسبة التكلفة: اكتب وصف المنتج، أضف مواده وكمياتها، ثم حدّد نسبة الربح.',
      },
      {
        target: 'est-list',
        title: 'من التقدير إلى العميل',
        text: 'هنا تظهر تقديراتك. اضغط «إضافة للسلة» على تقدير أو أكثر، فيظهر شريط أسفل الصفحة تصدر منه فاتورة مبدئية للعميل أو أوامر عمل للمصنع.',
      },
      {
        target: 'sub-tabs',
        title: 'التصنيفات والأقسام',
        text: 'التصنيفات ترتّب تقديراتك، وأقسام الأعمال هي مراحل العمل التي توزّع عليها المواد داخل الحاسبة.',
      },
    ],
  },
  calculator: {
    label: 'حاسبة التكلفة',
    steps: [
      ...NO_SECTIONS_STEPS,
      {
        target: 'calc-specs',
        title: 'مواصفات المنتج',
        text: 'اكتب وصفاً يميّز المنتج، مثل «نافذة سحاب 150×120». الحقول التي عليها * مطلوبة.',
      },
      {
        target: ['calc-section', 'calc-sections-bar'],
        title: 'المواد',
        text: 'توزَّع المواد على أقسام العمل. اضغط «إضافة مادة (سطر)» داخل القسم، ثم اختر المادة واكتب الكمية. إن لم تجد المادة فأضفها من النافذة نفسها.',
      },
      {
        target: 'calc-pricing',
        title: 'التكلفة والربح والسعر',
        text: 'غيّر نسبة الربح فيتغير السعر، أو اكتب السعر فتتغير النسبة. تأكد أن السعر ليس صفراً قبل «حفظ التقدير».',
      },
    ],
  },
  workOrders: {
    label: 'أوامر التصنيع',
    steps: [
      {
        target: 'page-title',
        title: 'أوامر التصنيع',
        text: 'تتابع هنا كل منتج برقمه التسلسلي من بداية التصنيع حتى البيع والنقل.',
      },
      {
        target: 'wo-new',
        title: 'أمر جديد',
        text: '«من تقدير» ينقلك إلى التقديرات: أضف التقدير للسلة ثم اضغط «أوامر عمل للمصنع». و«أمر عمل مفتوح» لأعمال تُضاف تكلفتها أثناء التنفيذ.',
      },
      {
        target: 'sub-tabs',
        title: 'نوعان من الأوامر',
        text: 'منتجات لها تقدير وسعر محدد، وأوامر مفتوحة لعمل عند عميل تتغير بنوده مع الوقت.',
      },
      {
        target: 'wo-list',
        title: 'حالة التصنيع',
        text: 'هنا تظهر المنتجات. اضغط حالة المنتج لتحدّث أقسامه، وعندما يصبح جاهزاً حدّد مربعه لتصدر فاتورته أو أمر نقله.',
        when: (ctx) => ctx.can('workOrders', 'change_status'),
      },
    ],
  },
  pos: {
    label: 'البيع السريع',
    steps: [
      {
        target: 'pos-customer',
        title: '1. العميل',
        text: 'اتركه «عميل نقدي» للبيع العادي. اختر عميلاً مسجّلاً إذا كان البيع يخصّ حسابه.',
      },
      {
        target: 'pos-board',
        title: '2. البنود',
        text: 'اضغط زر المادة أو ابحث عنها لتدخل السلة. و«منتج جاهز» يعرض ما اكتمل تصنيعه ولم يُبع.',
      },
      {
        target: 'pos-cart',
        title: '3. السعر والدفع',
        text: 'راجع الكمية والسعر، فسعر المادة يأتي كما سُجّل في صفحة المواد. ثم اختر طريقة الدفع واضغط «إتمام البيع».',
      },
      {
        target: 'pos-summary',
        title: 'ملخص اليوم',
        text: 'مبيعات اليوم حسب طريقة الدفع، لتطابق بها ما في الصندوق آخر الدوام.',
      },
    ],
  },
  invoices: {
    label: 'سجل الصادر',
    steps: [
      {
        target: 'page-title',
        title: 'سجل الصادر',
        text: 'كل ما أصدرته الشركة: الفواتير وأوامر النقل والمراسلات.',
      },
      {
        target: 'sub-tabs',
        title: 'اختر القسم',
        text: 'فواتيرك في «أرشيف الفواتير»، وفيه تظهر أزرار إنشاء فاتورة مبدئية أو نهائية لمن يملك الصلاحية.',
      },
      {
        target: 'inv-filters',
        title: 'ابحث بسرعة',
        text: 'اكتب رقم الفاتورة أو اسم العميل. وفي أرشيف الفواتير يمكنك عرض غير المدفوعة وحدها.',
      },
      {
        target: 'inv-list',
        title: 'من مبدئية إلى نهائية',
        text: 'عند موافقة العميل افتح «أرشيف الفواتير» واضغط «تعديل» في صف الفاتورة المبدئية، ثم «تحويل إلى نهائية» أسفل الفاتورة.',
        when: (ctx) => ctx.can('invoices', 'edit'),
      },
    ],
  },
  customers: {
    label: 'الحسابات',
    steps: [
      {
        target: 'page-title',
        title: 'الحسابات',
        text: 'العملاء والموردون في مكان واحد. تظهر لك الأقسام المتاحة لحسابك.',
      },
      {
        target: 'sub-tabs',
        title: 'أقسام الحسابات',
        text: 'انتقل بين النظرة العامة والعملاء والموردين. الحسابات العامة لما ليس عميلاً ولا مورداً، كالإيجار.',
      },
      {
        target: 'acc-stats',
        title: 'لنا وعلينا',
        text: 'ما يستحق لك على العملاء وما يستحق عليك للموردين. اضغط أي بطاقة لترى أصحابها.',
      },
      {
        target: 'acc-list',
        title: 'كشف الحساب',
        text: 'من صف كل عميل أو مورد تفتح كشف حسابه بالحركات والرصيد، ثم تطبعه.',
      },
    ],
  },
  payments: {
    label: 'الخزينة والسندات',
    steps: [
      {
        target: 'page-title',
        title: 'الخزينة والسندات',
        text: 'كل مبلغ دخل أو خرج مسجّل هنا بسند له رقم.',
      },
      {
        target: 'pay-new',
        title: 'سند قبض وسند صرف',
        text: '«سند قبض» لمبلغ استلمته، و«سند صرف» لمبلغ دفعته. اربط السند بالفاتورة لينقص المتبقي عليها.',
      },
      {
        target: 'pay-stats',
        title: 'مجاميع الفترة',
        text: 'المقبوض والمدفوع والصافي للفترة المحددة. تبدأ الفترة من أول هذا الشهر.',
      },
      {
        target: 'pay-filters',
        title: 'ابحث عن سند',
        text: 'غيّر التاريخ أو الجهة أو طريقة الدفع. إن لم تجد سنداً قديماً فوسّع الفترة أولاً.',
      },
    ],
  },
  purchases: {
    label: 'المشتريات والتوريد',
    steps: [
      {
        target: 'page-title',
        title: 'المشتريات',
        text: 'سجّل هنا فواتير الموردين لتعرف ما اشتريت وما بقي عليك.',
      },
      {
        target: 'pur-new',
        title: 'فاتورة مشتريات جديدة',
        text: 'اختر المورد من القائمة، أو اكتب اسماً جديداً فيُسجَّل في الموردين عند حفظ الفاتورة، ويظهر ما عليك له في «الحسابات».',
      },
      {
        target: 'pur-stats',
        title: 'المسودات',
        text: 'إن لم تكن التفاصيل جاهزة فاحفظ الفاتورة مسودة مع صورتها، ثم أكملها لاحقاً من هنا.',
      },
      {
        target: 'pur-filters',
        title: 'غير المدفوع',
        text: 'اختر المورد وحالة الدفع لترى ما بقي عليك له.',
      },
    ],
  },
  materials: {
    label: 'المواد والأصناف',
    steps: [
      {
        target: 'page-title',
        title: 'المواد',
        text: 'قائمة موادك وأسعارها. تستعملها حاسبة التكلفة والبيع السريع والفواتير.',
      },
      {
        target: 'mat-new',
        title: 'إضافة مادة',
        text: 'اكتب الاسم والوحدة والسعر، ثم حدّد الأقسام التي تُستعمل فيها لتجدها بسرعة داخل الحاسبة.',
      },
      {
        target: 'mat-list',
        title: 'راجع الأسعار أولاً',
        text: 'المواد المحمّلة مع البيانات الأولية سعرها صفر حتى تعدّله. والبيع السريع يبيع بهذا السعر، فانتبه إن كان سعر التكلفة.',
      },
      {
        target: 'mat-composite',
        title: 'المادة المركّبة',
        text: 'مادة تتكون من عدة مواد، مثل متر نافذة جاهز. يُحسب سعرها من مكوّناتها. وإن كنت تصنعها مسبقاً وتخزنها فاختر «تُصنع مسبقاً ولها رصيد».',
      },
    ],
  },
  inventory: {
    label: 'المخزون',
    steps: [
      {
        target: 'page-title',
        title: 'المخزون',
        text: 'كم عندك من كل مادة. يزيد الرصيد عند تسجيل فاتورة شراء، وينقص عند البيع، وعند صرف المواد لأمر التصنيع، وعند إضافة مادة إلى أمر عمل مفتوح.',
      },
      {
        target: 'inv-activate',
        title: 'البداية بالعدّ',
        text: 'اكتب الكمية الموجودة الآن من كل مادة وتكلفتها. الفواتير السابقة لا تدخل في الرصيد، لأن العدّ يشملها.',
      },
      {
        target: 'inv-list',
        title: 'الأرصدة',
        text: 'اضغط على المادة لترى حركتها كاملة: من أين جاءت كل كمية وأين ذهبت، ولتحدد حد الطلب الذي تُنبَّه عنده. وفي عرض «النواقص» زر ينشر طلب شراء عاماً للموردين.',
      },
      {
        target: 'inv-count',
        title: 'الجرد والتسوية',
        text: 'عندما تعدّ المواد اكتب ما وجدته، ويحسب النظام الفرق. وللتالف والمفقود استعمل «تسوية» مع كتابة السبب. وإن كان لك أكثر من مخزن فأضفه من تبويب «المخازن»، ثم اختر المخزن في كل فاتورة.',
      },
      {
        target: 'inv-costs',
        title: 'متوسط التكلفة',
        text: 'متوسط ما دفعته في الكمية الموجودة، ومعه النقل والجمارك إن كتبتهما في فاتورة الشراء. ومنه تُحسب الأرباح في تبويب «الأرباح والتكاليف».',
      },
    ],
  },
  settings: {
    label: 'الإعدادات العامة',
    steps: [
      {
        target: 'set-company',
        title: 'بيانات الشركة',
        text: 'الاسم والشعار والهاتف كما تظهر أعلى الفواتير. أكملها قبل أول طباعة.',
      },
      {
        target: 'set-starter',
        title: 'تحميل البيانات الأولية',
        text: 'يضيف أقسام العمل والمواد والتصنيفات المقترحة لنشاطك. ابدأ به إن كانت شركتك جديدة، ولن يغيّر ما أدخلته.',
        when: canManageSettings,
      },
      {
        target: 'set-counters',
        title: 'أرقام المستندات',
        text: 'إن كنت تنتقل من نظام أو دفتر سابق فاكتب الرقم الذي تريد أن تبدأ منه فواتيرك.',
        when: canManageSettings,
      },
      {
        target: 'sub-tabs',
        title: 'بقية الإعدادات',
        text: 'شكل المطبوعات والإشعارات والنسخ الاحتياطي في الألسنة أعلى الصفحة.',
      },
    ],
  },
};

/** First things to do, listed in the welcome of a company that has no data yet. */
export const NEW_COMPANY_STEPS = [
  'أكمل بيانات الشركة وشعارها في «الإعدادات العامة».',
  'في الصفحة نفسها اضغط «تحميل البيانات الأولية للنشاط».',
  'أدخل أسعارك في «المواد والأصناف».',
  'أنشئ أول تقدير من «التقديرات والعروض».',
];

/** Which guide belongs to what is on screen; null where there is none yet. */
export function resolveGuideKey(tab: string, viewState: string, estimatesSubTab: string): string | null {
  if (viewState === 'calculator') return tab === 'estimates' ? 'calculator' : null;
  if (viewState === 'edit_invoice' && (tab === 'invoices' || tab === 'materials')) return null;
  if (tab === 'estimates' && estimatesSubTab !== 'estimates') return null;
  return tab !== 'calculator' && Object.hasOwn(PAGE_GUIDES, tab) ? tab : null;
}

/** The steps this user gets now: conditions met and, for a step that points at something, it is on screen. */
export function visibleSteps(steps: readonly GuideStep[], ctx: GuideContext, isOnScreen: (target: string) => boolean): GuideStep[] {
  return steps.filter((step) => {
    if (step.when && !step.when(ctx)) return false;
    if (!step.target) return true;
    return [step.target].flat().some(isOnScreen);
  });
}

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const GAP = 12;
const MARGIN = 12;

/**
 * Where the explanation card goes: under the element, else above, else beside it, else over its lower end.
 * Always fully inside the window.
 */
export function placeCard(target: Box | null, card: { width: number; height: number }, view: { width: number; height: number }): { top: number; left: number } {
  const clampLeft = (left: number) => Math.max(MARGIN, Math.min(left, view.width - card.width - MARGIN));
  const clampTop = (top: number) => Math.max(MARGIN, Math.min(top, view.height - card.height - MARGIN));
  if (!target) return { top: clampTop((view.height - card.height) / 2), left: clampLeft((view.width - card.width) / 2) };
  const centered = clampLeft(target.left + target.width / 2 - card.width / 2);
  const below = target.top + target.height + GAP;
  if (below + card.height + MARGIN <= view.height) return { top: Math.max(MARGIN, below), left: centered };
  const above = target.top - GAP - card.height;
  if (above >= MARGIN) return { top: above, left: centered };
  const middle = clampTop(target.top + target.height / 2 - card.height / 2);
  const before = target.left - GAP - card.width;
  if (before >= MARGIN) return { top: middle, left: before };
  const after = target.left + target.width + GAP;
  if (after + card.width + MARGIN <= view.width) return { top: middle, left: after };
  return { top: view.height - card.height - MARGIN, left: centered };
}
