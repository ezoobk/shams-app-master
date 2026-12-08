import React from 'react';
import { RefText } from '../../../components/ui/RefText';
import { ChevronDown, ChevronUp, ChevronsUpDown, Edit, Printer, Trash2 } from 'lucide-react';
import type { Letter } from '../../../types';
import type { LetterSortConfig, LetterSortKey } from '../types';
import { formatLetterDateDisplay } from '../utils/lettersHelpers';
import { IconButton } from '../../../components/ui/Button';

interface LettersTableProps {
  letters: Letter[];
  sortConfig: LetterSortConfig;
  onSort: (key: LetterSortKey) => void;
  canEdit: boolean;
  canDelete: boolean;
  onPrint: (letter: Letter) => void;
  onEdit: (letter: Letter) => void;
  onDelete: (letterId: string) => void;
}

/** Sortable table displaying paginated letters and per-row print/edit/delete actions. */
export const LettersTable: React.FC<LettersTableProps> = ({
  letters,
  sortConfig,
  onSort,
  canEdit,
  canDelete,
  onPrint,
  onEdit,
  onDelete,
}) => {
  const renderSortIcon = (key: LetterSortKey) => {
    if (sortConfig.key !== key) {
      return <ChevronsUpDown className="w-3 h-3 inline text-ink-muted/50 mx-1" aria-hidden="true" />;
    }
    return sortConfig.direction === 'asc' ? (
      <ChevronUp className="w-3 h-3 inline text-brand-primary mx-1" aria-hidden="true" />
    ) : (
      <ChevronDown className="w-3 h-3 inline text-brand-primary mx-1" aria-hidden="true" />
    );
  };

  const sortableTh = (key: LetterSortKey, label: string, className: string) => (
    <th scope="col" className={`px-4 py-3 font-semibold ${className}`}>
      <button
        type="button"
        onClick={() => onSort(key)}
        className="inline-flex items-center gap-1 rounded-sm hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary"
      >
        {label} {renderSortIcon(key)}
      </button>
    </th>
  );

  return (
    <div className="overflow-x-auto w-full">
      <table className="w-full text-start text-sm">
        <thead className="bg-surface-muted border-b border-border-subtle text-ink-muted text-xs">
          <tr>
            {sortableTh('id', 'الرقم الإشاري', 'w-64 whitespace-nowrap text-start')}
            {sortableTh('date', 'التاريخ', 'w-32 text-start')}
            {sortableTh('customerName', 'إلى (الجهة)', 'w-48 text-start')}
            {sortableTh('subject', 'الموضوع', 'text-start')}
            <th scope="col" className="px-4 py-3 font-semibold w-32 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {letters.map((letter) => (
            <tr key={letter.id} className="hover:bg-surface-muted/60 transition-colors">
              <td className="px-4 py-3 font-mono tabular-nums font-semibold text-ink break-words whitespace-normal leading-relaxed max-w-xs md:max-w-sm lg:max-w-md">
                <RefText value={letter.id} />
              </td>
              <td className="px-4 py-3 whitespace-nowrap tabular-nums text-ink-muted">{formatLetterDateDisplay(letter.date)}</td>
              <td className="px-4 py-3 font-semibold text-ink">{letter.customerName || letter.to || '—'}</td>
              <td className="px-4 py-3 text-ink">{letter.subject || '—'}</td>
              <td className="px-4 py-3">
                <div className="flex gap-1 justify-center">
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
              </td>
            </tr>
          ))}
          {letters.length === 0 && (
            <tr>
              <td colSpan={5} className="p-10 text-center text-ink-muted">
                لا توجد رسائل مطابقة.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
