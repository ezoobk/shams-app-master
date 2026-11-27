import React from 'react';
import { Fingerprint, Plus, Check, X, Pencil, Trash2 } from 'lucide-react';
import type { HRAttendanceLog } from '../../../../types';

export interface DayAttendanceRawLogsSectionProps {
  editingDayLogs: HRAttendanceLog[];
  editingDayDate: string;
  inlineAddOpen: boolean;
  setInlineAddOpen: (open: boolean) => void;
  inlineAddTime: string;
  setInlineAddTime: (time: string) => void;
  inlineAddType: 'I' | 'O';
  setInlineAddType: (type: 'I' | 'O') => void;
  inlineAddNotes: string;
  setInlineAddNotes: (notes: string) => void;
  editingRawLogId: string | null;
  setEditingRawLogId: (id: string | null) => void;
  editingRawLogTime: string;
  setEditingRawLogTime: (time: string) => void;
  onCustomAddPunch: () => void;
  onEditExistingPunch: (logId: string, newTime: string, dateStr: string) => void;
  onDeletePunch: (logId: string) => void;
}

export const DayAttendanceRawLogsSection: React.FC<DayAttendanceRawLogsSectionProps> = ({
  editingDayLogs,
  editingDayDate,
  inlineAddOpen,
  setInlineAddOpen,
  inlineAddTime,
  setInlineAddTime,
  inlineAddType,
  setInlineAddType,
  inlineAddNotes,
  setInlineAddNotes,
  editingRawLogId,
  setEditingRawLogId,
  editingRawLogTime,
  setEditingRawLogTime,
  onCustomAddPunch,
  onEditExistingPunch,
  onDeletePunch,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
          <Fingerprint className="w-4 h-4 text-slate-600" />
          <span>جميع حركات البصمة المسجلة في هذا اليوم ({editingDayLogs.length})</span>
        </div>

        <button
          onClick={() => setInlineAddOpen(!inlineAddOpen)}
          className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{inlineAddOpen ? 'إلغاء الإضافة' : 'إضافة بصمة يدوية مخصصة'}</span>
        </button>
      </div>

      {/* Inline Add Custom Punch Form */}
      {inlineAddOpen && (
        <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2.5 animate-in fade-in duration-200">
          <div className="text-xs font-bold text-blue-900">إضافة حركة حضور أو انصراف جديدة:</div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] text-slate-500 block mb-0.5">وقت البصمة:</label>
              <input
                type="time"
                value={inlineAddTime}
                onChange={(e) => setInlineAddTime(e.target.value)}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-500 block mb-0.5">نوع الحركة:</label>
              <select
                value={inlineAddType}
                onChange={(e) => setInlineAddType(e.target.value as 'I' | 'O')}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 outline-none"
              >
                <option value="I">دخول (حضور)</option>
                <option value="O">خروج (انصراف)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="text-[10px] text-slate-500 block mb-0.5">ملاحظات / سبب التعديل:</label>
              <input
                type="text"
                value={inlineAddNotes}
                onChange={(e) => setInlineAddNotes(e.target.value)}
                placeholder="مثال: نسيان البصمة / إذن عمل خارجي..."
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              onClick={() => setInlineAddOpen(false)}
              className="px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg transition-colors"
            >
              إلغاء
            </button>
            <button
              onClick={onCustomAddPunch}
              className="px-3.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-2xs"
            >
              حفظ البصمة
            </button>
          </div>
        </div>
      )}

      {/* Logs list */}
      {editingDayLogs.length > 0 ? (
        <div className="space-y-1.5 max-h-48 overflow-y-auto ps-1">
          {editingDayLogs.map((l, idx) => {
            const isMan = l.source === 'manual' || Boolean(l.notes && l.notes.includes('يدو'));
            const isRawEditing = editingRawLogId === l.id;

            return (
              <div
                key={l.id || idx}
                className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100 text-xs hover:bg-slate-100/70 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                      l.checkType === 'I'
                        ? 'bg-emerald-100 text-emerald-800'
                        : l.checkType === 'O'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {l.checkType === 'I' ? 'دخول' : l.checkType === 'O' ? 'خروج' : 'غياب'}
                  </span>

                  {isRawEditing ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="time"
                        value={editingRawLogTime}
                        onChange={(e) => setEditingRawLogTime(e.target.value)}
                        className="px-2 py-0.5 bg-white border border-blue-500 rounded text-xs font-mono font-bold"
                      />
                      <button
                        onClick={async () => {
                          onEditExistingPunch(l.id, editingRawLogTime, editingDayDate);
                          setEditingRawLogId(null);
                        }}
                        className="p-1 bg-emerald-600 text-white rounded hover:bg-emerald-700"
                        title="حفظ"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => setEditingRawLogId(null)}
                        className="p-1 bg-slate-200 text-slate-700 rounded hover:bg-slate-300"
                        title="إلغاء"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <span className="font-mono font-bold text-slate-800">
                      {l.checkTime.slice(11, 16)}
                    </span>
                  )}

                  <span className="text-slate-400 font-mono text-[10px]">{l.checkTime}</span>

                  {isMan && (
                    <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200 font-medium">
                      يدوي
                    </span>
                  )}

                  {l.notes && (
                    <span className="text-slate-500 text-[11px] truncate max-w-xs" title={l.notes}>
                      ({l.notes})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {!isRawEditing && (
                    <button
                      onClick={() => {
                        setEditingRawLogId(l.id);
                        setEditingRawLogTime(l.checkTime.slice(11, 16));
                      }}
                      className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors"
                      title="تعديل وقت البصمة"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => onDeletePunch(l.id)}
                    className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                    title="حذف هذه البصمة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-4 text-center text-slate-400 text-xs">
          لا توجد أي بصمات أو حركات مسجلة لهذا اليوم.
        </div>
      )}
    </div>
  );
};
