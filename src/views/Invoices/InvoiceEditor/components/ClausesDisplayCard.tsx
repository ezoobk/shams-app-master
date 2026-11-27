import React, { useState } from 'react';
import { Plus, SlidersHorizontal, Trash2 } from 'lucide-react';

export interface ClausesDisplayCardProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  onOpenModal: () => void;
  placeholder: string;
}

export const ClausesDisplayCard: React.FC<ClausesDisplayCardProps> = ({
  label,
  value,
  onChange,
  onOpenModal,
  placeholder,
}) => {
  const [isRaw, setIsRaw] = useState(false);
  const lines = (value || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const handleRemoveLine = (idx: number) => {
    const newLines = [...lines];
    newLines.splice(idx, 1);
    onChange(newLines.join('\n'));
  };

  return (
    <div className="flex-1 bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap sm:flex-nowrap justify-between items-center gap-2 mb-2.5 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-800 text-sm">{label}</span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 tabular-nums">
              {lines.length} مدرج
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsRaw(!isRaw)}
              className="text-[11px] text-slate-500 hover:text-slate-700 underline"
            >
              {isRaw ? 'عرض القائمة' : 'نص حر'}
            </button>
            <button
              type="button"
              onClick={onOpenModal}
              className="text-xs bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 hover:border-transparent font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all shadow-2xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>نقل وتخصيص السطور</span>
            </button>
          </div>
        </div>

        {isRaw ? (
          <textarea
            className="w-full border border-slate-300 rounded-lg p-2.5 text-xs outline-none focus:border-blue-500 h-28 resize-none"
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
          />
        ) : (
          <div className="min-h-[6.5rem] max-h-36 overflow-y-auto space-y-1.5 p-1">
            {lines.length === 0 ? (
              <div
                onClick={onOpenModal}
                className="h-24 border border-dashed border-slate-200 rounded-lg flex flex-col items-center justify-center p-3 text-center cursor-pointer hover:bg-slate-50 transition-colors group"
              >
                <p className="text-xs text-slate-400 group-hover:text-blue-600 font-medium">
                  لا توجد سطور مدرجة حالياً.
                </p>
                <span className="text-[11px] text-blue-600 font-bold mt-1 flex items-center gap-1">
                  <Plus className="w-3 h-3" /> انقر هنا لاختيار النماذج ونقلها
                </span>
              </div>
            ) : (
              lines.map((line, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-2 p-1.5 bg-slate-50 hover:bg-slate-100 rounded-lg text-xs group transition-colors"
                >
                  <div className="flex items-start gap-1.5 flex-1">
                    <span className="font-bold text-slate-400 text-[10px] mt-0.5 tabular-nums">
                      {idx + 1}.
                    </span>
                    <span className="text-slate-700 font-medium leading-relaxed">{line}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveLine(idx)}
                    className="text-slate-300 hover:text-red-500 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                    title="استبعاد السطر"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <div className="mt-2 pt-2 border-t border-slate-100 flex justify-between items-center text-[11px]">
        <button
          type="button"
          onClick={onOpenModal}
          className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1"
        >
          <SlidersHorizontal className="w-3 h-3" />
          <span>فتح قائمة المدرج وغير المدرج...</span>
        </button>
      </div>
    </div>
  );
};
