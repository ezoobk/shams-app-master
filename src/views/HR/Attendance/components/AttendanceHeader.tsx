import React from 'react';
import { ChevronLeft, ChevronRight, Clock, Download, Plus, RefreshCw } from 'lucide-react';
import type { HRSyncStats } from '../../../../types';
import { PageHeader } from '../../../../components/ui/PageHeader';
import { Button, IconButton } from '../../../../components/ui/Button';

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

/** Attendance header: day navigation, fingerprint sync, Excel export, manual punch, and the device status line. */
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
    <PageHeader
      title="سجل الحضور والانصراف اليومي"
      subtitle="أوقات الحضور والانصراف والتأخير من جهاز البصمة"
      icon={Clock}
    />

    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="اختيار اليوم" className="flex items-center gap-1 p-0.5 rounded-control bg-surface-muted w-full sm:w-auto">
        <IconButton icon={ChevronRight} size="sm" label="اليوم التالي" onClick={onNextDay} />
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => onDateChange(e.target.value)}
          aria-label="التاريخ"
          className="flex-1 sm:flex-none h-8 bg-surface-card rounded-control border border-border-subtle px-2 text-sm font-bold text-ink text-center tabular-nums min-w-[8.5rem] focus:outline-none focus:ring-2 focus:ring-brand-soft-strong"
        />
        <IconButton icon={ChevronLeft} size="sm" label="اليوم السابق" onClick={onPrevDay} />
        <Button variant="ghost" size="sm" onClick={onSetToday}>
          اليوم
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:ms-auto w-full sm:w-auto">
        <Button variant="secondary" icon={Download} onClick={onExportExcel} title="تصدير الكشف إلى Excel">
          Excel
        </Button>
        {canCreate && (
          <Button variant="secondary" icon={Plus} onClick={onOpenManualPunch} title="إضافة بصمة أو حركة حضور يدوية لموظف" className="flex-1 sm:flex-none">
            بصمة يدوية
          </Button>
        )}
        {canSync && (
          <Button
            icon={RefreshCw}
            loading={isSyncing}
            onClick={onSync}
            title="سحب حركات البصمة فقط من جهاز البصمة دون المساس ببيانات الموظفين"
            className="flex-1 sm:flex-none"
          >
            {isSyncing ? 'جاري المزامنة…' : 'سحب البصمات الآن'}
          </Button>
        )}
      </div>
    </div>

    {syncStats && (syncStats.connectionMode !== 'agent' || syncStats.agentConnected || syncStats.lastSyncAt) && (
      <div className="bg-info-soft text-info-ink rounded-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="break-all">
            {syncStats.connectionMode !== 'agent'
              ? 'جهاز البصمة ZKTeco'
              : syncStats.agentConnected
                ? 'وسيط البصمة متصل'
                : 'وسيط البصمة غير متصل الآن'}
            {syncStats.path && (
              <>
                :{' '}
                <code dir="ltr" className="bg-surface-card/70 px-1 py-0.5 rounded font-mono break-all">
                  {syncStats.path}
                </code>
              </>
            )}
          </span>
          {isLoadingAttendance && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-brand-primary text-white rounded-full text-[11px] font-bold">
              <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" /> جاري التحليل…
            </span>
          )}
        </div>
        <div className="shrink-0">
          {syncStats.connectionMode === 'agent' ? 'آخر بصمات وصلت' : 'آخر سحب'}:{' '}
          <span className="font-bold tabular-nums">
            {syncStats.lastSyncAt
              ? new Date(syncStats.lastSyncAt).toLocaleString('ar-LY', { dateStyle: 'short', timeStyle: 'short' })
              : 'غير محدد'}
          </span>
        </div>
      </div>
    )}
  </>
);
