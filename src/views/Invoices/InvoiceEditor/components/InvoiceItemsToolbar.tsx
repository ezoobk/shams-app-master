import React from 'react';
import { Factory, FileText, Package, Plus } from 'lucide-react';
import type { Invoice } from '../../../../types';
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
    <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
      <div className="flex flex-wrap items-center gap-2.5 flex-1">
        <button
          type="button"
          onClick={() => onOpenPicker('materials')}
          className="bg-white border border-blue-200 hover:border-blue-400 text-blue-700 hover:bg-blue-50/70 px-4 py-2.5 rounded-lg font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-2xs"
        >
          <Package className="w-4 h-4 text-blue-600" />
          <span>إضافة مواد من المخزن ({availableMaterialsCount})</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenPicker('estimatesOrProducts')}
          className="bg-white border border-emerald-200 hover:border-emerald-400 text-emerald-700 hover:bg-emerald-50/70 px-4 py-2.5 rounded-lg font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-2xs"
        >
          {invoiceType === 'مبدئية' ? (
            <>
              <FileText className="w-4 h-4 text-emerald-600" />
              <span>إضافة من التقديرات المعتمدة ({availableEstimatesOrProductsCount})</span>
            </>
          ) : (
            <>
              <Factory className="w-4 h-4 text-emerald-600" />
              <span>إضافة منتجات من أوامر التصنيع S/N ({availableEstimatesOrProductsCount})</span>
            </>
          )}
        </button>
      </div>

      <button
        type="button"
        onClick={onAddCustomItem}
        className="bg-white border border-slate-300 text-slate-800 px-4 py-2.5 rounded-lg font-bold hover:bg-slate-100 whitespace-nowrap text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors shadow-sm"
      >
        <Plus className="w-4 h-4 text-blue-600" /> إضافة بند مخصص
      </button>
    </div>
  );
};
