import type { MaterialComponent, MaterialKind } from '../config/compositeMaterials';
import type { DimensionRow, PriceTier } from '../config/linePricing';

export interface AttachmentItem {
  name: string;
  type: string;
  size?: number;
  data?: string;
  url?: string;
  storageKey?: string;
  hasData?: boolean;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  password?: string;
  role: 'admin' | 'user' | 'super_admin';
  jobTitle?: string;
  isOwner?: boolean;
  isActive?: boolean;
  tenantId?: string | null;
  tenantSlug?: string | null;
  signature?: string;
  stamp?: string;
  allowedPages?: string[];
  permissions: Record<string, string[]>;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  notes?: string;
  /** Debt carried over from before the system (positive = the customer owes us). */
  openingBalance?: number;
  /** The company's fixed walk-in cash customer; set by the server. */
  isCash?: boolean;
}

export interface Driver {
  id: string;
  name: string;
  phone?: string;
  truckNumber?: string;
  license?: string;
  trailerNumber?: string;
}

export interface MasterMaterial {
  id: number | string;
  name: string;
  shortName?: string;
  defaultPrice: number;
  /** Only in the list estimates read (`useCostMaterials`): the card's price, where the stock average replaced it. */
  cardPrice?: number;
  price?: number;
  unit: string;
  /** Standard unit code (see config/units.ts); null/undefined = custom free-text unit. */
  unitCode?: string | null;
  worksOfIds?: string[];
  /** 'simple' (default) or 'kit' (composite: price rolled up from `components`); 'semi': made ahead from them and stocked. */
  kind?: MaterialKind;
  /** Composite parts per `yieldQty` units of this material. */
  components?: MaterialComponent[];
  yieldQty?: number;
  /** Optional sell prices by grade, offered on invoice lines. */
  priceTiers?: PriceTier[];
  /** The company's own code; unique when given, like the barcode. */
  code?: string | null;
  barcode?: string | null;
  categoryId?: string | null;
  description?: string | null;
  /** Usual supplier. */
  supplierId?: string | null;
  /** false = stopped: not offered on new documents, kept on the ones that use it. */
  isActive?: boolean;
  /** Other units it is bought or sold in; one of each is `factor` of `unit`. */
  altUnits?: Array<{ unit: string; factor: number }> | null;
}

export interface MaterialCategory {
  id: string;
  name: string;
  orderIndex?: number;
}

export interface WorksOf {
  id: string;
  name: string;
  orderIndex?: number;
}

export interface MasterItem {
  id: string;
  worksOfId: string;
  name: string;
  orderIndex?: number;
}

export interface EstimateCategory {
  id: string;
  name: string;
}

export interface EstimateMaterial {
  id: number | string;
  itemName?: string;
  name: string;
  fullName?: string;
  qty: number | string;
  unit?: string;
  worksOf?: string;
  price: number | string;
  masterId?: number | string | null;
  isVisible?: boolean;
}

export interface EstimateSpecItem {
  label?: string;
  value?: string;
  [key: string]: unknown;
}

export interface EstimateSpecsDraft {
  desc: string;
  chassis: string;
  length: number | string;
  width: number | string;
  height: number | string;
  notes: string;
  categoryId: string;
}

export interface Estimate {
  id: string;
  date: string;
  lastUpdated?: string;
  desc: string;
  chassis: string;
  length: number | string;
  width: number | string;
  height: number | string;
  notes?: string;
  sellPrice: number;
  totalCost: number;
  profit?: number;
  profitPercentage: number | string;
  materials: EstimateMaterial[];
  specs?: EstimateSpecItem[];
  attachments?: AttachmentItem[];
  categoryId?: string;
  /** Work template the estimate was built from (templates were removed; kept as history). */
  templateId?: string | null;
  templateVersion?: number | null;
  /** Snapshot of this estimate's own sections (works_of ids) in order; absent = every company section. */
  sectionIds?: string[] | null;
}

export interface EstimateCartItem extends Estimate {
  requestedQty: number;
}

export interface EstimateEditingContext {
  type: 'workOrder' | 'estimate';
  woId?: string;
}

export interface EstimateCalculatorDraft {
  estimateId: string | null;
  specs: EstimateSpecsDraft;
  materials: EstimateMaterial[];
  sellPrice: number | string;
  profitPercentage: number | string;
  attachments: AttachmentItem[];
  initialStateStr: string;
  sectionIds?: string[] | null;
  /** The "how do you start?" question (blank or copy) was answered for this draft. */
  startPicked?: boolean;
  /** What decides the price, kept so that leaving the page and coming back does not change it. */
  pricingBasis?: { driver: 'profitPercentage' | 'sellPrice'; exactPercentage: number | null };
}

export interface WorkOrderSectionStatus {
  sectionId: string;
  sectionName: string;
  isCompleted: boolean;
  completedAt?: string;
  completedBy?: string;
  durationDays?: number;
}

export interface WorkOrderItem {
  id?: string | number;
  estimateId?: string;
  desc: string;
  serialNumber: string;
  sn?: string;
  chassis: string;
  length: number | string;
  width: number | string;
  height: number | string;
  notes?: string;
  materials: EstimateMaterial[];
  attachments?: AttachmentItem[];
  mfgStatus?: string;
  status?: string;
  saleStatus?: string;
  isSold?: boolean;
  shippingStatus?: string;
  completedAt?: string;
  completionDays?: number;
  sectionStatuses?: WorkOrderSectionStatus[];
  shippingOrderId?: string;
  shippingOrderDate?: string;
  cost?: number;
  totalCost?: number;
  sellPrice?: number;
  profit?: number;
  profitPercentage?: number | string;
  categoryId?: string;
  customerName?: string;
  date?: string;
  lastUpdated?: string;
  woId?: string;
  /** Pieces of a batch line (config/productionBatch.ts); absent = one unit with its own serial number. */
  batchQty?: number;
  /** Batch lines: pieces finished so far. */
  readyQty?: number;
  /** Work template fields carried from the estimate (see Estimate). */
  templateId?: string | null;
  templateVersion?: number | null;
  sectionIds?: string[] | null;
}

export interface EditableEstimateItem {
  id?: string | number;
  date?: string;
  lastUpdated?: string;
  desc?: string;
  chassis?: string;
  length?: number | string;
  width?: number | string;
  height?: number | string;
  notes?: string;
  sellPrice?: number;
  totalCost?: number;
  cost?: number;
  profit?: number;
  profitPercentage?: number | string;
  materials?: EstimateMaterial[] | unknown[];
  specs?: EstimateSpecItem[];
  attachments?: Array<AttachmentItem | { name?: string; type?: string; size?: number; data?: string; hasData?: boolean }>;
  categoryId?: string;
  customerName?: string;
  serialNumber?: string;
  sn?: string;
  mfgStatus?: string;
  status?: string;
  saleStatus?: string;
  isSold?: boolean;
  shippingStatus?: string;
  completedAt?: string;
  completionDays?: number;
  sectionStatuses?: WorkOrderSectionStatus[];
  shippingOrderId?: string;
  shippingOrderDate?: string;
  woId?: string;
  batchQty?: number;
  readyQty?: number;
  _woId?: string;
  _woDate?: string;
  /** Work template fields carried from the estimate (see Estimate). */
  templateId?: string | null;
  templateVersion?: number | null;
  sectionIds?: string[] | null;
}

export interface WorkOrder {
  id: string;
  date: string;
  customerName?: string;
  items: WorkOrderItem[];
  notes?: string;
  attachments?: AttachmentItem[];
  status?: string;
}

export interface InvoiceItem {
  id?: string | number;
  desc?: string;
  name?: string;
  isCustom?: boolean;
  isMaterial?: boolean;
  materialId?: string | number;
  estimateId?: string;
  woId?: string;
  unit?: string;
  unitCode?: string | null;
  /** Selected price tier name (material lines with tiers). */
  priceTier?: string;
  /** Measured pieces (cm) the quantity was computed from, for m² / m lines. */
  dimensions?: DimensionRow[];
  notes?: string;
  chassis?: string;
  length?: number | string;
  width?: number | string;
  height?: number | string;
  serialNumber?: string;
  sn?: string;
  serialNumbers?: string[];
  /** Product of a batch line: how many pieces the batch has, so the quantity is editable. */
  batchQty?: number;
  mfgStatus?: string;
  status?: string;
  saleStatus?: string;
  shippingStatus?: string;
  specialty?: string;
  technicianName?: string;
  sellPrice?: number;
  unitPrice?: number;
  requestedQty?: number;
  qty?: number;
  total?: number;
  date?: string;
  lastUpdated?: string;
  materials?: EstimateMaterial[];
  attachments?: AttachmentItem[];
  /** Proforma lines: quantity already moved to final invoices. */
  convertedQty?: number;
}

export interface InvoiceCreator {
  id?: string;
  name?: string;
  displayName?: string;
  jobTitle?: string;
  signature?: string;
  stamp?: string;
}

export interface Invoice {
  id: string;
  date: string;
  customerName: string;
  customerId?: string;
  type: 'مبدئية' | 'نهائية' | 'إنتاجية' | string;
  items: InvoiceItem[];
  total: number;
  discount: number;
  discountType?: 'percent' | 'fixed';
  discountValue?: number;
  netTotal: number;
  totalAmount?: number;
  remainingAmount?: number;
  /** Server-maintained sum of recorded payments (read-only; see `payments`). */
  paidAmount?: number;
  notes?: string;
  terms?: string;
  sourceTab?: string;
  isDraft?: boolean;
  isMaterialsInvoice?: boolean;
  deletedAt?: string;
  /** Archived invoices only: 'returned' = sales return (استرجاع), otherwise deleted. Set by the server. */
  archiveReason?: 'deleted' | 'returned';
  returnedOn?: string | null;
  returnedBy?: string | null;
  returnedPaid?: number;
  returnMode?: 'credit' | 'refund' | null;
  refundPaymentId?: string | null;
  createdBy?: InvoiceCreator;
  attachments?: AttachmentItem[];
  /** Final invoice: the proforma it was converted from. */
  sourceProformaId?: string | null;
  /** Proforma: final invoices created from it. */
  convertedTo?: string[];
  /** Where it was made: 'pos' for quick sales (docs/design/quick-sale-pos.md); empty for the invoice editor. */
  source?: string | null;
  /** Production invoice: the open work order it was made for (kept outside the order's lines). */
  openWorkOrderId?: string | null;
  /** The warehouse its materials leave from; the main one when empty. */
  warehouseId?: string | null;
}

export interface LetterTableContent {
  headers: string[];
  rows: string[][];
}

export type LetterBlockContent = string | string[] | LetterTableContent;

export interface LetterBlock {
  id: string;
  type: 'header' | 'text' | 'list' | 'table';
  content: LetterBlockContent;
}

export interface Letter {
  id: string;
  date: string;
  to: string;
  customerName?: string;
  customerId?: string;
  destination?: string;
  to_name?: string;
  subject: string;
  senderUserId?: string;
  senderName?: string;
  senderTitle?: string;
  senderSignature?: string;
  senderStamp?: string;
  blocks: LetterBlock[];
  isArchived?: boolean;
  lastUpdated?: string;
}

export type BrandAccent = 'duha' | 'blue' | 'indigo' | 'emerald' | 'slate' | 'teal';

export type PrintHeaderMode = 'standard' | 'compact' | 'hr';
export type PrintHeaderItemType = 'text' | 'phone' | 'email' | 'link' | 'image';
export type CustomerSalutationStyle = 'formal_sada' | 'direct_label';

export interface PrintHeaderItem {
  id: string;
  type: PrintHeaderItemType;
  label?: string;
  value: string;
  storageKey?: string;
  url?: string;
  align: 'start' | 'center' | 'end';
  color: string;
  fontSizePx: number;
  bold: boolean;
  dir: 'rtl' | 'ltr';
  visible: boolean;
  order: number;
}

export interface PrintHeaderConfig {
  hideHeaderForPreprinted: boolean;
  preprintedTopMarginMm: number;
  defaultMode: PrintHeaderMode;
  customerSalutationStyle: CustomerSalutationStyle;
  /** Show the customer's phone number beside their name on invoices (on unless turned off). */
  showCustomerPhone: boolean;
  showDivider: boolean;
  logoPosition: 'start' | 'center' | 'end';
  items: PrintHeaderItem[];
}

export interface AppSettings {
  companyNameAr: string;
  companyNameEn: string;
  address: string;
  cr: string;
  phones: string;
  email: string;
  website: string;
  logoBase64: string | null;
  outboundLogPath: string | null;
  printScale?: number;
  currency?: string;
  invoicePrefix?: string;
  brandAccent?: BrandAccent;
  printHeaderConfig?: PrintHeaderConfig;
  /** Activity type (see `src/config/industryProfiles.ts`); missing means the legacy trailers layout. */
  industry?: string;
  /** Usual numbering of new manufacturing orders (config/productionBatch.ts); missing means one per unit. */
  workOrderNumbering?: 'unit' | 'batch';
  /** Per-tenant overrides of the four product spec slots (label, type, visibility, print). */
  productFields?: Array<Record<string, unknown>>;
}

export type PrintDocumentType =
  | 'INVOICE'
  | 'WORK_ORDER'
  | 'ESTIMATE'
  | 'LETTER'
  | 'SHIPPING_ORDER'
  | 'PURCHASE_INVOICE'
  | 'HR_TIMECARD'
  | 'HR_PAYROLL'
  | 'HR_PAYSLIPS'
  | 'HR_SETTLEMENT'
  | 'HR_OVERTIME_DAILY'
  | 'STATEMENT'
  | 'PAYMENT_VOUCHER'
  | 'OPEN_WORK_ORDER';

export interface PrintPayload {
  id?: string | number;
  refNumber?: string | number;
  date?: string;
  month?: string;
  startDate?: string;
  endDate?: string;
  customerName?: string;
  supplierName?: string;
  invoiceNumber?: string;
  driverName?: string;
  destination?: string;
  subject?: string;
  to?: string;
  desc?: string;
  sellPrice?: number;
  totalAmount?: number;
  netTotal?: number;
  items?: Array<{
    id?: string | number;
    serialNumber?: string;
    desc?: string;
    isCustom?: boolean;
    materials?: Array<{ isVisible?: boolean }>;
    attachments?: AttachmentItem[];
    [key: string]: unknown;
  }>;
  attachments?: AttachmentItem[];
  employee?: HREmployee;
  slips?: Array<{
    employee?: HREmployee;
    item?: HRPayrollItem;
    [key: string]: unknown;
  }>;
  settlement?: HREndOfServiceSettlement;
  totals?: Record<string, number>;
  notes?: string;
  payoutDate?: string;
  paymentMethod?: string;
  generatedAt?: string;
  printedBy?: string;
  dayInfo?: Record<string, unknown>;
  periods?: HRDetectedOvertimePeriod[];
  stats?: Record<string, unknown>;
  dailyDetails?: HRDayAttendanceAnalysis[];
  transactions?: HRTransaction[];
  [key: string]: unknown;
}

export type PrintLayoutMode = 'a4' | 'thermal_80mm';

export interface PrintData {
  type: PrintDocumentType | string;
  data: unknown;
  printMode?: PrintLayoutMode;
  silentExport?: boolean;
  excludeAttachments?: boolean;
}

export interface HRSyncStats {
  lastSyncAt?: string;
  insertedLogsCount?: number;
  usersCount?: number;
  path?: string;
  connectionMode?: 'direct' | 'file' | string;
  /** Website only: the company's agent checked in within the last minutes. */
  agentConnected?: boolean;
  ip?: string;
  serialNumber?: string;
  lastError?: string;
  lastErrorAt?: string;
}

export interface PrintStatsRecord {
  count: number;
  lastPrintedAt?: string;
  lastPrintedBy?: string;
}

export type AuditActionType = 'create' | 'edit' | 'delete' | 'print' | 'status_change' | 'login' | 'logout' | 'export';

export type AuditStateSnapshot = object;

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userDisplayName: string;
  userRole?: string;
  actionType: AuditActionType;
  entityType: string;
  entityId?: string;
  title: string;
  details?: string;
  targetCollection?: string;
  previousState?: AuditStateSnapshot | null;
  nextState?: AuditStateSnapshot | null;
  hasPreviousState?: boolean;
  isReverted?: boolean;
  revertedAt?: string;
  revertedBy?: string;
}

export interface LogActivityParams {
  actionType: AuditActionType;
  entityType: string;
  entityId?: string;
  title: string;
  details?: string;
  userId?: string;
  userName?: string;
  userDisplayName?: string;
  targetCollection?: string;
  previousState?: AuditStateSnapshot | null;
  nextState?: AuditStateSnapshot | null;
}

export interface BackupStats {
  totalBackups: number;
  lastBackupAt?: string | null;
  lastBackupSize?: number;
  backupFolder?: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  notes?: string;
  /** Amount owed to the supplier from before the system. */
  openingBalance?: number;
}

export interface PurchaseItem {
  id: string;
  /** The material this line buys; without one the line is an expense. */
  materialId?: string;
  itemName: string;
  qty: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  price?: number;
  notes?: string;
  /** An expense line (transport…) spread over the cost of the invoice's materials. */
  toCost?: boolean;
  /** Sent back to the supplier so far; `qty` is what was kept. */
  returnedQty?: number;
}

/** Paid to someone else for this purchase: part of the materials' cost, not of what the supplier is owed. */
export interface PurchaseExtraCost {
  id: string;
  name: string;
  amount: number;
}

export interface PurchaseReturn {
  id: string;
  date: string;
  by: string;
  reason: string | null;
  amount: number;
  lines: Array<{ itemName: string; unit: string; qty: number; amount: number }>;
}

export interface PurchaseAttachment {
  name: string;
  type: string;
  size?: number;
  data?: string;
  url?: string;
  storageKey?: string;
  hasData?: boolean;
}

export interface PurchaseInvoice {
  id: string;
  date: string;
  supplierName: string;
  supplierId?: string;
  invoiceNumber?: string;
  items: PurchaseItem[];
  total: number;
  discount: number;
  netTotal: number;
  totalAmount?: number;
  notes?: string;
  attachments?: PurchaseAttachment[];
  status?: 'completed' | 'draft';
  createdBy?: string;
  createdById?: string;
  extraCosts?: PurchaseExtraCost[];
  /** The warehouse its materials enter; the main one when empty. */
  warehouseId?: string | null;
  /** Written by the return endpoint only. */
  returns?: PurchaseReturn[];
  /** Server-maintained sum of supplier payments (read-only). */
  paidAmount?: number;
}

// ─── Human Resources (HR) & ZKTeco Interfaces ──────────────────────────────

export type HRSalaryType = 'monthly' | 'daily';
export type HROvertimeMode = 'general' | 'percent' | 'fixed';
export type HRTransactionType = 'advance' | 'deduction' | 'bonus' | 'allowance';
export type HRLeaveType = 'paid' | 'unpaid' | 'sick' | 'permission';

export interface HRShift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  lateGraceMinutes: number;
  earlyGraceMinutes: number;
  minOvertimeMinutes?: number;
  maxDailyOvertimeHours?: number;
  missingPunchPenaltyHours?: number;
  isSplitShift?: boolean;
  splitBreakStart?: string;
  splitBreakEnd?: string;
  workHours: number;
  workDays?: string[];
  color?: string;
  isDefault?: boolean;
  notes?: string;
}

export interface HREmployee {
  id: string;
  badgeNumber?: string;
  name: string;
  phone?: string;
  ssn?: string;
  deptId?: string;
  deptName?: string;
  jobTitle?: string;
  shiftId?: string;
  shiftIds?: string[];
  isZkLinked?: boolean;
  attendanceMode?: 'biometric' | 'auto_present' | 'manual' | 'overtime_only';
  salaryType: HRSalaryType;
  basicSalary: number;
  dailyRate: number;
  hourlyRate?: number;
  overtimeMode: HROvertimeMode;
  overtimePercent: number;
  overtimeFixedAmount: number;
  hireDate?: string;
  terminationDate?: string;
  terminationReason?: string;
  isActive: boolean;
  notes?: string;
}

export interface HRAttendanceLog {
  id: string;
  userId: string;
  badgeNumber?: string;
  checkTime: string;
  checkType: string;
  verifyCode?: string;
  sn?: string;
  source?: 'zkteco' | 'zkteco_direct' | 'manual' | 'system' | string;
  notes?: string;
}

export interface HRTransaction {
  id: string;
  employeeId: string;
  employeeName?: string;
  type: HRTransactionType;
  amount: number;
  date: string;
  month?: string;
  reason?: string;
  status: 'pending' | 'settled' | 'cancelled';
  createdBy?: string;
}

export interface HRLeave {
  id: string;
  employeeId: string;
  employeeName?: string;
  type: HRLeaveType;
  startDate: string;
  endDate: string;
  hours?: number;
  reason?: string;
  status: 'approved' | 'pending' | 'rejected';
  approvedBy?: string;
}

export interface HRPayrollItem {
  employeeId: string;
  employeeName: string;
  badgeNumber: string;
  attendanceMode?: string;
  jobTitle: string;
  deptName: string;
  salaryType: HRSalaryType;
  baseSalaryOrRate: number;
  expectedDays: number;
  actualWorkDays: number;
  absentDays: number;
  leaveDays: number;
  lateMinutes: number;
  lateDeduction: number;
  earlyMinutes?: number;
  earlyDeduction?: number;
  delayMinutes?: number;
  delayDeduction?: number;
  overtimeHours: number;
  overtimeRate: number;
  overtimeAmount: number;
  bonuses: number;
  allowances: number;
  advances: number;
  deductions: number;
  earnedSalary: number;
  netSalary: number;
  isSettledOffCycle?: boolean;
  settlementId?: string;
  settlementDate?: string;
  settlementAmountPaid?: number;
  currentPayableNet?: number;
  notes?: string;
}

export interface HREndOfServiceSettlement {
  id: string;
  employeeId: string;
  employeeName: string;
  badgeNumber?: string;
  deptName?: string;
  jobTitle?: string;
  settlementDate: string;
  month: string;
  startDate: string;
  endDate: string;
  reason: 'resignation' | 'termination' | 'contract_end' | 'mutual_agreement' | 'other' | string;
  reasonDetails?: string;
  salaryType: HRSalaryType;
  baseSalaryOrRate: number;
  actualWorkDays: number;
  absentDays: number;
  earnedSalary: number;
  overtimeHours: number;
  overtimeAmount: number;
  bonuses: number;
  allowances: number;
  leaveBalancePayout: number;
  endOfServiceGratuity: number;
  totalAdditions: number;
  lateMinutes: number;
  earlyMinutes: number;
  delayDeduction: number;
  advances: number;
  deductions: number;
  otherDeductions: number;
  totalDeductions: number;
  netPayable: number;
  paymentMethod?: string;
  payoutDate?: string;
  notes?: string;
  approvedAt?: string;
  approvedBy?: string;
  isSettled: boolean;
}

export interface HRPayrollRecord {
  id: string;
  month: string;
  startDate?: string;
  endDate?: string;
  generatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  notes?: string;
  payoutDate?: string;
  paymentMethod?: string;
  data: HRPayrollItem[];
  totalBase?: number;
  totalOvertime?: number;
  totalBonuses?: number;
  totalAdvances?: number;
  totalDelayDeductions?: number;
  totalNet: number;
  totalDeductions: number;
  totalAdditions: number;
  isApproved: boolean;
}

export interface HRDayAttendanceAnalysis {
  employee: HREmployee;
  date: string;
  shift: HRShift;
  shifts?: HRShift[];
  firstIn: string | null;
  lastOut: string | null;
  morningIn?: string | null;
  morningOut?: string | null;
  eveningIn?: string | null;
  eveningOut?: string | null;
  allPunches: string[];
  workedHours: number;
  scheduledHours?: number;
  lateMinutes: number;
  earlyMinutes: number;
  overtimeHours: number;
  missingPunchesCount?: number;
  missingPunchPenaltyMinutes?: number;
  status: 'present' | 'late' | 'absent' | 'leave' | 'weekend' | 'single_punch';
  isExcused?: boolean;
  notes?: string;
}

export interface HRMonthAttendanceAnalysis {
  expectedDays: number;
  actualWorkDays: number;
  absentDays: number;
  leaveDays: number;
  totalLateMinutes: number;
  totalEarlyMinutes: number;
  totalOvertimeHours: number;
  totalWorkedHours: number;
  dailyDetails: HRDayAttendanceAnalysis[];
}

export type HROvertimePeriodType = 'before_shift' | 'after_shift' | 'mid_break' | 'weekend' | 'custom';

export interface HROvertimeRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  badgeNumber?: string;
  date: string;
  periodType: HROvertimePeriodType;
  periodLabel: string;
  punchRange: string;
  actualMinutes: number;
  hours: number;
  hourlyRate: number;
  overtimeRate: number;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  reason?: string;
  rejectionReason?: string;
  notes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface HRDetectedOvertimePeriod {
  id: string;
  employee: HREmployee;
  date: string;
  periodType: HROvertimePeriodType;
  periodLabel: string;
  punchRange: string;
  actualMinutes: number;
  hours: number;
  hourlyRate: number;
  overtimeRate: number;
  amount: number;
  existingRecord?: HROvertimeRecord;
  status: 'pending' | 'approved' | 'rejected';
  reason?: string;
  rejectionReason?: string;
  notes?: string;
}

export interface ShippingOrderItem {
  id?: string;
  serialNumber?: string;
  sn?: string;
  desc?: string;
  name?: string;
  chassis?: string;
  length?: string | number;
  width?: string | number;
  height?: string | number;
  contents?: string;
  /** Pieces of a batch line; absent = 1. */
  qty?: number;
  /** Pieces the batch has, for lines of a batch. */
  batchQty?: number;
  customerName?: string;
  workOrderId?: string;
}

export interface ShippingOrderDriver {
  id?: string;
  name: string;
  phone?: string;
  truckNumber?: string;
  truckType?: string;
}

export interface ShippingOrderIssuedBy {
  id?: string;
  name?: string;
  jobTitle?: string;
  signature?: string;
  stamp?: string;
}

export interface ShippingOrder {
  id: string;
  _originalId?: string;
  _isNew?: boolean;
  _isCustomOrder?: boolean;
  _originalSNs?: string[];
  date: string;
  driver?: ShippingOrderDriver | null;
  driverName?: string;
  driverId?: string;
  truckNumber?: string;
  destination: string;
  customerName: string;
  items: ShippingOrderItem[];
  attachments?: AttachmentItem[];
  issuedBy?: ShippingOrderIssuedBy;
}

export interface HRSettings {
  zkConnectionMode?: 'direct' | 'file';
  zkDeviceIp?: string;
  zkDevicePort?: number;
  zktecoDbPath: string;
  defaultShiftId: string;
  generalOvertimeMode: 'percent' | 'fixed';
  generalOvertimePercent: number;
  generalOvertimeFixedRate: number;
  overtimeThresholdScope?: 'per_period' | 'daily_total';
  minOvertimeMinutes?: number;
  maxDailyOvertimeHours?: number;
  maxMonthlyOvertimeHours?: number;
  missingPunchPenaltyEnabled?: boolean;
  missingPunchPenaltyHours?: number;
  missingPunchApplyMode?: 'per_punch' | 'per_day';
  missingPunchIncludeBreakPunches?: boolean;
  workDaysPerMonth: number;
  standardHoursPerDay: number;
  autoSyncEnabled: boolean;
  weekendDays: string[];
}
