import type { TenantProfile } from '../../api/onboardingApi';
import type {
  AppSettings,
  CustomerSalutationStyle,
  PrintHeaderConfig,
  PrintHeaderItem,
  PrintHeaderItemType,
  PrintHeaderMode,
} from '../../types/index';

export const MIN_PREPRINTED_MARGIN_MM = 0;
export const MAX_PREPRINTED_MARGIN_MM = 90;
export const DEFAULT_PREPRINTED_MARGIN_MM = 35;
export const MIN_HEADER_FONT_SIZE_PX = 8;
export const MAX_HEADER_FONT_SIZE_PX = 36;
export const DEFAULT_HEADER_FONT_SIZE_PX = 13;

const VALID_MODES = new Set<PrintHeaderMode>(['standard', 'compact', 'hr']);
const VALID_ITEM_TYPES = new Set<PrintHeaderItemType>(['text', 'phone', 'email', 'link', 'image']);
const VALID_ALIGNS = new Set<PrintHeaderItem['align']>(['start', 'center', 'end']);
const VALID_DIRS = new Set<PrintHeaderItem['dir']>(['rtl', 'ltr']);
const VALID_SALUTATIONS = new Set<CustomerSalutationStyle>(['formal_sada', 'direct_label']);

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function stripBase64DataUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^data:/i.test(trimmed)) return '';
  return trimmed;
}

function sanitizeHeaderItem(raw: Partial<PrintHeaderItem>, fallbackOrder: number): PrintHeaderItem {
  const type: PrintHeaderItemType = raw.type && VALID_ITEM_TYPES.has(raw.type) ? raw.type : 'text';
  const align: PrintHeaderItem['align'] = raw.align && VALID_ALIGNS.has(raw.align) ? raw.align : 'start';
  const dir: PrintHeaderItem['dir'] = raw.dir && VALID_DIRS.has(raw.dir) ? raw.dir : 'rtl';
  const color = typeof raw.color === 'string' && raw.color.trim() ? raw.color.trim() : '#1e293b';
  const order = Number.isFinite(Number(raw.order)) ? Number(raw.order) : fallbackOrder;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `hdr-item-${fallbackOrder}`,
    type,
    ...(typeof raw.label === 'string' && raw.label.trim() ? { label: raw.label.trim() } : {}),
    value: stripBase64DataUrl(raw.value),
    ...(raw.storageKey ? { storageKey: stripBase64DataUrl(raw.storageKey) } : {}),
    ...(raw.url ? { url: stripBase64DataUrl(raw.url) } : {}),
    align,
    color,
    fontSizePx: Math.round(
      clampNumber(raw.fontSizePx, MIN_HEADER_FONT_SIZE_PX, MAX_HEADER_FONT_SIZE_PX, DEFAULT_HEADER_FONT_SIZE_PX)
    ),
    bold: Boolean(raw.bold),
    dir,
    visible: raw.visible !== false,
    order,
  };
}

/**
 * Sanitizes a PrintHeaderConfig: clamps margins (0-90mm), font sizes (8-36px),
 * sorts items by `order`, and strips any `data:` Base64 payloads.
 */
export function sanitizePrintHeaderConfig(
  config: Partial<PrintHeaderConfig> | PrintHeaderConfig
): PrintHeaderConfig {
  const rawItems = Array.isArray(config.items) ? config.items : [];
  const sanitizedItems = rawItems
    .map((item, idx) => sanitizeHeaderItem(item, idx))
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({ ...item, order: idx }));

  return {
    hideHeaderForPreprinted: Boolean(config.hideHeaderForPreprinted),
    preprintedTopMarginMm: Math.round(
      clampNumber(
        config.preprintedTopMarginMm,
        MIN_PREPRINTED_MARGIN_MM,
        MAX_PREPRINTED_MARGIN_MM,
        DEFAULT_PREPRINTED_MARGIN_MM
      )
    ),
    defaultMode: config.defaultMode && VALID_MODES.has(config.defaultMode) ? config.defaultMode : 'standard',
    customerSalutationStyle:
      config.customerSalutationStyle && VALID_SALUTATIONS.has(config.customerSalutationStyle)
        ? config.customerSalutationStyle
        : 'formal_sada',
    showCustomerPhone: config.showCustomerPhone !== false,
    showDivider: config.showDivider !== false,
    logoPosition: config.logoPosition && VALID_ALIGNS.has(config.logoPosition) ? config.logoPosition : 'center',
    items: sanitizedItems,
  };
}

/**
 * Builds neutral SaaS default print header items solely from the active tenant's own data.
 */
export function buildNeutralDefaultPrintHeaderItems(
  appSettings?: Partial<AppSettings> | null,
  tenantProfile?: Partial<TenantProfile> | null
): PrintHeaderItem[] {
  const companyAr = (appSettings?.companyNameAr || tenantProfile?.name || '').trim();
  const companyEn = (appSettings?.companyNameEn || '').trim();
  const address = (appSettings?.address || '').trim();
  const cr = (appSettings?.cr || '').trim();
  const phones = (appSettings?.phones || '').trim();
  const email = (appSettings?.email || '').trim();
  const website = (appSettings?.website || '').trim();

  const items: PrintHeaderItem[] = [
    {
      id: 'company-ar',
      type: 'text',
      value: companyAr,
      align: 'start',
      color: '#0f172a',
      fontSizePx: 20,
      bold: true,
      dir: 'rtl',
      visible: Boolean(companyAr),
      order: 0,
    },
    {
      id: 'company-en',
      type: 'text',
      value: companyEn,
      align: 'end',
      color: '#0f172a',
      fontSizePx: 18,
      bold: true,
      dir: 'ltr',
      visible: Boolean(companyEn),
      order: 1,
    },
    {
      id: 'address',
      type: 'text',
      value: address,
      align: 'start',
      color: '#475569',
      fontSizePx: 12,
      bold: false,
      dir: 'rtl',
      visible: Boolean(address),
      order: 2,
    },
    {
      id: 'cr',
      type: 'text',
      value: cr,
      align: 'start',
      color: '#475569',
      fontSizePx: 12,
      bold: false,
      dir: 'rtl',
      visible: Boolean(cr),
      order: 3,
    },
    {
      id: 'phones',
      type: 'phone',
      value: phones,
      align: 'start',
      color: '#475569',
      fontSizePx: 12,
      bold: false,
      dir: 'ltr',
      visible: Boolean(phones),
      order: 4,
    },
    {
      id: 'email',
      type: 'email',
      value: email,
      align: 'end',
      color: '#475569',
      fontSizePx: 12,
      bold: false,
      dir: 'ltr',
      visible: Boolean(email),
      order: 5,
    },
    {
      id: 'website',
      type: 'link',
      value: website,
      align: 'end',
      color: '#475569',
      fontSizePx: 12,
      bold: false,
      dir: 'ltr',
      visible: Boolean(website),
      order: 6,
    },
  ];

  return items;
}

/**
 * Resolves the effective PrintHeaderConfig by merging saved tenant preferences with neutral tenant defaults.
 */
export function resolvePrintHeaderConfig(
  appSettings?: Partial<AppSettings> | null,
  tenantProfile?: Partial<TenantProfile> | null
): PrintHeaderConfig {
  const defaultItems = buildNeutralDefaultPrintHeaderItems(appSettings, tenantProfile);
  const saved = appSettings?.printHeaderConfig;
  if (!saved) {
    return sanitizePrintHeaderConfig({
      hideHeaderForPreprinted: false,
      preprintedTopMarginMm: DEFAULT_PREPRINTED_MARGIN_MM,
      defaultMode: 'standard',
      customerSalutationStyle: 'formal_sada',
      showCustomerPhone: true,
      showDivider: true,
      logoPosition: 'center',
      items: defaultItems,
    });
  }

  return sanitizePrintHeaderConfig({
    ...saved,
    items: Array.isArray(saved.items) && saved.items.length > 0 ? saved.items : defaultItems,
  });
}

/**
 * Formats the customer salutation line in invoice headers while preserving technician wording on productivity invoices.
 */
export function formatInvoiceCustomerSalutation(
  customerName: string,
  style: CustomerSalutationStyle = 'formal_sada',
  isProductivity = false
): string {
  const cleanName = (customerName || '').trim();
  if (isProductivity) {
    return `السيد الفني / ${cleanName} المحترم`;
  }
  if (style === 'direct_label') {
    return `اسم العميل / ${cleanName}`;
  }
  return `السادة / ${cleanName} المحترمين`;
}
