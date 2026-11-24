import * as XLSX from 'xlsx';
import type { ExportFilters } from '../../../components/ui/ExportFilterModal';
import type { FlattenedWorkOrderItem } from '../types';
import { getItemCost } from './workOrderHelpers';

export const exportWorkOrdersToExcel = (
  sortedFlattenedItems: FlattenedWorkOrderItem[],
  filters: ExportFilters
) => {
  let data = sortedFlattenedItems;
  if (filters.dateFrom) {
    data = data.filter(
      (item) => item._woDate && new Date(item._woDate) >= new Date(filters.dateFrom!)
    );
  }
  if (filters.dateTo) {
    data = data.filter(
      (item) => item._woDate && new Date(item._woDate) <= new Date(filters.dateTo + 'T23:59:59')
    );
  }
  if (filters.workOrderId) {
    data = data.filter(
      (item) =>
        item._woId && item._woId.toLowerCase().includes(filters.workOrderId!.toLowerCase())
    );
  }

  const headers = [
    'رقم أمر العمل',
    'تاريخ أمر العمل',
    'رقم التصنيع (SN)',
    'المنتج / المواصفات',
    'الشاصية',
    'الأبعاد (ط x ع x ا)',
    'ملاحظات',
    'سعر التكلفة',
    'حالة التصنيع',
    'حالة البيع',
    'رقم الفاتورة',
    'اسم الزبون',
    'حالة النقل',
    'رقم أمر النقل',
  ];

  const rows = data.map((item) => [
    item._woId || '',
    item._woDate ? new Date(item._woDate).toLocaleDateString('en-GB') : '',
    item.serialNumber || '',
    item.desc || '',
    item.chassis || '',
    `${item.length || 0}x${item.width || 0}x${item.height || 0}`,
    item.notes || '',
    getItemCost(item),
    item._mfgStatus || '',
    item._saleStatus || '',
    item._inv ? item._inv.id : '',
    item._inv ? item._inv.customerName : '',
    item._shippingStatus || '',
    item._so ? item._so.id : '',
  ]);

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!dir'] = 'rtl';

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'أوامر التصنيع');
  XLSX.writeFile(
    wb,
    `أوامر_العمل_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.xlsx`
  );
};
