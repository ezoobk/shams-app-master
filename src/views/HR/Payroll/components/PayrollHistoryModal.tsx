import React from 'react';
import { History, X, Trash2 } from 'lucide-react';
import type { HRPayrollRecord } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { formatMonthArabic } from '../utils/payrollCalculations';
import { useConfirm } from '../../../../context/ConfirmContext';

export interface PayrollHistoryModalProps {
  payrollRecords: HRPayrollRecord[];
  hasDeletePermission: boolean;
  onSelectMonth: (month: string) => void;
  onDeleteRecord: (month: string) => Promise<unknown>;
  onClose: () => void;
}

export const PayrollHistoryModal: React.FC<PayrollHistoryModalProps> = ({
  payrollRecords,
  hasDeletePermission,
  onSelectMonth,
  onDeleteRecord,
  onClose,
}) => {
  const confirm = useConfirm();
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl overflow-hidden animate-in zoom-in-95">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
          <h3 className="font-bold text-base flex items-center gap-2">
            <History className="w-5 h-5 text-blue-400" />
            سجل مسيرات الرواتب المعتمدة
          </h3>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[70vh] overflow-y-auto space-y-3">
          {payrollRecords.map((rec) => (
            <div
              key={rec.id}
              className="p-4 bg-slate-50 hover:bg-blue-50/50 border border-slate-200 rounded-xl flex items-center justify-between transition-colors"
            >
              <div>
                <div className="font-bold text-slate-900 text-base font-mono flex items-center gap-2">
                  <span>{formatMonthArabic(rec.month)}</span>
                  <span className="text-xs text-slate-400">({rec.month})</span>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  <span>
                    معتمد بتاريخ:{' '}
                    {new Date(rec.approvedAt || rec.generatedAt).toLocaleDateString('ar-LY')}
                  </span>
                  <span> • {rec.data?.length || 0} موظف</span>
                  {rec.approvedBy && <span> • بواسطة: {rec.approvedBy}</span>}
                </div>
                {rec.notes && (
                  <div className="text-xs text-slate-600 italic mt-1 bg-white p-1.5 rounded border border-slate-100">
                    &quot;{rec.notes}&quot;
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="text-left font-mono font-black text-blue-700 text-sm dir-ltr">
                  {formatCurrency(rec.totalNet)} د.ل
                </div>
                <button
                  onClick={() => {
                    onSelectMonth(rec.month);
                    onClose();
                  }}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition-colors"
                >
                  فتح الشهر
                </button>
                {hasDeletePermission && (
                  <button
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'حذف سجل اعتماد المسير',
                        message: `هل أنت متأكد من حذف سجل اعتماد شهر (${rec.month})؟`,
                        confirmLabel: 'حذف',
                        variant: 'danger',
                      });
                      if (!ok) return;
                      await onDeleteRecord(rec.month);
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="حذف هذا السجل"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}

          {payrollRecords.length === 0 && (
            <div className="p-8 text-center text-slate-400">
              لم يتم اعتماد أي مسير رواتب سابق حتى الآن.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
