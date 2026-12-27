import React, { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import { IconButton } from "../../../components/ui/Button";
import { ReturnInvoiceDialog } from "../../../components/payments";
import { useSubscription } from "../../../context/SubscriptionContext";
import { useAuth } from "../../../context/AuthContext";
import type { ReturnableInvoice } from "../../../config/salesReturn";
import { getPosDaySummary } from "../../../api/posApi";
import { Button } from "../../../components/ui/Button";
import { Field, Input } from "../../../components/ui/Field";
import { Modal } from "../../../components/ui/Modal";
import {
  POS_PAYMENT_METHOD_LABELS,
  type PosDaySummary,
} from "../../../config/posSale";
import { formatCurrency } from "../../../utils/formatters";
import { localDateISO } from "../../../utils/localDate";

const Row: React.FC<{
  label: React.ReactNode;
  value: React.ReactNode;
  strong?: boolean;
}> = ({ label, value, strong }) => (
  <div
    className={`flex justify-between gap-3 py-1.5 text-ink ${strong ? "font-bold" : ""}`}
  >
    <dt className={strong ? "" : "text-ink-muted"}>{label}</dt>
    <dd className="tabular-nums">{value}</dd>
  </div>
);

/** A day's quick sales, today first, for matching the till or reviewing an earlier day. */
export const PosDaySummaryModal: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const today = localDateISO();
  const [date, setDate] = useState(today);
  const isToday = date === today;
  const latest = useRef(0);
  const [data, setData] = useState<PosDaySummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [returning, setReturning] = useState<ReturnableInvoice | null>(null);
  const { hasPermission } = useAuth();
  const { hasFeature } = useSubscription();
  const canReturn =
    hasFeature("sales_returns") && (hasPermission("pos", "return") || hasPermission("invoices", "return"));

  const load = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    const res = await getPosDaySummary(date);
    if (request !== latest.current) return; // another day was picked meanwhile
    setLoading(false);
    if (!res.success || !res.data) {
      setError(res.error || "تعذر تحميل الملخص.");
      setData(null);
    } else if (res.data.date !== date) {
      // A server that predates the date choice always answers with its own today.
      setError("تعذر عرض هذا اليوم. حدّث الخادم ثم أعد المحاولة.");
      setData(null);
    } else {
      setError("");
      setData(res.data);
    }
  }, [date]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isToday ? "ملخص اليوم" : "ملخص يوم سابق"}
      description={data ? `مبيعات البيع السريع ليوم ${data.date}` : undefined}
      footer={
        <>
          <Button
            variant="secondary"
            icon={RotateCcw}
            loading={loading}
            onClick={() => void load()}
          >
            تحديث
          </Button>
          <Button onClick={onClose}>إغلاق</Button>
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-2 mb-4">
        <Field label="اليوم" className="flex-1 min-w-40">
          {({ id }) => (
            <Input
              id={id}
              type="date"
              max={today}
              value={date}
              onChange={(e) => {
                const day = e.target.value;
                if (day && day <= today) setDate(day);
              }}
            />
          )}
        </Field>
        {!isToday && (
          <Button variant="ghost" onClick={() => setDate(today)}>
            العودة إلى اليوم
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger-ink mb-3">
          {error}
        </p>
      )}
      {!data && loading && (
        <p className="text-sm text-ink-muted py-6 text-center">جارٍ التحميل…</p>
      )}
      {data && data.count === 0 && data.returns.count === 0 && (
        <p className="text-sm text-ink-muted py-6 text-center">
          {isToday ? "لا توجد مبيعات اليوم." : "لا توجد مبيعات في هذا اليوم."}
        </p>
      )}
      {data && (data.count > 0 || data.returns.count > 0) && (
        <div className="space-y-4 text-sm">
          <dl className="divide-y divide-border-subtle">
            <Row label="عدد المبيعات" value={data.count} />
            <Row
              strong
              label="الإجمالي"
              value={formatCurrency(data.netTotal)}
            />
            <Row label="المقبوض" value={formatCurrency(data.paid)} />
            {data.onAccount > 0 && (
              <Row
                label="الباقي على الحساب"
                value={formatCurrency(data.onAccount)}
              />
            )}
            {data.returns.count > 0 && (
              <>
                <Row
                  label={`${isToday ? "المرتجعات اليوم" : "المرتجعات"} (${data.returns.count})`}
                  value={formatCurrency(data.returns.netTotal)}
                />
                {data.returns.refunded > 0 && (
                  <Row
                    label="المردود للزبائن من الصندوق"
                    value={formatCurrency(data.returns.refunded)}
                  />
                )}
              </>
            )}
          </dl>
          <p className="text-xs text-ink-muted">
            طرق الدفع تُظهر ما يجب أن يكون في الصندوق: المقبوض في اليوم ناقص ما رُدّ
            للزبائن.
          </p>
          {data.byMethod.length > 0 && (
            <section>
              <h3 className="font-bold text-ink mb-1">حسب طريقة الدفع</h3>
              <dl className="divide-y divide-border-subtle">
                {data.byMethod.map((m) => (
                  <Row
                    key={m.method}
                    label={POS_PAYMENT_METHOD_LABELS[m.method] ?? m.method}
                    value={formatCurrency(m.amount)}
                  />
                ))}
              </dl>
            </section>
          )}
          {data.byCashier.length > 0 && (
          <section>
            <h3 className="font-bold text-ink mb-1">حسب الكاشير</h3>
            <dl className="divide-y divide-border-subtle">
              {data.byCashier.map((c, i) => (
                <Row
                  key={i}
                  label={`${c.name} (${c.count})`}
                  value={formatCurrency(c.netTotal)}
                />
              ))}
            </dl>
          </section>
          )}
          {data.sales.length > 0 && (
            <section>
              <h3 className="font-bold text-ink mb-1">
                {isToday ? "مبيعات اليوم" : "المبيعات"}
              </h3>
              <ul className="divide-y divide-border-subtle">
                {data.sales.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 py-1.5">
                    <span className="tabular-nums text-ink-muted">{s.time}</span>
                    <span className="flex-1 min-w-0 truncate">
                      <bdi>{s.id}</bdi> · {s.customerName}
                    </span>
                    <span className="tabular-nums">{formatCurrency(s.netTotal)}</span>
                    {canReturn && (
                      <IconButton
                        icon={Undo2}
                        size="sm"
                        label={`استرجاع ${s.id}`}
                        className="text-warning-ink hover:bg-warning-soft hover:text-warning-ink"
                        onClick={() =>
                          setReturning({
                            id: s.id,
                            customerName: s.customerName,
                            customerId: s.customerId,
                            netTotal: s.netTotal,
                            paidAmount: s.paid,
                            items: s.products,
                          })
                        }
                      />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      {returning && (
        <ReturnInvoiceDialog
          invoice={returning}
          onClose={() => setReturning(null)}
          onReturned={() => void load()}
        />
      )}
    </Modal>
  );
};
