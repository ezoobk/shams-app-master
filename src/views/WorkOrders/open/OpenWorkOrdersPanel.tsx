import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Search } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Input, Select } from '../../../components/ui/Field';
import { EmptyState } from '../../../components/ui/EmptyState';
import { formatCurrency } from '../../../utils/formatters';
import { listOpenWorkOrders, type OpenWorkOrder } from '../../../api/openWorkOrdersApi';
import { useNavigation } from '../../../context/NavigationContext';
import { OpenWorkOrderEditor } from './OpenWorkOrderEditor';

export interface OpenWorkOrdersPanelProps {
  /** Bumped by the page's «أمر جديد» → «أمر عمل مفتوح» choice to open a blank editor. */
  createRequest: number;
}

type StatusFilter = 'open' | 'closed' | 'all';

/** List of open work orders with their spent / due / paid / remaining, and the editor. */
export const OpenWorkOrdersPanel: React.FC<OpenWorkOrdersPanelProps> = ({ createRequest }) => {
  const [orders, setOrders] = useState<OpenWorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('open');
  const [editing, setEditingState] = useState<OpenWorkOrder | 'new' | null>(null);
  // The order in the editor is kept in the page's navigation state: the print preview replaces the page,
  // and coming back reopens the same order.
  const { navParams, updateNavParams } = useNavigation();
  const rememberedId = navParams.openWorkOrderId;
  const setEditing = useCallback(
    (next: OpenWorkOrder | 'new' | null) => {
      setEditingState(next);
      updateNavParams({ openWorkOrderId: next && next !== 'new' ? next.id : undefined });
    },
    [updateNavParams]
  );

  const load = useCallback(async () => {
    setLoading(true);
    const res = await listOpenWorkOrders();
    setLoading(false);
    if (res.success && res.data) {
      setOrders(res.data);
      setLoadError(null);
    } else {
      setLoadError(res.error || 'تعذر تحميل أوامر العمل.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (createRequest > 0) setEditing('new');
  }, [createRequest, setEditing]);

  useEffect(() => {
    if (!rememberedId || editing) return;
    const found = orders.find((o) => o.id === rememberedId);
    if (found) setEditingState(found);
  }, [rememberedId, orders, editing]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(
      (o) =>
        (status === 'all' || o.status === status) &&
        (!q || [o.id, o.title, o.customerName, o.site].some((v) => v?.toLowerCase().includes(q)))
    );
  }, [orders, search, status]);

  const handleChanged = (saved: OpenWorkOrder | null) => {
    if (!saved) {
      void load();
      return;
    }
    if (rememberedId !== saved.id) updateNavParams({ openWorkOrderId: saved.id });
    setOrders((prev) => {
      const i = prev.findIndex((o) => o.id === saved.id);
      if (i === -1) return [saved, ...prev];
      const next = prev.slice();
      next[i] = saved;
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-ink-muted" aria-hidden="true" />
          <Input
            aria-label="بحث في أوامر العمل المفتوحة"
            placeholder="بحث بالرقم أو العميل أو الموقع…"
            className="ps-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select aria-label="حالة الأمر" className="sm:w-48" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
          <option value="open">المفتوحة</option>
          <option value="closed">المغلقة</option>
          <option value="all">الكل</option>
        </Select>
      </div>

      {loadError && (
        <div role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
          {loadError}
        </div>
      )}

      {!loading && visible.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={orders.length === 0 ? 'لا توجد أوامر عمل مفتوحة بعد' : 'لا توجد نتائج'}
          description={orders.length === 0 ? 'أنشئ أمراً من زر «أمر جديد» ثم اختر «أمر عمل مفتوح».' : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-card border border-border-subtle bg-surface-card shadow-card">
          <table className="w-full text-sm min-w-[860px]">
            <thead className="bg-surface-muted text-ink-muted">
              <tr>
                <th className="p-3 text-right font-medium">الرقم</th>
                <th className="p-3 text-right font-medium">العمل</th>
                <th className="p-3 text-right font-medium">العميل</th>
                <th className="p-3 text-right font-medium">التسليم</th>
                <th className="p-3 text-right font-medium">المصروف</th>
                <th className="p-3 text-right font-medium">المستحق</th>
                <th className="p-3 text-right font-medium">المدفوع</th>
                <th className="p-3 text-right font-medium">المتبقي</th>
                <th className="p-3 text-right font-medium">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {loading && orders.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-ink-muted">
                    جارٍ التحميل…
                  </td>
                </tr>
              )}
              {visible.map((o) => (
                <tr
                  key={o.id}
                  className="border-t border-border-subtle hover:bg-surface-muted cursor-pointer"
                  onClick={() => setEditing(o)}
                >
                  <td className="p-3">
                    <button
                      type="button"
                      className="font-mono text-brand-primary hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditing(o);
                      }}
                    >
                      {o.id}
                    </button>
                  </td>
                  <td className="p-3">
                    <div className="font-semibold text-ink">{o.title}</div>
                    {o.site && <div className="text-xs text-ink-muted">{o.site}</div>}
                  </td>
                  <td className="p-3">{o.customerName}</td>
                  <td className="p-3 whitespace-nowrap">{o.deliveryDate || '—'}</td>
                  <td className="p-3 font-mono dir-ltr text-right">{formatCurrency(o.totals.spent)}</td>
                  <td className="p-3 font-mono dir-ltr text-right font-semibold">{formatCurrency(o.totals.due)}</td>
                  <td className="p-3 font-mono dir-ltr text-right text-success-ink">{formatCurrency(o.totals.paid)}</td>
                  <td className={`p-3 font-mono dir-ltr text-right ${o.totals.remaining < 0 ? 'text-danger-ink' : ''}`}>
                    {formatCurrency(o.totals.remaining)}
                  </td>
                  <td className="p-3">
                    {o.status === 'closed' ? <Badge tone="success">مغلق</Badge> : <Badge tone="brand">مفتوح</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <OpenWorkOrderEditor
          key={editing === 'new' ? 'new' : editing.id}
          order={editing === 'new' ? null : editing}
          orders={orders}
          onClose={() => setEditing(null)}
          onChanged={handleChanged}
        />
      )}
    </div>
  );
};
