import * as XLSX from 'xlsx';
import type { ExportFilters } from '../../../components/ui/ExportFilterModal';
import type { FlattenedWorkOrderItem } from '../types';
import { getItemCost } from './workOrderHelpers';
import {
  getIndustryProfile,
  LEGACY_INDUSTRY,
  type ProductFieldConfig,
} from '../../../config/industryProfiles';

export const exportWorkOrdersToExcel = (
  sortedFlattenedItems: FlattenedWorkOrderItem[],
  filters: ExportFilters,
  productFields: ProductFieldConfig[] = getIndustryProfile(LEGACY_INDUSTRY).productFields
) => {
  const enabledFields = productFields.filter((f) => f.enabled);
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
    ...enabledFields.map((f) => f.label),
    'ملاحظات',
    'سعر التكلفة',
    'الكمية',
    'الجاهز',
    'المباع',
    'المنقول',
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
    ...enabledFields.map((f) => String(item[f.key] ?? '')),
    item.notes || '',
    getItemCost(item),
    item._counts?.qty ?? 1,
    item._counts?.readyQty ?? '',
    item._counts?.soldQty ?? '',
    item._counts?.shippedQty ?? '',
    item._mfgStatus || '',
    item._saleStatus || '',
    (item._invs ?? []).map((i) => i.id).join('، '),
    [...new Set((item._invs ?? []).map((i) => i.customerName))].join('، '),
    item._shippingStatus || '',
    (item._sos ?? []).map((s) => s.id).join('، '),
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
