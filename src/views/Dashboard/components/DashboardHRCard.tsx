import React from 'react';
import {
  ArrowRightLeft,
  Calendar,
  ChevronLeft,
  Clock,
  DollarSign,
  FileText,
  Settings,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import type { DashboardAttendanceTodayStats } from '../types';

export interface DashboardHRCardProps {
  activeEmployeesCount: number;
  employeesCount: number;
  shiftsCount: number;
  transactionsCount: number;
  todayStats: DashboardAttendanceTodayStats;
  canViewHRShortcuts: boolean;
  hasPermission: (resource: string, action: string) => boolean;
  onGoToHR: (tab?: string) => void;
  onGoToAttendance: (statusFilter?: string) => void;
}

export const DashboardHRCard: React.FC<DashboardHRCardProps> = ({
  activeEmployeesCount,
  employeesCount,
  shiftsCount,
  transactionsCount,
  todayStats,
  canViewHRShortcuts,
  hasPermission,
  onGoToHR,
  onGoToAttendance,
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-slate-800 text-base">الموارد البشرية وشؤون الموظفين</h2>
              <span className="text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
                HR & البصمة
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              متابعة الحضور والانصراف، الموظفين، السلفيات، ومسير الرواتب
            </p>
          </div>
        </div>

        {hasPermission('hr', 'view') && (
          <button
            onClick={() => onGoToHR('attendance')}
            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto shrink-0"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>قسم الموارد البشرية</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* مؤشرات الأداء السريعة للموارد البشرية */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-3.5">
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-500 mb-1">الموظفون المسجلون</div>
            <div className="text-xl sm:text-2xl font-black text-slate-800">
              {activeEmployeesCount}{' '}
              <span className="text-xs font-normal text-slate-400">نشط ({employeesCount})</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-white text-blue-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => onGoToAttendance('present')}
          title="عرض الحاضرين اليوم"
          className="bg-slate-50 hover:bg-emerald-50/60 p-3.5 rounded-xl border border-slate-200 hover:border-emerald-300 transition-colors flex items-center justify-between cursor-pointer group"
        >
          <div>
            <div className="text-xs font-bold text-slate-500 group-hover:text-emerald-700 transition-colors mb-1">
              حضور اليوم
            </div>
            <div className="text-xl sm:text-2xl font-black text-emerald-600">
              {todayStats.present} <span className="text-xs font-normal text-slate-500">حاضر</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-white group-hover:bg-emerald-100 text-emerald-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm transition-colors">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => onGoToAttendance('absent')}
          title="عرض الغائبين اليوم"
          className="bg-slate-50 hover:bg-rose-50/60 p-3.5 rounded-xl border border-slate-200 hover:border-rose-300 transition-colors flex items-center justify-between cursor-pointer group"
        >
          <div>
            <div className="text-xs font-bold text-slate-500 group-hover:text-rose-700 transition-colors mb-1">
              غياب اليوم
            </div>
            <div className="text-xl sm:text-2xl font-black text-rose-600">
              {todayStats.absent} <span className="text-xs font-normal text-slate-500">غائب</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-white group-hover:bg-rose-100 text-rose-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm transition-colors">
            <UserX className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-500 mb-1">جداول العمل والورديات</div>
            <div className="text-xl sm:text-2xl font-black text-indigo-600">
              {shiftsCount} <span className="text-xs font-normal text-slate-500">وردية</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-white text-indigo-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between col-span-2 sm:col-span-1">
          <div>
            <div className="text-xs font-bold text-slate-500 mb-1">السلفيات والعمليات</div>
            <div className="text-xl sm:text-2xl font-black text-amber-600">
              {transactionsCount} <span className="text-xs font-normal text-slate-500">حركة</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-white text-amber-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* أزرار الاختصارات السريعة المباشرة لأقسام الموارد البشرية */}
      {canViewHRShortcuts && (
        <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-400 me-1">اختصارات سريعة:</span>

          <button
            onClick={() => onGoToAttendance()}
            className="px-3 py-1.5 bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-blue-600" />
            <span>سجل الحضور اليومي</span>
          </button>

          <button
            onClick={() => onGoToAttendance('absent')}
            className="px-3 py-1.5 bg-rose-50/80 hover:bg-rose-100 text-rose-700 border border-rose-200 hover:border-rose-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserX className="w-3.5 h-3.5 text-rose-600" />
            <span>سجل الغياب اليومي</span>
            {todayStats.absent > 0 && (
              <span className="bg-rose-200 text-rose-800 text-[10px] px-1.5 py-0.5 rounded-full font-black">
                {todayStats.absent}
              </span>
            )}
          </button>

          {hasPermission('hr', 'view') && (
            <button
              onClick={() => onGoToHR('employees')}
              className="px-3 py-1.5 bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-blue-600" />
              <span>دليل الموظفين</span>
            </button>
          )}

          {hasPermission('hr', 'view') && (
            <button
              onClick={() => onGoToHR('transactions')}
              className="px-3 py-1.5 bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <DollarSign className="w-3.5 h-3.5 text-blue-600" />
              <span>السلفيات والخصومات</span>
            </button>
          )}

          {hasPermission('hr', 'payroll') && (
            <button
              onClick={() => onGoToHR('payroll')}
              className="px-3 py-1.5 bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>مسير الرواتب</span>
            </button>
          )}

          {hasPermission('hr', 'view') && (
            <button
              onClick={() => onGoToHR('reports')}
              className="px-3 py-1.5 bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>التقارير وبطاقة الحضور</span>
            </button>
          )}

          {hasPermission('hr', 'sync') && (
            <button
              onClick={() => onGoToHR('zk_settings')}
              className="px-3 py-1.5 bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-blue-600" />
              <span>إعدادات البصمة ZKTeco</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
