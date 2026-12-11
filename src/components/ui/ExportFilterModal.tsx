import React, { useState } from 'react';
import { Download, Calendar, Hash } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { Field, Input } from './Field';

export interface ExportFilters {
  dateFrom: string;
  dateTo: string;
  refIdFrom?: string;
  refIdTo?: string;
  workOrderId?: string;
}

interface ExportFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (filters: ExportFilters) => void;
  title: string;
  showRefId?: boolean;
  showWorkOrderId?: boolean;
}

export const ExportFilterModal = ({
  isOpen,
  onClose,
  onExport,
  title,
  showRefId = false,
  showWorkOrderId = false,
}: ExportFilterModalProps) => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [refIdFrom, setRefIdFrom] = useState('');
  const [refIdTo, setRefIdTo] = useState('');
  const [workOrderId, setWorkOrderId] = useState('');

  if (!isOpen) return null;

  const handleExport = () => {
    onExport({ dateFrom, dateTo, refIdFrom, refIdTo, workOrderId });
    onClose();
  };

  const handleReset = () => {
    setDateFrom('');
    setDateTo('');
    setRefIdFrom('');
    setRefIdTo('');
    setWorkOrderId('');
  };

  const hasFilters = dateFrom || dateTo || refIdFrom || refIdTo || workOrderId;

  const group = (icon: typeof Calendar, label: string, optional: boolean, children: React.ReactNode) => {
    const Icon = icon;
    return (
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Icon className="w-4 h-4 text-brand-ink" aria-hidden="true" />
          {label}
          {optional && <span className="text-xs font-normal text-ink-muted">(اختياري)</span>}
        </h3>
        {children}
      </section>
    );
  };
  const textField = (label: string, placeholder: string, value: string, set: (v: string) => void) => (
    <Field label={label}>
      {({ id }) => (
        <Input
          id={id}
          type="text"
          dir="ltr"
          className="font-mono text-end"
          placeholder={placeholder}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </Field>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <Download className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          {title}
        </span>
      }
      description="حدد النطاق المطلوب تصديره (اتركها فارغة لتصدير الكل)"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Button variant="ghost" onClick={handleReset} disabled={!hasFilters}>
            مسح الفلاتر
          </Button>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              إلغاء
            </Button>
            <Button icon={Download} onClick={handleExport}>
              تصدير Excel
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {group(
          Calendar,
          'نطاق التاريخ',
          false,
          <div className="grid grid-cols-2 gap-3">
            <Field label="من تاريخ">
              {({ id }) => <Input id={id} type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />}
            </Field>
            <Field label="إلى تاريخ">
              {({ id }) => <Input id={id} type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />}
            </Field>
          </div>,
        )}
        {showRefId &&
          group(
            Hash,
            'نطاق الرقم الإشاري',
            true,
            <div className="grid grid-cols-2 gap-3">
              {textField('من الرقم', 'مثال: INV-001', refIdFrom, setRefIdFrom)}
              {textField('إلى الرقم', 'مثال: INV-100', refIdTo, setRefIdTo)}
            </div>,
          )}
        {showWorkOrderId &&
          group(
            Hash,
            'رقم أمر العمل',
            true,
            textField('رقم أمر العمل (جزئي أو كامل)', 'مثال: WO-2026-001', workOrderId, setWorkOrderId),
          )}
      </div>
    </Modal>
  );
};
