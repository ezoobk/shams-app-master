import React from 'react';
import { Search, Download } from 'lucide-react';
import type { EmployeeMonthlySummary } from '../types';

export interface MonthlyMatrixTableProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  filteredMatrix: EmployeeMonthlySummary[];
  onExportExcel: () => void;
  onSelectEmployee: (empId: string) => void;
}

export const MonthlyMatrixTable: React.FC<MonthlyMatrixTableProps> = ({
  searchQuery,
  setSearchQuery,
  filteredMatrix,
  onExportExcel,
  onSelectEmployee,
}) => {
  return (
    <div className="space-y-4">
      {/* Search and Export Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex justify-between items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
          <input
            type="text"
            placeholder="بحث باسم الموظف أو القسم..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full ps-9 pe-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 outline-none focus:bg-white focus:border-blue-500 transition-colors"
          />
        </div>
        <button
          onClick={onExportExcel}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl transition-colors"
        >
          <Download className="w-4 h-4 text-emerald-600" />
          <span>تصدير Excel</span>
        </button>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-start text-sm">
            <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200 text-xs font-bold uppercase tracking-wider">
              <tr>
                <th className="p-3.5 w-12 text-center">#</th>
                <th className="p-3.5">الموظف</th>
                <th className="p-3.5">القسم</th>
                <th className="p-3.5 text-center">أيام الدوام المقررة</th>
                <th className="p-3.5 text-center">أيام الحضور الفعلية</th>
                <th className="p-3.5 text-center">أيام الغياب</th>
                <th className="p-3.5 text-center">الإجازات</th>
                <th className="p-3.5 text-center">التأخير والخروج</th>
                <th className="p-3.5 text-center">ساعات الإضافي</th>
                <th className="p-3.5 text-center">إجمالي ساعات العمل</th>
                <th className="p-3.5 text-center w-24">بطاقة الحضور</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMatrix.map((item, idx) => (
                <tr key={item.employee.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-3 text-center text-slate-400 font-mono text-xs">{idx + 1}</td>
                  <td className="p-3">
                    <div className="font-bold text-slate-900">{item.employee.name}</div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {item.employee.isZkLinked === false ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 bg-purple-50 text-purple-700 border border-purple-200 rounded">
                          بدون بصمة (معتمد)
                        </span>
                      ) : item.employee.attendanceMode === 'overtime_only' ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 bg-amber-50 text-amber-800 border border-amber-200 rounded">
                          بصمة #{item.employee.badgeNumber} (إضافي فقط)
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-mono">#{item.employee.badgeNumber}</span>
                      )}
                      <span className="text-slate-300 text-xs">•</span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {item.employee.salaryType === 'daily' ? 'يومية' : 'راتب شهري'}
                      </span>
                    </div>
                  </td>
                  <td className="p-3 text-xs text-slate-700">{item.employee.deptName || 'عام'}</td>
                  <td className="p-3 text-center font-bold font-mono">{item.stats.expectedDays} يوم</td>
                  <td className="p-3 text-center font-bold font-mono text-emerald-700">
                    {item.stats.actualWorkDays} يوم
                  </td>
                  <td className="p-3 text-center font-bold font-mono">
                    {item.stats.absentDays > 0 ? (
                      <span className="text-red-600 bg-red-50 px-2 py-0.5 rounded">
                        {item.stats.absentDays} يوم
                      </span>
                    ) : (
                      <span className="text-slate-300">0</span>
                    )}
                  </td>
                  <td className="p-3 text-center font-mono">
                    {item.stats.leaveDays > 0 ? `${item.stats.leaveDays} يوم` : '-'}
                  </td>
                  <td className="p-3 text-center font-mono">
                    {(item.stats.totalLateMinutes || 0) > 0 || (item.stats.totalEarlyMinutes || 0) > 0 ? (
                      <div className="flex flex-col items-center gap-0.5">
                        {(item.stats.totalLateMinutes || 0) > 0 && (
                          <span className="text-amber-700 font-bold" title="دقائق التأخير الصباحي">
                            تأخير: {item.stats.totalLateMinutes} د
                          </span>
                        )}
                        {(item.stats.totalEarlyMinutes || 0) > 0 && (
                          <span className="text-orange-700 font-bold" title="دقائق الخروج المبكر">
                            خروج: {item.stats.totalEarlyMinutes} د
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-300">-</span>
                    )}
                  </td>
                  <td className="p-3 text-center font-mono font-bold text-purple-700">
                    {item.stats.totalOvertimeHours > 0 ? `+${item.stats.totalOvertimeHours} س` : '-'}
                  </td>
                  <td className="p-3 text-center font-mono font-bold text-slate-800">
                    {item.stats.totalWorkedHours} س
                  </td>
                  <td className="p-3 text-center">
                    <button
                      onClick={() => onSelectEmployee(item.employee.id)}
                      className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-lg transition-colors"
                    >
                      عرض البطاقة
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
