import React from 'react';
import { Download, Printer, FileEdit, Trash2, Plus, Image as ImageIcon } from 'lucide-react';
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
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {viewMode === 'table' ? (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-start text-sm">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="p-4 w-64 whitespace-nowrap cursor-pointer group select-none hover:bg-slate-100 transition-colors" onClick={() => handleSort('id')}>
                  رقم أمر النقل {getSortIcon('id')}
                </th>
                <th className="p-4 text-center cursor-pointer group select-none hover:bg-slate-100 transition-colors" onClick={() => handleSort('date')}>
                  التاريخ {getSortIcon('date')}
                </th>
                <th className="p-4 cursor-pointer group select-none hover:bg-slate-100 transition-colors" onClick={() => handleSort('driverName')}>
                  السائق / الناقل {getSortIcon('driverName')}
                </th>
                <th className="p-4 cursor-pointer group select-none hover:bg-slate-100 transition-colors" onClick={() => handleSort('destination')}>
                  الوجهة {getSortIcon('destination')}
                </th>
                <th className="p-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {paginatedShipping.map((so, idx) => (
                <tr key={`so-${so.id}-${idx}`} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="p-4 font-mono font-bold text-slate-700 break-words whitespace-normal leading-relaxed max-w-xs md:max-w-sm lg:max-w-md">{so.id}</td>
                  <td className="p-4 text-center text-slate-500 whitespace-nowrap">{new Date(so.date).toLocaleDateString('ar-LY')}</td>
                  <td className="p-4 font-semibold text-slate-800">{so.driver?.name || so.driverName || '--'}</td>
                  <td className="p-4 text-slate-600">
                    <div>{so.destination}</div>
                    {so.attachments && so.attachments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openGallery(so.attachments || [], 0, `مرفقات أمر النقل ${so.id}`)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded mt-1 transition-colors"
                        title="عرض والتنقل بين الصور المرفقة"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>{so.attachments.length} {so.attachments.length === 1 ? 'صورة' : 'صور'}</span>
                      </button>
                    )}
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex gap-2 justify-center">
                      {hasPermission('invoices', 'print') && (
                        <button onClick={() => handlePrintShippingOrder(so)} className="text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 p-2 rounded" title="طباعة">
                          <Printer className="w-4 h-4" />
                        </button>
                      )}
                      {hasPermission('invoices', 'edit') && (
                        <button onClick={() => openEditShippingOrder(so)} className="text-slate-600 hover:text-orange-600 bg-slate-100 hover:bg-orange-50 p-2 rounded" title="تعديل">
                          <FileEdit className="w-4 h-4" />
                        </button>
                      )}
                      {hasPermission('invoices', 'delete') && (
                        <button onClick={() => deleteShippingOrder(so)} className="text-red-500 hover:text-red-600 bg-red-50 hover:bg-red-100 p-2 rounded" title="حذف أمر النقل">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {paginatedShipping.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <span>لا توجد سجلات نقل مطابقة.</span>
                      {hasPermission('invoices', 'create') && (
                        <button
                          type="button"
                          onClick={handleCreateShippingOrder}
                          className="mt-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200 flex items-center gap-1.5 transition-colors shadow-sm"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>إنشاء أمر نقل جديد</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 bg-slate-50/50">
          {paginatedShipping.length === 0 ? (
            <div className="col-span-full p-10 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
              <span>لا توجد سجلات نقل مطابقة.</span>
              {hasPermission('invoices', 'create') && (
                <button
                  type="button"
                  onClick={handleCreateShippingOrder}
                  className="mt-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200 flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إنشاء أمر نقل جديد</span>
                </button>
              )}
            </div>
          ) : (
            paginatedShipping.map((so) => (
              <div key={`so-card-${so.id}`} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 transition-shadow hover:shadow-md flex flex-col">
                <div className="flex justify-between items-start mb-3 border-b border-slate-100 pb-3">
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded inline-block mb-2 break-words whitespace-normal max-w-full leading-relaxed">{so.id}</span>
                    <div className="text-xs text-slate-500 flex items-center gap-1 font-bold">{new Date(so.date).toLocaleDateString('ar-LY')}</div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">أمر نقل</span>
                </div>
                <div className="flex-1 mb-4">
                  <div className="text-xs uppercase font-bold text-slate-400 mb-1">الناقل / السائق</div>
                  <div className="font-black text-slate-800 text-base mb-3">{so.driver?.name || so.driverName || '--'}</div>
                  <div className="text-xs uppercase font-bold text-slate-400 mb-1">الوجهة</div>
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-700 text-sm">{so.destination}</span>
                    {so.attachments && so.attachments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openGallery(so.attachments || [], 0, `مرفقات أمر النقل ${so.id}`)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded transition-colors"
                        title="عرض والتنقل بين الصور المرفقة"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>{so.attachments.length} {so.attachments.length === 1 ? 'صورة' : 'صور'}</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                  {hasPermission('invoices', 'print') && (
                    <button onClick={() => handlePrintShippingOrder(so)} className="text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 px-3 py-2 min-h-[38px] rounded-lg flex items-center gap-1 font-bold text-xs">
                      <Printer className="w-4 h-4" /> طباعة
                    </button>
                  )}
                  {hasPermission('invoices', 'edit') && (
                    <button onClick={() => openEditShippingOrder(so)} className="text-slate-600 hover:text-orange-600 bg-slate-100 hover:bg-orange-50 px-3 py-2 min-h-[38px] rounded-lg flex items-center gap-1 font-bold text-xs">
                      <FileEdit className="w-4 h-4" /> تعديل
                    </button>
                  )}
                  {hasPermission('invoices', 'delete') && (
                    <button onClick={() => deleteShippingOrder(so)} className="text-red-500 hover:text-red-600 bg-red-50 hover:bg-red-100 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg font-bold text-xs" title="حذف أمر النقل">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {filteredShipping.length > 0 && (
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => setExportModalTarget('shipping')} className="flex items-center gap-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 px-4 py-2 rounded-lg font-bold transition-colors">
              <Download className="w-4 h-4" /> تصدير Excel
            </button>
            <span className="text-sm text-slate-500 font-medium">
              عرض {(currentPage - 1) * rowsPerPage + 1} إلى {Math.min(currentPage * rowsPerPage, filteredShipping.length)} من {filteredShipping.length} أمر نقل
            </span>
          </div>
          {totalShippingPages > 1 && (
            <div className="flex gap-2">
              <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors">
                السابق
              </button>
              <div className="flex gap-1 items-center px-4 font-mono text-sm text-slate-600 font-bold bg-white border border-slate-200 rounded">
                {currentPage} / {totalShippingPages}
              </div>
              <button onClick={() => setCurrentPage((p) => Math.min(totalShippingPages, p + 1))} disabled={currentPage === totalShippingPages} className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors">
                التالي
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
