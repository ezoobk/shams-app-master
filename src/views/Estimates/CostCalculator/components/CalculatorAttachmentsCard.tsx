import React from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { resolveAttachmentSource } from '../../../../api/storageApi';
import type { AttachmentItem } from '../../../../types';
import { Image as ImageIcon } from 'lucide-react';
import { IconButton } from '../../../../components/ui/Button';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { buttonClasses } from '../../../../components/ui/uiClasses';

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
    <Card>
      <CardHeader
        title="3. المرفقات"
        description="صور فقط (PNG أو JPEG أو WebP)"
        icon={ImageIcon}
        actions={
          <label
            className={`${buttonClasses({ variant: 'secondary', size: 'sm' })} focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary ${
              isUploading ? 'opacity-60 cursor-wait pointer-events-none' : 'cursor-pointer'
            }`}
          >
            {isUploading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4" aria-hidden="true" />
            )}
            {isUploading ? 'جاري الضغط والرفع...' : 'إضافة صورة'}
            <input
              type="file"
              className="sr-only"
              accept="image/png,image/jpeg,image/webp"
              multiple
              disabled={isUploading}
              onChange={onFileUpload}
            />
          </label>
        }
      />
      {attachments.length === 0 ? (
        <p className="text-center text-sm text-ink-muted py-4">لا توجد مرفقات.</p>
      ) : (
        <ul className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {attachments.map((att, i) => (
            <li key={i} className="relative group">
              <button
                type="button"
                onClick={() => onOpenGallery(i)}
                className="block w-full p-1.5 border border-border-subtle bg-surface-card rounded-control hover:border-brand-primary transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary"
                aria-label={`معاينة ${att.name}`}
              >
                <img
                  src={resolveAttachmentSource(att)}
                  crossOrigin="anonymous"
                  alt={att.name}
                  className="w-full h-32 object-cover rounded-control"
                />
              </button>
              <IconButton
                icon={X}
                label="حذف الصورة"
                size="sm"
                variant="danger"
                disabled={isUploading}
                onClick={() => onRemoveAttachment(i)}
                className="absolute top-2.5 end-2.5 opacity-80 group-hover:opacity-100 focus-visible:opacity-100"
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};
