export type AuditDatePreset = 'all' | 'today' | 'week' | 'month' | 'custom';

export interface AuditLogFilters {
  searchQuery: string;
  selectedAction: string;
  selectedUser: string;
  selectedEntity: string;
  dateFilter: AuditDatePreset;
  customStartDate: string;
  customEndDate: string;
}

export interface AuditStatsSummary {
  total: number;
  creates: number;
  edits: number;
  deletes: number;
  prints: number;
  reverted: number;
}

export interface AuditRevertFeedback {
  type: 'success' | 'error';
  message: string;
}

export interface AuditExportRow {
  '#': number;
  'التاريخ': string;
  'الوقت': string;
  'المستخدم': string;
  'اسم الحساب': string;
  'الرتبة': string;
  'نوع العملية': string;
  'القسم / الكيان': string;
  'الرقم المرجعي': string;
  'بيان الحركة': string;
  'التفاصيل': string;
}

export interface AuditFieldDiff {
  field: string;
  before: string;
  after: string;
}
