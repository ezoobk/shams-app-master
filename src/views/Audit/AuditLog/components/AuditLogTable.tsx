import React from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import { Card } from '../../../../components/ui/Card';
import { Button, IconButton } from '../../../../components/ui/Button';
import type { AuditLogEntry } from '../../../../context/AuditLogContext';
import { canRevertAuditLog, formatAuditDateTime } from '../utils/auditLogHelpers';
import { AuditActionBadge } from './AuditActionBadge';
import { AuditLogPagination } from './AuditLogPagination';
import { AuditEmpty, AuditEntity, AuditLoading, AuditRef, AuditUser, RevertedBadge } from './AuditLogParts';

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
    <Card flush className="overflow-hidden">
      {isLoading ? (
        <AuditLoading />
      ) : paginatedLogs.length === 0 ? (
        <AuditEmpty />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="whitespace-nowrap border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-muted">
              <tr>
                <th scope="col" className="hidden w-12 px-3 py-3 text-center 2xl:table-cell">
                  #
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  التاريخ والوقت
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  المستخدم
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  نوع العملية
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  القسم والمرجع
                </th>
                <th scope="col" className="px-3 py-3 text-start">
                  بيان وتفاصيل الحركة
                </th>
                <th scope="col" className="px-3 py-3 text-center">
                  الإجراءات
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {paginatedLogs.map((log, index) => {
                const { date, time } = formatAuditDateTime(log.timestamp);
                const serialNum = (currentPage - 1) * rowsPerPage + index + 1;
                return (
                  <tr
                    key={log.id}
                    onClick={() => onInspect(log)}
                    className={`group cursor-pointer transition-colors hover:bg-surface-muted ${log.isReverted ? 'opacity-70' : ''}`}
                  >
                    <td className="hidden px-3 py-3 text-center font-mono text-xs font-bold tabular-nums text-ink-muted 2xl:table-cell">
                      {serialNum}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <div dir="ltr" className="text-end font-mono text-xs font-bold tabular-nums text-ink">
                        {date}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-muted">{time}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <AuditUser log={log} truncateClass="max-w-[100px]" />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <AuditActionBadge action={log.actionType} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <AuditEntity log={log} />
                        {log.entityId && <AuditRef log={log} />}
                      </div>
                    </td>
                    <td className="min-w-[180px] max-w-[260px] px-3 py-3">
                      <div
                        className="mb-0.5 line-clamp-2 break-words text-xs font-bold text-ink transition-colors group-hover:text-brand-ink"
                        title={log.title}
                      >
                        {log.title}
                      </div>
                      {log.details && (
                        <div className="line-clamp-1 text-xs text-ink-muted" title={log.details}>
                          {log.details}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-nowrap items-center justify-center gap-1.5">
                        {log.isReverted ? (
                          <RevertedBadge log={log} />
                        ) : (
                          isAdmin &&
                          canRevertAuditLog(log) && (
                            <Button
                              variant="soft"
                              size="sm"
                              icon={RotateCcw}
                              onClick={() => onRevertClick(log)}
                              title="التراجع عن هذه الحركة وإلغاء أثرها"
                            >
                              تراجع
                            </Button>
                          )
                        )}
                        <IconButton icon={Eye} label="عرض تفاصيل الحركة" size="sm" onClick={() => onInspect(log)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
    </Card>
  );
};
