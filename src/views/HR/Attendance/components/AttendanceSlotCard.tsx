import React from 'react';
import {
  AlertCircle, ArrowDownLeft, ArrowUpRight, Fingerprint, Plus, RotateCcw,
} from 'lucide-react';
import type { ViewingSlot } from '../types';

interface AttendanceSlotCardProps {
  slot: ViewingSlot;
  inputTime: string | undefined;
  onInputTimeChange: (slotId: string, time: string) => void;
  onQuickFill: (slot: ViewingSlot, time: string) => void;
  onUndoPunch: (logId: string) => void;
}

/** Renders an individual expected attendance punch slot with quick-fill or undo controls. */
export const AttendanceSlotCard: React.FC<AttendanceSlotCardProps> = ({
  slot,
  inputTime,
  onInputTimeChange,
  onQuickFill,
  onUndoPunch,
}) => {
  const isRecorded = Boolean(slot.recordedTime);
  const isManual = slot.isManual;
  const isAuto = slot.isAutoApproved;

  return (
    <div
      className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        isRecorded
          ? isManual
            ? 'bg-amber-50/70 border-amber-300/80 shadow-xs'
            : isAuto
              ? 'bg-purple-50/60 border-purple-200'
              : 'bg-white border-slate-200 shadow-2xs'
          : 'bg-white/80 border-dashed border-red-200'
      }`}
    >
      {/* Slot Info */}
      <div className="flex items-center gap-3 min-w-0">
        <span
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            slot.type === 'I'
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-blue-100 text-blue-700'
          }`}
        >
          {slot.type === 'I' ? (
            <ArrowDownLeft className="w-4 h-4" />
          ) : (
            <ArrowUpRight className="w-4 h-4" />
          )}
        </span>
        <div className="min-w-0">
          <div className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-1.5 flex-wrap">
            <span>{slot.label}</span>
            <span className="text-[10px] font-mono tabular-nums font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
              المقرر: {slot.scheduledTime}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{slot.periodName}</div>
        </div>
      </div>

      {/* Punch Status & Controls */}
      <div className="flex items-center gap-2 flex-wrap self-end sm:self-auto">
        {isRecorded ? (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base font-black font-mono tabular-nums px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-900 shadow-2xs">
              {slot.recordedTime}
            </span>

            {isManual && (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                مضافة يدوياً
              </span>
            )}
            {!isManual && !isAuto && (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                <Fingerprint className="w-3.5 h-3.5 text-blue-600" />
                بصمة جهاز ZK
              </span>
            )}
            {isAuto && (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                معتمد تلقائياً
              </span>
            )}

            {isManual && slot.matchedLog && (
              <button
                type="button"
                onClick={() => onUndoPunch(slot.matchedLog!.id)}
                className="min-h-[34px] p-1.5 hover:bg-red-50 text-red-600 hover:text-red-700 rounded-lg border border-red-200 transition-colors flex items-center gap-1 text-xs font-bold shadow-2xs cursor-pointer"
                title="التراجع عن هذه البصمة اليدوية وحذفها"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">تراجع</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-50 text-red-600 border border-red-200 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              غير مسجلة
            </span>

            <input
              type="time"
              value={inputTime !== undefined ? inputTime : slot.scheduledTime}
              onChange={e => onInputTimeChange(slot.id, e.target.value)}
              className="min-h-[34px] px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono tabular-nums font-bold text-slate-800 outline-none focus:border-blue-500 w-24 text-center shadow-2xs"
              title="تعديل وقت البصمة قبل التعبئة إن رغبت"
            />

            <button
              type="button"
              onClick={() => onQuickFill(slot, inputTime || slot.scheduledTime)}
              className="min-h-[34px] px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition-all shadow-2xs flex items-center gap-1 cursor-pointer"
              title="تعبئة هذه البصمة الآن بالوقت المحدد"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>تعبئة سريعة</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
