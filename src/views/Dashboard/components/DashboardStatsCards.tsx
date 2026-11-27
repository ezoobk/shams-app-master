import React from 'react';
import { Check, Factory, FileText, Users } from 'lucide-react';

export interface DashboardStatsCardsProps {
  activeWorkOrdersCount: number;
  readyWorkOrdersCount: number;
  invoicesCount: number;
  customersCount: number;
}

export const DashboardStatsCards: React.FC<DashboardStatsCardsProps> = ({
  activeWorkOrdersCount,
  readyWorkOrdersCount,
  invoicesCount,
  customersCount,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="bg-slate-800 text-white p-5 rounded-xl shadow-lg relative overflow-hidden">
        <div className="relative z-10">
          <div className="text-slate-300 text-sm font-bold mb-1">قيد التصنيع</div>
          <div className="text-4xl font-black">
            {activeWorkOrdersCount} <span className="text-sm font-normal">منتج</span>
          </div>
        </div>
        <Factory className="absolute -end-4 -bottom-4 w-24 h-24 text-slate-700 opacity-50" />
      </div>

      <div className="bg-emerald-600 text-white p-5 rounded-xl shadow-lg relative overflow-hidden">
        <div className="relative z-10">
          <div className="text-emerald-200 text-sm font-bold mb-1">جاهز للبيع</div>
          <div className="text-4xl font-black">
            {readyWorkOrdersCount} <span className="text-sm font-normal">منتج</span>
          </div>
        </div>
        <Check className="absolute -end-4 -bottom-4 w-24 h-24 text-emerald-800 opacity-30" />
      </div>

      <div className="bg-indigo-600 text-white p-5 rounded-xl shadow-lg relative overflow-hidden">
        <div className="relative z-10">
          <div className="text-indigo-200 text-sm font-bold mb-1">إجمالي الفواتير</div>
          <div className="text-4xl font-black">{invoicesCount}</div>
        </div>
        <FileText className="absolute -end-4 -bottom-4 w-24 h-24 text-indigo-800 opacity-30" />
      </div>

      <div className="bg-orange-500 text-white p-5 rounded-xl shadow-lg relative overflow-hidden">
        <div className="relative z-10">
          <div className="text-orange-200 text-sm font-bold mb-1">إجمالي العملاء</div>
          <div className="text-4xl font-black">{customersCount}</div>
        </div>
        <Users className="absolute -end-4 -bottom-4 w-24 h-24 text-orange-700 opacity-30" />
      </div>
    </div>
  );
};
