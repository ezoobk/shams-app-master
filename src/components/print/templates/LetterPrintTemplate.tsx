import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { resolveStorageAssetUrl } from '../../../api/storageApi';
import type { AppSettings, LetterBlockContent } from '../../../types/index';

export interface LetterBlock {
  id: string;
  type: 'header' | 'text' | 'list' | 'table' | string;
  content: LetterBlockContent;
}

export interface LetterTable {
  headers: string[];
  rows: string[][];
}

export interface LetterPrintData {
  id: string;
  date: string;
  subject: string;
  customerName: string;
  blocks?: LetterBlock[];
  body?: string;
  bodyTop?: string;
  hasTable?: boolean;
  table?: LetterTable;
  bodyBottom?: string;
  senderName?: string;
  senderTitle?: string;
  senderStamp?: string;
  senderSignature?: string;
}

export interface LetterPrintTemplateProps {
  data: LetterPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
  includeStampAndSignature?: boolean;
}

const formatDateYMD = (dVal: string | number | Date | null | undefined): string => {
  if (!dVal) return '';
  const d = new Date(dVal);
  if (isNaN(d.getTime())) return String(dVal);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const LetterPrintTemplate: React.FC<LetterPrintTemplateProps> = ({
  data,
  appSettings,
  excludedPages,
  includeStampAndSignature = true,
}) => {
  return (
    <PrintPageWrapper
      id="letter-main"
      title={`رسالة: ${data.subject}`}
      isExcluded={excludedPages.includes('letter-main')}
    >
      <CompanyPrintHeader className="mb-8" appSettings={appSettings} mode="standard" />

      <div className="flex justify-between items-center mb-6 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-slate-500 whitespace-nowrap">الرقم الإشاري (Ref):</span>
          <span className="text-base font-bold font-mono text-slate-800">{data.id}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-slate-500 whitespace-nowrap">التاريخ (Date):</span>
          <span className="text-base font-bold font-mono text-slate-800">{formatDateYMD(data.date)}</span>
        </div>
      </div>

      <div className="mb-2 text-2xl font-black text-slate-900">
        الموضوع: {data.subject}
      </div>

      <div className="mb-6 text-xl font-bold text-slate-800">
        إلى السادة / {data.customerName}
      </div>

      <div className="min-h-[400px] flex flex-col space-y-3">
        {data.blocks ? (
          data.blocks.map(block => {
            if (block.type === 'header') return <h3 key={block.id} className="text-2xl font-black text-slate-900 border-b-2 border-slate-200 pb-2 mb-2">{typeof block.content === 'string' ? block.content : ''}</h3>;
            if (block.type === 'text') return <div key={block.id} className="text-lg leading-loose text-slate-800 whitespace-pre-wrap font-medium">{typeof block.content === 'string' ? block.content : ''}</div>;
            if (block.type === 'list') return <ul key={block.id} className="list-disc list-inside space-y-2 text-lg text-slate-800 font-medium">{(Array.isArray(block.content) ? block.content : []).map((li, i) => <li key={i} className="whitespace-pre-line">{li}</li>)}</ul>;
            if (block.type === 'table' && typeof block.content === 'object' && block.content !== null && !Array.isArray(block.content)) return (
              <div key={block.id} className="w-full">
                <table className="w-full text-right border-collapse border border-slate-800">
                  <thead>
                    <tr className="bg-slate-100">
                      {block.content.headers.map((h, i) => <th key={i} className="p-3 border border-slate-800 font-bold text-slate-900">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {block.content.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => <td key={cIdx} className="p-3 border border-slate-800 text-slate-800 font-medium whitespace-pre-wrap">{cell}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            return null;
          })
        ) : (
          <>
            {data.body && (
              <div className="text-lg leading-loose text-slate-800 whitespace-pre-wrap font-medium mb-6">
                {data.body}
              </div>
            )}
            {data.bodyTop && (
              <div className="text-lg leading-loose text-slate-800 whitespace-pre-wrap font-medium mb-6">
                {data.bodyTop}
              </div>
            )}

            {data.hasTable && data.table && (
              <div className="mb-6">
                <table className="w-full text-right border-collapse border border-slate-800">
                  <thead>
                    <tr className="bg-slate-100">
                      {data.table.headers.map((h, i) => (
                        <th key={i} className="p-3 border border-slate-800 font-bold text-slate-900">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.table.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="p-3 border border-slate-800 text-slate-800 font-medium whitespace-pre-wrap">{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {data.bodyBottom && (
              <div className="text-lg leading-loose text-slate-800 whitespace-pre-wrap font-medium mt-auto">
                {data.bodyBottom}
              </div>
            )}
          </>
        )}
      </div>

      <div className="mt-12 pt-4 flex justify-end break-inside-avoid">
        <div className="text-center w-80 relative">
          <div className="font-bold text-slate-900 text-lg mb-0.5">{data.senderName}</div>
          <div className="text-slate-600 text-sm mb-2 font-medium">{data.senderTitle}</div>

          {/* Signature & Stamp container - Real Life Proportions */}
          {includeStampAndSignature ? (
            <div className="relative flex items-center justify-center min-h-[140px] my-1">
              {data.senderStamp && (
                <img
                  src={resolveStorageAssetUrl(data.senderStamp)}
                  crossOrigin="anonymous"
                  alt="الختم الرسمي"
                  className="absolute w-36 h-36 object-contain pointer-events-none select-none z-10 opacity-90"
                  style={{
                    mixBlendMode: 'multiply',
                    transform: 'rotate(-6deg)'
                  }}
                />
              )}
              {data.senderSignature ? (
                <img
                  src={resolveStorageAssetUrl(data.senderSignature)}
                  crossOrigin="anonymous"
                  alt="التوقيع المعتمد"
                  className="max-h-24 max-w-[240px] object-contain relative z-20"
                />
              ) : (
                <div className="h-16"></div>
              )}
            </div>
          ) : (
            <div className="min-h-[140px] my-1" aria-hidden="true" />
          )}

          <div className="border-t-2 border-slate-400 pt-2 font-bold text-slate-700">الختم والتوقيع</div>
        </div>
      </div>
    </PrintPageWrapper>
  );
};
