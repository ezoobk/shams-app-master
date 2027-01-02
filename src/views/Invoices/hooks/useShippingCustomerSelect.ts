import { useState, useMemo, useEffect, useRef } from 'react';
import type { CollectionSetter } from '../../../hooks/useDatabaseCollection';
import { logAudit } from '../../../context/AuditLogContext';
import { useToast } from '../../../context/ToastContext';
import { cleanPhone, isPartyPhone, PARTY_PHONE_ERROR } from '../../../config/phoneNumbers';
import { formatShippingOrderId } from '../services/shippingOrderService';
import type { Customer, ShippingOrder, NewShippingCustomerForm } from '../types';

export interface UseShippingCustomerSelectProps {
  customers: Customer[];
  setCustomers: CollectionSetter<Customer>;
  editingShippingOrder: ShippingOrder | null;
  setEditingShippingOrder: React.Dispatch<React.SetStateAction<ShippingOrder | null>>;
}

export function useShippingCustomerSelect({
  customers,
  setCustomers,
  editingShippingOrder,
  setEditingShippingOrder,
}: UseShippingCustomerSelectProps) {
  const toast = useToast();
  const [shippingCustomerDropdownOpen, setShippingCustomerDropdownOpen] = useState(false);
  const [newShippingCustomerModalOpen, setNewShippingCustomerModalOpen] = useState(false);
  const [newShippingCustomerForm, setNewShippingCustomerForm] = useState<NewShippingCustomerForm>({
    name: '',
    phone: '',
    notes: '',
  });
  const [shippingCustomerSuccessMsg, setShippingCustomerSuccessMsg] = useState('');
  const shippingCustomerDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        shippingCustomerDropdownRef.current &&
        !shippingCustomerDropdownRef.current.contains(e.target as Node)
      ) {
        setShippingCustomerDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredShippingCustomers = useMemo(() => {
    const q = (editingShippingOrder?.customerName || '').trim().toLowerCase();
    if (!q) return (customers || []).slice(0, 10);
    return (customers || [])
      .filter(
        (c) =>
          (c.name && c.name.toLowerCase().includes(q)) ||
          (c.phone && c.phone.includes(q))
      )
      .slice(0, 10);
  }, [customers, editingShippingOrder?.customerName]);

  const exactShippingCustomerMatch = useMemo(() => {
    const q = (editingShippingOrder?.customerName || '').trim().toLowerCase();
    if (!q) return null;
    return (customers || []).find((c) => c.name && c.name.trim().toLowerCase() === q) || null;
  }, [customers, editingShippingOrder?.customerName]);

  const handleSelectShippingCustomer = (customerName: string) => {
    setEditingShippingOrder((prev) => {
      if (!prev) return prev;
      const newId = formatShippingOrderId(prev.id, customerName, prev.date);
      return {
        ...prev,
        id: newId,
        customerName,
        items: (prev.items || []).map((it) => ({ ...it, customerName })),
      };
    });
    setShippingCustomerDropdownOpen(false);
  };

  const handleQuickAddShippingCustomer = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const existing = (customers || []).find(
      (c) => c.name && c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      handleSelectShippingCustomer(existing.name);
      return;
    }

    const newCust: Customer = {
      id: `C${Date.now()}`,
      name: trimmed,
      phone: '',
      notes: '',
    };

    const saved = await setCustomers((prev) => [newCust, ...(prev || [])]);
    if (!saved.success) return;

    handleSelectShippingCustomer(newCust.name);

    logAudit({
      actionType: 'create',
      entityType: 'العملاء',
      entityId: newCust.id,
      title: `إضافة عميل جديد: ${newCust.name}`,
      details: 'تمت الإضافة السريعة من أمر النقل المخصص',
      targetCollection: 'customers',
    });

    setShippingCustomerSuccessMsg(`تمت إضافة الزبون "${newCust.name}" بنجاح!`);
    setTimeout(() => setShippingCustomerSuccessMsg(''), 3000);
  };

  const handleSaveDetailedShippingCustomer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newShippingCustomerForm.name.trim();
    if (!trimmed) {
      toast.warning('الرجاء إدخال اسم العميل');
      return;
    }

    if (!isPartyPhone(newShippingCustomerForm.phone)) {
      toast.error(PARTY_PHONE_ERROR);
      return;
    }

    const newCust: Customer = {
      id: `C${Date.now()}`,
      name: trimmed,
      phone: cleanPhone(newShippingCustomerForm.phone),
      notes: newShippingCustomerForm.notes.trim(),
    };

    const saved = await setCustomers((prev) => [newCust, ...(prev || [])]);
    if (!saved.success) return;

    handleSelectShippingCustomer(newCust.name);
    setNewShippingCustomerModalOpen(false);
    setShippingCustomerDropdownOpen(false);
    setNewShippingCustomerForm({ name: '', phone: '', notes: '' });

    logAudit({
      actionType: 'create',
      entityType: 'العملاء',
      entityId: newCust.id,
      title: `إضافة عميل جديد: ${newCust.name}`,
      details: `الهاتف: ${newCust.phone || '--'} | الملاحظات: ${newCust.notes || '--'}`,
      targetCollection: 'customers',
    });

    setShippingCustomerSuccessMsg(`تمت إضافة الزبون "${newCust.name}" بنجاح!`);
    setTimeout(() => setShippingCustomerSuccessMsg(''), 3000);
  };

  return {
    shippingCustomerDropdownOpen,
    setShippingCustomerDropdownOpen,
    newShippingCustomerModalOpen,
    setNewShippingCustomerModalOpen,
    newShippingCustomerForm,
    setNewShippingCustomerForm,
    shippingCustomerSuccessMsg,
    shippingCustomerDropdownRef,
    filteredShippingCustomers,
    exactShippingCustomerMatch,
    handleSelectShippingCustomer,
    handleQuickAddShippingCustomer,
    handleSaveDetailedShippingCustomer,
  };
}
