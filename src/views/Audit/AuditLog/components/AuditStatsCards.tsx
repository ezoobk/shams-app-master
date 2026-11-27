import React from 'react';
import { Clock, Edit3, PlusCircle, Printer, RotateCcw, Trash2 } from 'lucide-react';
import type { AuditStatsSummary } from '../types';

export const AuditStatsCards: React.FC<{ stats: AuditStatsSummary }> = ({ stats }) => {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-500">إجمالي الحركات</span>
          <span className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
            <Clock className="w-4 h-4" />
          </span>
        </div>
        <div className="text-2xl font-black text-slate-800 tabular-nums">{stats.total}</div>
        <div className="text-[11px] text-slate-400 font-medium mt-1">حركة مسجلة مطابقة</div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-emerald-100 bg-emerald-50/20 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-emerald-800">عمليات الإضافة</span>
          <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-600">
            <PlusCircle className="w-4 h-4" />
          </span>
        </div>
        <div className="text-2xl font-black text-emerald-700 tabular-nums">{stats.creates}</div>
        <div className="text-[11px] text-emerald-600/70 font-medium mt-1">إنشاء مستندات وبنود</div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-blue-100 bg-blue-50/20 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-blue-800">عمليات التعديل</span>
          <span className="p-1.5 rounded-lg bg-blue-100 text-blue-600">
            <Edit3 className="w-4 h-4" />
          </span>
        </div>
        <div className="text-2xl font-black text-blue-700 tabular-nums">{stats.edits}</div>
        <div className="text-[11px] text-blue-600/70 font-medium mt-1">تحديث بيانات وحالات</div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-red-100 bg-red-50/20 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-red-800">عمليات الحذف</span>
          <span className="p-1.5 rounded-lg bg-red-100 text-red-600">
            <Trash2 className="w-4 h-4" />
          </span>
        </div>
        <div className="text-2xl font-black text-red-700 tabular-nums">{stats.deletes}</div>
        <div className="text-[11px] text-red-600/70 font-medium mt-1">حذف سجلات ومستندات</div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-purple-100 bg-purple-50/20 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-purple-800">عمليات الطباعة</span>
          <span className="p-1.5 rounded-lg bg-purple-100 text-purple-600">
            <Printer className="w-4 h-4" />
          </span>
        </div>
        <div className="text-2xl font-black text-purple-700 tabular-nums">{stats.prints}</div>
        <div className="text-[11px] text-purple-600/70 font-medium mt-1">طباعة وتصدير أوامر</div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/30 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-amber-800">تم التراجع عنها</span>
          <span className="p-1.5 rounded-lg bg-amber-100 text-amber-700">
            <RotateCcw className="w-4 h-4" />
          </span>
        </div>
        <div className="text-2xl font-black text-amber-700 tabular-nums">{stats.reverted}</div>
        <div className="text-[11px] text-amber-600/80 font-medium mt-1">حركات ملغاة ومعكوسة</div>
      </div>
    </div>
  );
};
