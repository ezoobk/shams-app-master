import React from 'react';
import {
  ChevronsUpDown,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import type { WorkOrder } from '../../../types';
import type { FlattenedWorkOrderItem, WorkOrderSortConfig } from '../types';
import { WorkOrdersTableRow } from './WorkOrdersTableRow';

export interface WorkOrdersTableProps {
  paginatedItems: FlattenedWorkOrderItem[];
  selectedItemsForInvoice: string[];
  sortConfig: WorkOrderSortConfig;
  hasPrintPermission: boolean;
  hasDeletePermission: boolean;
  hasChangeStatusPermission: boolean;
  hasEditPermission: boolean;
  onSort: (key: string) => void;
  onSelectForInvoice: (serialNumber: string) => void;
  onPrintWorkOrder: (wo: WorkOrder) => void;
  onDeleteWorkOrder: (woId: string) => void;
  onToggleStatus: (woId: string, serialNumber: string) => void;
  onOpenGallery: (
    attachments: Array<{ name?: string; type?: string; data?: string; hasData?: boolean }>,
    index: number,
    title: string,
    woId?: string
  ) => void;
  onCancelShippingForProduct: (item: FlattenedWorkOrderItem) => void;
  onPrintShippingOrder: (data: unknown) => void;
  onOpenMaterials: (item: FlattenedWorkOrderItem) => void;
  onIssueMaterials?: (item: FlattenedWorkOrderItem) => void;
}

export const WorkOrdersTable: React.FC<WorkOrdersTableProps> = ({
  paginatedItems,
  selectedItemsForInvoice,
  sortConfig,
  hasPrintPermission,
  hasDeletePermission,
  hasChangeStatusPermission,
  hasEditPermission,
  onSort,
  onSelectForInvoice,
  onPrintWorkOrder,
  onDeleteWorkOrder,
  onToggleStatus,
  onOpenGallery,
  onCancelShippingForProduct,
  onPrintShippingOrder,
  onOpenMaterials,
  onIssueMaterials,
}) => {
  const sortIcon = (key: string) =>
    sortConfig.key === key ? (
      sortConfig.direction === 'asc' ? (
        <ChevronUp className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
      ) : (
        <ChevronDown className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
      )
    ) : (
      <ChevronsUpDown className="w-3.5 h-3.5 text-ink-muted/50" aria-hidden="true" />
    );
  const sortableTh = (key: string, label: string, centered = true) => (
    <th scope="col" className={`px-4 py-3 font-semibold ${centered ? 'text-center' : 'text-start'}`}>
      <button
        type="button"
        onClick={() => onSort(key)}
        className="inline-flex items-center gap-1 rounded-sm hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary"
      >
        {label} {sortIcon(key)}
      </button>
    </th>
  );

  return (
    <div className="overflow-x-auto bg-surface-card rounded-card shadow-card border border-border-subtle">
      <table className="w-full text-start text-sm border-collapse">
        <thead>
          <tr className="bg-surface-muted border-b border-border-subtle text-ink-muted text-xs">
            <th scope="col" className="px-4 py-3 w-12 text-center font-semibold">اختيار</th>
            {sortableTh('woId', 'أمر التصنيع', false)}
            <th scope="col" className="px-4 py-3 font-semibold text-start">المنتج / الوصف</th>
            {sortableTh('sn', 'رقم التصنيع (SN)')}
            {sortableTh('cost', 'التكلفة التقديرية')}
            {sortableTh('mfgStatus', 'حالة التصنيع')}
            {sortableTh('saleStatus', 'حالة البيع والزبون')}
            {sortableTh('shippingStatus', 'حالة النقل')}
            <th scope="col" className="px-4 py-3 text-center font-semibold">إجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {paginatedItems.length === 0 ? (
            <tr>
              <td colSpan={9} className="p-10 text-center text-ink-muted">
                لا توجد أوامر عمل تطابق البحث.
              </td>
            </tr>
          ) : (
            paginatedItems.map((item, idx) => {
              const prevItem = paginatedItems[idx - 1];
              const isSameWoAsPrev = prevItem && prevItem._woId === item._woId;
              const isSelected = selectedItemsForInvoice.includes(item.serialNumber);

              return (
                <WorkOrdersTableRow
                  key={item.serialNumber}
                  item={item}
                  isSameWoAsPrev={isSameWoAsPrev}
                  isSelected={isSelected}
                  hasPrintPermission={hasPrintPermission}
                  hasDeletePermission={hasDeletePermission}
                  hasChangeStatusPermission={hasChangeStatusPermission}
                  hasEditPermission={hasEditPermission}
                  onSelectForInvoice={onSelectForInvoice}
                  onPrintWorkOrder={onPrintWorkOrder}
                  onDeleteWorkOrder={onDeleteWorkOrder}
                  onToggleStatus={onToggleStatus}
                  onOpenGallery={onOpenGallery}
                  onCancelShippingForProduct={onCancelShippingForProduct}
                  onPrintShippingOrder={onPrintShippingOrder}
                  onOpenMaterials={onOpenMaterials}
                  onIssueMaterials={onIssueMaterials}
                />
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};
