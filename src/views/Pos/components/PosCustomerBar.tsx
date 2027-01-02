import React, { useState } from "react";
import { UserPlus, UserRound, X } from "lucide-react";
import { CustomerSelect } from "../../../components/ui/CustomerSelect";
import { Input } from "../../../components/ui/Field";
import { Button, IconButton } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { findDuplicateParty } from "../../../config/partyNames";
import { cleanPhone, isPartyPhone, PARTY_PHONE_ERROR } from "../../../config/phoneNumbers";
import { POS_CASH_CUSTOMER_NAME } from "../../../config/posSale";
import { useAuth } from "../../../context/AuthContext";
import { useCustomers } from "../../../context/CustomersContext";
import { useToast } from "../../../context/ToastContext";
import { NewCustomerModal } from "../../Invoices/InvoiceEditor/components/NewCustomerModal";
import type { PosSaleState } from "../hooks/usePosSale";

const EMPTY_FORM = { name: "", phone: "", notes: "" };

/** Cash customer by default (name and phone for the receipt only), or a registered customer. */
export const PosCustomerBar: React.FC<{ pos: PosSaleState }> = ({ pos }) => {
  const { hasPermission } = useAuth();
  const { customers, setCustomers } = useCustomers();
  const toast = useToast();
  const [form, setForm] = useState<typeof EMPTY_FORM | null>(null);
  const [saving, setSaving] = useState(false);

  const saveCustomer = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const name = form?.name.trim();
    if (!form || !name || saving) return;
    const duplicate = findDuplicateParty(name, customers);
    if (duplicate) {
      toast.warning(`«${duplicate.name}» مسجّل من قبل، فتم اختياره.`);
      pos.setCustomerId(duplicate.id);
      setForm(null);
      return;
    }
    if (!isPartyPhone(form.phone)) {
      toast.error(PARTY_PHONE_ERROR);
      return;
    }
    const added = {
      id: `C${Date.now()}`,
      name,
      phone: cleanPhone(form.phone),
      notes: form.notes.trim(),
    };
    setSaving(true);
    // Chosen only once saved: the sale refers to the customer's record on the server.
    const res = await setCustomers((prev) => [added, ...prev], {
      optimistic: false,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error || "تعذر حفظ العميل.");
      return;
    }
    pos.setCustomerId(added.id);
    setForm(null);
  };

  return (
    <div data-guide="pos-customer" className="flex flex-wrap items-center gap-2 bg-surface-card border border-border-subtle rounded-card shadow-card px-3 py-2">
      <UserRound
        className="w-5 h-5 text-brand-primary shrink-0"
        aria-hidden="true"
      />
      <span className="text-sm font-semibold text-ink">العميل:</span>
      {pos.isCash ? (
        <>
          <Badge tone="brand">{POS_CASH_CUSTOMER_NAME}</Badge>
          <Input
            aria-label="اسم الزبون للإيصال (اختياري)"
            placeholder="الاسم للإيصال (اختياري)"
            className="w-40 text-sm"
            value={pos.cashName}
            onChange={(e) => pos.setCashName(e.target.value)}
          />
          <Input
            aria-label="هاتف الزبون للإيصال (اختياري)"
            placeholder="الهاتف (اختياري)"
            inputMode="tel"
            dir="ltr"
            invalid={!isPartyPhone(pos.cashPhone) && !/^\d*$/.test(pos.cashPhone)}
            className="w-36 text-sm"
            value={pos.cashPhone}
            onChange={(e) => pos.setCashPhone(e.target.value)}
          />
          <span className="text-xs text-ink-muted">أو عميل مسجّل:</span>
        </>
      ) : (
        <IconButton
          icon={X}
          label="العودة إلى عميل نقدي"
          size="sm"
          onClick={() => pos.setCustomerId("")}
        />
      )}
      <div className="flex-1 min-w-[220px] max-w-md">
        <CustomerSelect value={pos.customerId} onChange={pos.setCustomerId} />
      </div>
      {pos.isCash && hasPermission("customers", "create") && (
        <Button
          size="sm"
          variant="soft"
          icon={UserPlus}
          onClick={() =>
            setForm({ ...EMPTY_FORM, name: pos.cashName, phone: pos.cashPhone })
          }
        >
          عميل جديد
        </Button>
      )}
      {pos.customer?.phone && (
        <bdi className="text-xs text-ink-muted tabular-nums">
          {pos.customer.phone}
        </bdi>
      )}
      {form && (
        <NewCustomerModal
          form={form}
          onChangeForm={setForm}
          onSubmit={(e) => void saveCustomer(e)}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
};
