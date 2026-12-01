import React from 'react';
import { UserX, X, ShieldCheck, Check } from 'lucide-react';
import type { HREmployee } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { SettlementPreviewData } from '../types';
import { SettlementFinancialBreakdown } from './SettlementFinancialBreakdown';

export interface SettlementCreateModalProps {
  employees: HREmployee[];
  settlementEmpId: string;
  settlementDate: string;
  settlementStartDate: string;
  settlementEndDate: string;
  settlementReason: 'resignation' | 'termination' | 'contract_end' | 'mutual_agreement' | 'other';
  settlementReasonDetails: string;
  settlementLeavePayout: number;
  settlementGratuity: number;
  settlementOtherDeductions: number;
  settlementPaymentMethod: string;
  settlementNotes: string;
  settlementPreview: SettlementPreviewData | null;
  onEmpIdChange: (id: string) => void;
  onDateChange: (date: string) => void;
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
  onReasonChange: (
    reason: 'resignation' | 'termination' | 'contract_end' | 'mutual_agreement' | 'other'
  ) => void;
  onReasonDetailsChange: (details: string) => void;
  onLeavePayoutChange: (val: number) => void;
  onGratuityChange: (val: number) => void;
  onOtherDeductionsChange: (val: number) => void;
  onPaymentMethodChange: (method: string) => void;
  onNotesChange: (notes: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export const SettlementCreateModal: React.FC<SettlementCreateModalProps> = ({
  employees,
  settlementEmpId,
  settlementDate,
  settlementStartDate,
  settlementEndDate,
  settlementReason,
  settlementReasonDetails,
  settlementLeavePayout,
  settlementGratuity,
  settlementOtherDeductions,
  settlementPaymentMethod,
  settlementNotes,
  settlementPreview,
  onEmpIdChange,
  onDateChange,
  onStartDateChange,
  onEndDateChange,
  onReasonChange,
  onReasonDetailsChange,
  onLeavePayoutChange,
  onGratuityChange,
  onOtherDeductionsChange,
  onPaymentMethodChange,
  onNotesChange,
  onClose,
  onConfirm,
}) => {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[90dvh]">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
              <UserX className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">مخالصة وتصفية مستحقات نهاية خدمة (إبراء ذمة)</h3>
              <p className="text-[11px] text-slate-400">
                تسوية مستحقات الموظف المنقطع أو المنتهية خدماته بشكل فردي وفوري دون تضارب مع المسير الشهري العام
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* Employee Picker */}
          <div className="bg-slate-50 p-3.5 border border-slate-200 rounded-xl space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              اختيار الموظف المراد تصفية مستحقاته <span className="text-red-500">*</span>
            </label>
            <select
              value={settlementEmpId}
              onChange={(e) => {
                const empId = e.target.value;
                onEmpIdChange(empId);
                if (empId) {
                  const curDate = settlementDate || new Date().toISOString().slice(0, 10);
                  const curMonth = curDate.slice(0, 7);
                  onStartDateChange(`${curMonth}-01`);
                  onEndDateChange(curDate);
                }
              }}
              className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-amber-500"
            >
              <option value="">-- اختر الموظف من القائمة --</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.deptName || 'عام'} - {emp.jobTitle || 'موظف'})
                  {emp.isActive === false ? ' [غير نشط حالياً]' : ''}
                </option>
              ))}
            </select>

            {settlementPreview?.emp && (
              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                <div>
                  <span className="text-slate-400 block">نظام الراتب:</span>
                  <strong className="text-slate-800">
                    {settlementPreview.emp.salaryType === 'daily' ? 'يومية' : 'شهري'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">الأساسي / اليومية:</span>
                  <strong className="text-slate-800 font-mono dir-ltr">
                    {formatCurrency(settlementPreview.baseSalaryOrRate)} د.ل
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">كود البصمة:</span>
                  <strong className="text-slate-800 font-mono">
                    #{settlementPreview.emp.badgeNumber || 'بدون بصمة'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">تاريخ التعيين:</span>
                  <strong className="text-slate-800 font-mono">
                    {settlementPreview.emp.hireDate || '-'}
                  </strong>
                </div>
              </div>
            )}
          </div>

          {/* Separation & Period Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 border border-slate-200 rounded-xl">
            <div>
              <label className="block font-bold text-slate-700 mb-1">تاريخ المخالصة / التصفية</label>
              <input
                type="date"
                value={settlementDate}
                onChange={(e) => {
                  const d = e.target.value;
                  onDateChange(d);
                  if (d) {
                    onEndDateChange(d);
                    if (!settlementStartDate) onStartDateChange(`${d.slice(0, 7)}-01`);
                  }
                }}
                className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-mono outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب ترك العمل</label>
              <select
                value={settlementReason}
                onChange={(e) =>
                  onReasonChange(
                    e.target.value as
                      | 'resignation'
                      | 'termination'
                      | 'contract_end'
                      | 'mutual_agreement'
                      | 'other'
                  )
                }
                className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-bold outline-none"
              >
                <option value="resignation">استقالة</option>
                <option value="termination">فصل / إنهاء خدمة</option>
                <option value="contract_end">انتهاء مدة العقد</option>
                <option value="mutual_agreement">تسوية ودية وتراضي</option>
                <option value="other">أخرى</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">بداية فترة الاحتساب</label>
              <input
                type="date"
                value={settlementStartDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-mono outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نهاية فترة الاحتساب</label>
              <input
                type="date"
                value={settlementEndDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-mono outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-4">
              <label className="block font-bold text-slate-700 mb-1">
                تفاصيل أو بيان سبب إنهاء العمل (اختياري)
              </label>
              <input
                type="text"
                placeholder="مثال: بناء على طلب الموظف لظروف خاصة / انتهاء المشروع المكلف به..."
                value={settlementReasonDetails}
                onChange={(e) => onReasonDetailsChange(e.target.value)}
                className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs outline-none"
              />
            </div>
          </div>

          {/* Financial Calculation Breakdown */}
          {settlementPreview && (
            <SettlementFinancialBreakdown
              settlementPreview={settlementPreview}
              settlementStartDate={settlementStartDate}
              settlementEndDate={settlementEndDate}
              settlementDate={settlementDate}
              settlementLeavePayout={settlementLeavePayout}
              settlementGratuity={settlementGratuity}
              settlementOtherDeductions={settlementOtherDeductions}
              onLeavePayoutChange={onLeavePayoutChange}
              onGratuityChange={onGratuityChange}
              onOtherDeductionsChange={onOtherDeductionsChange}
            />
          )}

          {/* Payment Method & Notes */}
          <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div>
              <label className="block font-bold text-slate-700 mb-1">طريقة الصرف</label>
              <select
                value={settlementPaymentMethod}
                onChange={(e) => onPaymentMethodChange(e.target.value)}
                className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs outline-none"
              >
                <option value="نقداً">نقداً (خزينة)</option>
                <option value="تحويل مصرفي">تحويل مصرفي</option>
                <option value="صك مصدق">صك مصدق</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">ملاحظات المخالصة</label>
              <input
                type="text"
                placeholder="ملاحظات إضافية على المخالصة..."
                value={settlementNotes}
                onChange={(e) => onNotesChange(e.target.value)}
                className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs outline-none"
              />
            </div>
          </div>

          {/* Reassurance Notice */}
          <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-[11px] text-blue-900 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>تأكيد النظام لعدم حدوث أي تضارب مع كشف المسير العام:</span>
            </div>
            <p className="text-blue-800 leading-relaxed">
              عند اعتماد هذه المخالصة، سيتم حفظ تصفية الموظف بمبلغ{' '}
              <strong>{formatCurrency(settlementPreview?.netPayable || 0)} د.ل</strong> وإلغاء تنشيطه مع
              إغلاق سلفياته لهذا الشهر. وفي كشف المسير الشهري العام، سيظهر الموظف كمرجع إحصائي مع إشارة{' '}
              <strong>(مُصفى بمخالصة)</strong> وصافي مستحق <strong>0.00 د.ل</strong> لمنع أي تكرار أو
              ازدواجية في الصرف المالي.
            </p>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-xl text-xs font-bold transition-colors"
          >
            إلغاء
          </button>
          <button
            onClick={onConfirm}
            disabled={!settlementPreview}
            className="px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            <span>تأكيد واعتماد المخالصة رسمياً</span>
          </button>
        </div>
      </div>
    </div>
  );
};
