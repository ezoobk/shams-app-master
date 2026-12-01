import React from 'react';
import { AlertCircle, Eye, RefreshCw, RotateCcw } from 'lucide-react';
import type { AuditLogEntry } from '../../../../context/AuditLogContext';
import { canRevertAuditLog, formatAuditDateTime } from '../utils/auditLogHelpers';
import { AuditActionBadge } from './AuditActionBadge';
import { AuditLogPagination } from './AuditLogPagination';

export interface AuditLogCardsProps {
  isLoading: boolean;
  isAdmin: boolean;
  paginatedLogs: AuditLogEntry[];
  totalFilteredCount: number;
  currentPage: number;
  rowsPerPage: number;
  totalPages: number;
  onInspect: (log: AuditLogEntry) => void;
  onRevertClick: (log: AuditLogEntry) => void;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rows: number) => void;
}

/** Responsive mobile-friendly card grid displaying audit trail records with inspect and revert actions. */
export const AuditLogCards: React.FC<AuditLogCardsProps> = ({
  isLoading,
  isAdmin,
  paginatedLogs,
  totalFilteredCount,
  currentPage,
  rowsPerPage,
  totalPages,
  onInspect,
  onRevertClick,
  onPageChange,
  onRowsPerPageChange,
}) => {
  return (
    <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden">
      {isLoading ? (
        <div className="p-12 text-center text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
          <span>جارٍ تحميل سجل الحركات...</span>
        </div>
      ) : paginatedLogs.length === 0 ? (
        <div className="p-12 text-center text-slate-400">
          <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="font-bold text-slate-600">لا توجد حركات مسجلة تطابق شروط التصفية</p>
          <p className="text-xs text-slate-400 mt-1">جرّب تغيير كلمات البحث أو إعادة ضبط الفلاتر</p>
        </div>
      ) : (
        <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-slate-50/50">
          {paginatedLogs.map((log, index) => {
            const { date, time } = formatAuditDateTime(log.timestamp);
            const serialNum = (currentPage - 1) * rowsPerPage + index + 1;
            const canRevert = !log.isReverted && isAdmin && canRevertAuditLog(log);

            return (
              <div
                key={log.id}
                onClick={() => onInspect(log)}
                className={`bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  log.isReverted ? 'bg-slate-50/70 opacity-80' : ''
                }`}
              >
                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs text-slate-400 font-bold tabular-nums">
                        #{serialNum}
                      </span>
                      <AuditActionBadge action={log.actionType} />
                    </div>
                    <div className="text-end font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      <span className="font-bold text-slate-700">{date}</span>{' '}
                      <span className="text-slate-400">{time}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-black text-xs flex items-center justify-center shrink-0">
                        {(log.userDisplayName || log.userName || 'U').charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 text-xs truncate">
                          {log.userDisplayName || log.userName}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {log.userName ? `@${log.userName}` : '--'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-700 text-[11px] bg-slate-100 px-2 py-0.5 rounded-md">
                        {log.entityType || '--'}
                      </span>
                      {log.entityId && (
                        <span className="font-mono font-bold text-[11px] text-blue-700 bg-blue-50/70 border border-blue-100 px-2 py-0.5 rounded tabular-nums">
                          {log.entityId}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 text-xs sm:text-sm break-words leading-snug">
                      {log.title}
                    </div>
                    {log.details && (
                      <div className="text-xs text-slate-500 mt-1 line-clamp-2 break-words">
                        {log.details}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div>
                    {log.isReverted ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200 line-through">
                        <RotateCcw className="w-3 h-3 text-slate-400" />
                        تم التراجع
                      </span>
                    ) : canRevert ? (
                      <button
                        onClick={() => onRevertClick(log)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-bold bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition-colors"
                        title="التراجع عن هذه الحركة وإلغاء أثرها"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        تراجع
                      </button>
                    ) : null}
                  </div>

                  <button
                    onClick={() => onInspect(log)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 transition-colors flex items-center gap-1.5 ms-auto"
                    title="عرض تفاصيل الحركة"
                  >
                    <Eye className="w-4 h-4" />
                    <span>التفاصيل</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AuditLogPagination
        totalFilteredCount={totalFilteredCount}
        currentPage={currentPage}
        rowsPerPage={rowsPerPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
        onRowsPerPageChange={onRowsPerPageChange}
      />
    </div>
  );
};
