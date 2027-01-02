import { useState, useMemo, useEffect, useRef } from 'react';
import { useLocalStorage } from '../../../hooks/useLocalStorage';
import { useResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { useNavigation } from '../../../context/NavigationContext';
import type { WorkOrder, Invoice, ShippingOrder } from '../../../types';
import type { FlattenedWorkOrderItem, WorkOrderSortConfig } from '../types';
import { batchQtyOf } from '../../../config/productionBatch';
import {
  getItemStatus,
  getItemCost,
  extractProductivitySpecialties,
} from '../utils/workOrderHelpers';

export interface UseWorkOrdersFilterProps {
  workOrders: WorkOrder[];
  invoices: Invoice[];
  shippingOrders: ShippingOrder[];
}

export function useWorkOrdersFilter({
  workOrders,
  invoices,
  shippingOrders,
}: UseWorkOrdersFilterProps) {
  const { navParams, navSeq } = useNavigation();
  const [searchTerm, setSearchTerm] = useLocalStorage('wo_searchTerm', '');
  const [filterMfgStatus, setFilterMfgStatus] = useState<string>(
    () => navParams.workOrdersFilter?.mfgStatus ?? 'الكل'
  );
  const [filterSaleStatus, setFilterSaleStatus] = useState<string>(
    () => navParams.workOrdersFilter?.saleStatus ?? 'الكل'
  );
  const [filterShipping, setFilterShipping] = useState<string>(
    () => navParams.workOrdersFilter?.shippingStatus ?? 'الكل'
  );

  const prevNavSeqRef = useRef(navSeq);
  useEffect(() => {
    if (prevNavSeqRef.current === navSeq) return;
    prevNavSeqRef.current = navSeq;
    const nextFilter = navParams.workOrdersFilter;
    setFilterMfgStatus(nextFilter?.mfgStatus ?? 'الكل');
    setFilterSaleStatus(nextFilter?.saleStatus ?? 'الكل');
    setFilterShipping(nextFilter?.shippingStatus ?? 'الكل');
  }, [navSeq, navParams.workOrdersFilter]);
  const [filterProductivity, setFilterProductivity] = useLocalStorage(
    'wo_filterProductivity',
    'الكل'
  );
  const [filterProductivitySpecialty, setFilterProductivitySpecialty] = useLocalStorage(
    'wo_filterProductivitySpecialty',
    'أعمال كهرباء'
  );
  const [filterDesc, setFilterDesc] = useLocalStorage('wo_filterDesc', '');
  const [filterLength, setFilterLength] = useLocalStorage('wo_filterLen', '');
  const [filterWidth, setFilterWidth] = useLocalStorage('wo_filterWid', '');
  const [filterHeight, setFilterHeight] = useLocalStorage('wo_filterHei', '');
  const [viewMode, setViewMode] = useResponsiveViewMode('wo_viewMode', 'table');
  const [sortConfig, setSortConfig] = useLocalStorage<WorkOrderSortConfig>('wo_sortConfig', {
    key: 'sn',
    direction: 'desc',
  });
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 10;

  const availableProductivitySpecialties = useMemo(() => {
    return extractProductivitySpecialties(invoices);
  }, [invoices]);

  const uniqueDescriptions = useMemo(() => {
    return Array.from(
      new Set(workOrders.flatMap((wo) => (wo.items || []).map((i) => i.desc)).filter(Boolean))
    ) as string[];
  }, [workOrders]);

  const filteredWOs = useMemo(() => {
    return workOrders
      .map((wo) => {
        const matchesWoId = wo.id.toLowerCase().includes(searchTerm.toLowerCase());
        const woDateStr = wo.date ? new Date(wo.date).toLocaleDateString('en-GB') : '';
        const matchesWoDate =
          woDateStr.includes(searchTerm) || (wo.date ? wo.date.includes(searchTerm) : false);

        return {
          ...wo,
          items: (wo.items || [])
            .map((i) => {
              const stats = getItemStatus(i, invoices, shippingOrders);
              return {
                ...i,
                _inv: stats.inv,
                _so: stats.so,
                _mfgStatus: stats.mfgStatus,
                _saleStatus: stats.saleStatus,
                _shippingStatus: stats.shippingStatus,
                _techInvoices: stats.techInvoices,
                _counts: { qty: stats.qty, readyQty: stats.readyQty, soldQty: stats.soldQty, shippedQty: stats.shippedQty },
                _invs: stats.invs,
                _sos: stats.sos,
              };
            })
            .filter((i) => {
              const searchLower = searchTerm.toLowerCase();
              const matchesTechSearch =
                Array.isArray(i._techInvoices) &&
                i._techInvoices.some(
                  (ti) =>
                    String(ti.specialty || '').toLowerCase().includes(searchLower) ||
                    String(ti.technicianName || '').toLowerCase().includes(searchLower) ||
                    String(ti.id || '').toLowerCase().includes(searchLower)
                );

              const matchesSearch =
                (i.desc && i.desc.toLowerCase().includes(searchLower)) ||
                (i.chassis && i.chassis.toLowerCase().includes(searchLower)) ||
                (i.serialNumber && i.serialNumber.toLowerCase().includes(searchLower)) ||
                matchesWoId ||
                matchesWoDate ||
                matchesTechSearch ||
                i._invs.some(
                  (inv) =>
                    inv.id?.toLowerCase().includes(searchLower) || inv.customerName?.toLowerCase().includes(searchLower)
                ) ||
                i._sos.some((so) => so.id?.toLowerCase().includes(searchLower));

              const matchesMfgStatus =
                filterMfgStatus === 'الكل' || i._mfgStatus === filterMfgStatus;
              const matchesSaleStatus =
                filterSaleStatus === 'الكل' || i._saleStatus === filterSaleStatus;
              const matchesShipping =
                filterShipping === 'الكل' || i._shippingStatus === filterShipping;

              const itemTechInvoices = i._techInvoices || [];
              let matchesProductivity = true;
              if (
                filterProductivity === 'مفوتر' ||
                filterProductivity === 'مفوتر_إنتاجية'
              ) {
                matchesProductivity = itemTechInvoices.length > 0;
              } else if (
                filterProductivity === 'غير_مفوتر' ||
                filterProductivity === 'غير_مفوتر_إنتاجية'
              ) {
                matchesProductivity = itemTechInvoices.length === 0;
              } else if (filterProductivity === 'صرفت_في_مجال') {
                if (filterProductivitySpecialty) {
                  matchesProductivity = itemTechInvoices.some(
                    (ti) => ti.specialty === filterProductivitySpecialty
                  );
                }
              } else if (filterProductivity === 'لم_تصرف_في_مجال') {
                if (filterProductivitySpecialty) {
                  matchesProductivity = !itemTechInvoices.some(
                    (ti) => ti.specialty === filterProductivitySpecialty
                  );
                }
              } else if (filterProductivity.startsWith('تمت_')) {
                const spec = filterProductivity.replace('تمت_', '');
                matchesProductivity = itemTechInvoices.some((ti) => ti.specialty === spec);
              } else if (filterProductivity.startsWith('لم_')) {
                const spec = filterProductivity.replace('لم_', '');
                matchesProductivity = !itemTechInvoices.some((ti) => ti.specialty === spec);
              }

              const matchesDesc =
                filterDesc === '' || (i.desc ? i.desc.includes(filterDesc) : false);
              const matchesLength =
                filterLength === '' || Number(i.length) === Number(filterLength);
              const matchesWidth =
                filterWidth === '' || Number(i.width) === Number(filterWidth);
              const matchesHeight =
                filterHeight === '' || Number(i.height) === Number(filterHeight);
              return (
                matchesSearch &&
                matchesMfgStatus &&
                matchesSaleStatus &&
                matchesShipping &&
                matchesProductivity &&
                matchesDesc &&
                matchesLength &&
                matchesWidth &&
                matchesHeight
              );
            }),
        };
      })
      .filter((wo) => (wo.items || []).length > 0);
  }, [
    workOrders,
    invoices,
    shippingOrders,
    searchTerm,
    filterMfgStatus,
    filterSaleStatus,
    filterShipping,
    filterProductivity,
    filterProductivitySpecialty,
    filterDesc,
    filterLength,
    filterWidth,
    filterHeight,
  ]);

  const sortedFlattenedItems: FlattenedWorkOrderItem[] = useMemo(() => {
    const items: FlattenedWorkOrderItem[] = [];
    filteredWOs.forEach((wo) => {
      (wo.items || []).forEach((item) => {
        items.push({
          ...item,
          _woId: wo.id,
          _woDate: wo.date,
          _wo: wo,
        } as FlattenedWorkOrderItem);
      });
    });

    items.sort((a, b) => {
      let valA: string | number = '';
      let valB: string | number = '';
      switch (sortConfig.key) {
        case 'woId':
          valA = a._woId;
          valB = b._woId;
          break;
        case 'desc':
          valA = a.desc || '';
          valB = b.desc || '';
          break;
        case 'sn':
          valA = a.serialNumber || '';
          valB = b.serialNumber || '';
          break;
        case 'cost':
        case 'price':
          valA = getItemCost(a) * batchQtyOf(a);
          valB = getItemCost(b) * batchQtyOf(b);
          break;
        case 'mfgStatus':
          valA = a._mfgStatus || '';
          valB = b._mfgStatus || '';
          break;
        case 'saleStatus':
          valA = a._saleStatus || '';
          valB = b._saleStatus || '';
          break;
        case 'shippingStatus':
          valA = a._shippingStatus || '';
          valB = b._shippingStatus || '';
          break;
        default:
          valA = a.serialNumber || '';
          valB = b.serialNumber || '';
      }

      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });

    return items;
  }, [filteredWOs, sortConfig]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    filterMfgStatus,
    filterSaleStatus,
    filterShipping,
    filterProductivity,
    filterProductivitySpecialty,
    filterDesc,
    filterLength,
    filterWidth,
    filterHeight,
    sortConfig,
  ]);

  const totalPages = Math.ceil(sortedFlattenedItems.length / rowsPerPage);
  const paginatedItems = useMemo(() => {
    return sortedFlattenedItems.slice(
      (currentPage - 1) * rowsPerPage,
      currentPage * rowsPerPage
    );
  }, [sortedFlattenedItems, currentPage, rowsPerPage]);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'desc';
    if (sortConfig.key === key && sortConfig.direction === 'desc') direction = 'asc';
    setSortConfig({ key, direction });
  };

  const handleClearFilters = () => {
    setSearchTerm('');
    setFilterMfgStatus('الكل');
    setFilterSaleStatus('الكل');
    setFilterShipping('الكل');
    setFilterProductivity('الكل');
    setFilterProductivitySpecialty(availableProductivitySpecialties[0] || 'أعمال كهرباء');
    setFilterDesc('');
    setFilterLength('');
    setFilterWidth('');
    setFilterHeight('');
    setSortConfig({ key: 'woId', direction: 'desc' });
  };

  return {
    searchTerm,
    filterMfgStatus,
    filterSaleStatus,
    filterShipping,
    filterProductivity,
    filterProductivitySpecialty,
    filterDesc,
    filterLength,
    filterWidth,
    filterHeight,
    viewMode,
    sortConfig,
    currentPage,
    rowsPerPage,
    totalPages,
    paginatedItems,
    sortedFlattenedItems,
    availableProductivitySpecialties,
    uniqueDescriptions,
    setSearchTerm,
    setFilterMfgStatus,
    setFilterSaleStatus,
    setFilterShipping,
    setFilterProductivity,
    setFilterProductivitySpecialty,
    setFilterDesc,
    setFilterLength,
    setFilterWidth,
    setFilterHeight,
    setViewMode,
    setCurrentPage,
    handleSort,
    handleClearFilters,
  };
}
