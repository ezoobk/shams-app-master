import React from 'react';
import { FileCheck, X, Printer, Trash2 } from 'lucide-react';
import type { HREndOfServiceSettlement } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { useConfirm } from '../../../../context/ConfirmContext';

export interface SettlementsHistoryModalProps {
  settlements: HREndOfServiceSettlement[];
  hasDeletePermission: boolean;
  onPrintSettlement: (settlement: HREndOfServiceSettlement) => void;
  onDeleteSettlement: (id: string) => Promise<unknown>;
  onClose: () => void;
}

export const SettlementsHistoryModal: React.FC<SettlementsHistoryModalProps> = ({
  settlements,
  hasDeletePermission,
  onPrintSettlement,
  onDeleteSettlement,
  onClose,
}) => {
  const confirm = useConfirm();
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[90dvh]">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-base">سجل مخالصات نهاية الخدمة وإبراء الذمة</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1 text-xs">
          {settlements.map((s) => (
            <div
              key={s.id}
              className="p-3.5 sm:p-4 bg-slate-50 hover:bg-amber-50/40 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-slate-900 text-sm">{s.employeeName}</span>
                  <span className="font-mono tabular-nums text-[10px] text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    #{s.badgeNumber || s.employeeId}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    {s.reason === 'resignation'
                      ? 'استقالة'
                      : s.reason === 'termination'
                        ? 'فصل / إنهاء خدمة'
                        : s.reason === 'contract_end'
                          ? 'انتهاء عقد'
                          : s.reason === 'mutual_agreement'
                            ? 'تسوية ودية'
                            : s.reasonDetails || s.reason}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-2 sm:gap-3 flex-wrap">
                  <span>
                    تاريخ المخالصة: <strong className="font-mono tabular-nums text-slate-800">{s.settlementDate}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    عن شهر: <strong className="font-mono tabular-nums text-slate-800">{s.month}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    أيام العمل: <strong className="font-mono tabular-nums text-emerald-700">{s.actualWorkDays}</strong>
                  </span>
                  {s.approvedBy && (
                    <>
                      <span>•</span>
                      <span>بواسطة: {s.approvedBy}</span>
                    </>
                  )}
                </div>
                {s.notes && (
                  <div className="text-[11px] text-slate-600 italic bg-white p-1.5 rounded border border-slate-200 break-words">
                    &quot;{s.notes}&quot;
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/70">
                <div className="text-start font-mono tabular-nums font-black text-amber-900 text-sm sm:text-base dir-ltr bg-white px-3 py-1.5 rounded-lg border border-amber-200">
                  {formatCurrency(s.netPayable)} د.ل
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPrintSettlement(s)}
                    className="min-h-[36px] px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1 shadow-xs cursor-pointer"
                    title="طباعة وثيقة المخالصة الرسمية وإبراء الذمة"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-400" />
                    <span>طباعة المخالصة</span>
                  </button>
                  {hasDeletePermission && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'حذف مخالصة نهاية الخدمة',
                          message: `هل أنت متأكد من حذف مخالصة الموظف (${s.employeeName})؟\nسيتم إعادة تنشيط الموظف وإعادة فتح حركاته المالية المعلقة.`,
                          confirmLabel: 'حذف المخالصة',
                          variant: 'danger',
                        });
                        if (!ok) return;
                        await onDeleteSettlement(s.id);
                      }}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      title="حذف هذه المخالصة وإلغاء التسوية"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}

          {settlements.length === 0 && (
            <div className="p-8 text-center text-slate-400">
              لا توجد أي مخالصات نهاية خدمة مسجلة حتى الآن.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
