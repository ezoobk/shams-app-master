import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { useLocalStorage } from '../../../hooks/useLocalStorage';
import { useResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { useNavigation } from '../../../context/NavigationContext';
import { RECEIVABLE_INVOICE_TYPE, paymentStatusOf } from '../../../config/payments';
import type { Invoice, ShippingOrder, OutboundGeneralRecord, SortConfig, Letter } from '../types';

export interface UseOutboundFiltersProps {
  invoices: Invoice[];
  shippingOrders: ShippingOrder[];
  letters: Letter[];
  deletedInvoices: Invoice[];
}

function getFieldVal(item: unknown, key: string): string | number {
  if (!item || typeof item !== 'object') return '';
  const obj = item as Record<string, unknown>;
  switch (key) {
    case 'id':
      return String(obj.id || '');
    case 'date': {
      const d = obj.date;
      return typeof d === 'string' || typeof d === 'number' || d instanceof Date ? new Date(d).getTime() : 0;
    }
    case 'customerName':
      return String(obj.customerName || '');
    case 'destination':
      return String(obj.destination || '');
    case 'driverName': {
      const driver = obj.driver as { name?: string } | undefined;
      return String(driver?.name || obj.driverName || '');
    }
    case 'type':
      return String(obj.type || '');
    case 'netTotal':
      return Number(obj.netTotal || 0);
    case 'itemsCount':
      return Array.isArray(obj.items) ? obj.items.length : 0;
    default: {
      const d = obj.date;
      return typeof d === 'string' || typeof d === 'number' || d instanceof Date ? new Date(d).getTime() : 0;
    }
  }
}

function compareRecords(a: unknown, b: unknown, sortConfig: SortConfig): number {
  const valA = getFieldVal(a, sortConfig.key);
  const valB = getFieldVal(b, sortConfig.key);
  if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
  if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
  return 0;
}

export function useOutboundFilters({ invoices, shippingOrders, letters, deletedInvoices }: UseOutboundFiltersProps) {
  const { navParams, navSeq, updateNavParams } = useNavigation();
  const activeSubTab = navParams.outboundTab ?? 'general';
  const shippingView = navParams.shippingView ?? 'orders';
  const setShippingView = useCallback(
    (view: 'orders' | 'drivers') => {
      updateNavParams({ shippingView: view });
    },
    [updateNavParams],
  );
  const setActiveSubTab = useCallback(
    (tab: string) => {
      updateNavParams({ outboundTab: tab });
    },
    [updateNavParams],
  );
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [filterType, setFilterType] = useState<string>(() => navParams.outboundFilterType ?? 'الكل');
  /** Set from the customers page ("فواتير العميل"); cleared from the filters bar. */
  const [filterCustomer, setFilterCustomerState] = useState<{ id: string; name: string } | null>(
    () => navParams.customerFilter ?? null,
  );
  const setFilterCustomer = useCallback(
    (value: { id: string; name: string } | null) => {
      setFilterCustomerState(value);
      if (!value) updateNavParams({ customerFilter: undefined });
    },
    [updateNavParams],
  );

  const prevNavSeqRef = useRef(navSeq);
  useEffect(() => {
    if (prevNavSeqRef.current === navSeq) return;
    prevNavSeqRef.current = navSeq;
    setFilterType(navParams.outboundFilterType ?? 'الكل');
    setFilterCustomerState(navParams.customerFilter ?? null);
  }, [navSeq, navParams.outboundFilterType, navParams.customerFilter]);

  /** 'الكل' or a PaymentStatus; restricts the list to final (receivable) invoices. */
  const [filterPaymentStatus, setFilterPaymentStatus] = useState<string>('الكل');
  const [filterSpecialty, setFilterSpecialty] = useLocalStorage<string>('shams_outbound_filterSpecialty', 'الكل');
  const [filterTechnician, setFilterTechnician] = useLocalStorage<string>('shams_outbound_filterTechnician', 'الكل');
  const [generalCategoryFilter, setGeneralCategoryFilter] = useLocalStorage<string>(
    'shams_outbound_generalCategory',
    'الكل',
  );
  const [viewMode, setViewMode] = useResponsiveViewMode('outbound_viewMode', 'table');

  const [currentPage, setCurrentPage] = useState<number>(1);
  const rowsPerPage = 10;
  const [sortConfig, setSortConfig] = useLocalStorage<SortConfig>('outbound_sortConfig', {
    key: 'date',
    direction: 'desc',
  });

  const { availableSpecialties, availableTechnicians } = useMemo(() => {
    const specs = new Set<string>();
    const techs = new Set<string>();
    invoices.forEach((inv) => {
      if (inv?.type === 'إنتاجية') {
        if (inv.customerName?.trim()) techs.add(inv.customerName.trim());
        (inv.items || []).forEach((it) => {
          if (it.specialty?.trim()) specs.add(it.specialty.trim());
          if (it.technicianName?.trim()) techs.add(it.technicianName.trim());
        });
      }
    });
    return {
      availableSpecialties: Array.from(specs).sort(),
      availableTechnicians: Array.from(techs).sort(),
    };
  }, [invoices]);

  const handleSort = (key: string) => {
    const direction: 'asc' | 'desc' = sortConfig.key === key && sortConfig.direction === 'desc' ? 'asc' : 'desc';
    setSortConfig({ key, direction });
  };

  const isDeletedView = filterType === 'محذوفة';
  const sourceArray = isDeletedView ? deletedInvoices : invoices;

  const filteredInvoices = useMemo(() => {
    const term = (searchTerm || '').trim().toLowerCase();
    const filtered = sourceArray.filter((inv) => {
      if (!inv) return false;
      const idMatch = String(inv.id || '')
        .toLowerCase()
        .includes(term);
      const custMatch = String(inv.customerName || '')
        .toLowerCase()
        .includes(term);
      const notesMatch = String(inv.notes || '')
        .toLowerCase()
        .includes(term);
      const itemsMatch = (inv.items || []).some(
        (it) =>
          String(it.serialNumber || '')
            .toLowerCase()
            .includes(term) ||
          String(it.desc || '')
            .toLowerCase()
            .includes(term) ||
          String(it.specialty || '')
            .toLowerCase()
            .includes(term) ||
          String(it.technicianName || '')
            .toLowerCase()
            .includes(term),
      );
      const matchSearch = !term || idMatch || custMatch || notesMatch || itemsMatch;
      const matchType = filterType === 'الكل' || filterType === 'محذوفة' || inv.type === filterType;

      let matchSpecialty = true;
      let matchTechnician = true;
      if (filterType === 'إنتاجية' || inv.type === 'إنتاجية') {
        if (filterSpecialty !== 'الكل') {
          matchSpecialty =
            (inv.items || []).some((it) => it.specialty === filterSpecialty) ||
            String(inv.notes || '').includes(filterSpecialty);
        }
        if (filterTechnician !== 'الكل') {
          matchTechnician =
            inv.customerName === filterTechnician ||
            (inv.items || []).some((it) => it.technicianName === filterTechnician);
        }
      }
      const matchPayment =
        filterPaymentStatus === 'الكل' ||
        (!isDeletedView &&
          inv.type === RECEIVABLE_INVOICE_TYPE &&
          paymentStatusOf(inv.netTotal, inv.paidAmount) === filterPaymentStatus);
      const matchCustomer =
        !filterCustomer ||
        (filterCustomer.id && inv.customerId === filterCustomer.id) ||
        (!inv.customerId && String(inv.customerName || '').trim() === filterCustomer.name.trim());
      return matchSearch && matchType && matchSpecialty && matchTechnician && matchPayment && matchCustomer;
    });

    filtered.sort((a, b) => compareRecords(a, b, sortConfig));
    return filtered;
  }, [
    sourceArray,
    isDeletedView,
    searchTerm,
    filterType,
    filterSpecialty,
    filterTechnician,
    filterPaymentStatus,
    filterCustomer,
    sortConfig,
  ]);

  const paginatedInvoices = filteredInvoices.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const totalInvoicesPages = Math.ceil(filteredInvoices.length / rowsPerPage);

  const filteredShipping = useMemo(() => {
    const term = (searchTerm || '').trim().toLowerCase();
    const filtered = shippingOrders.filter((so) => {
      if (!so) return false;
      const idMatch = String(so.id || '')
        .toLowerCase()
        .includes(term);
      const destMatch = String(so.destination || '')
        .toLowerCase()
        .includes(term);
      const driverMatch = String(so.driver?.name || so.driverName || '')
        .toLowerCase()
        .includes(term);
      return !term || idMatch || destMatch || driverMatch;
    });

    filtered.sort((a, b) => compareRecords(a, b, sortConfig));
    return filtered;
  }, [shippingOrders, searchTerm, sortConfig]);

  const paginatedShipping = filteredShipping.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const totalShippingPages = Math.ceil(filteredShipping.length / rowsPerPage);

  const allRecords: OutboundGeneralRecord[] = useMemo(() => {
    const list: OutboundGeneralRecord[] = [
      ...invoices.map((inv) => ({
        id: inv?.id || '',
        date: inv?.date || '',
        customerName: inv?.customerName || '',
        subject:
          inv?.type === 'مبدئية' ? 'فاتورة مبدئية' : inv?.type === 'إنتاجية' ? 'فاتورة إنتاجية' : 'فاتورة نهائية',
        original: inv,
        sourceType: (inv?.type === 'إنتاجية' ? 'tech_invoice' : 'invoice') as 'invoice' | 'tech_invoice',
      })),
      ...shippingOrders.map((so) => ({
        id: so?.id || '',
        date: so?.date || '',
        customerName: so?.destination || '',
        subject: 'أمر نقل',
        original: so,
        sourceType: 'shipping' as const,
      })),
      ...letters.map((ltr) => ({
        id: ltr?.id || '',
        date: ltr?.date || '',
        customerName: ltr?.to || ltr?.customerName || '',
        subject: ltr?.subject || 'مخاطبة',
        original: ltr,
        sourceType: 'letter' as const,
      })),
    ];
    return list.sort((a, b) => (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0));
  }, [invoices, shippingOrders, letters]);

  const filteredGeneral = useMemo(() => {
    const term = (searchTerm || '').trim().toLowerCase();
    const filtered = allRecords.filter((r) => {
      if (!r) return false;
      const idMatch = String(r.id || '')
        .toLowerCase()
        .includes(term);
      const custMatch = String(r.customerName || '')
        .toLowerCase()
        .includes(term);
      const subjMatch = String(r.subject || '')
        .toLowerCase()
        .includes(term);
      const orig = r.original;
      const origItemsMatch =
        'items' in orig &&
        Array.isArray(orig.items) &&
        orig.items.some(
          (it: { serialNumber?: string; desc?: string; specialty?: string; technicianName?: string }) =>
            String(it.serialNumber || '')
              .toLowerCase()
              .includes(term) ||
            String(it.desc || '')
              .toLowerCase()
              .includes(term) ||
            String(it.specialty || '')
              .toLowerCase()
              .includes(term) ||
            String(it.technicianName || '')
              .toLowerCase()
              .includes(term),
        );
      const origNotes = 'notes' in orig ? orig.notes : undefined;
      const origNotesMatch = String(origNotes || '')
        .toLowerCase()
        .includes(term);
      const matchSearch = !term || idMatch || custMatch || subjMatch || origItemsMatch || origNotesMatch;

      let matchCategory = true;
      if (generalCategoryFilter === 'invoices') matchCategory = r.sourceType === 'invoice';
      else if (generalCategoryFilter === 'tech_invoices') matchCategory = r.sourceType === 'tech_invoice';
      else if (generalCategoryFilter === 'shipping') matchCategory = r.sourceType === 'shipping';
      else if (generalCategoryFilter === 'letters') matchCategory = r.sourceType === 'letter';

      return matchSearch && matchCategory;
    });

    filtered.sort((a, b) => compareRecords(a, b, sortConfig));
    return filtered;
  }, [allRecords, searchTerm, sortConfig, generalCategoryFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    sortConfig,
    activeSubTab,
    filterType,
    filterSpecialty,
    filterTechnician,
    filterPaymentStatus,
    filterCustomer,
    generalCategoryFilter,
  ]);

  const totalGeneralPages = Math.ceil(filteredGeneral.length / rowsPerPage);
  const paginatedGeneral = filteredGeneral.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  const getSortIcon = (columnKey: string) => {
    if (sortConfig.key !== columnKey) {
      return <ChevronsUpDown className="w-3.5 h-3.5 text-ink-muted inline" aria-hidden="true" />;
    }
    return sortConfig.direction === 'asc' ? (
      <ChevronUp className="w-3.5 h-3.5 text-brand-primary inline" aria-hidden="true" />
    ) : (
      <ChevronDown className="w-3.5 h-3.5 text-brand-primary inline" aria-hidden="true" />
    );
  };

  return {
    activeSubTab,
    setActiveSubTab,
    shippingView,
    setShippingView,
    filterCustomer,
    setFilterCustomer,
    searchTerm,
    setSearchTerm,
    filterType,
    setFilterType,
    filterSpecialty,
    setFilterSpecialty,
    filterPaymentStatus,
    setFilterPaymentStatus,
    filterTechnician,
    setFilterTechnician,
    generalCategoryFilter,
    setGeneralCategoryFilter,
    viewMode,
    setViewMode,
    currentPage,
    setCurrentPage,
    rowsPerPage,
    sortConfig,
    setSortConfig,
    handleSort,
    getSortIcon,
    availableSpecialties,
    availableTechnicians,
    isDeletedView,
    filteredInvoices,
    paginatedInvoices,
    totalInvoicesPages,
    filteredShipping,
    paginatedShipping,
    totalShippingPages,
    allRecords,
    filteredGeneral,
    paginatedGeneral,
    totalGeneralPages,
  };
}
