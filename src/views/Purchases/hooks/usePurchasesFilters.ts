import { useState, useMemo, useEffect } from 'react';
import { useResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { parseDateSafely } from '../../../utils/formatters';
import type { PurchaseInvoice, Supplier } from '../../../types';
import { paymentStatusOf } from '../../../config/payments';
import type {
  PurchasesSortBy,
  PurchasesFilterStatus,
  PurchasesFilterPaymentStatus,
} from '../types';

export interface UsePurchasesFiltersProps {
  purchaseInvoices: PurchaseInvoice[];
  suppliers: Supplier[];
  users?: Array<{ id: string; displayName?: string; username: string }>;
  initialSupplierFilter?: string;
}

export function usePurchasesFilters({
  purchaseInvoices,
  suppliers,
  users,
  initialSupplierFilter,
}: UsePurchasesFiltersProps) {
  const [viewMode, setViewMode] = useResponsiveViewMode('shams_purchases_view_mode', 'cards');

  const [searchTerm, setSearchTerm] = useState('');
  const [filterSupplier, setFilterSupplier] = useState(initialSupplierFilter || '');
  const [filterUser, setFilterUser] = useState('');
  const [filterStatus, setFilterStatus] = useState<PurchasesFilterStatus>('');
  const [filterPaymentStatus, setFilterPaymentStatus] = useState<PurchasesFilterPaymentStatus>('');
  const [sortBy, setSortBy] = useState<PurchasesSortBy>('date');

  useEffect(() => {
    if (initialSupplierFilter !== undefined) {
      setFilterSupplier(initialSupplierFilter);
    }
  }, [initialSupplierFilter]);

  const creatorUsersList = useMemo(() => {
    const fromInvoices = purchaseInvoices.map((inv) => inv.createdBy).filter(Boolean) as string[];
    const fromUsers = users ? users.map((u) => u.displayName || u.username) : [];
    return Array.from(new Set([...fromInvoices, ...fromUsers])).sort((a, b) =>
      a.localeCompare(b, 'ar')
    );
  }, [purchaseInvoices, users]);

  const filteredInvoices = useMemo(() => {
    return purchaseInvoices
      .filter((inv) => {
        const q = searchTerm.toLowerCase();
        const matchesSearch =
          !searchTerm ||
          inv.id.toLowerCase().includes(q) ||
          (inv.supplierName && inv.supplierName.toLowerCase().includes(q)) ||
          (inv.invoiceNumber && inv.invoiceNumber.toLowerCase().includes(q)) ||
          (inv.notes && inv.notes.toLowerCase().includes(q)) ||
          (inv.createdBy && inv.createdBy.toLowerCase().includes(q)) ||
          (inv.items && inv.items.some((it) => it.itemName.toLowerCase().includes(q)));

        const targetSupplier = filterSupplier.trim().toLowerCase();
        const matchedSup = suppliers.find(
          (s) => s.id === filterSupplier || s.name.trim().toLowerCase() === targetSupplier
        );
        const supplierNameTarget = matchedSup ? matchedSup.name.trim().toLowerCase() : targetSupplier;
        const supplierIdTarget = matchedSup ? matchedSup.id : filterSupplier;

        const matchesSupplier =
          !filterSupplier ||
          inv.supplierId === supplierIdTarget ||
          (inv.supplierName && inv.supplierName.trim().toLowerCase() === supplierNameTarget) ||
          (inv.supplierName && inv.supplierName.trim().toLowerCase() === targetSupplier);
        const matchesUser = !filterUser || inv.createdBy === filterUser;

        const isInvDraft = inv.status === 'draft' || !inv.items || inv.items.length === 0;
        const matchesStatus =
          !filterStatus ||
          (filterStatus === 'draft' && isInvDraft) ||
          (filterStatus === 'completed' && !isInvDraft);
        // Drafts are not payable, so they never match a payment-status filter.
        const matchesPayment =
          !filterPaymentStatus ||
          (!isInvDraft && paymentStatusOf(Number(inv.netTotal) || 0, inv.paidAmount) === filterPaymentStatus);

        return matchesSearch && matchesSupplier && matchesUser && matchesStatus && matchesPayment;
      })
      .sort((a, b) => {
        if (sortBy === 'total') return (b.netTotal || 0) - (a.netTotal || 0);
        if (sortBy === 'total_asc') return (a.netTotal || 0) - (b.netTotal || 0);
        if (sortBy === 'date_asc')
          return parseDateSafely(a.date || a.id).getTime() - parseDateSafely(b.date || b.id).getTime();
        if (sortBy === 'user') return (a.createdBy || '').localeCompare(b.createdBy || '', 'ar');
        return parseDateSafely(b.date || b.id).getTime() - parseDateSafely(a.date || a.id).getTime();
      });
  }, [purchaseInvoices, searchTerm, filterSupplier, filterUser, filterStatus, filterPaymentStatus, sortBy, suppliers]);

  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 15;
  const totalPages = Math.ceil(filteredInvoices.length / rowsPerPage) || 1;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterSupplier, filterUser, filterStatus, filterPaymentStatus, sortBy]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  const paginatedInvoices = filteredInvoices.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage
  );

  const totalPurchasesSum = purchaseInvoices.reduce(
    (sum, inv) => sum + (Number(inv.netTotal) || 0),
    0
  );

  const draftInvoicesCount = purchaseInvoices.filter(
    (inv) => inv.status === 'draft' || !inv.items || inv.items.length === 0
  ).length;

  return {
    viewMode,
    setViewMode,
    searchTerm,
    setSearchTerm,
    filterSupplier,
    setFilterSupplier,
    filterUser,
    setFilterUser,
    filterStatus,
    setFilterStatus,
    filterPaymentStatus,
    setFilterPaymentStatus,
    sortBy,
    setSortBy,
    creatorUsersList,
    filteredInvoices,
    paginatedInvoices,
    currentPage,
    setCurrentPage,
    rowsPerPage,
    totalPages,
    totalPurchasesSum,
    draftInvoicesCount,
  };
}
