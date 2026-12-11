import React from 'react';
import { RefText } from '../../../components/ui/RefText';
import { Calendar, Edit, Printer, Trash2 } from 'lucide-react';
import type { Letter } from '../../../types';
import { formatLetterDateDisplay } from '../utils/lettersHelpers';
import { IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';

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
    <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 bg-surface-app">
      {letters.length === 0 ? (
        <div className="col-span-full p-10 text-center text-ink-muted">لا توجد رسائل مطابقة.</div>
      ) : (
        letters.map((letter) => (
          <div key={letter.id} className="bg-surface-card p-4 rounded-card shadow-card border border-border-subtle flex flex-col">
            <div className="flex justify-between items-start gap-2 mb-3 border-b border-border-subtle pb-3">
              <div className="min-w-0 flex-1">
                <RefText value={letter.id} className="font-mono tabular-nums text-xs font-semibold text-ink bg-surface-muted px-2 py-1 rounded-md mb-1.5 break-words whitespace-normal max-w-full leading-relaxed" />
                <div className="text-xs text-ink-muted flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" /> {formatLetterDateDisplay(letter.date)}
                </div>
              </div>
              <Badge tone="info" className="shrink-0">
                مراسلة
              </Badge>
            </div>
            <div className="flex-1 mb-3">
              <div className="text-xs text-ink-muted mb-1">إلى السادة</div>
              <div className="font-bold text-ink mb-3">{letter.customerName || letter.to || '—'}</div>
              <div className="text-xs text-ink-muted mb-1">الموضوع</div>
              <div className="text-ink text-sm leading-snug">{letter.subject || '—'}</div>
            </div>
            <div className="flex flex-wrap justify-end gap-1 border-t border-border-subtle pt-3">
              <IconButton icon={Printer} label="طباعة / تصدير PDF" size="sm" onClick={() => onPrint(letter)} />
              {canEdit && <IconButton icon={Edit} label="تعديل" size="sm" onClick={() => onEdit(letter)} />}
              {canDelete && (
                <IconButton
                  icon={Trash2}
                  label="حذف"
                  size="sm"
                  className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                  onClick={() => onDelete(letter.id)}
                />
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
