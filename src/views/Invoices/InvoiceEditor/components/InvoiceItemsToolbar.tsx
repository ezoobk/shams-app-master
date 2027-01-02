import React from 'react';
import { Factory, FileText, Package, Plus } from 'lucide-react';
import type { Invoice } from '../../../../types';
import { Button } from '../../../../components/ui/Button';
import type { InvoiceItemPickerType } from '../types';

export interface InvoiceItemsToolbarProps {
  invoiceType: Invoice['type'];
  availableMaterialsCount: number;
  availableEstimatesOrProductsCount: number;
  /** All saved estimates, to tell "none yet" from "already on this invoice". */
  savedEstimatesCount: number;
  onOpenPicker: (pickerType: Exclude<InvoiceItemPickerType, null>) => void;
  onAddCustomItem: () => void;
}

export const InvoiceItemsToolbar: React.FC<InvoiceItemsToolbarProps> = ({
  invoiceType,
  availableMaterialsCount,
  availableEstimatesOrProductsCount,
  savedEstimatesCount,
  onOpenPicker,
  onAddCustomItem,
}) => {
  let emptyReason = '';
  if (availableEstimatesOrProductsCount === 0) {
    if (invoiceType !== 'مبدئية') {
      emptyReason = 'هنا تظهر المنتجات التي لها رقم تسلسلي في أوامر التصنيع ولم تُبع. لبيع تقدير مباشرة أصدر به فاتورة مبدئية ثم اضغط «تحويل إلى نهائية».';
    } else if (savedEstimatesCount === 0) {
      emptyReason = 'لا توجد تقديرات محفوظة بعد. احفظ تقديراً من «التقديرات والعروض» ليظهر هنا.';
    } else {
      emptyReason = 'كل التقديرات المحفوظة مضافة إلى هذه الفاتورة. لبيع أكثر من واحدة عدّل الكمية في البند.';
    }
  }
  return (
    <div className="mt-3 p-3 bg-surface-muted border border-border-subtle rounded-control">
    <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
        <Button variant="secondary" icon={Package} onClick={() => onOpenPicker('materials')}>
          إضافة مواد من المخزن <span className="tabular-nums text-ink-muted">({availableMaterialsCount})</span>
        </Button>
        <Button
          variant="secondary"
          icon={invoiceType === 'مبدئية' ? FileText : Factory}
          onClick={() => onOpenPicker('estimatesOrProducts')}
        >
          {invoiceType === 'مبدئية' ? 'إضافة من التقديرات المحفوظة' : 'إضافة منتجات من أوامر التصنيع S/N'}{' '}
          <span className="tabular-nums text-ink-muted">({availableEstimatesOrProductsCount})</span>
        </Button>
      </div>
      <Button variant="soft" icon={Plus} onClick={onAddCustomItem}>
        إضافة بند مخصص
      </Button>
    </div>
      {emptyReason && <p className="mt-2 text-xs text-ink-muted">{emptyReason}</p>}
    </div>
  );
};
