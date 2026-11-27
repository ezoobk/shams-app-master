import React from 'react';
import { ChevronDown, ChevronUp, ChevronsUpDown, Edit, Printer, Trash2 } from 'lucide-react';
import type { Letter } from '../../../types';
import type { LetterSortConfig, LetterSortKey } from '../types';
import { formatLetterDateDisplay } from '../utils/lettersHelpers';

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
      return <ChevronsUpDown className="w-3 h-3 inline text-slate-300 mx-1" />;
    }
    return sortConfig.direction === 'asc' ? (
      <ChevronUp className="w-3 h-3 inline text-blue-500 mx-1" />
    ) : (
      <ChevronDown className="w-3 h-3 inline text-blue-500 mx-1" />
    );
  };

  return (
    <div className="overflow-x-auto w-full">
      <table className="w-full text-start">
        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-sm">
          <tr>
            <th
              className="p-4 w-64 whitespace-nowrap cursor-pointer group select-none hover:bg-slate-100 transition-colors"
              onClick={() => onSort('id')}
            >
              الرقم الإشاري {renderSortIcon('id')}
            </th>
            <th
              className="p-4 w-32 cursor-pointer group select-none hover:bg-slate-100 transition-colors"
              onClick={() => onSort('date')}
            >
              التاريخ {renderSortIcon('date')}
            </th>
            <th
              className="p-4 w-48 cursor-pointer group select-none hover:bg-slate-100 transition-colors"
              onClick={() => onSort('customerName')}
            >
              إلى (الجهة) {renderSortIcon('customerName')}
            </th>
            <th
              className="p-4 cursor-pointer group select-none hover:bg-slate-100 transition-colors"
              onClick={() => onSort('subject')}
            >
              الموضوع {renderSortIcon('subject')}
            </th>
            <th className="p-4 w-32 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {letters.map((letter) => (
            <tr key={letter.id} className="hover:bg-slate-50">
              <td className="p-4 font-mono tabular-nums font-bold text-slate-700 break-words whitespace-normal leading-relaxed max-w-xs md:max-w-sm lg:max-w-md">
                {letter.id}
              </td>
              <td className="p-4 whitespace-nowrap tabular-nums">
                {formatLetterDateDisplay(letter.date)}
              </td>
              <td className="p-4 font-bold">{letter.customerName || letter.to || '—'}</td>
              <td className="p-4">{letter.subject || '—'}</td>
              <td className="p-4 text-center">
                <button
                  onClick={() => onPrint(letter)}
                  className="text-blue-600 hover:text-blue-800 bg-blue-50 p-2 rounded-lg"
                  title="طباعة / تصدير PDF"
                >
                  <Printer className="w-5 h-5" />
                </button>
                {canEdit && (
                  <button
                    onClick={() => onEdit(letter)}
                    className="text-orange-500 hover:text-orange-700 bg-orange-50 p-2 rounded-lg ms-2"
                    title="تعديل"
                  >
                    <Edit className="w-5 h-5" />
                  </button>
                )}
                {canDelete && (
                  <button
                    onClick={() => onDelete(letter.id)}
                    className="text-red-500 hover:text-red-700 bg-red-50 p-2 rounded-lg ms-2"
                    title="حذف"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                )}
              </td>
            </tr>
          ))}
          {letters.length === 0 && (
            <tr>
              <td colSpan={5} className="p-8 text-center text-slate-500">
                لا توجد رسائل مطابقة.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
