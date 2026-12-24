import React from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2, X } from 'lucide-react';
import type { LetterBlock, LetterBlockContent, LetterTableContent } from '../../../types';
import { getLetterBlockLabel } from '../utils/lettersHelpers';
import { Button, IconButton } from '../../../components/ui/Button';
import { AutoGrowTextarea } from '../../../components/ui/Field';

interface LetterBlockRendererProps {
  blocks: LetterBlock[];
  onUpdateBlock: (id: string, content: LetterBlockContent) => void;
  onRemoveBlock: (id: string) => void;
  onMoveBlock: (index: number, dir: 'up' | 'down') => void;
}

/** Renders the editable stack of heading, paragraph, bulleted list, and table blocks for a letter. */
export const LetterBlockRenderer: React.FC<LetterBlockRendererProps> = ({
  blocks,
  onUpdateBlock,
  onRemoveBlock,
  onMoveBlock,
}) => {
  const lineInput =
    'w-full p-2 bg-transparent text-ink outline-none border-b border-dashed border-border-strong focus:border-brand-primary text-start';
  return (
    <ol className="space-y-4 mb-6">
      {blocks.map((block, index) => {
        const label = getLetterBlockLabel(block.type);
        return (
          <li
            key={block.id}
            className="bg-surface-card border border-border-subtle rounded-card p-4 shadow-card focus-within:border-brand-primary"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-ink-muted">{label}</span>
              <div className="flex items-center gap-1">
                <IconButton
                  icon={ChevronUp}
                  label={`تحريك ${label} لأعلى`}
                  title="تحريك لأعلى"
                  size="sm"
                  variant="ghost"
                  disabled={index === 0}
                  onClick={() => onMoveBlock(index, 'up')}
                />
                <IconButton
                  icon={ChevronDown}
                  label={`تحريك ${label} لأسفل`}
                  title="تحريك لأسفل"
                  size="sm"
                  variant="ghost"
                  disabled={index === blocks.length - 1}
                  onClick={() => onMoveBlock(index, 'down')}
                />
                <IconButton
                  icon={Trash2}
                  label={`حذف ${label}`}
                  title="حذف القسم"
                  size="sm"
                  variant="ghost"
                  className="text-danger-ink"
                  onClick={() => onRemoveBlock(block.id)}
                />
              </div>
            </div>

            {block.type === 'header' && (
              <input
                id={`block-${block.id}`}
                type="text"
                aria-label={label}
                className={`${lineInput} text-xl font-bold`}
                placeholder="اكتب هنا..."
                value={typeof block.content === 'string' ? block.content : ''}
                onChange={(e) => onUpdateBlock(block.id, e.target.value)}
              />
            )}

            {block.type === 'text' && (
              <textarea
                id={`block-${block.id}`}
                aria-label={label}
                className="w-full p-2 bg-transparent text-ink outline-none min-h-[100px] text-lg leading-relaxed resize-y text-start"
                placeholder="اكتب هنا..."
                value={typeof block.content === 'string' ? block.content : ''}
                onChange={(e) => onUpdateBlock(block.id, e.target.value)}
              />
            )}

            {block.type === 'list' &&
              Array.isArray(block.content) &&
              (() => {
                const listItems = block.content as string[];
                return (
                  <div className="space-y-2">
                    <ul className="space-y-2">
                      {listItems.map((item, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-2 text-brand-ink font-bold" aria-hidden="true">
                            •
                          </span>
                          <AutoGrowTextarea
                            id={i === 0 ? `block-${block.id}` : undefined}
                            aria-label={`البند ${i + 1}`}
                            className={`${lineInput} flex-1`}
                            value={item}
                            onChange={(e) => {
                              const newList = [...listItems];
                              newList[i] = e.target.value;
                              onUpdateBlock(block.id, newList);
                            }}
                          />
                          <IconButton
                            icon={X}
                            label={`حذف البند ${i + 1}`}
                            size="sm"
                            variant="ghost"
                            className="text-danger-ink"
                            onClick={() => {
                              if (listItems.length <= 1) return;
                              onUpdateBlock(
                                block.id,
                                listItems.filter((_, idx) => idx !== i),
                              );
                            }}
                          />
                        </li>
                      ))}
                    </ul>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Plus}
                      onClick={() => onUpdateBlock(block.id, [...listItems, ''])}
                    >
                      إضافة بند
                    </Button>
                  </div>
                );
              })()}

            {block.type === 'table' &&
              typeof block.content === 'object' &&
              !Array.isArray(block.content) &&
              (() => {
                const tableContent = block.content as LetterTableContent;
                return (
                  <div className="space-y-2">
                    <div className="relative overflow-x-auto border border-border-subtle rounded-control">
                      <table className="w-full text-start text-sm">
                        <thead>
                          <tr className="bg-surface-muted">
                            {tableContent.headers.map((h, i) => (
                              <th key={i} className="p-1 border border-border-subtle">
                                <div className="flex items-center">
                                  <input
                                    id={i === 0 ? `block-${block.id}` : undefined}
                                    type="text"
                                    aria-label={`عنوان العمود ${i + 1}`}
                                    className="w-full min-w-[6rem] p-1 bg-transparent text-ink outline-none font-bold text-center focus:bg-surface-card rounded"
                                    value={h}
                                    onChange={(e) => {
                                      const newHeaders = [...tableContent.headers];
                                      newHeaders[i] = e.target.value;
                                      onUpdateBlock(block.id, { ...tableContent, headers: newHeaders });
                                    }}
                                  />
                                  <IconButton
                                    icon={X}
                                    label={`حذف العمود ${i + 1}`}
                                    title="حذف العمود"
                                    size="sm"
                                    variant="ghost"
                                    className="text-danger-ink shrink-0"
                                    onClick={() => {
                                      if (tableContent.headers.length <= 1) return;
                                      const newHeaders = tableContent.headers.filter((_, idx) => idx !== i);
                                      const newRows = tableContent.rows.map((r) => r.filter((_, idx) => idx !== i));
                                      onUpdateBlock(block.id, { headers: newHeaders, rows: newRows });
                                    }}
                                  />
                                </div>
                              </th>
                            ))}
                            <th className="w-10 p-1 border border-border-subtle text-center">
                              <IconButton
                                icon={Plus}
                                label="إضافة عمود"
                                title="إضافة عمود"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  const newHeaders = [...tableContent.headers, 'عمود جديد'];
                                  const newRows = tableContent.rows.map((r) => [...r, '']);
                                  onUpdateBlock(block.id, { headers: newHeaders, rows: newRows });
                                }}
                              />
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {tableContent.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="p-0 border border-border-subtle">
                                  <AutoGrowTextarea
                                    aria-label={`${tableContent.headers[cIdx] || `العمود ${cIdx + 1}`}، الصف ${rIdx + 1}`}
                                    className="block w-full min-w-[6rem] p-2 bg-transparent text-ink outline-none focus:bg-brand-soft text-start"
                                    value={cell}
                                    onChange={(e) => {
                                      const newRows = tableContent.rows.map((r, rowI) =>
                                        rowI === rIdx ? r.map((c, colI) => (colI === cIdx ? e.target.value : c)) : r,
                                      );
                                      onUpdateBlock(block.id, { ...tableContent, rows: newRows });
                                    }}
                                  />
                                </td>
                              ))}
                              <td className="p-1 border border-border-subtle text-center">
                                <IconButton
                                  icon={Trash2}
                                  label={`حذف الصف ${rIdx + 1}`}
                                  title="حذف الصف"
                                  size="sm"
                                  variant="ghost"
                                  className="text-danger-ink"
                                  onClick={() => {
                                    if (tableContent.rows.length <= 1) return;
                                    const newRows = tableContent.rows.filter((_, idx) => idx !== rIdx);
                                    onUpdateBlock(block.id, { ...tableContent, rows: newRows });
                                  }}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Plus}
                      onClick={() => {
                        const newRows = [...tableContent.rows, Array(tableContent.headers.length).fill('')];
                        onUpdateBlock(block.id, { ...tableContent, rows: newRows });
                      }}
                    >
                      إضافة صف للجدول
                    </Button>
                  </div>
                );
              })()}
          </li>
        );
      })}
    </ol>
  );
};
