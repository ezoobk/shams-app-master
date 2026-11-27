import React from 'react';
import { Factory, FileCheck2, FileText, Mail, Truck } from 'lucide-react';

export interface DashboardQuickActionsProps {
  canQaEstimates: boolean;
  canQaFinalInvoices: boolean;
  canQaWorkOrders: boolean;
  canQaShipping: boolean;
  canQaLetters: boolean;
  onCreateInvoice: (type: 'مبدئية' | 'نهائية') => void;
  onGoToEstimates: () => void;
  onGoToShippingQueue: () => void;
  onGoToCreateLetter: () => void;
}

export const DashboardQuickActions: React.FC<DashboardQuickActionsProps> = ({
  canQaEstimates,
  canQaFinalInvoices,
  canQaWorkOrders,
  canQaShipping,
  canQaLetters,
  onCreateInvoice,
  onGoToEstimates,
  onGoToShippingQueue,
  onGoToCreateLetter,
}) => {
  return (
    <div className="flex flex-wrap gap-4">
      {canQaEstimates && (
        <button
          onClick={() => onCreateInvoice('مبدئية')}
          className="flex-1 min-w-[180px] bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-indigo-500 hover:-translate-y-1 transition-all flex flex-col items-center justify-center gap-3 text-slate-700 hover:text-indigo-600 cursor-pointer"
        >
          <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <span className="font-bold text-sm text-center">إنشاء فاتورة مبدئية</span>
        </button>
      )}

      {canQaFinalInvoices && (
        <button
          onClick={() => onCreateInvoice('نهائية')}
          className="flex-1 min-w-[180px] bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-500 hover:-translate-y-1 transition-all flex flex-col items-center justify-center gap-3 text-slate-700 hover:text-emerald-600 cursor-pointer"
        >
          <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center">
            <FileCheck2 className="w-6 h-6" />
          </div>
          <span className="font-bold text-sm text-center">إنشاء فاتورة نهائية</span>
        </button>
      )}

      {canQaWorkOrders && (
        <button
          onClick={onGoToEstimates}
          className="flex-1 min-w-[180px] bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-blue-500 hover:-translate-y-1 transition-all flex flex-col items-center justify-center gap-3 text-slate-700 hover:text-blue-600 cursor-pointer"
        >
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center">
            <Factory className="w-6 h-6" />
          </div>
          <span className="font-bold text-sm text-center">إنشاء أمر تصنيع</span>
        </button>
      )}

      {canQaShipping && (
        <button
          onClick={onGoToShippingQueue}
          className="flex-1 min-w-[180px] bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-orange-500 hover:-translate-y-1 transition-all flex flex-col items-center justify-center gap-3 text-slate-700 hover:text-orange-600 cursor-pointer"
        >
          <div className="w-12 h-12 bg-orange-50 text-orange-600 rounded-full flex items-center justify-center">
            <Truck className="w-6 h-6" />
          </div>
          <span className="font-bold text-sm text-center">إنشاء أمر نقل</span>
        </button>
      )}

      {canQaLetters && (
        <button
          onClick={onGoToCreateLetter}
          className="flex-1 min-w-[180px] bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-purple-500 hover:-translate-y-1 transition-all flex flex-col items-center justify-center gap-3 text-slate-700 hover:text-purple-600 cursor-pointer"
        >
          <div className="w-12 h-12 bg-purple-50 text-purple-600 rounded-full flex items-center justify-center">
            <Mail className="w-6 h-6" />
          </div>
          <span className="font-bold text-sm text-center">إنشاء مراسلة</span>
        </button>
      )}
    </div>
  );
};
