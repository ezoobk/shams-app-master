import React from 'react';
import { ChevronLeft, ChevronRight, Clock, Download, Plus, RefreshCw } from 'lucide-react';
import type { HRSyncStats } from '../../../../types';

interface AttendanceHeaderProps {
  selectedDate: string;
  onDateChange: (val: string) => void;
  onPrevDay: () => void;
  onNextDay: () => void;
  onSetToday: () => void;
  canSync: boolean;
  canCreate: boolean;
  isSyncing: boolean;
  onSync: () => void;
  onExportExcel: () => void;
  onOpenManualPunch: () => void;
  syncStats: HRSyncStats | null;
  isLoadingAttendance: boolean;
}

/** Attendance top control bar with responsive date navigation, ZKTeco sync, Excel export, and sync banner. */
export const AttendanceHeader: React.FC<AttendanceHeaderProps> = ({
  selectedDate,
  onDateChange,
  onPrevDay,
  onNextDay,
  onSetToday,
  canSync,
  canCreate,
  isSyncing,
  onSync,
  onExportExcel,
  onOpenManualPunch,
  syncStats,
  isLoadingAttendance,
}) => (
  <>
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
      <div className="min-w-0">
        <h2 className="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2.5">
          <Clock className="w-6 h-6 text-blue-600 shrink-0" />
          <span>سجل الحضور والانصراف اليومي</span>
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          مزامنة مباشرة مع جهاز البصمة ZKTeco وتحليل أوقات الحضور والانصراف والتأخير
        </p>
      </div>

      <div className="flex items-center flex-wrap gap-2 w-full lg:w-auto">
        {/* Date Selector Navigation */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 w-full sm:w-auto justify-between sm:justify-start">
          <button
            type="button"
            onClick={onNextDay}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center p-1.5 hover:bg-white rounded-lg text-slate-600 transition-colors cursor-pointer"
            title="اليوم التالي"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={e => onDateChange(e.target.value)}
            className="bg-transparent text-xs sm:text-sm font-bold text-slate-800 px-2 py-1 outline-none text-center tabular-nums min-w-[120px]"
          />
          <button
            type="button"
            onClick={onPrevDay}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center p-1.5 hover:bg-white rounded-lg text-slate-600 transition-colors cursor-pointer"
            title="اليوم السابق"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onSetToday}
            className="min-h-[34px] text-xs px-2.5 py-1 bg-white text-blue-600 font-bold rounded-lg shadow-xs hover:bg-blue-50 transition-colors ms-1 cursor-pointer"
          >
            اليوم
          </button>
        </div>

        {/* Sync Button */}
        {canSync && (
          <button
            type="button"
            onClick={onSync}
            disabled={isSyncing}
            className="inline-flex min-h-[38px] items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl transition-all shadow-sm disabled:opacity-50 flex-1 sm:flex-initial cursor-pointer"
            title="سحب حركات البصمة فقط من جهاز البصمة دون المساس ببيانات الموظفين"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'جاري المزامنة...' : 'سحب البصمات الآن'}</span>
          </button>
        )}

        {/* Export to Excel */}
        <button
          type="button"
          onClick={onExportExcel}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer"
          title="تصدير الكشف إلى Excel"
        >
          <Download className="w-4 h-4 text-emerald-600" />
          <span>Excel</span>
        </button>

        {/* Manual punch button */}
        {canCreate && (
          <button
            type="button"
            onClick={onOpenManualPunch}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl transition-colors shadow-xs flex-1 sm:flex-initial cursor-pointer"
            title="إضافة بصمة أو حركة حضور يدوية لموظف"
          >
            <Plus className="w-4 h-4" />
            <span>بصمة يدوية</span>
          </button>
        )}
      </div>
    </div>

    {/* Sync Status Banner */}
    {syncStats && (
      <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <span className="break-all">
            قاعدة بيانات ZKTeco متصلة:{' '}
            <code className="bg-blue-100/80 px-1 py-0.5 rounded font-mono break-all">
              {syncStats.path || 'K:\\shams\\55\\ZKTeco\\att2000.mdb'}
            </code>
          </span>
          {isLoadingAttendance && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-600 text-white rounded-full text-[10px] font-bold">
              <RefreshCw className="w-3 h-3 animate-spin" /> جاري التحليل...
            </span>
          )}
        </div>
        <div className="shrink-0">
          آخر سحب:{' '}
          <span className="font-bold tabular-nums">
            {syncStats.lastSyncAt
              ? new Date(syncStats.lastSyncAt).toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' })
              : 'غير محدد'}
          </span>
        </div>
      </div>
    )}
  </>
);
