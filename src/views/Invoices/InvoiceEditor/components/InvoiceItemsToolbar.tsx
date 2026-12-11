import React from 'react';
import { Factory, FileText, Package, Plus } from 'lucide-react';
import type { Invoice } from '../../../../types';
import { Button } from '../../../../components/ui/Button';
import type { InvoiceItemPickerType } from '../types';

export interface InvoiceItemsToolbarProps {
  invoiceType: Invoice['type'];
  availableMaterialsCount: number;
  availableEstimatesOrProductsCount: number;
  onOpenPicker: (pickerType: Exclude<InvoiceItemPickerType, null>) => void;
  onAddCustomItem: () => void;
}

export const InvoiceItemsToolbar: React.FC<InvoiceItemsToolbarProps> = ({
  invoiceType,
  availableMaterialsCount,
  availableEstimatesOrProductsCount,
  onOpenPicker,
  onAddCustomItem,
}) => {
  return (
    <div className="mt-3 p-3 bg-surface-muted border border-border-subtle rounded-control flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
        <Button variant="secondary" icon={Package} onClick={() => onOpenPicker('materials')}>
          إضافة مواد من المخزن <span className="tabular-nums text-ink-muted">({availableMaterialsCount})</span>
        </Button>
        <Button
          variant="secondary"
          icon={invoiceType === 'مبدئية' ? FileText : Factory}
          onClick={() => onOpenPicker('estimatesOrProducts')}
        >
          {invoiceType === 'مبدئية' ? 'إضافة من التقديرات المعتمدة' : 'إضافة منتجات من أوامر التصنيع S/N'}{' '}
          <span className="tabular-nums text-ink-muted">({availableEstimatesOrProductsCount})</span>
        </Button>
      </div>
      <Button variant="soft" icon={Plus} onClick={onAddCustomItem}>
        إضافة بند مخصص
      </Button>
    </div>
  );
};
