import type { EstimateCategory, MasterItem, MasterMaterial, WorkTemplate, WorksOf } from '../types';

/**
 * Industry profiles drive the product-spec labels shown on calculators, work orders, invoices and
 * prints, plus the optional starter catalog a tenant can load from Settings.
 *
 * Products keep four storage slots (`chassis`, `length`, `width`, `height`) so every existing data
 * flow (estimate → work order → invoice → shipping) stays unchanged; each industry only relabels,
 * retypes, hides or requires those slots.
 */
export const INDUSTRY_KEYS = ['trailers', 'aluminum', 'blacksmith', 'carpentry', 'contracting', 'general'] as const;
export type IndustryKey = (typeof INDUSTRY_KEYS)[number];

/** Tenants created before industry profiles existed have no `industry` and keep the legacy layout. */
export const LEGACY_INDUSTRY: IndustryKey = 'trailers';
/** Industry recorded for a new registration that did not pick one. */
export const DEFAULT_REGISTRATION_INDUSTRY: IndustryKey = 'general';

export const PRODUCT_FIELD_KEYS = ['chassis', 'length', 'width', 'height'] as const;
export type ProductFieldKey = (typeof PRODUCT_FIELD_KEYS)[number];

export interface ProductFieldConfig {
  key: ProductFieldKey;
  label: string;
  type: 'text' | 'number';
  enabled: boolean;
  required: boolean;
  showInPrint: boolean;
  placeholder?: string;
}

export interface IndustryStarterData {
  estimateCategories: EstimateCategory[];
  masterMaterials: MasterMaterial[];
  worksOf: WorksOf[];
  masterItems: MasterItem[];
  /** Suggested work templates, written with the starter ids above (mapped to the tenant's rows on load). */
  workTemplates: WorkTemplate[];
}

export interface IndustryProfile {
  key: IndustryKey;
  labelAr: string;
  labelEn: string;
  productExample: string;
  categoryExample: string;
  productFields: ProductFieldConfig[];
  starter: IndustryStarterData;
}

const field = (
  key: ProductFieldKey,
  label: string,
  type: ProductFieldConfig['type'],
  options: Partial<Omit<ProductFieldConfig, 'key' | 'label' | 'type'>> = {}
): ProductFieldConfig => ({
  key,
  label,
  type,
  enabled: options.enabled ?? true,
  required: options.required ?? false,
  showInPrint: options.showInPrint ?? true,
  placeholder: options.placeholder,
});

/** One starter template stage: a section id and its items, each `itemId` or `[itemId, materialId, qty]`. */
type StarterStage = [string, Array<string | [string, string, number]>];

const tpl = (id: string, name: string, categoryId: string | null, stages: StarterStage[]): WorkTemplate => ({
  id,
  name,
  categoryId,
  sections: stages.map(([worksOfId, items]) => ({
    worksOfId,
    items: items.map((it) =>
      typeof it === 'string'
        ? { masterItemId: it }
        : { masterItemId: it[0], defaultMaterialId: it[1], defaultQty: it[2] }
    ),
  })),
  isActive: true,
  version: 1,
});

const hidden = (key: ProductFieldKey, label: string, type: ProductFieldConfig['type']): ProductFieldConfig =>
  field(key, label, type, { enabled: false, showInPrint: false });

export const INDUSTRY_PROFILES: Record<IndustryKey, IndustryProfile> = {
  trailers: {
    key: 'trailers',
    labelAr: 'مقطورات وبيوت متنقلة',
    labelEn: 'Trailers & Mobile Homes',
    productExample: 'مثال: مقطورة 3 محور',
    categoryExample: 'مثال: مقطورات سكنية',
    productFields: [
      field('chassis', 'الشاصية', 'text', { required: true, placeholder: 'نوع الشاصية' }),
      field('length', 'الطول (م)', 'number', { required: true }),
      field('width', 'العرض (م)', 'number', { required: true }),
      field('height', 'الارتفاع (م)', 'number', { required: true }),
    ],
    starter: {
      estimateCategories: [
        { id: 'starter-cat-trailers-1', name: 'مقطورات سكنية' },
        { id: 'starter-cat-trailers-2', name: 'مقطورات نقل' },
      ],
      masterMaterials: [
        { id: 'starter-mat-trailers-1', name: 'عوارض حديد', shortName: 'عوارض', defaultPrice: 0, unit: 'قطعة' },
        { id: 'starter-mat-trailers-2', name: 'طلاء حراري', shortName: 'طلاء', defaultPrice: 0, unit: 'لتر' },
        { id: 'starter-mat-trailers-3', name: 'محاور وإطارات', shortName: 'محاور', defaultPrice: 0, unit: 'طقم' },
      ],
      worksOf: [
        { id: 'starter-wo-trailers-1', name: 'الهيكل المعدني', orderIndex: 1 },
        { id: 'starter-wo-trailers-2', name: 'أعمال الحدادة', orderIndex: 2 },
        { id: 'starter-wo-trailers-3', name: 'أعمال التشطيب', orderIndex: 3 },
      ],
      masterItems: [
        { id: 'starter-it-trailers-1', worksOfId: 'starter-wo-trailers-1', name: 'تصنيع الشاصية' },
        { id: 'starter-it-trailers-2', worksOfId: 'starter-wo-trailers-1', name: 'القاعدة' },
        { id: 'starter-it-trailers-3', worksOfId: 'starter-wo-trailers-2', name: 'الأبواب' },
      ],
      workTemplates: [
        tpl('starter-tpl-trailers-1', 'مقطورة سكنية', 'starter-cat-trailers-1', [
          ['starter-wo-trailers-1', [['starter-it-trailers-1', 'starter-mat-trailers-1', 1], 'starter-it-trailers-2']],
          ['starter-wo-trailers-2', ['starter-it-trailers-3']],
          ['starter-wo-trailers-3', []],
        ]),
        tpl('starter-tpl-trailers-2', 'مقطورة نقل', 'starter-cat-trailers-2', [
          ['starter-wo-trailers-1', [['starter-it-trailers-1', 'starter-mat-trailers-1', 1], 'starter-it-trailers-2']],
          ['starter-wo-trailers-3', []],
        ]),
      ],
    },
  },
  aluminum: {
    key: 'aluminum',
    labelAr: 'ألمنيوم وزجاج',
    labelEn: 'Aluminum & Glass',
    productExample: 'مثال: نافذة سحاب مزدوجة',
    categoryExample: 'مثال: نوافذ',
    productFields: [
      field('chassis', 'نوع القطاع', 'text', { required: true, placeholder: 'مثال: سحاب / مفصلي' }),
      field('length', 'العرض (سم)', 'number'),
      field('width', 'الارتفاع (سم)', 'number'),
      field('height', 'اللون / الزجاج', 'text', { placeholder: 'مثال: أبيض - زجاج مزدوج' }),
    ],
    starter: {
      estimateCategories: [
        { id: 'starter-cat-aluminum-1', name: 'نوافذ' },
        { id: 'starter-cat-aluminum-2', name: 'أبواب' },
        { id: 'starter-cat-aluminum-3', name: 'واجهات' },
      ],
      masterMaterials: [
        { id: 'starter-mat-aluminum-1', name: 'قطاعات ألمنيوم', shortName: 'قطاع', defaultPrice: 0, unit: 'متر' },
        { id: 'starter-mat-aluminum-2', name: 'زجاج', shortName: 'زجاج', defaultPrice: 0, unit: 'م²' },
        { id: 'starter-mat-aluminum-3', name: 'إكسسوارات ومقابض', shortName: 'إكسسوار', defaultPrice: 0, unit: 'طقم' },
      ],
      worksOf: [
        { id: 'starter-wo-aluminum-1', name: 'القص والتجميع', orderIndex: 1 },
        { id: 'starter-wo-aluminum-2', name: 'تركيب الزجاج', orderIndex: 2 },
        { id: 'starter-wo-aluminum-3', name: 'التركيب بالموقع', orderIndex: 3 },
      ],
      masterItems: [
        { id: 'starter-it-aluminum-1', worksOfId: 'starter-wo-aluminum-1', name: 'قص القطاعات' },
        { id: 'starter-it-aluminum-2', worksOfId: 'starter-wo-aluminum-2', name: 'تركيب الزجاج والجوانات' },
        { id: 'starter-it-aluminum-3', worksOfId: 'starter-wo-aluminum-3', name: 'التركيب والتشطيب' },
      ],
      workTemplates: [
        tpl('starter-tpl-aluminum-1', 'نافذة سحاب', 'starter-cat-aluminum-1', [
          ['starter-wo-aluminum-1', [['starter-it-aluminum-1', 'starter-mat-aluminum-1', 1]]],
          ['starter-wo-aluminum-2', [['starter-it-aluminum-2', 'starter-mat-aluminum-2', 1]]],
          ['starter-wo-aluminum-3', [['starter-it-aluminum-3', 'starter-mat-aluminum-3', 1]]],
        ]),
        tpl('starter-tpl-aluminum-2', 'باب مفصلي', 'starter-cat-aluminum-2', [
          ['starter-wo-aluminum-1', [['starter-it-aluminum-1', 'starter-mat-aluminum-1', 1]]],
          ['starter-wo-aluminum-3', [['starter-it-aluminum-3', 'starter-mat-aluminum-3', 1]]],
        ]),
        tpl('starter-tpl-aluminum-3', 'واجهة زجاج', 'starter-cat-aluminum-3', [
          ['starter-wo-aluminum-1', [['starter-it-aluminum-1', 'starter-mat-aluminum-1', 1]]],
          ['starter-wo-aluminum-2', [['starter-it-aluminum-2', 'starter-mat-aluminum-2', 1]]],
          ['starter-wo-aluminum-3', ['starter-it-aluminum-3']],
        ]),
      ],
    },
  },
  blacksmith: {
    key: 'blacksmith',
    labelAr: 'حدادة وهياكل معدنية',
    labelEn: 'Blacksmith & Steel Works',
    productExample: 'مثال: باب حديد مزدوج',
    categoryExample: 'مثال: أبواب وبوابات',
    productFields: [
      field('chassis', 'نوع المعدن / السماكة', 'text', { placeholder: 'مثال: حديد 2 مم' }),
      field('length', 'الطول', 'number'),
      field('width', 'العرض', 'number'),
      field('height', 'الارتفاع', 'number'),
    ],
    starter: {
      estimateCategories: [
        { id: 'starter-cat-blacksmith-1', name: 'أبواب وبوابات' },
        { id: 'starter-cat-blacksmith-2', name: 'هناجر وهياكل' },
        { id: 'starter-cat-blacksmith-3', name: 'درابزين وحماية' },
      ],
      masterMaterials: [
        { id: 'starter-mat-blacksmith-1', name: 'حديد مربع / مستطيل', shortName: 'حديد', defaultPrice: 0, unit: 'قطعة' },
        { id: 'starter-mat-blacksmith-2', name: 'صاج', shortName: 'صاج', defaultPrice: 0, unit: 'لوح' },
        { id: 'starter-mat-blacksmith-3', name: 'أسلاك لحام', shortName: 'لحام', defaultPrice: 0, unit: 'كجم' },
        { id: 'starter-mat-blacksmith-4', name: 'دهان', shortName: 'دهان', defaultPrice: 0, unit: 'لتر' },
      ],
      worksOf: [
        { id: 'starter-wo-blacksmith-1', name: 'القص واللحام', orderIndex: 1 },
        { id: 'starter-wo-blacksmith-2', name: 'التجليخ والدهان', orderIndex: 2 },
        { id: 'starter-wo-blacksmith-3', name: 'التركيب', orderIndex: 3 },
      ],
      masterItems: [
        { id: 'starter-it-blacksmith-1', worksOfId: 'starter-wo-blacksmith-1', name: 'الهيكل' },
        { id: 'starter-it-blacksmith-2', worksOfId: 'starter-wo-blacksmith-2', name: 'الدهان النهائي' },
        { id: 'starter-it-blacksmith-3', worksOfId: 'starter-wo-blacksmith-3', name: 'التركيب بالموقع' },
      ],
      workTemplates: [
        tpl('starter-tpl-blacksmith-1', 'بوابة', 'starter-cat-blacksmith-1', [
          ['starter-wo-blacksmith-1', [['starter-it-blacksmith-1', 'starter-mat-blacksmith-1', 1]]],
          ['starter-wo-blacksmith-2', [['starter-it-blacksmith-2', 'starter-mat-blacksmith-4', 1]]],
          ['starter-wo-blacksmith-3', ['starter-it-blacksmith-3']],
        ]),
        tpl('starter-tpl-blacksmith-2', 'هيكل هنجر', 'starter-cat-blacksmith-2', [
          ['starter-wo-blacksmith-1', [['starter-it-blacksmith-1', 'starter-mat-blacksmith-1', 1]]],
          ['starter-wo-blacksmith-3', ['starter-it-blacksmith-3']],
        ]),
        tpl('starter-tpl-blacksmith-3', 'حماية نوافذ', 'starter-cat-blacksmith-3', [
          ['starter-wo-blacksmith-1', [['starter-it-blacksmith-1', 'starter-mat-blacksmith-1', 1]]],
          ['starter-wo-blacksmith-2', [['starter-it-blacksmith-2', 'starter-mat-blacksmith-4', 1]]],
        ]),
      ],
    },
  },
  carpentry: {
    key: 'carpentry',
    labelAr: 'نجارة وأثاث',
    labelEn: 'Carpentry & Furniture',
    productExample: 'مثال: خزانة مطبخ علوية',
    categoryExample: 'مثال: مطابخ',
    productFields: [
      field('chassis', 'نوع الخشب', 'text', { placeholder: 'مثال: MDF / زان' }),
      field('length', 'الطول', 'number'),
      field('width', 'العرض', 'number'),
      field('height', 'العمق / السمك', 'number'),
    ],
    starter: {
      estimateCategories: [
        { id: 'starter-cat-carpentry-1', name: 'مطابخ' },
        { id: 'starter-cat-carpentry-2', name: 'غرف نوم' },
        { id: 'starter-cat-carpentry-3', name: 'أبواب خشبية' },
      ],
      masterMaterials: [
        { id: 'starter-mat-carpentry-1', name: 'ألواح خشب', shortName: 'لوح', defaultPrice: 0, unit: 'لوح' },
        { id: 'starter-mat-carpentry-2', name: 'إكسسوارات ومفصلات', shortName: 'إكسسوار', defaultPrice: 0, unit: 'طقم' },
        { id: 'starter-mat-carpentry-3', name: 'ورنيش / دهان', shortName: 'دهان', defaultPrice: 0, unit: 'لتر' },
      ],
      worksOf: [
        { id: 'starter-wo-carpentry-1', name: 'التقطيع', orderIndex: 1 },
        { id: 'starter-wo-carpentry-2', name: 'التجميع', orderIndex: 2 },
        { id: 'starter-wo-carpentry-3', name: 'الدهان والتشطيب', orderIndex: 3 },
      ],
      masterItems: [
        { id: 'starter-it-carpentry-1', worksOfId: 'starter-wo-carpentry-1', name: 'تقطيع الألواح' },
        { id: 'starter-it-carpentry-2', worksOfId: 'starter-wo-carpentry-2', name: 'تجميع الوحدات' },
        { id: 'starter-it-carpentry-3', worksOfId: 'starter-wo-carpentry-3', name: 'الدهان النهائي' },
      ],
      workTemplates: [
        tpl('starter-tpl-carpentry-1', 'مطبخ', 'starter-cat-carpentry-1', [
          ['starter-wo-carpentry-1', [['starter-it-carpentry-1', 'starter-mat-carpentry-1', 1]]],
          ['starter-wo-carpentry-2', [['starter-it-carpentry-2', 'starter-mat-carpentry-2', 1]]],
          ['starter-wo-carpentry-3', [['starter-it-carpentry-3', 'starter-mat-carpentry-3', 1]]],
        ]),
        tpl('starter-tpl-carpentry-2', 'غرفة نوم', 'starter-cat-carpentry-2', [
          ['starter-wo-carpentry-1', [['starter-it-carpentry-1', 'starter-mat-carpentry-1', 1]]],
          ['starter-wo-carpentry-2', [['starter-it-carpentry-2', 'starter-mat-carpentry-2', 1]]],
          ['starter-wo-carpentry-3', [['starter-it-carpentry-3', 'starter-mat-carpentry-3', 1]]],
        ]),
        tpl('starter-tpl-carpentry-3', 'باب داخلي', 'starter-cat-carpentry-3', [
          ['starter-wo-carpentry-1', [['starter-it-carpentry-1', 'starter-mat-carpentry-1', 1]]],
          ['starter-wo-carpentry-3', [['starter-it-carpentry-3', 'starter-mat-carpentry-3', 1]]],
        ]),
      ],
    },
  },
  contracting: {
    key: 'contracting',
    labelAr: 'مقاولات وتشطيبات',
    labelEn: 'Contracting & Finishing',
    productExample: 'مثال: تشطيب شقة 120 م²',
    categoryExample: 'مثال: تشطيبات داخلية',
    productFields: [
      field('chassis', 'الموقع / المشروع', 'text', { placeholder: 'مثال: حي الأندلس - عمارة 4' }),
      field('length', 'الكمية', 'number'),
      field('width', 'الوحدة', 'text', { placeholder: 'م² / م.ط / مقطوعية' }),
      hidden('height', 'الارتفاع', 'number'),
    ],
    starter: {
      estimateCategories: [
        { id: 'starter-cat-contracting-1', name: 'أعمال إنشائية' },
        { id: 'starter-cat-contracting-2', name: 'تشطيبات داخلية' },
        { id: 'starter-cat-contracting-3', name: 'صيانة' },
      ],
      masterMaterials: [
        { id: 'starter-mat-contracting-1', name: 'إسمنت', shortName: 'إسمنت', defaultPrice: 0, unit: 'كيس' },
        { id: 'starter-mat-contracting-2', name: 'بلاط / سيراميك', shortName: 'بلاط', defaultPrice: 0, unit: 'م²' },
        { id: 'starter-mat-contracting-3', name: 'دهانات', shortName: 'دهان', defaultPrice: 0, unit: 'لتر' },
      ],
      worksOf: [
        { id: 'starter-wo-contracting-1', name: 'أعمال الهيكل', orderIndex: 1 },
        { id: 'starter-wo-contracting-2', name: 'أعمال التشطيب', orderIndex: 2 },
        { id: 'starter-wo-contracting-3', name: 'التسليم', orderIndex: 3 },
      ],
      masterItems: [
        { id: 'starter-it-contracting-1', worksOfId: 'starter-wo-contracting-1', name: 'البناء واللياسة' },
        { id: 'starter-it-contracting-2', worksOfId: 'starter-wo-contracting-2', name: 'البلاط والدهان' },
        { id: 'starter-it-contracting-3', worksOfId: 'starter-wo-contracting-3', name: 'الفحص والتسليم' },
      ],
      workTemplates: [
        tpl('starter-tpl-contracting-1', 'تشطيب شقة', 'starter-cat-contracting-2', [
          ['starter-wo-contracting-2', [['starter-it-contracting-2', 'starter-mat-contracting-2', 1]]],
          ['starter-wo-contracting-3', ['starter-it-contracting-3']],
        ]),
        tpl('starter-tpl-contracting-2', 'أعمال بناء', 'starter-cat-contracting-1', [
          ['starter-wo-contracting-1', [['starter-it-contracting-1', 'starter-mat-contracting-1', 1]]],
          ['starter-wo-contracting-3', ['starter-it-contracting-3']],
        ]),
        tpl('starter-tpl-contracting-3', 'صيانة دهان', 'starter-cat-contracting-3', [
          ['starter-wo-contracting-2', [['starter-it-contracting-2', 'starter-mat-contracting-3', 1]]],
        ]),
      ],
    },
  },
  general: {
    key: 'general',
    labelAr: 'ورشة / مصنع عام',
    labelEn: 'General Workshop',
    productExample: 'مثال: اسم المنتج أو الخدمة',
    categoryExample: 'مثال: منتجات',
    productFields: [
      field('chassis', 'المواصفة الرئيسية', 'text', { placeholder: 'مثال: النوع أو الموديل' }),
      field('length', 'الطول', 'number'),
      field('width', 'العرض', 'number'),
      field('height', 'الارتفاع', 'number'),
    ],
    starter: {
      estimateCategories: [{ id: 'starter-cat-general-1', name: 'منتجات' }],
      masterMaterials: [],
      worksOf: [
        { id: 'starter-wo-general-1', name: 'التصنيع', orderIndex: 1 },
        { id: 'starter-wo-general-2', name: 'التشطيب', orderIndex: 2 },
      ],
      masterItems: [],
      workTemplates: [
        tpl('starter-tpl-general-1', 'منتج', 'starter-cat-general-1', [
          ['starter-wo-general-1', []],
          ['starter-wo-general-2', []],
        ]),
      ],
    },
  },
};

export function isIndustryKey(value: unknown): value is IndustryKey {
  return typeof value === 'string' && (INDUSTRY_KEYS as readonly string[]).includes(value);
}

/** Resolves the tenant's industry, treating a missing value as the legacy trailers layout. */
export function resolveIndustryKey(value: unknown): IndustryKey {
  return isIndustryKey(value) ? value : LEGACY_INDUSTRY;
}

export function getIndustryProfile(value: unknown): IndustryProfile {
  return INDUSTRY_PROFILES[resolveIndustryKey(value)];
}

interface ProductFieldSettingsSource {
  industry?: unknown;
  productFields?: unknown;
}

function normalizeFieldOverride(raw: unknown, fallback: ProductFieldConfig): ProductFieldConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  const r = raw as Partial<ProductFieldConfig>;
  const label = typeof r.label === 'string' && r.label.trim() ? r.label.trim() : fallback.label;
  const enabled = typeof r.enabled === 'boolean' ? r.enabled : fallback.enabled;
  return {
    key: fallback.key,
    label,
    type: r.type === 'text' || r.type === 'number' ? r.type : fallback.type,
    enabled,
    required: enabled && (typeof r.required === 'boolean' ? r.required : fallback.required),
    showInPrint: typeof r.showInPrint === 'boolean' ? r.showInPrint : fallback.showInPrint,
    placeholder: typeof r.placeholder === 'string' ? r.placeholder : fallback.placeholder,
  };
}

/**
 * Returns the four product fields for a tenant: the industry profile's defaults, overridden per
 * slot by any custom `productFields` saved in the tenant's settings.
 */
export function resolveProductFields(settings: ProductFieldSettingsSource | null | undefined): ProductFieldConfig[] {
  const profile = getIndustryProfile(settings?.industry);
  const overrides = Array.isArray(settings?.productFields) ? (settings?.productFields as unknown[]) : [];
  return profile.productFields.map((def) => {
    const override = overrides.find(
      (o) => !!o && typeof o === 'object' && (o as { key?: unknown }).key === def.key
    );
    return normalizeFieldOverride(override, def);
  });
}

export interface ProductSpecsSource {
  chassis?: unknown;
  length?: unknown;
  width?: unknown;
  height?: unknown;
}

export interface ProductSpecEntry {
  key: ProductFieldKey;
  label: string;
  value: string;
}

function toDisplayValue(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  const s = String(raw).trim();
  return s === '0' ? '' : s;
}

/**
 * Lists the enabled, non-empty spec values of a product with their tenant labels.
 * `forPrint` additionally drops fields the tenant hid from printed documents.
 */
export function getProductSpecEntries(
  item: ProductSpecsSource | null | undefined,
  fields: ProductFieldConfig[],
  options: { forPrint?: boolean } = {}
): ProductSpecEntry[] {
  if (!item) return [];
  return fields
    .filter((f) => f.enabled && (!options.forPrint || f.showInPrint))
    .map((f) => ({ key: f.key, label: f.label, value: toDisplayValue(item[f.key]) }))
    .filter((e) => e.value !== '');
}

/** Compact one-line spec summary, e.g. "الشاصية: X | الطول: 6 | العرض: 2.4". */
export function formatProductSpecs(
  item: ProductSpecsSource | null | undefined,
  fields: ProductFieldConfig[],
  options: { forPrint?: boolean; separator?: string } = {}
): string {
  return getProductSpecEntries(item, fields, options)
    .map((e) => `${e.label}: ${e.value}`)
    .join(options.separator ?? ' | ');
}

/** True when every required, enabled product field has a value. */
export function areRequiredProductFieldsFilled(
  item: ProductSpecsSource | null | undefined,
  fields: ProductFieldConfig[]
): boolean {
  return fields
    .filter((f) => f.enabled && f.required)
    .every((f) => toDisplayValue(item?.[f.key]) !== '');
}

/** The primary (first slot) field label, used for search placeholders and column headers. */
export function getPrimaryFieldLabel(fields: ProductFieldConfig[]): string {
  const primary = fields.find((f) => f.key === 'chassis');
  return primary && primary.enabled ? primary.label : '';
}

export interface CompactSpecEntry {
  key: string;
  label: string;
  value: string;
  /** Full field labels of a grouped entry, for tooltips. */
  title?: string;
}

/**
 * Compact form for narrow table cells: runs of two or more consecutive numeric fields collapse into
 * one "الأبعاد: 11×2.4×3" entry (full labels kept in `title`); other fields stay "label: value".
 */
export function getCompactProductSpecEntries(
  item: ProductSpecsSource | null | undefined,
  fields: ProductFieldConfig[],
  options: { forPrint?: boolean } = {}
): CompactSpecEntry[] {
  const entries = getProductSpecEntries(item, fields, options);
  const typeOf = (key: ProductFieldKey) => fields.find((f) => f.key === key)?.type;
  const out: CompactSpecEntry[] = [];
  let run: ProductSpecEntry[] = [];
  const flush = () => {
    if (run.length >= 2) {
      out.push({
        key: run.map((e) => e.key).join('-'),
        label: 'الأبعاد',
        value: run.map((e) => e.value).join('×'),
        title: run.map((e) => e.label).join(' × '),
      });
    } else {
      out.push(...run.map((e) => ({ key: e.key, label: e.label, value: e.value })));
    }
    run = [];
  };
  for (const entry of entries) {
    if (typeOf(entry.key) === 'number') {
      run.push(entry);
    } else {
      flush();
      out.push({ key: entry.key, label: entry.label, value: entry.value });
    }
  }
  flush();
  return out;
}
