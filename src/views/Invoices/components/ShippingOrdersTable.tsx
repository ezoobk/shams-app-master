import React from 'react';
import { RefText } from '../../../components/ui/RefText';
import { Printer, FileEdit, Trash2, Plus, Image as ImageIcon } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { OutboundTableFooter, RefChip, SortableTh } from './OutboundTableParts';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import type { ShippingOrder } from '../types';

export interface ShippingOrdersTableProps {
  viewMode: ResponsiveViewMode;
  paginatedShipping: ShippingOrder[];
  filteredShipping: ShippingOrder[];
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  rowsPerPage: number;
  totalShippingPages: number;
  handleSort: (key: string) => void;
  getSortIcon: (key: string) => React.ReactNode;
  hasPermission: (resource: string, action: string) => boolean;
  handlePrintShippingOrder: (so: ShippingOrder) => void;
  openEditShippingOrder: (so: ShippingOrder) => void;
  deleteShippingOrder: (so: ShippingOrder) => void;
  handleCreateShippingOrder: () => void;
  openGallery: (
    images: Array<{ name: string; type: string; data?: string; size?: number }>,
    startIndex?: number,
    title?: string
  ) => void;
  setExportModalTarget: (target: string | null) => void;
}

export const ShippingOrdersTable: React.FC<ShippingOrdersTableProps> = ({
  viewMode,
  paginatedShipping,
  filteredShipping,
  currentPage,
  setCurrentPage,
  rowsPerPage,
  totalShippingPages,
  handleSort,
  getSortIcon,
  hasPermission,
  handlePrintShippingOrder,
  openEditShippingOrder,
  deleteShippingOrder,
  handleCreateShippingOrder,
  openGallery,
  setExportModalTarget,
}) => {
  const attachmentsButton = (so: ShippingOrder) =>
    so.attachments && so.attachments.length > 0 ? (
      <button
        type="button"
        onClick={() => openGallery(so.attachments || [], 0, `مرفقات أمر النقل ${so.id}`)}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-info-ink bg-info-soft hover:brightness-95 px-2 py-0.5 rounded-full transition"
        title="عرض والتنقل بين الصور المرفقة"
      >
        <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
        <span>
          {so.attachments.length} {so.attachments.length === 1 ? 'صورة' : 'صور'}
        </span>
      </button>
    ) : null;

  const emptyState = (
    <div className="flex flex-col items-center justify-center gap-3">
      <span>لا توجد سجلات نقل مطابقة.</span>
      {hasPermission('invoices', 'create') && (
        <Button variant="soft" size="sm" icon={Plus} onClick={handleCreateShippingOrder}>
          إنشاء أمر نقل جديد
        </Button>
      )}
    </div>
  );

  const deleteButton = (so: ShippingOrder) =>
    hasPermission('invoices', 'delete') ? (
      <IconButton
        icon={Trash2}
        label="حذف أمر النقل"
        size="sm"
        className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
        onClick={() => deleteShippingOrder(so)}
      />
    ) : null;

  return (
    <Card flush>
      {viewMode === 'table' ? (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-start text-sm">
            <thead className="bg-surface-muted text-ink-muted text-xs border-b border-border-subtle">
              <tr>
                <SortableTh label="رقم أمر النقل" sortKey="id" handleSort={handleSort} getSortIcon={getSortIcon} className="w-64 whitespace-nowrap text-start" />
                <SortableTh label="التاريخ" sortKey="date" handleSort={handleSort} getSortIcon={getSortIcon} className="text-center" />
                <SortableTh label="السائق / الناقل" sortKey="driverName" handleSort={handleSort} getSortIcon={getSortIcon} className="text-start" />
                <SortableTh label="الوجهة" sortKey="destination" handleSort={handleSort} getSortIcon={getSortIcon} className="text-start" />
                <th scope="col" className="px-4 py-3 font-semibold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {paginatedShipping.map((so, idx) => (
                <tr key={`so-${so.id}-${idx}`} className="hover:bg-surface-muted/60 transition-colors">
                  <td className="px-4 py-3 font-mono font-semibold text-ink break-words whitespace-normal leading-relaxed max-w-xs md:max-w-sm lg:max-w-md"><RefText value={so.id} /></td>
                  <td className="px-4 py-3 text-center text-ink-muted whitespace-nowrap tabular-nums">{new Date(so.date).toLocaleDateString('ar-LY')}</td>
                  <td className="px-4 py-3 font-semibold text-ink">{so.driver?.name || so.driverName || '--'}</td>
                  <td className="px-4 py-3 text-ink">
                    <div>{so.destination}</div>
                    {so.attachments && so.attachments.length > 0 && <div className="mt-1">{attachmentsButton(so)}</div>}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex gap-1 justify-center">
                      {hasPermission('invoices', 'print') && (
                        <IconButton icon={Printer} label="طباعة" size="sm" onClick={() => handlePrintShippingOrder(so)} />
                      )}
                      {hasPermission('invoices', 'edit') && (
                        <IconButton icon={FileEdit} label="تعديل" size="sm" onClick={() => openEditShippingOrder(so)} />
                      )}
                      {deleteButton(so)}
                    </div>
                  </td>
                </tr>
              ))}
              {paginatedShipping.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-ink-muted">
                    {emptyState}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-4 bg-surface-app">
          {paginatedShipping.length === 0 ? (
            <div className="col-span-full p-10 text-center text-ink-muted">{emptyState}</div>
          ) : (
            paginatedShipping.map((so) => (
              <div key={`so-card-${so.id}`} className="bg-surface-card p-4 rounded-card shadow-card border border-border-subtle flex flex-col">
                <div className="flex justify-between items-start gap-2 mb-3 border-b border-border-subtle pb-3">
                  <div className="min-w-0">
                    <RefChip value={so.id} className="mb-1.5" />
                    <div className="text-xs text-ink-muted tabular-nums">{new Date(so.date).toLocaleDateString('ar-LY')}</div>
                  </div>
                  <Badge tone="success" className="shrink-0">
                    أمر نقل
                  </Badge>
                </div>
                <div className="flex-1 mb-4">
                  <div className="text-xs text-ink-muted mb-1">الناقل / السائق</div>
                  <div className="font-bold text-ink text-base mb-3">{so.driver?.name || so.driverName || '--'}</div>
                  <div className="text-xs text-ink-muted mb-1">الوجهة</div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="font-semibold text-ink text-sm">{so.destination}</span>
                    {attachmentsButton(so)}
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5 border-t border-border-subtle pt-3">
                  {hasPermission('invoices', 'print') && (
                    <Button variant="secondary" size="sm" icon={Printer} onClick={() => handlePrintShippingOrder(so)}>
                      طباعة
                    </Button>
                  )}
                  {hasPermission('invoices', 'edit') && (
                    <Button variant="secondary" size="sm" icon={FileEdit} onClick={() => openEditShippingOrder(so)}>
                      تعديل
                    </Button>
                  )}
                  {deleteButton(so)}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <OutboundTableFooter
        onExport={() => setExportModalTarget('shipping')}
        total={filteredShipping.length}
        noun="أمر نقل"
        currentPage={currentPage}
        rowsPerPage={rowsPerPage}
        totalPages={totalShippingPages}
        setCurrentPage={setCurrentPage}
      />
    </Card>
  );
};
