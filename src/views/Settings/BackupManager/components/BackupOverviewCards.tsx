import React from 'react';
import { Clock, Database, Layers, ShieldCheck } from 'lucide-react';
import type { BackupConfig } from '../types';
import { formatBackupDateParts, type BackupSummaryStats } from '../utils/backupHelpers';

interface BackupOverviewCardsProps {
  config: BackupConfig;
  stats: BackupSummaryStats;
}

export const BackupOverviewCards: React.FC<BackupOverviewCardsProps> = ({ config, stats }) => {
  const lastParts = stats.lastBackup ? formatBackupDateParts(stats.lastBackup.createdAt) : null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3 gap-2">
          <span className="text-xs font-bold text-slate-500 uppercase">النسخ التلقائي</span>
          <span
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 ${
              config.autoBackupEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                config.autoBackupEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            {config.autoBackupEnabled ? 'نشط ومجدول' : 'معطل'}
          </span>
        </div>
        <div>
          <div className="text-xl font-black text-slate-800">مرتان يومياً</div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1 font-mono tabular-nums flex-wrap">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              المواعيد: {config.time1 || '12:00'} ظهراً | {config.time2 || '18:00'} مساءً
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3 gap-2">
          <span className="text-xs font-bold text-slate-500 uppercase">مسارات الحفظ النشطة</span>
          <Layers className="w-5 h-5 text-indigo-600 shrink-0" />
        </div>
        <div>
          <div className="text-xl font-black text-slate-800 flex items-center gap-2 tabular-nums">
            <span>{stats.activeDestinationsCount} مسارات حفظ</span>
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
            <span>تكرار متزامن في عدة أماكن</span>
            {config.googleDriveCloud?.enabled && (
              <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-1.5 py-0.5 rounded">
                + Google Drive Cloud
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3 gap-2">
          <span className="text-xs font-bold text-slate-500 uppercase">آخر نسخة تم حفظها</span>
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
        </div>
        <div>
          {stats.lastBackup && lastParts ? (
            <>
              <div className="text-base font-black text-slate-800 truncate tabular-nums" title={stats.lastBackup.fileName}>
                {lastParts.dateLabel}
              </div>
              <div className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap tabular-nums">
                <span>{lastParts.shortTimeLabel}</span>
                <span className="font-mono font-bold text-blue-700">({stats.lastBackup.sizeFormatted})</span>
              </div>
            </>
          ) : (
            <div className="text-sm font-bold text-slate-400">لا توجد نسخ سابقة بعد</div>
          )}
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3 gap-2">
          <span className="text-xs font-bold text-slate-500 uppercase">إجمالي النسخ بالمجلد الرئيسي</span>
          <Database className="w-5 h-5 text-amber-600 shrink-0" />
        </div>
        <div>
          <div className="text-xl font-black text-slate-800 tabular-nums">{stats.totalCount} نسخة</div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            المساحة المستهلكة: <span className="font-mono font-bold text-slate-700">{stats.totalFormatted}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
