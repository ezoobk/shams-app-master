import React from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2, X } from 'lucide-react';
import type { LetterBlock, LetterBlockContent, LetterTableContent } from '../../../types';
import { getLetterBlockLabel } from '../utils/lettersHelpers';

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
  return (
    <div className="space-y-6 mb-6">
      {blocks.map((block, index) => (
        <div
          key={block.id}
          className="relative group bg-white border border-slate-200 rounded-lg p-4 shadow-sm focus-within:ring-2 focus-within:ring-blue-500"
        >
          <div className="absolute -start-12 top-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={() => onMoveBlock(index, 'up')}
              disabled={index === 0}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded text-slate-600 disabled:opacity-30"
              title="تحريك لأعلى"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              onClick={() => onMoveBlock(index, 'down')}
              disabled={index === blocks.length - 1}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded text-slate-600 disabled:opacity-30"
              title="تحريك لأسفل"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              onClick={() => onRemoveBlock(block.id)}
              className="p-1.5 bg-red-100 hover:bg-red-200 rounded text-red-600 mt-2"
              title="حذف القسم"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          <div className="text-xs font-bold text-slate-400 mb-2 uppercase flex justify-between">
            <span>{getLetterBlockLabel(block.type)}</span>
          </div>

          {block.type === 'header' && (
            <input
              id={`block-${block.id}`}
              type="text"
              className="w-full text-xl font-bold p-2 outline-none border-b border-dashed border-slate-300 focus:border-blue-500 text-start"
              placeholder="اكتب هنا..."
              value={typeof block.content === 'string' ? block.content : ''}
              onChange={(e) => onUpdateBlock(block.id, e.target.value)}
            />
          )}

          {block.type === 'text' && (
            <textarea
              id={`block-${block.id}`}
              className="w-full p-2 outline-none min-h-[100px] text-lg leading-relaxed resize-y text-start"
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
                  {listItems.map((item, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <span className="mt-2 text-blue-500 font-black">•</span>
                      <input
                        id={i === 0 ? `block-${block.id}` : undefined}
                        type="text"
                        className="flex-1 p-2 outline-none border-b border-dashed border-slate-300 focus:border-blue-500 text-start"
                        value={item}
                        onChange={(e) => {
                          const newList = [...listItems];
                          newList[i] = e.target.value;
                          onUpdateBlock(block.id, newList);
                        }}
                      />
                      <button
                        onClick={() => {
                          if (listItems.length <= 1) return;
                          onUpdateBlock(
                            block.id,
                            listItems.filter((_, idx) => idx !== i),
                          );
                        }}
                        className="p-2 text-red-400 hover:text-red-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => onUpdateBlock(block.id, [...listItems, ''])}
                    className="text-sm font-bold text-blue-600 flex items-center gap-1 mt-2 p-2 hover:bg-blue-50 rounded"
                  >
                    <Plus className="w-3 h-3" /> إضافة بند
                  </button>
                </div>
              );
            })()}

          {block.type === 'table' &&
            typeof block.content === 'object' &&
            !Array.isArray(block.content) &&
            (() => {
              const tableContent = block.content as LetterTableContent;
              return (
                <div className="overflow-x-auto bg-white border border-slate-300 rounded-lg p-2">
                  <div className="overflow-x-auto w-full">
                    <table className="w-full text-start text-sm">
                      <thead>
                        <tr className="bg-slate-100">
                          {tableContent.headers.map((h, i) => (
                            <th key={i} className="p-1 border border-slate-200">
                              <div className="flex items-center">
                                <input
                                  id={i === 0 ? `block-${block.id}` : undefined}
                                  type="text"
                                  className="w-full p-1 bg-transparent outline-none font-bold text-center"
                                  value={h}
                                  onChange={(e) => {
                                    const newHeaders = [...tableContent.headers];
                                    newHeaders[i] = e.target.value;
                                    onUpdateBlock(block.id, { ...tableContent, headers: newHeaders });
                                  }}
                                />
                                <button
                                  onClick={() => {
                                    if (tableContent.headers.length <= 1) return;
                                    const newHeaders = tableContent.headers.filter((_, idx) => idx !== i);
                                    const newRows = tableContent.rows.map((r) =>
                                      r.filter((_, idx) => idx !== i),
                                    );
                                    onUpdateBlock(block.id, { headers: newHeaders, rows: newRows });
                                  }}
                                  className="text-red-400 hover:text-red-600 p-1"
                                  title="حذف العمود"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            </th>
                          ))}
                          <th className="w-10 p-1 border border-slate-200 text-center">
                            <button
                              onClick={() => {
                                const newHeaders = [...tableContent.headers, 'عمود جديد'];
                                const newRows = tableContent.rows.map((r) => [...r, '']);
                                onUpdateBlock(block.id, { headers: newHeaders, rows: newRows });
                              }}
                              className="text-blue-600 hover:text-blue-800 p-1"
                              title="إضافة عمود"
                            >
                              <Plus className="w-4 h-4 mx-auto" />
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {tableContent.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="p-0 border border-slate-200">
                                <input
                                  type="text"
                                  className="w-full p-2 outline-none focus:bg-blue-50 text-start"
                                  value={cell}
                                  onChange={(e) => {
                                    const newRows = tableContent.rows.map((r, rowI) =>
                                      rowI === rIdx
                                        ? r.map((c, colI) => (colI === cIdx ? e.target.value : c))
                                        : r,
                                    );
                                    onUpdateBlock(block.id, { ...tableContent, rows: newRows });
                                  }}
                                />
                              </td>
                            ))}
                            <td className="p-1 border border-slate-200 text-center">
                              <button
                                onClick={() => {
                                  if (tableContent.rows.length <= 1) return;
                                  const newRows = tableContent.rows.filter((_, idx) => idx !== rIdx);
                                  onUpdateBlock(block.id, { ...tableContent, rows: newRows });
                                }}
                                className="text-red-400 hover:text-red-600 p-1"
                                title="حذف الصف"
                              >
                                <Trash2 className="w-4 h-4 mx-auto" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    onClick={() => {
                      const newRows = [
                        ...tableContent.rows,
                        Array(tableContent.headers.length).fill(''),
                      ];
                      onUpdateBlock(block.id, { ...tableContent, rows: newRows });
                    }}
                    className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 p-2 mt-2"
                  >
                    <Plus className="w-4 h-4" /> إضافة صف للجدول
                  </button>
                </div>
              );
            })()}
        </div>
      ))}
    </div>
  );
};
