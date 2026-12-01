import React from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, RotateCcw, X } from 'lucide-react';
import type { AuditLogEntry } from '../../../../context/AuditLogContext';
import type { AuditRevertFeedback } from '../types';
import { formatAuditDateTime } from '../utils/auditLogHelpers';

export interface AuditRevertModalProps {
  revertingLog: AuditLogEntry;
  isReverting: boolean;
  revertFeedback: AuditRevertFeedback | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export const AuditRevertModal: React.FC<AuditRevertModalProps> = ({
  revertingLog,
  isReverting,
  revertFeedback,
  onConfirm,
  onCancel,
}) => {
  const { date, time } = formatAuditDateTime(revertingLog.timestamp);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 bg-gradient-to-r from-amber-600 to-amber-700 text-white flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <RotateCcw className="w-5 h-5 text-white" />
            <h3 className="font-bold text-base">تأكيد التراجع عن الحركة</h3>
          </div>
          <button
            onClick={() => {
              if (!isReverting) onCancel();
            }}
            className="p-1 rounded-lg hover:bg-amber-800 text-amber-100 hover:text-white transition-colors"
            disabled={isReverting}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {revertFeedback && (
            <div
              className={`p-4 rounded-xl text-xs font-bold flex items-start gap-2 border ${
                revertFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-800 border-red-200'
              }`}
            >
              {revertFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <div>{revertFeedback.message}</div>
            </div>
          )}

          <div className="bg-amber-50/80 border border-amber-200/90 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>هل أنت متأكد من رغبتك في التراجع عن هذا الإجراء؟</span>
            </div>
            <p className="text-xs text-amber-800/90 leading-relaxed">
              {revertingLog.actionType === 'create' &&
                'سيتم إلغاء وحذف السجل المضاف من قاعدة البيانات وإعادة النظام لحالته السابقة.'}
              {revertingLog.actionType === 'edit' &&
                'سيتم التراجع عن التعديل واسترجاع القيم والبيانات السابقة المحفوظة.'}
              {revertingLog.actionType === 'delete' &&
                'سيتم استرجاع السجل المحذوف وإعادة إدراجه في النظام.'}
              {revertingLog.actionType === 'status_change' &&
                'سيتم إرجاع الحالة إلى ما كانت عليه قبل التغيير.'}
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold">بيان الحركة:</span>
              <span className="font-bold text-slate-800 text-end line-clamp-1">{revertingLog.title}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold">القسم / الكيان:</span>
              <span className="font-bold text-slate-700">{revertingLog.entityType}</span>
            </div>
            {revertingLog.entityId && (
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">الرقم المرجعي:</span>
                <span className="font-mono font-bold text-blue-700 tabular-nums">{revertingLog.entityId}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold">المنفذ الأصلي:</span>
              <span className="font-bold text-slate-700">
                {revertingLog.userDisplayName || revertingLog.userName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold">تاريخ الحركة:</span>
              <span className="font-mono text-slate-600 tabular-nums">
                {date} {time}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
          <button
            onClick={onCancel}
            disabled={isReverting}
            className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-200 font-bold text-xs transition-colors disabled:opacity-50"
          >
            إلغاء
          </button>
          <button
            onClick={onConfirm}
            disabled={isReverting}
            className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-md transition-colors disabled:opacity-50"
          >
            {isReverting ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>جارٍ التراجع...</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تأكيد التراجع</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
