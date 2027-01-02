import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { logAudit } from '../../../../context/AuditLogContext';
import { useCustomers } from '../../../../context/CustomersContext';
import { useToast } from '../../../../context/ToastContext';
import { cleanPhone, isPartyPhone, PARTY_PHONE_ERROR } from '../../../../config/phoneNumbers';
import { findDuplicateParty } from '../../../../config/partyNames';
import type { Invoice } from '../../../../types';
import type { NewInvoiceCustomerForm } from '../types';

export function useInvoiceCustomerPicker(
  customerName: string | undefined,
  setInv: React.Dispatch<React.SetStateAction<Invoice>>
) {
  const { customers, setCustomers } = useCustomers();
  const toast = useToast();

  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [newCustomerModalOpen, setNewCustomerModalOpen] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState<NewInvoiceCustomerForm>({
    name: '',
    phone: '',
    notes: '',
  });
  const [customerSuccessMsg, setCustomerSuccessMsg] = useState('');
  const customerDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (customerDropdownRef.current && !customerDropdownRef.current.contains(e.target as Node)) {
        setCustomerDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredCustomers = useMemo(() => {
    const query = (customerName || '').trim().toLowerCase();
    if (!query) return (customers || []).slice(0, 10);
    return (customers || [])
      .filter(
        (c) =>
          (c.name && c.name.toLowerCase().includes(query)) ||
          (c.phone && c.phone.includes(query))
      )
      .slice(0, 10);
  }, [customers, customerName]);

  const exactCustomerMatch = useMemo(() => {
    const query = (customerName || '').trim().toLowerCase();
    if (!query) return null;
    return (customers || []).find((c) => c.name && c.name.trim().toLowerCase() === query) || null;
  }, [customers, customerName]);

  const showTimedSuccess = (msg: string) => {
    setCustomerSuccessMsg(msg);
    setTimeout(() => setCustomerSuccessMsg(''), 4000);
  };

  const handleQuickAddCustomer = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    // Same business under another spelling ("شركة السلام" / "السلام") reuses the existing record.
    const existing = findDuplicateParty(trimmed, customers || []);
    if (existing) {
      setInv((prev) => ({ ...prev, customerName: existing.name, customerId: existing.isCash ? undefined : existing.id }));
      setCustomerDropdownOpen(false);
      return;
    }

    const newCust = { id: `C${Date.now()}`, name: trimmed, phone: '', notes: '' };
    setCustomers((prev) => [newCust, ...(prev || [])]);
    setInv((prev) => ({ ...prev, customerName: newCust.name, customerId: newCust.id }));
    setCustomerDropdownOpen(false);

    logAudit({
      actionType: 'create',
      entityType: 'العملاء',
      entityId: newCust.id,
      title: `إضافة عميل جديد: ${newCust.name}`,
      details: 'تمت الإضافة السريعة من محرر الفواتير',
      targetCollection: 'customers',
    });
    showTimedSuccess(`تمت إضافة الزبون "${newCust.name}" إلى السجل بنجاح!`);
  };

  const handleSaveDetailedCustomer = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newCustomerForm.name.trim();
    if (!trimmed) {
      toast.warning('الرجاء إدخال اسم العميل');
      return;
    }
    const duplicate = findDuplicateParty(trimmed, customers || []);
    if (duplicate) {
      toast.error(`يوجد عميل مسجل بنفس الاسم أو اسم مطابق: «${duplicate.name}». تم اختياره بدلاً من إنشاء عميل جديد.`);
      setInv((prev) => ({ ...prev, customerName: duplicate.name, customerId: duplicate.isCash ? undefined : duplicate.id }));
      setNewCustomerModalOpen(false);
      setCustomerDropdownOpen(false);
      return;
    }

    if (!isPartyPhone(newCustomerForm.phone)) {
      toast.error(PARTY_PHONE_ERROR);
      return;
    }

    const newCust = {
      id: `C${Date.now()}`,
      name: trimmed,
      phone: cleanPhone(newCustomerForm.phone),
      notes: newCustomerForm.notes.trim(),
    };
    setCustomers((prev) => [newCust, ...(prev || [])]);
    setInv((prev) => ({ ...prev, customerName: newCust.name, customerId: newCust.id }));
    setNewCustomerModalOpen(false);
    setCustomerDropdownOpen(false);
    setNewCustomerForm({ name: '', phone: '', notes: '' });

    logAudit({
      actionType: 'create',
      entityType: 'العملاء',
      entityId: newCust.id,
      title: `إضافة عميل جديد: ${newCust.name}`,
      details: `الهاتف: ${newCust.phone || '--'} | الملاحظات: ${newCust.notes || '--'}`,
      targetCollection: 'customers',
    });
    showTimedSuccess(`تمت إضافة الزبون "${newCust.name}" إلى السجل بنجاح!`);
  };

  const openNewCustomerModal = () => {
    setNewCustomerForm({ name: (customerName || '').trim(), phone: '', notes: '' });
    setNewCustomerModalOpen(true);
    setCustomerDropdownOpen(false);
  };

  return {
    customersCount: customers.length,
    customerDropdownRef,
    customerDropdownOpen,
    setCustomerDropdownOpen,
    newCustomerModalOpen,
    setNewCustomerModalOpen,
    newCustomerForm,
    setNewCustomerForm,
    customerSuccessMsg,
    filteredCustomers,
    exactCustomerMatch,
    handleQuickAddCustomer,
    handleSaveDetailedCustomer,
    openNewCustomerModal,
  };
}
