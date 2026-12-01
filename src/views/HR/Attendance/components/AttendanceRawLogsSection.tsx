import React from 'react';
import { Fingerprint, Plus, Trash2 } from 'lucide-react';
import type { HRAttendanceLog } from '../../../../types';

interface AttendanceRawLogsSectionProps {
  logs: HRAttendanceLog[];
  inlineAddOpen: boolean;
  onToggleInlineAdd: () => void;
  inlineAddTime: string;
  onInlineTimeChange: (val: string) => void;
  inlineAddType: string;
  onInlineTypeChange: (val: string) => void;
  inlineAddNotes: string;
  onInlineNotesChange: (val: string) => void;
  onCustomAddPunch: () => void;
  onUndoLog: (logId: string) => void;
}

/** Raw daily attendance logs section inside the detail modal, including inline custom punch entry. */
export const AttendanceRawLogsSection: React.FC<AttendanceRawLogsSectionProps> = ({
  logs,
  inlineAddOpen,
  onToggleInlineAdd,
  inlineAddTime,
  onInlineTimeChange,
  inlineAddType,
  onInlineTypeChange,
  inlineAddNotes,
  onInlineNotesChange,
  onCustomAddPunch,
  onUndoLog,
}) => (
  <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
        <Fingerprint className="w-4 h-4 text-slate-600" />
        <span>جميع الحركات المسجلة في هذا اليوم ({logs.length})</span>
      </div>

      <button
        type="button"
        onClick={onToggleInlineAdd}
        className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 min-h-[34px] cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>إضافة حركة إضافية بوقت مخصص</span>
      </button>
    </div>

    {inlineAddOpen && (
      <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2.5">
        <div className="text-xs font-bold text-blue-900">إضافة حركة بصمة إضافية</div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <div>
            <label className="text-[10px] font-bold text-slate-600 block mb-0.5">الوقت</label>
            <input
              type="time"
              value={inlineAddTime}
              onChange={e => onInlineTimeChange(e.target.value)}
              className="w-full min-h-[36px] p-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums font-bold"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-600 block mb-0.5">النوع</label>
            <select
              value={inlineAddType}
              onChange={e => onInlineTypeChange(e.target.value)}
              className="w-full min-h-[36px] p-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold"
            >
              <option value="I">دخول (حضور)</option>
              <option value="O">خروج (انصراف)</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-600 block mb-0.5">ملاحظات</label>
            <input
              type="text"
              placeholder="مثال: إذن خروج ميداني..."
              value={inlineAddNotes}
              onChange={e => onInlineNotesChange(e.target.value)}
              className="w-full min-h-[36px] p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
            />
          </div>
          <div className="flex items-end gap-1">
            <button
              type="button"
              onClick={onCustomAddPunch}
              className="w-full min-h-[36px] py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-2xs cursor-pointer"
            >
              إضافة الحركة
            </button>
          </div>
        </div>
      </div>
    )}

    {logs.length > 0 ? (
      <div className="space-y-1.5 max-h-48 overflow-y-auto ps-1">
        {logs.map((l, idx) => {
          const isMan = l.source === 'manual' || Boolean(l.notes && l.notes.includes('يدو'));
          return (
            <div
              key={l.id || idx}
              className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 text-xs hover:bg-slate-100/70 transition-colors"
            >
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center justify-center font-mono tabular-nums shrink-0">
                  {idx + 1}
                </span>
                <span className="font-mono tabular-nums font-black text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {l.checkTime.slice(11, 19) || l.checkTime.slice(11, 16)}
                </span>
                <span className="font-bold text-slate-700">
                  {l.checkType === 'O' ? 'خروج (انصراف)' : 'دخول (حضور)'}
                </span>
                {l.notes && <span className="text-[11px] text-slate-400 break-words">({l.notes})</span>}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isMan ? (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-200">
                    يدوي
                  </span>
                ) : (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    جهاز ZK
                  </span>
                )}

                {isMan && (
                  <button
                    type="button"
                    onClick={() => onUndoLog(l.id)}
                    className="p-1 hover:bg-red-50 text-red-500 hover:text-red-700 rounded transition-colors cursor-pointer"
                    title="حذف هذه البصمة اليدوية والتراجع"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    ) : (
      <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
        لم تسجل أي حركة بصمة في هذا اليوم
      </div>
    )}
  </div>
);
