import React from 'react';
import { Calendar, Edit, Printer, Trash2 } from 'lucide-react';
import type { Letter } from '../../../types';
import { formatLetterDateDisplay } from '../utils/lettersHelpers';

interface LettersGridProps {
  letters: Letter[];
  canEdit: boolean;
  canDelete: boolean;
  onPrint: (letter: Letter) => void;
  onEdit: (letter: Letter) => void;
  onDelete: (letterId: string) => void;
}

/** Card grid representation for letters matching the table actions and tabular formatting. */
export const LettersGrid: React.FC<LettersGridProps> = ({
  letters,
  canEdit,
  canDelete,
  onPrint,
  onEdit,
  onDelete,
}) => {
  return (
    <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-slate-50/50">
      {letters.length === 0 ? (
        <div className="col-span-full p-10 text-center text-slate-400">لا توجد رسائل مطابقة.</div>
      ) : (
        letters.map((letter) => (
          <div
            key={letter.id}
            className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 transition-shadow hover:shadow-md flex flex-col"
          >
            <div className="flex justify-between items-start gap-2 mb-3 border-b border-slate-100 pb-3">
              <div className="min-w-0 flex-1">
                <span className="font-mono tabular-nums text-xs font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded inline-block mb-2 break-words whitespace-normal max-w-full leading-relaxed">
                  {letter.id}
                </span>
                <div className="text-xs text-slate-500 flex items-center gap-1 font-bold tabular-nums">
                  <Calendar className="w-3 h-3 shrink-0" /> {formatLetterDateDisplay(letter.date)}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 shrink-0">
                <button
                  onClick={() => onPrint(letter)}
                  className="text-blue-600 hover:bg-blue-50 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors"
                  title="طباعة / تصدير PDF"
                >
                  <Printer className="w-4 h-4" />
                </button>
                {canEdit && (
                  <button
                    onClick={() => onEdit(letter)}
                    className="text-orange-500 hover:bg-orange-50 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors"
                    title="تعديل"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                )}
                {canDelete && (
                  <button
                    onClick={() => onDelete(letter.id)}
                    className="text-red-500 hover:bg-red-50 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors"
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="flex-1">
              <div className="text-xs uppercase font-bold text-slate-400 mb-1">إلى السادة</div>
              <div className="font-black text-slate-800 mb-3">
                {letter.customerName || letter.to || '—'}
              </div>
              <div className="text-xs uppercase font-bold text-slate-400 mb-1">الموضوع</div>
              <div className="font-medium text-slate-700 text-sm leading-snug">
                {letter.subject || '—'}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
};
