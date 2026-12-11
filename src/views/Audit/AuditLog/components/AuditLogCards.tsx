import React from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import type { AuditLogEntry } from '../../../../context/AuditLogContext';
import { canRevertAuditLog, formatAuditDateTime } from '../utils/auditLogHelpers';
import { AuditActionBadge } from './AuditActionBadge';
import { AuditLogPagination } from './AuditLogPagination';
import { AuditEntity, AuditEmpty, AuditLoading, AuditRef, AuditUser, RevertedBadge } from './AuditLogParts';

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
    <Card flush className="overflow-hidden">
      {isLoading ? (
        <AuditLoading />
      ) : paginatedLogs.length === 0 ? (
        <AuditEmpty />
      ) : (
        <div className="grid grid-cols-1 gap-3 bg-surface-muted/50 p-3 sm:p-4 md:grid-cols-2 xl:grid-cols-3">
          {paginatedLogs.map((log, index) => {
            const { date, time } = formatAuditDateTime(log.timestamp);
            const serialNum = (currentPage - 1) * rowsPerPage + index + 1;
            const canRevert = !log.isReverted && isAdmin && canRevertAuditLog(log);
            return (
              <article
                key={log.id}
                onClick={() => onInspect(log)}
                className={`flex cursor-pointer flex-col justify-between gap-3 rounded-card border border-border-subtle bg-surface-card p-4 shadow-card transition-shadow hover:shadow-overlay ${
                  log.isReverted ? 'opacity-75' : ''
                }`}
              >
                <div className="min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-xs font-bold tabular-nums text-ink-muted">#{serialNum}</span>
                      <AuditActionBadge action={log.actionType} />
                    </div>
                    <div className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                      <span dir="ltr" className="font-bold text-ink">
                        {date}
                      </span>{' '}
                      <span className="whitespace-nowrap">{time}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <AuditUser log={log} />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AuditEntity log={log} />
                      {log.entityId && <AuditRef log={log} />}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="break-words text-xs font-bold leading-snug text-ink sm:text-sm">{log.title}</div>
                    {log.details && (
                      <div className="mt-1 line-clamp-2 break-words text-xs text-ink-muted">{log.details}</div>
                    )}
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div>
                    {log.isReverted ? (
                      <RevertedBadge log={log} />
                    ) : canRevert ? (
                      <Button
                        variant="soft"
                        size="sm"
                        icon={RotateCcw}
                        onClick={() => onRevertClick(log)}
                        title="التراجع عن هذه الحركة وإلغاء أثرها"
                      >
                        تراجع
                      </Button>
                    ) : null}
                  </div>
                  <Button variant="ghost" size="sm" icon={Eye} onClick={() => onInspect(log)} className="ms-auto">
                    التفاصيل
                  </Button>
                </div>
              </article>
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
    </Card>
  );
};
