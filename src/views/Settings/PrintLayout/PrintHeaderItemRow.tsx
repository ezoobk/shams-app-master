import React from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Loader2, Trash2, Upload } from 'lucide-react';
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

  return (
    <div
      className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
        item.visible ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200/70 opacity-75'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md border border-indigo-200">
            {TYPE_LABELS[item.type]}
          </span>
          <input
            type="text"
            disabled={disabled}
            value={item.label || ''}
            onChange={(e) => onUpdate({ label: e.target.value })}
            placeholder="تسمية اختيارية"
            className="text-xs px-2 py-1 border border-slate-200 rounded-md w-32 outline-none focus:border-indigo-400 disabled:bg-slate-100"
          />
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled || index === 0}
            onClick={() => onMove('up')}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 disabled:opacity-35"
            title="تحريك لأعلى"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled || index === totalCount - 1}
            onClick={() => onMove('down')}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 disabled:opacity-35"
            title="تحريك لأسفل"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onUpdate({ visible: !item.visible })}
            className={`p-1.5 rounded-lg ${
              item.visible ? 'text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:bg-slate-100'
            }`}
            title={item.visible ? 'إخفاء العنصر' : 'إظهار العنصر'}
          >
            {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onRemove}
            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-35"
            title="حذف العنصر"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {item.type === 'image' ? (
        <div className="flex flex-wrap items-center gap-3">
          <label
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-bold ${
              disabled || isUploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer hover:bg-indigo-100'
            }`}
          >
            {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{t('printLayout.uploadImage')}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={disabled || isUploading}
              className="hidden"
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
              className="h-10 w-auto object-contain rounded border border-slate-200 bg-white p-0.5"
            />
          )}
        </div>
      ) : (
        <input
          type="text"
          dir={item.dir}
          disabled={disabled}
          value={item.value}
          onChange={(e) => onUpdate({ value: e.target.value })}
          placeholder="محتوى العنصر..."
          className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg outline-none focus:border-indigo-500 disabled:bg-slate-100"
        />
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs pt-1 border-t border-slate-100">
        <select
          disabled={disabled}
          value={item.align}
          onChange={(e) => onUpdate({ align: e.target.value as PrintHeaderItem['align'] })}
          className="px-2 py-1 border border-slate-200 rounded-md bg-white"
        >
          <option value="start">محاذاة: يمين/بداية</option>
          <option value="center">محاذاة: وسط</option>
          <option value="end">محاذاة: يسار/نهاية</option>
        </select>

        {item.type !== 'image' && (
          <>
            <select
              disabled={disabled}
              value={item.dir}
              onChange={(e) => onUpdate({ dir: e.target.value as PrintHeaderItem['dir'] })}
              className="px-2 py-1 border border-slate-200 rounded-md bg-white"
            >
              <option value="rtl">اتجاه: RTL</option>
              <option value="ltr">اتجاه: LTR</option>
            </select>

            <label className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 rounded-md bg-white">
              <span className="text-slate-500">الحجم:</span>
              <input
                type="number"
                min={8}
                max={36}
                disabled={disabled}
                value={item.fontSizePx}
                onChange={(e) => onUpdate({ fontSizePx: Number(e.target.value) || 12 })}
                className="w-12 text-center font-mono outline-none"
              />
              <span className="text-slate-400">px</span>
            </label>

            <label className="inline-flex items-center gap-1 px-2 py-1 border border-slate-200 rounded-md bg-white cursor-pointer">
              <input
                type="color"
                disabled={disabled}
                value={item.color}
                onChange={(e) => onUpdate({ color: e.target.value })}
                className="w-5 h-5 border-0 bg-transparent cursor-pointer"
              />
              <span className="text-slate-500">لون</span>
            </label>

            <button
              type="button"
              disabled={disabled}
              onClick={() => onUpdate({ bold: !item.bold })}
              className={`px-2.5 py-1 rounded-md border font-bold ${
                item.bold
                  ? 'bg-slate-800 text-white border-slate-800'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              B عريض
            </button>
          </>
        )}
      </div>
    </div>
  );
};
