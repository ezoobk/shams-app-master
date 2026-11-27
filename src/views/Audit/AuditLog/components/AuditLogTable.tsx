import React from 'react';
import { AlertCircle, Eye, RefreshCw, RotateCcw } from 'lucide-react';
import type { AuditLogEntry } from '../../../../context/AuditLogContext';
import { canRevertAuditLog, formatAuditDateTime } from '../utils/auditLogHelpers';
import { AuditActionBadge } from './AuditActionBadge';

export interface AuditLogTableProps {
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

export const AuditLogTable: React.FC<AuditLogTableProps> = ({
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
      <div className="overflow-x-auto">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-bold uppercase tracking-wider">
              <th className="p-4 w-12 text-center">#</th>
              <th className="p-4 text-start w-40">التاريخ والوقت</th>
              <th className="p-4 text-start w-44">المستخدم</th>
              <th className="p-4 text-start w-32">نوع العملية</th>
              <th className="p-4 text-start w-36">القسم</th>
              <th className="p-4 text-start w-36">الرقم المرجعي</th>
              <th className="p-4 text-start">بيان وتفاصيل الحركة</th>
              <th className="p-4 w-36 text-center">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="p-12 text-center text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                  <span>جارٍ تحميل سجل الحركات...</span>
                </td>
              </tr>
            ) : paginatedLogs.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-12 text-center text-slate-400">
                  <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-bold text-slate-600">لا توجد حركات مسجلة تطابق شروط التصفية</p>
                  <p className="text-xs text-slate-400 mt-1">جرّب تغيير كلمات البحث أو إعادة ضبط الفلاتر</p>
                </td>
              </tr>
            ) : (
              paginatedLogs.map((log, index) => {
                const { date, time } = formatAuditDateTime(log.timestamp);
                const serialNum = (currentPage - 1) * rowsPerPage + index + 1;

                return (
                  <tr
                    key={log.id}
                    onClick={() => onInspect(log)}
                    className={`hover:bg-slate-50/80 transition-colors cursor-pointer group ${
                      log.isReverted ? 'bg-slate-50/40 opacity-75' : ''
                    }`}
                  >
                    <td className="p-4 text-center font-mono text-xs text-slate-400 font-bold tabular-nums">
                      {serialNum}
                    </td>

                    <td className="p-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-slate-700 text-xs tabular-nums">{date}</div>
                      <div className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">{time}</div>
                    </td>

                    <td className="p-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-black text-xs flex items-center justify-center shrink-0">
                          {(log.userDisplayName || log.userName || 'U').charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div
                            className="font-bold text-slate-800 text-xs truncate max-w-[120px]"
                            title={log.userDisplayName}
                          >
                            {log.userDisplayName || log.userName}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {log.userName ? `@${log.userName}` : '--'}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="p-4 whitespace-nowrap">
                      <AuditActionBadge action={log.actionType} />
                    </td>

                    <td className="p-4 whitespace-nowrap">
                      <span className="font-bold text-slate-700 text-xs bg-slate-100 px-2 py-1 rounded-md">
                        {log.entityType || '--'}
                      </span>
                    </td>

                    <td className="p-4 whitespace-nowrap">
                      {log.entityId ? (
                        <span className="font-mono font-bold text-xs text-blue-700 bg-blue-50/70 border border-blue-100 px-2 py-0.5 rounded tabular-nums">
                          {log.entityId}
                        </span>
                      ) : (
                        <span className="text-slate-300 text-xs font-mono">--</span>
                      )}
                    </td>

                    <td className="p-4">
                      <div className="font-bold text-slate-800 text-xs mb-0.5 group-hover:text-blue-600 transition-colors">
                        {log.title}
                      </div>
                      {log.details && (
                        <div className="text-xs text-slate-500 line-clamp-1" title={log.details}>
                          {log.details}
                        </div>
                      )}
                    </td>

                    <td className="p-4 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1.5">
                        {log.isReverted ? (
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200 line-through"
                            title={`تم التراجع في: ${
                              log.revertedAt
                                ? `${formatAuditDateTime(log.revertedAt).date} ${formatAuditDateTime(log.revertedAt).time}`
                                : ''
                            } بواسطة: ${log.revertedBy || ''}`}
                          >
                            <RotateCcw className="w-3 h-3 text-slate-400" />
                            تم التراجع
                          </span>
                        ) : (
                          isAdmin &&
                          canRevertAuditLog(log) && (
                            <button
                              onClick={() => onRevertClick(log)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition-colors shadow-2xs"
                              title="التراجع عن هذه الحركة وإلغاء أثرها"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              تراجع
                            </button>
                          )
                        )}

                        <button
                          onClick={() => onInspect(log)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          title="عرض تفاصيل الحركة"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalFilteredCount > 0 && (
        <div className="p-4 border-t border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-xs text-slate-500 font-medium tabular-nums">
            <span>
              عرض {(currentPage - 1) * rowsPerPage + 1} إلى{' '}
              {Math.min(currentPage * rowsPerPage, totalFilteredCount)} من {totalFilteredCount} حركة
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">| سطور الصفحة:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => onRowsPerPageChange(Number(e.target.value))}
                className="bg-white border border-slate-300 rounded px-2 py-1 text-xs outline-none cursor-pointer tabular-nums"
              >
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                السابق
              </button>
              <div className="px-3 py-1 font-mono text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-700 tabular-nums">
                {currentPage} / {totalPages}
              </div>
              <button
                onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                التالي
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
