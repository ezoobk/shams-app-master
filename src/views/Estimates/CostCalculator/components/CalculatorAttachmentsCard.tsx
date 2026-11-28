import React from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { resolveAttachmentSource } from '../../../../api/storageApi';
import type { AttachmentItem } from '../../../../types';

export interface CalculatorAttachmentsCardProps {
  attachments: AttachmentItem[];
  isUploading: boolean;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAttachment: (index: number) => void;
  onOpenGallery: (index: number) => void;
}

export const CalculatorAttachmentsCard: React.FC<CalculatorAttachmentsCardProps> = ({
  attachments,
  isUploading,
  onFileUpload,
  onRemoveAttachment,
  onOpenGallery,
}) => {
  return (
    <div className="mb-8 bg-slate-50 p-4 rounded-lg border border-slate-100">
      <div className="flex justify-between items-center mb-4 border-b border-slate-200 pb-2">
        <h3 className="font-semibold text-slate-700">3. المرفقات (صور فقط)</h3>
        <label
          className={`bg-slate-200 text-slate-700 hover:bg-slate-300 px-4 py-2 rounded font-medium flex items-center gap-2 ${
            isUploading ? 'opacity-60 cursor-wait pointer-events-none' : 'cursor-pointer'
          }`}
        >
          {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          {isUploading ? 'جاري الضغط والرفع...' : 'إضافة صورة'}
          <input
            type="file"
            className="hidden"
            accept="image/png,image/jpeg,image/webp"
            multiple
            disabled={isUploading}
            onChange={onFileUpload}
          />
        </label>
      </div>
      {attachments.length === 0 ? (
        <div className="text-center text-slate-400 py-4">لا توجد مرفقات.</div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {attachments.map((att, i) => (
            <div
              key={i}
              className="border border-slate-200 bg-white p-2 rounded relative group cursor-pointer hover:border-blue-400 hover:shadow-md transition-all"
              onClick={() => onOpenGallery(i)}
            >
              <button
                type="button"
                disabled={isUploading}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveAttachment(i);
                }}
                className="absolute top-1 end-1 bg-red-500 hover:bg-red-600 disabled:opacity-40 text-white rounded p-1 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                title="حذف الصورة"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={resolveAttachmentSource(att)}
                crossOrigin="anonymous"
                alt={att.name}
                className="w-full h-32 object-cover rounded"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
