import { z } from 'zod';
import { cleanPhone, isLibyanMobile, LIBYAN_MOBILE_ERROR } from '../../src/config/phoneNumbers';
import { DEFAULT_REGISTRATION_INDUSTRY, INDUSTRY_KEYS } from '../../src/config/industryProfiles';

export const TENANT_SLUG_REGEX = /^[a-z0-9][a-z0-9-]{2,62}$/;

export const RESERVED_TENANT_SLUGS = new Set<string>([
  'admin',
  'superadmin',
  'api',
  'app',
  'auth',
  'login',
  'register',
  'billing',
  'storage',
  'system',
  'public',
  'health',
  'support',
  'www',
]);

export const tenantSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    TENANT_SLUG_REGEX,
    'معرّف الشركة (Slug) يجب أن يتكون من 3 إلى 63 حرفاً (أحرف إنجليزية صغيرة وأرقام وشرطة فقط، ويبدأ بحرف أو رقم).'
  )
  .refine((val: string) => !RESERVED_TENANT_SLUGS.has(val), {
    message: 'معرّف الشركة المختار محجوز للنظام ولا يمكن استخدامه.',
  });

export const registerTenantSchema = z.object({
  companyName: z.string().trim().min(2, 'اسم الشركة مطلوب (حرفان على الأقل)').max(120),
  companyNameEn: z.string().trim().max(120).optional().default(''),
  slug: z
    .union([z.literal(''), tenantSlugSchema])
    .optional()
    .transform((v) => (typeof v === 'string' && v.trim() !== '' ? v.trim().toLowerCase() : undefined)),
  adminDisplayName: z.string().trim().min(2, 'اسم المدير الأول مطلوب').max(100),
  adminJobTitle: z.string().trim().max(80).optional().default('المدير العام'),
  adminUsername: z
    .string()
    .trim()
    .min(3, 'اسم المستخدم يجب أن لا يقل عن 3 أحرف')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'اسم المستخدم يقبل أحرفاً إنجليزية وأرقاماً و(. _ -) فقط'),
  adminPassword: z
    .string()
    .min(8, 'كلمة المرور للمدير الأول يجب أن لا تقل عن 8 أحرف')
    .max(128),
  phone: z.string('رقم الهاتف مطلوب.').refine(isLibyanMobile, LIBYAN_MOBILE_ERROR).transform(cleanPhone),
  invoicePrefix: z.string().trim().min(1).max(16).optional().default('Ref'),
  currency: z.string().trim().min(1).max(16).optional().default('د.ل'),
  industry: z.enum(INDUSTRY_KEYS).optional().default(DEFAULT_REGISTRATION_INDUSTRY),
});

export const onboardingUpdateSchema = z.object({
  companyName: z.string().trim().min(2).max(120).optional(),
  companyNameEn: z.string().trim().max(120).optional(),
  address: z.string().trim().max(240).optional(),
  phones: z.string().trim().max(120).optional(),
  cr: z.string().trim().max(80).optional(),
  email: z.string().trim().max(120).optional(),
  website: z.string().trim().max(120).optional(),
  logoBase64: z.string().nullable().optional(),
  stamp: z.string().nullable().optional(),
  signature: z.string().nullable().optional(),
  invoicePrefix: z.string().trim().min(1).max(16).optional(),
  currency: z.string().trim().min(1).max(16).optional(),
  markCompleted: z.boolean().optional().default(true),
});

export interface RegisteredTenantRow {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  plan: string;
  status: string;
  trial_ends_at: string;
  max_users: number;
  onboarding_completed: boolean;
  user_uid: string;
  user_id: string;
  username: string;
  display_name: string;
  permissions: Record<string, string[]> | null;
}

export interface TenantRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  status: string;
  trial_ends_at: string | null;
  max_users: number;
  onboarding_completed: boolean;
  onboarding_completed_at: string | null;
  settings: Record<string, unknown> | null;
}

export function mapTenantRow(row: TenantRow) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    plan: row.plan,
    status: row.status,
    trialEndsAt: row.trial_ends_at,
    maxUsers: row.max_users,
    onboardingCompleted: row.onboarding_completed,
    onboardingCompletedAt: row.onboarding_completed_at,
    settings: row.settings ?? {},
  };
}
