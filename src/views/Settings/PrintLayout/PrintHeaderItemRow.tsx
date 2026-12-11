import React from 'react';
import { ArrowDown, ArrowUp, Bold, Eye, EyeOff, Loader2, Trash2, Upload } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { IconButton } from '../../../components/ui/Button';
import { Input, Select } from '../../../components/ui/Field';
import { buttonClasses } from '../../../components/ui/uiClasses';
import { resolveAttachmentSource } from '../../../api/storageApi';
import { useI18n } from '../../../context/I18nContext';
import type { PrintHeaderItem, PrintHeaderItemType } from '../../../types/index';

const TYPE_LABELS: Record<PrintHeaderItemType, string> = {
  text: 'نص',
  phone: 'هاتف',
  email: 'بريد',
  link: 'رابط',
  image: 'صورة',
};

export interface PrintHeaderItemRowProps {
  item: PrintHeaderItem;
  index: number;
  totalCount: number;
  disabled: boolean;
  isUploading: boolean;
  onUpdate: (patch: Partial<PrintHeaderItem>) => void;
  onMove: (direction: 'up' | 'down') => void;
  onRemove: () => void;
  onUploadImage: (file: File) => void;
}

export const PrintHeaderItemRow: React.FC<PrintHeaderItemRowProps> = ({
  item,
  index,
  totalCount,
  disabled,
  isUploading,
  onUpdate,
  onMove,
  onRemove,
  onUploadImage,
}) => {
  const { t } = useI18n();
  const imgSrc =
    item.type === 'image'
      ? resolveAttachmentSource({ url: item.url, data: item.value, storageKey: item.storageKey })
      : '';

  const typeLabel = TYPE_LABELS[item.type];
  const small = 'text-xs';

  return (
    <div
      className={`rounded-control border border-border-subtle p-3 space-y-2.5 transition-colors ${
        item.visible ? 'bg-surface-card' : 'bg-surface-muted opacity-75'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Badge tone="brand">{typeLabel}</Badge>
          <Input
            type="text"
            disabled={disabled}
            value={item.label || ''}
            onChange={(e) => onUpdate({ label: e.target.value })}
            placeholder="تسمية اختيارية"
            aria-label={`تسمية العنصر (${typeLabel})`}
            className={`${small} w-36`}
          />
        </div>

        <div className="flex items-center gap-0.5">
          <IconButton
            icon={ArrowUp}
            label="تحريك لأعلى"
            size="sm"
            disabled={disabled || index === 0}
            onClick={() => onMove('up')}
          />
          <IconButton
            icon={ArrowDown}
            label="تحريك لأسفل"
            size="sm"
            disabled={disabled || index === totalCount - 1}
            onClick={() => onMove('down')}
          />
          <IconButton
            icon={item.visible ? Eye : EyeOff}
            label={item.visible ? 'إخفاء العنصر' : 'إظهار العنصر'}
            size="sm"
            disabled={disabled}
            aria-pressed={item.visible}
            onClick={() => onUpdate({ visible: !item.visible })}
            className={item.visible ? 'text-brand-ink' : ''}
          />
          <IconButton
            icon={Trash2}
            label="حذف العنصر"
            size="sm"
            disabled={disabled}
            onClick={onRemove}
            className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
          />
        </div>
      </div>

      {item.type === 'image' ? (
        <div className="flex flex-wrap items-center gap-3">
          <label
            className={buttonClasses({
              variant: 'soft',
              size: 'sm',
              className: `focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary ${
                disabled || isUploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
              }`,
            })}
          >
            {isUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{t('printLayout.uploadImage')}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={disabled || isUploading}
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) onUploadImage(picked);
                e.target.value = '';
              }}
            />
          </label>
          {imgSrc && (
            <img
              src={imgSrc}
              crossOrigin="anonymous"
              alt={item.label || 'Header'}
              className="h-10 w-auto object-contain rounded-control border border-border-subtle bg-surface-card p-0.5"
            />
          )}
        </div>
      ) : (
        <Input
          type="text"
          dir={item.dir}
          disabled={disabled}
          value={item.value}
          onChange={(e) => onUpdate({ value: e.target.value })}
          placeholder="محتوى العنصر..."
          aria-label={`محتوى العنصر (${typeLabel})`}
        />
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t border-border-subtle">
        <Select
          disabled={disabled}
          value={item.align}
          onChange={(e) => onUpdate({ align: e.target.value as PrintHeaderItem['align'] })}
          aria-label="المحاذاة"
          className={`${small} w-auto`}
        >
          <option value="start">محاذاة: يمين/بداية</option>
          <option value="center">محاذاة: وسط</option>
          <option value="end">محاذاة: يسار/نهاية</option>
        </Select>

        {item.type !== 'image' && (
          <>
            <Select
              disabled={disabled}
              value={item.dir}
              onChange={(e) => onUpdate({ dir: e.target.value as PrintHeaderItem['dir'] })}
              aria-label="اتجاه النص"
              className={`${small} w-auto`}
            >
              <option value="rtl">اتجاه: RTL</option>
              <option value="ltr">اتجاه: LTR</option>
            </Select>

            <label className="inline-flex items-center gap-1 h-10 px-2 rounded-control border border-border-subtle bg-surface-card">
              <span className="text-ink-muted">الحجم:</span>
              <input
                type="number"
                min={8}
                max={36}
                disabled={disabled}
                value={item.fontSizePx}
                onChange={(e) => onUpdate({ fontSizePx: Number(e.target.value) || 12 })}
                className="w-10 text-center tabular-nums bg-transparent text-ink outline-none"
              />
              <span className="text-ink-muted">px</span>
            </label>

            <label className="inline-flex items-center gap-1.5 h-10 px-2 rounded-control border border-border-subtle bg-surface-card cursor-pointer">
              <input
                type="color"
                disabled={disabled}
                value={item.color}
                onChange={(e) => onUpdate({ color: e.target.value })}
                className="w-5 h-5 border-0 bg-transparent cursor-pointer"
              />
              <span className="text-ink-muted">لون</span>
            </label>

            <button
              type="button"
              disabled={disabled}
              aria-pressed={item.bold}
              onClick={() => onUpdate({ bold: !item.bold })}
              className={`inline-flex items-center gap-1 h-10 px-2.5 rounded-control border font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                item.bold
                  ? 'bg-brand-soft text-brand-ink border-brand-primary'
                  : 'bg-surface-card text-ink-muted border-border-subtle hover:text-ink'
              }`}
            >
              <Bold className="w-3.5 h-3.5" aria-hidden="true" />
              عريض
            </button>
          </>
        )}
      </div>
    </div>
  );
};
