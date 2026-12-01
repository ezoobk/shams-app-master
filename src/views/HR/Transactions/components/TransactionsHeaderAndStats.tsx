import React from 'react';
import {
  AlertCircle, Calendar, DollarSign, Lock, Plus, TrendingDown, TrendingUp,
} from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import type { TransactionsStats } from '../types';

interface TransactionsHeaderAndStatsProps {
  selectedMonth: string;
  onMonthChange: (val: string) => void;
  canCreate: boolean;
  onCreateNew: () => void;
  isSelectedMonthLocked: boolean;
  selectedMonthLockReason: string;
  stats: TransactionsStats;
}

/** Header controls, locked month notice banner, and 4 financial KPI cards for HR transactions. */
export const TransactionsHeaderAndStats: React.FC<TransactionsHeaderAndStatsProps> = ({
  selectedMonth,
  onMonthChange,
  canCreate,
  onCreateNew,
  isSelectedMonthLocked,
  selectedMonthLockReason,
  stats,
}) => (
  <>
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
      <div className="min-w-0">
        <h2 className="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2.5">
          <DollarSign className="w-6 h-6 text-emerald-600 shrink-0" />
          <span>السلفيات والخصومات والمكافآت</span>
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          تسجيل ومتابعة سلف الموظفين والخصومات الجزائية والمكافآت والبدلات المعتمدة
        </p>
      </div>

      <div className="flex items-center gap-2.5 w-full lg:w-auto flex-wrap">
        <div className="flex min-h-[38px] items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200 flex-1 sm:flex-initial">
          <Calendar className="w-4 h-4 text-slate-500 ms-1 shrink-0" />
          <span className="text-xs font-bold text-slate-600 shrink-0">شهر الاستحقاق:</span>
          <input
            type="month"
            value={selectedMonth}
            onChange={e => onMonthChange(e.target.value)}
            className="bg-transparent text-xs sm:text-sm font-bold text-slate-800 outline-none font-mono tabular-nums min-w-[125px]"
          />
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex min-h-[38px] items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl transition-all shadow-xs flex-1 sm:flex-initial cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>إضافة حركة جديدة</span>
          </button>
        )}
      </div>
    </div>

    {selectedMonth && isSelectedMonthLocked && (
      <div className="p-3.5 bg-slate-100 border border-slate-300 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-slate-800 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <Lock className="w-4 h-4 text-slate-600 shrink-0" />
          <div>
            <span className="font-bold">شهر ({selectedMonth}) مغلق: </span>
            <span>{selectedMonthLockReason}. لا يمكن إضافة أو تعديل أو حذف سلفيات لهذا الشهر للحفاظ على دقة الرواتب المعتمدة.</span>
          </div>
        </div>
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white text-slate-700 border border-slate-300 shrink-0">
          سجل مقفل 🔒
        </span>
      </div>
    )}

    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
      <div className="bg-red-50/70 border border-red-200 p-3.5 sm:p-4 rounded-xl shadow-xs">
        <div className="text-xs font-bold text-red-700 flex items-center gap-1.5">
          <TrendingDown className="w-4 h-4 shrink-0" />
          <span>إجمالي السلفيات المسحوبة</span>
        </div>
        <div className="text-lg sm:text-2xl font-black text-red-800 mt-1 dir-ltr font-mono tabular-nums">
          {formatCurrency(stats.advances)} د.ل
        </div>
      </div>

      <div className="bg-amber-50/70 border border-amber-200 p-3.5 sm:p-4 rounded-xl shadow-xs">
        <div className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>إجمالي الخصومات الجزائية</span>
        </div>
        <div className="text-lg sm:text-2xl font-black text-amber-800 mt-1 dir-ltr font-mono tabular-nums">
          {formatCurrency(stats.deductions)} د.ل
        </div>
      </div>

      <div className="bg-emerald-50/70 border border-emerald-200 p-3.5 sm:p-4 rounded-xl shadow-xs">
        <div className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4 shrink-0" />
          <span>إجمالي المكافآت التشجيعية</span>
        </div>
        <div className="text-lg sm:text-2xl font-black text-emerald-800 mt-1 dir-ltr font-mono tabular-nums">
          {formatCurrency(stats.bonuses)} د.ل
        </div>
      </div>

      <div className="bg-blue-50/70 border border-blue-200 p-3.5 sm:p-4 rounded-xl shadow-xs">
        <div className="text-xs font-bold text-blue-700 flex items-center gap-1.5">
          <DollarSign className="w-4 h-4 shrink-0" />
          <span>إجمالي البدلات الإضافية</span>
        </div>
        <div className="text-lg sm:text-2xl font-black text-blue-800 mt-1 dir-ltr font-mono tabular-nums">
          {formatCurrency(stats.allowances)} د.ل
        </div>
      </div>
    </div>
  </>
);
