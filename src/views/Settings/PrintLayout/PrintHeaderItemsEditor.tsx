import React from 'react';
import { Image, Link2, Mail, Phone, Type } from 'lucide-react';
import { useI18n } from '../../../context/I18nContext';
import type { PrintHeaderItem, PrintHeaderItemType } from '../../../types/index';
import { PrintHeaderItemRow } from './PrintHeaderItemRow';

export interface PrintHeaderItemsEditorProps {
  items: PrintHeaderItem[];
  disabled: boolean;
  uploadingItemId: string | null;
  onAddItem: (type: PrintHeaderItemType) => void;
  onUpdateItem: (id: string, patch: Partial<PrintHeaderItem>) => void;
  onMoveItem: (id: string, direction: 'up' | 'down') => void;
  onRemoveItem: (id: string) => void;
  onUploadImage: (id: string, file: File) => void;
}

export const PrintHeaderItemsEditor: React.FC<PrintHeaderItemsEditorProps> = ({
  items,
  disabled,
  uploadingItemId,
  onAddItem,
  onUpdateItem,
  onMoveItem,
  onRemoveItem,
  onUploadImage,
}) => {
  const { t } = useI18n();

  const addButtons: Array<{ type: PrintHeaderItemType; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { type: 'text', label: t('printLayout.addText'), icon: Type },
    { type: 'phone', label: t('printLayout.addPhone'), icon: Phone },
    { type: 'email', label: t('printLayout.addEmail'), icon: Mail },
    { type: 'link', label: t('printLayout.addLink'), icon: Link2 },
    { type: 'image', label: t('printLayout.addImage'), icon: Image },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold text-sm text-slate-800">{t('printLayout.itemsTitle')}</h4>
        <div className="flex flex-wrap gap-1.5">
          {addButtons.map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.type}
                type="button"
                disabled={disabled}
                onClick={() => onAddItem(btn.type)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 disabled:opacity-45 transition-colors"
              >
                <Icon className="w-3.5 h-3.5" />
                <span>+ {btn.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2.5 max-h-[520px] overflow-y-auto pe-1">
        {items.map((item, idx) => (
          <PrintHeaderItemRow
            key={item.id}
            item={item}
            index={idx}
            totalCount={items.length}
            disabled={disabled}
            isUploading={uploadingItemId === item.id}
            onUpdate={(patch) => onUpdateItem(item.id, patch)}
            onMove={(dir) => onMoveItem(item.id, dir)}
            onRemove={() => onRemoveItem(item.id)}
            onUploadImage={(file) => onUploadImage(item.id, file)}
          />
        ))}
      </div>
    </div>
  );
};
