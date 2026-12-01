import React from 'react';
import { CheckCircle2, RotateCcw, ShieldCheck, X } from 'lucide-react';
import type { AuditLogEntry } from '../../../../context/AuditLogContext';
import {
  canRevertAuditLog,
  computeAuditStateDiff,
  formatAuditDateTime,
} from '../utils/auditLogHelpers';
import { AuditActionBadge } from './AuditActionBadge';

export interface AuditInspectModalProps {
  log: AuditLogEntry;
  isAdmin: boolean;
  onClose: () => void;
  onRevertClick: (log: AuditLogEntry) => void;
}

export const AuditInspectModal: React.FC<AuditInspectModalProps> = ({
  log,
  isAdmin,
  onClose,
  onRevertClick,
}) => {
  const { date, time } = formatAuditDateTime(log.timestamp);
  const diffs =
    log.previousState !== undefined || log.nextState !== undefined
      ? computeAuditStateDiff(log.previousState, log.nextState)
      : [];

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 bg-slate-800 text-white flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-400" />
            <h3 className="font-bold text-base">تفاصيل حركة النظام</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm bg-white max-h-[75vh] overflow-y-auto">
          {log.isReverted && (
            <div className="bg-slate-100 border border-slate-300 p-3.5 rounded-xl flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-slate-700 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>تم التراجع عن هذه الحركة وإلغاء أثرها في النظام</span>
              </div>
              <div className="text-slate-500 font-medium">
                بواسطة: <span className="font-bold text-slate-700">{log.revertedBy || '--'}</span>
                {log.revertedAt && (
                  <span className="font-mono ms-1 tabular-nums">({formatAuditDateTime(log.revertedAt).date})</span>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block mb-0.5">نوع العملية</span>
              <div>
                <AuditActionBadge action={log.actionType} />
              </div>
            </div>
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block mb-0.5">القسم / الكيان</span>
              <span className="font-bold text-slate-800 text-xs bg-white border border-slate-200 px-2 py-1 rounded inline-block">
                {log.entityType || '--'}
              </span>
            </div>
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block mb-0.5">التاريخ والوقت</span>
              <div className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                {date} - {time}
              </div>
            </div>
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block mb-0.5">الرقم المرجعي</span>
              <div className="font-mono text-xs font-bold text-blue-700 tabular-nums">{log.entityId || '--'}</div>
            </div>
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80">
            <span className="text-[11px] uppercase font-bold text-slate-400 block mb-1">المستخدم المنفذ</span>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-black text-sm flex items-center justify-center">
                {(log.userDisplayName || log.userName || 'U').charAt(0)}
              </div>
              <div>
                <div className="font-bold text-slate-800 text-sm">{log.userDisplayName || log.userName}</div>
                <div className="text-xs text-slate-500 font-mono">
                  {log.userName ? `@${log.userName}` : ''} ({log.userRole === 'admin' ? 'مدير نظام' : 'مستخدم'})
                </div>
              </div>
            </div>
          </div>

          <div>
            <span className="text-[11px] uppercase font-bold text-slate-400 block mb-1">بيان الحركة</span>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 font-bold text-slate-800 text-sm">
              {log.title}
            </div>
          </div>

          {log.details && (
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block mb-1">التفاصيل الكاملة</span>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-700 text-xs leading-relaxed whitespace-pre-wrap">
                {log.details}
              </div>
            </div>
          )}

          {diffs.length > 0 && (
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block mb-1">
                مقارنة القيم (قبل / بعد)
              </span>
              <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="p-2 text-start">الحقل</th>
                      <th className="p-2 text-start">قبل</th>
                      <th className="p-2 text-start">بعد</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {diffs.slice(0, 12).map((d) => (
                      <tr key={d.field}>
                        <td className="p-2 font-mono font-bold text-slate-700">{d.field}</td>
                        <td className="p-2 text-red-600 font-mono break-all">{d.before}</td>
                        <td className="p-2 text-emerald-700 font-mono break-all">{d.after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
          <div>
            {!log.isReverted && isAdmin && canRevertAuditLog(log) && (
              <button
                onClick={() => onRevertClick(log)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>التراجع عن هذه الحركة</span>
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition-colors"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
