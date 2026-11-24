import React from 'react';
import {
  Clock,
  UserCheck,
  UserX,
  Sparkles,
  RotateCcw,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  X,
  Fingerprint,
  Pencil,
  Trash2,
  AlertCircle,
  Plus,
} from 'lucide-react';
import type { HRAttendanceLog, HRDayAttendanceAnalysis } from '../../../../types';
import type { ViewingSlot } from '../types';

export interface DayAttendanceSlotsTableProps {
  editingSlots: ViewingSlot[];
  editingDayDate: string;
  editingDayAnalysis: HRDayAttendanceAnalysis;
  editingDayLogs: HRAttendanceLog[];
  editingSlotId: string | null;
  setEditingSlotId: (id: string | null) => void;
  editTimeValue: string;
  setEditTimeValue: (val: string) => void;
  slotInputTimes: { [slotId: string]: string };
  setSlotInputTimes: React.Dispatch<React.SetStateAction<{ [slotId: string]: string }>>;
  hasCreatePermission: boolean;
  onQuickToggleAttendance: (date: string, status: string) => void;
  onFillMissingSlotsInModal: () => void;
  onResetManualDay: (date: string) => void;
  onEditExistingPunch: (logId: string, newTime: string, dateStr: string) => void;
  onQuickFillSlot: (slot: ViewingSlot, timeStr: string, targetDate: string) => void;
  onDeleteOrUndoPunch: (logId: string) => void;
}

export const DayAttendanceSlotsTable: React.FC<DayAttendanceSlotsTableProps> = ({
  editingSlots,
  editingDayDate,
  editingDayAnalysis,
  editingDayLogs,
  editingSlotId,
  setEditingSlotId,
  editTimeValue,
  setEditTimeValue,
  slotInputTimes,
  setSlotInputTimes,
  hasCreatePermission,
  onQuickToggleAttendance,
  onFillMissingSlotsInModal,
  onResetManualDay,
  onEditExistingPunch,
  onQuickFillSlot,
  onDeleteOrUndoPunch,
}) => {
  return (
    <div className="bg-slate-50/80 rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
        <div>
          <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" />
            حقول البصمات المطلوبة لليوم حسب جدول الموظف
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            يمكنك تعبئة أي حركة دخول أو خروج ناقصة، أو تعديل وتصحيح التوقيت المسجل بنقرة واحدة.
          </p>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto flex-wrap">
          {hasCreatePermission && (
            <button
              onClick={() => onQuickToggleAttendance(editingDayDate, editingDayAnalysis.status)}
              className={`px-2.5 py-1.5 font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 ${
                editingDayAnalysis.status === 'absent'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
              }`}
              title={
                editingDayAnalysis.status === 'absent'
                  ? 'تسجيل حضور الموظف اليوم'
                  : 'تسجيل الموظف كغائب لليوم'
              }
            >
              {editingDayAnalysis.status === 'absent' ? (
                <>
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>تسجيل حضور يدوي</span>
                </>
              ) : (
                <>
                  <UserX className="w-3.5 h-3.5" />
                  <span>تسجيل غياب يدوي</span>
                </>
              )}
            </button>
          )}

          {editingSlots.some((s) => !s.matchedLog && !s.recordedTime) && (
            <button
              onClick={onFillMissingSlotsInModal}
              className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5"
              title="تعبئة كافة البصمات غير المسجلة لهذا اليوم"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                تعبئة كل الناقص ({editingSlots.filter((s) => !s.matchedLog && !s.recordedTime).length})
              </span>
            </button>
          )}

          {editingDayLogs.some(
            (l) => l.source === 'manual' || l.checkType === 'ABSENT' || (l.notes && l.notes.includes('يدو'))
          ) && (
            <button
              onClick={() => onResetManualDay(editingDayDate)}
              className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition-colors flex items-center gap-1"
              title="إعادة ضبط إلى الوضع الافتراضي لليوم (إلغاء التعديل اليدوي)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إلغاء التعديل اليدوي</span>
            </button>
          )}
        </div>
      </div>

      {/* Slot Cards List */}
      <div className="space-y-2.5">
        {editingSlots.map((slot) => {
          const isRecorded = Boolean(slot.recordedTime);
          const isManual = slot.isManual;
          const isAuto = slot.isAutoApproved;
          const isInlineEditing = editingSlotId === slot.id;

          return (
            <div
              key={slot.id}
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
              {/* Right: Slot Info */}
              <div className="flex items-center gap-3">
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    slot.type === 'I' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {slot.type === 'I' ? (
                    <ArrowDownLeft className="w-4 h-4" />
                  ) : (
                    <ArrowUpRight className="w-4 h-4" />
                  )}
                </span>
                <div>
                  <div className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-1.5 flex-wrap">
                    <span>{slot.label}</span>
                    <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                      المقرر: {slot.scheduledTime}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{slot.periodName}</div>
                </div>
              </div>

              {/* Left: Punch Status & Controls */}
              <div className="flex items-center gap-2 flex-wrap self-end sm:self-auto">
                {isRecorded ? (
                  <div className="flex items-center gap-2">
                    {isInlineEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={editTimeValue}
                          onChange={(e) => setEditTimeValue(e.target.value)}
                          className="px-2 py-1 bg-white border border-blue-500 rounded-lg text-xs font-mono font-bold text-slate-900 outline-none w-20 text-center shadow-xs"
                          autoFocus
                        />
                        <button
                          onClick={async () => {
                            if (slot.matchedLog) {
                              onEditExistingPunch(slot.matchedLog.id, editTimeValue, editingDayDate);
                            } else {
                              onQuickFillSlot(slot, editTimeValue, editingDayDate);
                            }
                            setEditingSlotId(null);
                          }}
                          className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors shadow-2xs"
                          title="حفظ الوقت الجديد"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setEditingSlotId(null)}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors"
                          title="إلغاء التعديل"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-base font-black font-mono px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-900 shadow-2xs">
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

                        {hasCreatePermission && (
                          <button
                            onClick={() => {
                              setEditingSlotId(slot.id);
                              setEditTimeValue(slot.recordedTime || slot.scheduledTime);
                            }}
                            className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-lg border border-blue-200 transition-colors flex items-center gap-1 text-xs font-bold shadow-2xs"
                            title="تعديل وقت هذه البصمة"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">تعديل</span>
                          </button>
                        )}

                        {hasCreatePermission && slot.matchedLog && (
                          <button
                            onClick={() => onDeleteOrUndoPunch(slot.matchedLog!.id)}
                            className="p-1.5 hover:bg-red-50 text-red-600 hover:text-red-700 rounded-lg border border-red-200 transition-colors flex items-center gap-1 text-xs font-bold shadow-2xs"
                            title="حذف هذه البصمة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-50 text-red-600 border border-red-200 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      غير مسجلة
                    </span>

                    <input
                      type="time"
                      value={
                        slotInputTimes[slot.id] !== undefined
                          ? slotInputTimes[slot.id]
                          : slot.scheduledTime
                      }
                      onChange={(e) =>
                        setSlotInputTimes((prev) => ({ ...prev, [slot.id]: e.target.value }))
                      }
                      className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 outline-none focus:border-blue-500 w-20 text-center shadow-2xs"
                      title="تعديل وقت البصمة قبل التعبئة إن رغبت"
                    />

                    <button
                      onClick={() =>
                        onQuickFillSlot(slot, slotInputTimes[slot.id] || slot.scheduledTime, editingDayDate)
                      }
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition-all shadow-2xs flex items-center gap-1"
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
        })}
      </div>
    </div>
  );
};
