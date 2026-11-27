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
}) => {
  return (
    <div className="overflow-x-auto bg-white rounded-xl shadow-sm border border-slate-200">
      <table className="w-full text-start border-collapse">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-sm">
            <th className="p-4 w-12 text-center">اختيار</th>
            <th
              className="p-4 cursor-pointer hover:bg-slate-100 transition-colors"
              onClick={() => onSort('woId')}
            >
              <div className="flex items-center gap-1">
                <span>أمر التصنيع</span>
                {sortConfig.key === 'woId' ? (
                  sortConfig.direction === 'asc' ? (
                    <ChevronUp className="w-4 h-4 text-blue-600" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-blue-600" />
                  )
                ) : (
                  <ChevronsUpDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </th>
            <th className="p-4">المنتج / الوصف</th>
            <th
              className="p-4 text-center cursor-pointer hover:bg-slate-100 transition-colors"
              onClick={() => onSort('sn')}
            >
              <div className="flex items-center justify-center gap-1">
                <span>رقم التصنيع (SN)</span>
                {sortConfig.key === 'sn' ? (
                  sortConfig.direction === 'asc' ? (
                    <ChevronUp className="w-4 h-4 text-blue-600" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-blue-600" />
                  )
                ) : (
                  <ChevronsUpDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </th>
            <th
              className="p-4 text-center cursor-pointer hover:bg-slate-100 transition-colors"
              onClick={() => onSort('cost')}
            >
              <div className="flex items-center justify-center gap-1">
                <span>التكلفة التقديرية</span>
                {sortConfig.key === 'cost' ? (
                  sortConfig.direction === 'asc' ? (
                    <ChevronUp className="w-4 h-4 text-blue-600" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-blue-600" />
                  )
                ) : (
                  <ChevronsUpDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </th>
            <th
              className="p-4 text-center cursor-pointer hover:bg-slate-100 transition-colors"
              onClick={() => onSort('mfgStatus')}
            >
              <div className="flex items-center justify-center gap-1">
                <span>حالة التصنيع</span>
                {sortConfig.key === 'mfgStatus' ? (
                  sortConfig.direction === 'asc' ? (
                    <ChevronUp className="w-4 h-4 text-blue-600" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-blue-600" />
                  )
                ) : (
                  <ChevronsUpDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </th>
            <th
              className="p-4 text-center cursor-pointer hover:bg-slate-100 transition-colors"
              onClick={() => onSort('saleStatus')}
            >
              <div className="flex items-center justify-center gap-1">
                <span>حالة البيع والزبون</span>
                {sortConfig.key === 'saleStatus' ? (
                  sortConfig.direction === 'asc' ? (
                    <ChevronUp className="w-4 h-4 text-blue-600" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-blue-600" />
                  )
                ) : (
                  <ChevronsUpDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </th>
            <th
              className="p-4 text-center cursor-pointer hover:bg-slate-100 transition-colors"
              onClick={() => onSort('shippingStatus')}
            >
              <div className="flex items-center justify-center gap-1">
                <span>حالة النقل</span>
                {sortConfig.key === 'shippingStatus' ? (
                  sortConfig.direction === 'asc' ? (
                    <ChevronUp className="w-4 h-4 text-blue-600" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-blue-600" />
                  )
                ) : (
                  <ChevronsUpDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </th>
            <th className="p-4 text-center">إجراءات</th>
          </tr>
        </thead>
        <tbody>
          {paginatedItems.length === 0 ? (
            <tr>
              <td colSpan={9} className="p-8 text-center text-slate-400">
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
                />
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};
