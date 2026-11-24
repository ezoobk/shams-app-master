import { z } from 'zod';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const monthRegex = /^\d{4}-\d{2}$/;

export const AnalyzeDaySchema = z.object({
  date: z.string().regex(dateRegex, 'صيغة التاريخ يجب أن تكون YYYY-MM-DD'),
  employeeId: z.string().min(1).optional(),
  employeeIds: z.array(z.string()).optional(),
  includeInactive: z.boolean().optional().default(false),
});

export const AnalyzeMonthSchema = z.object({
  yearMonth: z.string().regex(monthRegex, 'صيغة الشهر يجب أن تكون YYYY-MM'),
  employeeId: z.string().min(1).optional(),
  employeeIds: z.array(z.string()).optional(),
  includeInactive: z.boolean().optional().default(false),
  startDate: z.string().regex(dateRegex).optional(),
  endDate: z.string().regex(dateRegex).optional(),
  periodStart: z.string().regex(dateRegex).optional(),
  periodEnd: z.string().regex(dateRegex).optional(),
});

export const DetectOvertimeSchema = z.object({
  date: z.string().regex(dateRegex, 'صيغة التاريخ يجب أن تكون YYYY-MM-DD'),
});

export const CalculateEmployeePayrollSchema = z.object({
  employeeId: z.string().min(1, 'معرّف الموظف مطلوب'),
  yearMonth: z.string().regex(monthRegex, 'صيغة الشهر يجب أن تكون YYYY-MM'),
  customStartDate: z.string().regex(dateRegex).optional(),
  customEndDate: z.string().regex(dateRegex).optional(),
  periodStart: z.string().regex(dateRegex).optional(),
  periodEnd: z.string().regex(dateRegex).optional(),
});

export const CalculateMonthPayrollSchema = z.object({
  yearMonth: z.string().regex(monthRegex, 'صيغة الشهر يجب أن تكون YYYY-MM'),
  customStartDate: z.string().regex(dateRegex).optional(),
  customEndDate: z.string().regex(dateRegex).optional(),
  periodStart: z.string().regex(dateRegex).optional(),
  periodEnd: z.string().regex(dateRegex).optional(),
});

export const CalculateSettlementSchema = z.object({
  employeeId: z.string().min(1, 'معرّف الموظف مطلوب'),
  terminationDate: z.string().regex(dateRegex, 'تاريخ إنهاء الخدمة مطلوب بصيغة YYYY-MM-DD'),
  month: z.string().regex(monthRegex, 'شهر المخالصة مطلوب بصيغة YYYY-MM'),
  startDate: z.string().regex(dateRegex).optional(),
  endDate: z.string().regex(dateRegex).optional(),
  leaveBalanceDays: z.coerce.number().nonnegative().optional().default(0),
  leaveBalancePayout: z.coerce.number().nonnegative().optional(),
  endOfServiceGratuity: z.coerce.number().nonnegative().optional().default(0),
  otherDeductions: z.coerce.number().nonnegative().optional().default(0),
  notes: z.string().optional().default(''),
});

export const InvoiceItemSchema = z.object({
  sellPrice: z.coerce.number().default(0),
  requestedQty: z.coerce.number().default(1),
  desc: z.string().optional(),
  serialNumber: z.string().optional(),
});

export const CalculateInvoiceSchema = z.object({
  items: z.array(InvoiceItemSchema),
  discountType: z.enum(['percent', 'fixed']).default('fixed'),
  discountValue: z.coerce.number().nonnegative().default(0),
});

export const EstimateMaterialSchema = z.object({
  price: z.coerce.number().default(0),
  qty: z.coerce.number().default(0),
  itemName: z.string().optional(),
  name: z.string().optional(),
  unit: z.string().optional(),
  worksOf: z.string().optional(),
});

export const CalculateEstimateSchema = z.object({
  materials: z.array(EstimateMaterialSchema),
  profitPercentage: z.coerce.number().optional(),
  sellPrice: z.coerce.number().optional(),
});

export type AnalyzeDayInput = z.infer<typeof AnalyzeDaySchema>;
export type AnalyzeMonthInput = z.infer<typeof AnalyzeMonthSchema>;
export type DetectOvertimeInput = z.infer<typeof DetectOvertimeSchema>;
export type CalculateEmployeePayrollInput = z.infer<typeof CalculateEmployeePayrollSchema>;
export type CalculateMonthPayrollInput = z.infer<typeof CalculateMonthPayrollSchema>;
export type CalculateSettlementInput = z.infer<typeof CalculateSettlementSchema>;
export type CalculateInvoiceInput = z.infer<typeof CalculateInvoiceSchema>;
export type CalculateEstimateInput = z.infer<typeof CalculateEstimateSchema>;
