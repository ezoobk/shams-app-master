import React from 'react';
import { Calendar } from 'lucide-react';
import type { ActiveSubTab } from '../types';

export interface MonthlyReportHeaderProps {
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  activeSubTab: ActiveSubTab;
  setActiveSubTab: (tab: ActiveSubTab) => void;
}

export const MonthlyReportHeader: React.FC<MonthlyReportHeaderProps> = ({
  selectedMonth,
  setSelectedMonth,
  activeSubTab,
  setActiveSubTab,
}) => {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
      <div>
        <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
          <Calendar className="w-6 h-6 text-blue-600" />
          التقارير الشهرية وبطاقات الحضور
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          كشوفات الحضور الشهرية الإجمالية وبطاقة الحضور والانصراف الفردية لكل موظف
        </p>
      </div>

      <div className="flex items-center flex-wrap gap-2.5 w-full md:w-auto">
        {/* Month selector */}
        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
          <span className="text-xs font-bold text-slate-600">الشهر:</span>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-transparent text-sm font-bold text-slate-800 outline-none font-mono"
          />
        </div>

        {/* Sub tab switcher */}
        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            onClick={() => setActiveSubTab('matrix')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeSubTab === 'matrix' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
            }`}
          >
            الكشف الشهري العام
          </button>
          <button
            onClick={() => setActiveSubTab('timecard')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeSubTab === 'timecard' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
            }`}
          >
            بطاقة الموظف الفردية
          </button>
        </div>
      </div>
    </div>
  );
};
