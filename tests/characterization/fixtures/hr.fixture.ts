import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRTransaction,
  HRLeave,
  HRPayrollRecord,
  HRPayrollItem,
  HREndOfServiceSettlement,
  HROvertimeRecord,
  HRDayAttendanceAnalysis
} from '../../../src/types/index';
import type { HRSettings } from '../../../src/context/HRContext';

/**
 * إعدادات الموارد البشرية النموذجية للمشروع (مطابقة لـ DEFAULT_HR_SETTINGS)
 */
export const FIXTURE_HR_SETTINGS: HRSettings = {
  zkConnectionMode: 'direct',
  zkDeviceIp: '192.168.16.200',
  zkDevicePort: 4370,
  zktecoDbPath: 'K:\\shams\\55\\ZKTeco\\att2000.mdb',
  defaultShiftId: 'SHIFT-STD-01',
  generalOvertimeMode: 'percent',
  generalOvertimePercent: 125,
  generalOvertimeFixedRate: 15,
  overtimeThresholdScope: 'per_period',
  minOvertimeMinutes: 30,
  maxDailyOvertimeHours: 4,
  maxMonthlyOvertimeHours: 60,
  missingPunchPenaltyEnabled: true,
  missingPunchPenaltyHours: 3,
  missingPunchApplyMode: 'per_punch',
  missingPunchIncludeBreakPunches: false,
  workDaysPerMonth: 26,
  standardHoursPerDay: 8,
  autoSyncEnabled: true,
  weekendDays: ['Friday']
};

/**
 * الورديات النموذجية (وردية مستمرة، وردية منقسمة، وردية مسائية)
 */
export const FIXTURE_SHIFTS: HRShift[] = [
  {
    id: 'SHIFT-STD-01',
    name: 'الوردية الصباحية المعتادة (مستمرة)',
    startTime: '08:00',
    endTime: '16:30',
    lateGraceMinutes: 15,
    earlyGraceMinutes: 10,
    minOvertimeMinutes: 30,
    maxDailyOvertimeHours: 4,
    missingPunchPenaltyHours: 3,
    isSplitShift: false,
    workHours: 8.0,
    workDays: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
    color: '#2563eb',
    isDefault: true,
    notes: 'وردية الورشة والمكتب الفني الرئيسية'
  },
  {
    id: 'SHIFT-SPLIT-01',
    name: 'وردية منقسمة (صباحي + مسائي)',
    startTime: '08:00',
    endTime: '20:30',
    isSplitShift: true,
    splitBreakStart: '13:00',
    splitBreakEnd: '16:00',
    lateGraceMinutes: 15,
    earlyGraceMinutes: 15,
    minOvertimeMinutes: 30,
    maxDailyOvertimeHours: 3,
    missingPunchPenaltyHours: 3,
    workHours: 8.5, // 5 ساعات صباحية + 3.5 ساعات مسائية
    workDays: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
    color: '#059669',
    isDefault: false,
    notes: 'وردية المعرض وصالة الاستقبال وخدمة العملاء'
  },
  {
    id: 'SHIFT-NIGHT-01',
    name: 'وردية الحراسة والتشغيل المسائي',
    startTime: '18:00',
    endTime: '02:00',
    lateGraceMinutes: 20,
    earlyGraceMinutes: 10,
    workHours: 8.0,
    color: '#7c3aed',
    isDefault: false,
    notes: 'حراسة المصنع ومتابعة استلام المواد الخام'
  }
];

/**
 * الموظفون النموذجيون (راتب شهري، يومية، يدوي، ومرتبط بالبصمة)
 */
export const FIXTURE_EMPLOYEES: HREmployee[] = [
  {
    id: 'EMP-001',
    badgeNumber: '101',
    name: 'م. طارق عبد الحميد الورفلي',
    phone: '0911112233',
    ssn: '119850123456',
    deptId: 'DEPT-ENG',
    deptName: 'المكتب الفني والتصميم',
    jobTitle: 'مهندس إنتاج أول',
    shiftId: 'SHIFT-STD-01',
    isZkLinked: true,
    attendanceMode: 'biometric',
    salaryType: 'monthly',
    basicSalary: 2600.000, // 2600 / 26 = 100 د.ل/يوم -> 12.5 د.ل/ساعة
    dailyRate: 100.000,
    hourlyRate: 12.500,
    overtimeMode: 'percent',
    overtimePercent: 125, // 12.5 * 1.25 = 15.625 د.ل/ساعة
    overtimeFixedAmount: 0,
    hireDate: '2023-01-15',
    isActive: true,
    notes: 'مسؤول اعتماد الرسومات الهندسية وحساب الكميات'
  },
  {
    id: 'EMP-002',
    badgeNumber: '102',
    name: 'فتحي عاشور القذافي',
    phone: '0922223344',
    deptId: 'DEPT-SALES',
    deptName: 'المبيعات والمعارض',
    jobTitle: 'مشرف معرض طرابلس',
    shiftId: 'SHIFT-SPLIT-01',
    isZkLinked: true,
    attendanceMode: 'biometric',
    salaryType: 'monthly',
    basicSalary: 2080.000, // 2080 / 26 = 80 د.ل/يوم -> 10 د.ل/ساعة
    dailyRate: 80.000,
    hourlyRate: 10.000,
    overtimeMode: 'general',
    overtimePercent: 125,
    overtimeFixedAmount: 15.000,
    hireDate: '2023-06-01',
    isActive: true,
    notes: 'يعمل على الوردية المنقسمة'
  },
  {
    id: 'EMP-003',
    badgeNumber: '103',
    name: 'سالم مصطفى بن علي',
    phone: '0943334455',
    deptId: 'DEPT-PROD',
    deptName: 'ورشة التصنيع والتجميع',
    jobTitle: 'فني قص وتفريز ألمنيوم',
    shiftId: 'SHIFT-STD-01',
    isZkLinked: true,
    attendanceMode: 'biometric',
    salaryType: 'daily',
    basicSalary: 0,
    dailyRate: 80.000, // 80 د.ل/يوم -> 10 د.ل/ساعة
    hourlyRate: 10.000,
    overtimeMode: 'fixed',
    overtimePercent: 125,
    overtimeFixedAmount: 14.000, // إضافي بسعر ثابت 14 د.ل للساعة
    hireDate: '2024-02-01',
    isActive: true,
    notes: 'نظام يومية'
  },
  {
    id: 'EMP-004',
    badgeNumber: '',
    name: 'جمال الصادق الترهوني',
    phone: '0919998877',
    deptId: 'DEPT-MGMT',
    deptName: 'الإدارة العليا والمشتريات',
    jobTitle: 'مدير المشتريات والتوريدات الخارجية',
    shiftId: 'SHIFT-STD-01',
    isZkLinked: false,
    attendanceMode: 'auto_present', // دوام كامل معتمد تلقائياً بدون جهاز البصمة
    salaryType: 'monthly',
    basicSalary: 3500.000,
    dailyRate: 134.615,
    hourlyRate: 16.827,
    overtimeMode: 'general',
    overtimePercent: 125,
    overtimeFixedAmount: 0,
    hireDate: '2022-03-01',
    isActive: true,
    notes: 'موظف إدارة غير ملزم ببصمة الدخول والخروج'
  }
];

/**
 * سجلات بصمة واقعية من جهاز ZKTeco
 */
export const FIXTURE_ATTENDANCE_LOGS: HRAttendanceLog[] = [
  // EMP-001 (وردية مستمرة 08:00 - 16:30): حضور في الموعد وانصراف في الموعد
  {
    id: 'LOG-001',
    userId: 'EMP-001',
    badgeNumber: '101',
    checkTime: '2026-11-01 07:55:12',
    checkType: 'I',
    source: 'zkteco'
  },
  {
    id: 'LOG-002',
    userId: 'EMP-001',
    badgeNumber: '101',
    checkTime: '2026-11-01 16:32:45',
    checkType: 'O',
    source: 'zkteco'
  },

  // EMP-001: تأخير متجاوز لفترة السماح (دخول 08:35 مع سماح 15 دقيقة -> تأخير 35 دقيقة)
  {
    id: 'LOG-003',
    userId: 'EMP-001',
    badgeNumber: '101',
    checkTime: '2026-11-02 08:35:00',
    checkType: 'I',
    source: 'zkteco'
  },
  {
    id: 'LOG-004',
    userId: 'EMP-001',
    badgeNumber: '101',
    checkTime: '2026-11-02 16:30:10',
    checkType: 'O',
    source: 'zkteco'
  },

  // EMP-001: خروج مبكر (انصراف 15:45 مع نهاية دوام 16:30 -> انصراف مبكر 45 دقيقة)
  {
    id: 'LOG-005',
    userId: 'EMP-001',
    badgeNumber: '101',
    checkTime: '2026-11-03 07:58:00',
    checkType: 'I',
    source: 'zkteco'
  },
  {
    id: 'LOG-006',
    userId: 'EMP-001',
    badgeNumber: '101',
    checkTime: '2026-11-03 15:45:00',
    checkType: 'O',
    source: 'zkteco'
  },

  // EMP-001: بصمة منفردة (Single Punch - دخول فقط بدون بصمة انصراف)
  {
    id: 'LOG-007',
    userId: 'EMP-001',
    badgeNumber: '101',
    checkTime: '2026-11-04 07:59:20',
    checkType: 'I',
    source: 'zkteco'
  },

  // EMP-001: عمل إضافي معتمد بعد الدوام (انصراف 19:00 بدلاً من 16:30 -> ساعتان ونصف إضافي)
  {
    id: 'LOG-008',
    userId: 'EMP-001',
    badgeNumber: '101',
    checkTime: '2026-11-05 07:52:00',
    checkType: 'I',
    source: 'zkteco'
  },
  {
    id: 'LOG-009',
    userId: 'EMP-001',
    badgeNumber: '101',
    checkTime: '2026-11-05 19:00:00',
    checkType: 'O',
    source: 'zkteco'
  },

  // EMP-002: وردية منقسمة (صباحي 08:00 - 13:00 ومسائي 16:00 - 20:30)
  {
    id: 'LOG-010',
    userId: 'EMP-002',
    badgeNumber: '102',
    checkTime: '2026-11-01 07:56:00',
    checkType: 'I',
    source: 'zkteco'
  },
  {
    id: 'LOG-011',
    userId: 'EMP-002',
    badgeNumber: '102',
    checkTime: '2026-11-01 13:04:00',
    checkType: 'O',
    source: 'zkteco'
  },
  {
    id: 'LOG-012',
    userId: 'EMP-002',
    badgeNumber: '102',
    checkTime: '2026-11-01 15:58:00',
    checkType: 'I',
    source: 'zkteco'
  },
  {
    id: 'LOG-013',
    userId: 'EMP-002',
    badgeNumber: '102',
    checkTime: '2026-11-01 20:32:00',
    checkType: 'O',
    source: 'zkteco'
  }
];

/**
 * الحركات المالية (سلفيات، خصومات، مكافآت، بدلات)
 */
export const FIXTURE_HR_TRANSACTIONS: HRTransaction[] = [
  {
    id: 'TRANS-001',
    employeeId: 'EMP-001',
    employeeName: 'م. طارق عبد الحميد الورفلي',
    type: 'advance',
    amount: 500.000,
    date: '2026-11-10',
    month: '2026-11',
    reason: 'سلفة على راتب شهر نوفمبر',
    status: 'settled',
    createdBy: 'admin'
  },
  {
    id: 'TRANS-002',
    employeeId: 'EMP-001',
    employeeName: 'م. طارق عبد الحميد الورفلي',
    type: 'bonus',
    amount: 250.000,
    date: '2026-11-20',
    month: '2026-11',
    reason: 'مكافأة إنجاز رسومات مشروع برج الأفق قبل الموعد',
    status: 'settled',
    createdBy: 'admin'
  },
  {
    id: 'TRANS-003',
    employeeId: 'EMP-002',
    employeeName: 'فتحي عاشور القذافي',
    type: 'allowance',
    amount: 150.000,
    date: '2026-11-05',
    month: '2026-11',
    reason: 'بدل مواصلات ومتابعة فرع مصراتة',
    status: 'settled',
    createdBy: 'admin'
  },
  {
    id: 'TRANS-004',
    employeeId: 'EMP-003',
    employeeName: 'سالم مصطفى بن علي',
    type: 'deduction',
    amount: 40.000,
    date: '2026-11-15',
    month: '2026-11',
    reason: 'خصم كسر شفرة منشار لعدم اتباع تعليمات السلامة',
    status: 'settled',
    createdBy: 'admin'
  }
];

/**
 * الإجازات النموذجية (مدفوعة، مرضية، غير مدفوعة)
 */
export const FIXTURE_HR_LEAVES: HRLeave[] = [
  {
    id: 'LEAVE-001',
    employeeId: 'EMP-001',
    employeeName: 'م. طارق عبد الحميد الورفلي',
    type: 'paid',
    startDate: '2026-11-12',
    endDate: '2026-11-13',
    hours: 16,
    reason: 'إجازة اعتيادية سنوية معتمدة',
    status: 'approved',
    approvedBy: 'admin'
  },
  {
    id: 'LEAVE-002',
    employeeId: 'EMP-003',
    employeeName: 'سالم مصطفى بن علي',
    type: 'sick',
    startDate: '2026-11-18',
    endDate: '2026-11-18',
    hours: 8,
    reason: 'تقرير طبي من مستشفى طرابلس المركزي',
    status: 'approved',
    approvedBy: 'admin'
  }
];

/**
 * سجلات الساعات الإضافية المكتشفة والمعتمدة
 */
export const FIXTURE_OVERTIME_RECORDS: HROvertimeRecord[] = [
  {
    id: 'OT-001',
    employeeId: 'EMP-001',
    employeeName: 'م. طارق عبد الحميد الورفلي',
    badgeNumber: '101',
    date: '2026-11-05',
    periodType: 'after_shift',
    periodLabel: 'إضافي بعد الدوام (انصراف متأخر)',
    punchRange: '16:30 - 19:00',
    actualMinutes: 150,
    hours: 2.5,
    hourlyRate: 12.500,
    overtimeRate: 15.625, // 12.5 * 1.25
    amount: 39.063,       // 2.5 * 15.625 = 39.0625 د.ل
    status: 'approved',
    reason: 'تجهيز طلبيات الألمنيوم العاجلة',
    reviewedBy: 'admin',
    reviewedAt: '2026-11-06 09:00:00'
  }
];

/**
 * بند مسير رواتب مفصل ومحسوب بدقة
 */
export const FIXTURE_PAYROLL_ITEM_MONTHLY: HRPayrollItem = {
  employeeId: 'EMP-001',
  employeeName: 'م. طارق عبد الحميد الورفلي',
  badgeNumber: '101',
  attendanceMode: 'biometric',
  jobTitle: 'مهندس إنتاج أول',
  deptName: 'المكتب الفني والتصميم',
  salaryType: 'monthly',
  baseSalaryOrRate: 2600.000,
  expectedDays: 26,
  actualWorkDays: 25,
  absentDays: 1,              // يوم غياب = 100.000 خصم
  leaveDays: 2,               // يومان إجازة مدفوعة
  lateMinutes: 35,
  lateDeduction: 7.292,       // (35 / 60) * 12.5 = 7.292 د.ل
  earlyMinutes: 45,
  earlyDeduction: 9.375,      // (45 / 60) * 12.5 = 9.375 د.ل
  delayMinutes: 80,
  delayDeduction: 16.667,     // 7.292 + 9.375 = 16.667 د.ل
  overtimeHours: 2.5,
  overtimeRate: 15.625,
  overtimeAmount: 39.063,     // 2.5 * 15.625 = 39.063 د.ل
  bonuses: 250.000,
  allowances: 0,
  advances: 500.000,
  deductions: 0,
  earnedSalary: 2500.000,     // 2600 - (1 * 100) = 2500.000 د.ل
  // netSalary = earnedSalary + overtimeAmount + bonuses + allowances - lateDeduction - earlyDeduction - advances - deductions
  // 2500 + 39.063 + 250 + 0 - 7.292 - 9.375 - 500 - 0 = 2272.396 -> تقريب: 2272.40 د.ل
  netSalary: 2272.400,
  isSettledOffCycle: false
};

/**
 * مخالصة نهاية خدمة نموذجية (تصفية فردية خارج المسير Off-cycle)
 */
export const FIXTURE_END_OF_SERVICE_SETTLEMENT: HREndOfServiceSettlement = {
  id: 'SETTLE-2026-0005',
  employeeId: 'EMP-005',
  employeeName: 'رمضان مفتاح السويحلي',
  badgeNumber: '105',
  deptName: 'ورشة التصنيع والتجميع',
  jobTitle: 'معلم تجميع قطاعات ألمنيوم',
  settlementDate: '2026-11-20',
  month: '2026-11',
  startDate: '2026-11-01',
  endDate: '2026-11-20',
  reason: 'resignation',
  reasonDetails: 'استقالة لأسباب خاصة بناءً على طلب الموظف وتنازل متبادل',
  salaryType: 'monthly',
  baseSalaryOrRate: 2340.000, // 2340 / 26 = 90 د.ل/يوم -> 11.25 د.ل/ساعة
  actualWorkDays: 16,
  absentDays: 1,
  earnedSalary: 1440.000,      // 16 يوم عمل * 90 = 1440.000 د.ل
  overtimeHours: 4.0,
  overtimeAmount: 56.250,      // 4 * (11.25 * 1.25 = 14.0625) = 56.250 د.ل
  bonuses: 100.000,
  allowances: 50.000,
  leaveBalancePayout: 360.000, // رصيد 4 أيام إجازات غير مستهلكة * 90 = 360.000 د.ل
  endOfServiceGratuity: 585.000, // ربع راتب مكافأة خدمة سنتين
  totalAdditions: 1151.250,    // 56.250 + 100 + 50 + 360 + 585 = 1151.250 د.ل
  lateMinutes: 20,
  earlyMinutes: 0,
  delayDeduction: 3.750,       // (20 / 60) * 11.25 = 3.750 د.ل
  advances: 200.000,           // سلفة سابقة مستحقة
  deductions: 0,
  otherDeductions: 50.000,     // عهدة عدد يدوية مفقودة
  totalDeductions: 253.750,    // 3.750 + 200 + 50 = 253.750 د.ل
  // netPayable = earnedSalary + totalAdditions - totalDeductions
  // 1440 + 1151.250 - 253.750 = 2337.500 د.ل
  netPayable: 2337.500,
  paymentMethod: 'صك مصرفي - مصرف الجمهورية',
  payoutDate: '2026-11-20',
  notes: 'تم استلام كافة العهد والتوقيع على براءة الذمة التامة',
  approvedAt: '2026-11-20 14:00:00',
  approvedBy: 'admin',
  isSettled: true
};

/**
 * مسير رواتب كامل لشهر نوفمبر معتمد
 */
export const FIXTURE_PAYROLL_RECORD: HRPayrollRecord = {
  id: 'PAYROLL-2026-11',
  month: '2026-11',
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  generatedAt: '2026-11-30 18:00:00',
  approvedAt: '2026-12-01 10:00:00',
  approvedBy: 'admin',
  notes: 'مسير رواتب شهر نوفمبر 2026 لجميع موظفي المصنع والمعارض',
  data: [
    FIXTURE_PAYROLL_ITEM_MONTHLY
  ],
  totalBase: 2600.000,
  totalOvertime: 39.063,
  totalBonuses: 250.000,
  totalAdvances: 500.000,
  totalDelayDeductions: 16.667,
  totalNet: 2272.400,
  totalDeductions: 516.667,
  totalAdditions: 289.063,
  isApproved: true
};
