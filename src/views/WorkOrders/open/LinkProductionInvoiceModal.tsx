import React, { useMemo, useState } from 'react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Field';
import type { Invoice } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { normalizeSearchText } from '../../../utils/searchText';

export interface LinkProductionInvoiceModalProps {
  invoices: Invoice[];
  /** Returns why the link failed, or null. */
  onLink: (invoice: Invoice) => Promise<string | null>;
  onClose: () => void;
}

const SHOWN = 50;

/** Picks a production invoice that belongs to no order, such as one unlinked by mistake. */
export const LinkProductionInvoiceModal: React.FC<LinkProductionInvoiceModalProps> = ({ invoices, onLink, onClose }) => {
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const matches = useMemo(() => {
    const q = normalizeSearchText(search);
    if (!q) return invoices;
    return invoices.filter((i) =>
      [i.id, i.customerName, i.notes, ...i.items.map((it) => it.desc)].some((t) => t && normalizeSearchText(t).includes(q))
    );
  }, [invoices, search]);

  const link = async (invoice: Invoice) => {
    setBusyId(invoice.id);
    setError(null);
    const problem = await onLink(invoice);
    if (problem) {
      setError(problem);
      setBusyId(null);
    }
  };

  return (
    <Modal isOpen onClose={onClose} size="lg" title="ربط فاتورة موجودة" description="فواتير إنتاجية غير مرتبطة بأي أمر عمل.">
      <div className="space-y-3">
        {error && (
          <div role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
            {error}
          </div>
        )}
        <Input
          data-autofocus
          aria-label="بحث في فواتير الإنتاجية"
          placeholder="اسم الفني أو رقم الفاتورة أو رقم الأمر…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {matches.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-muted">لا توجد فاتورة بهذا البحث.</p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-card border border-border-subtle">
            {matches.slice(0, SHOWN).map((inv) => (
              <li key={inv.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-ink">{inv.customerName}</div>
                  <div className="text-xs text-ink-muted break-words">
                    <bdi>{inv.id}</bdi> · {String(inv.date).slice(0, 10)}
                  </div>
                  <div className="text-xs text-ink-muted truncate">{inv.items.map((it) => it.desc).filter(Boolean).join('، ')}</div>
                </div>
                <bdi className="font-mono font-bold">{formatCurrency(inv.netTotal)}</bdi>
                <Button size="sm" variant="soft" loading={busyId === inv.id} disabled={busyId !== null} onClick={() => void link(inv)}>
                  ربط
                </Button>
              </li>
            ))}
          </ul>
        )}
        {matches.length > SHOWN && <p className="text-xs text-ink-muted">تظهر أحدث {SHOWN} فاتورة. اكتب في البحث لتضييق القائمة.</p>}
      </div>
    </Modal>
  );
};
