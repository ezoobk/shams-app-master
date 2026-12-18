import React from "react";
import { Field, Input, Select, Textarea } from "../../../components/ui/Field";
import {
  POS_PAYMENT_METHOD_LABELS,
  POS_PAYMENT_METHODS,
  type PosPaymentMethod,
  type PosSettings,
} from "../../../config/posSale";

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onChange: (value: T) => void;
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: ChoiceProps<T>) {
  return (
    <Field label={label}>
      {({ id }) => (
        <Select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
        >
          {options.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

const numberOrNull = (text: string): number | null =>
  text.trim() === "" || !Number.isFinite(Number(text)) ? null : Number(text);

/** Settings of one layout: where things sit, how to pay, the limits a cashier sells under, and the receipt. */
export const PosSettingsForm: React.FC<{
  settings: PosSettings;
  onChange: (patch: Partial<PosSettings>) => void;
}> = ({ settings: s, onChange }) => {
  const toggleMethod = (m: PosPaymentMethod, on: boolean) => {
    const paymentMethods = POS_PAYMENT_METHODS.filter((x) =>
      x === m ? on : s.paymentMethods.includes(x),
    );
    if (paymentMethods.length === 0) return;
    onChange({
      paymentMethods,
      defaultPaymentMethod: paymentMethods.includes(s.defaultPaymentMethod)
        ? s.defaultPaymentMethod
        : paymentMethods[0],
    });
  };
  const heading = "font-bold text-ink text-sm";

  return (
    <div className="space-y-5">
      <section className="space-y-3" aria-label="الشكل">
        <h3 className={heading}>الشكل</h3>
        <div className="grid grid-cols-2 gap-3">
          <Choice
            label="مكان السلة"
            value={s.cartSide}
            options={[
              ["end", "يسار"],
              ["start", "يمين"],
            ]}
            onChange={(cartSide) => onChange({ cartSide })}
          />
          <Choice
            label="الدفع"
            value={s.paymentPlacement}
            options={[
              ["panel", "تحت السلة"],
              ["dialog", "في نافذة"],
            ]}
            onChange={(paymentPlacement) => onChange({ paymentPlacement })}
          />
          <Choice
            label="حجم الأزرار"
            value={s.buttonSize}
            options={[
              ["sm", "صغير"],
              ["md", "متوسط"],
              ["lg", "كبير"],
            ]}
            onChange={(buttonSize) => onChange({ buttonSize })}
          />
          <Choice
            label="أقصى أعمدة"
            value={String(s.columns)}
            options={[2, 3, 4, 5, 6, 7, 8].map(
              (n) => [String(n), String(n)] as const,
            )}
            onChange={(v) => onChange({ columns: Number(v) })}
          />
        </div>
      </section>

      <section className="space-y-3" aria-label="الدفع">
        <h3 className={heading}>الدفع</h3>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {POS_PAYMENT_METHODS.map((m) => {
            const on = s.paymentMethods.includes(m);
            return (
              <label
                key={m}
                className="flex items-center gap-1.5 text-sm text-ink cursor-pointer"
              >
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-brand-primary"
                  checked={on}
                  disabled={on && s.paymentMethods.length === 1}
                  onChange={(e) => toggleMethod(m, e.target.checked)}
                />
                {POS_PAYMENT_METHOD_LABELS[m]}
              </label>
            );
          })}
        </div>
        <Choice
          label="الطريقة الافتراضية"
          value={s.defaultPaymentMethod}
          options={s.paymentMethods.map(
            (m) => [m, POS_PAYMENT_METHOD_LABELS[m]] as const,
          )}
          onChange={(defaultPaymentMethod) => onChange({ defaultPaymentMethod })}
        />
        <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
          <input
            type="checkbox"
            className="w-4 h-4 accent-brand-primary"
            checked={s.allowCredit}
            onChange={(e) => onChange({ allowCredit: e.target.checked })}
          />
          السماح بالبيع على الحساب للعملاء المسجّلين
        </label>
      </section>

      <section className="space-y-3" aria-label="الحدود">
        <h3 className={heading}>الحدود</h3>
        <Field
          label="أقصى خصم بلا صلاحية (%)"
          hint="من يملك صلاحية «خصم فوق الحد» لا يتقيد به"
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="number"
              min={0}
              max={100}
              step="any"
              value={s.maxDiscountPercent || ""}
              placeholder="0"
              onChange={(e) =>
                onChange({
                  maxDiscountPercent: Math.min(
                    100,
                    Math.max(0, numberOrNull(e.target.value) ?? 0),
                  ),
                })
              }
            />
          )}
        </Field>
        <Field
          label="إلزام عميل مسجّل فوق مبلغ"
          hint="اتركه فارغاً لعدم الإلزام"
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="number"
              min={0}
              step="any"
              value={s.requireCustomerAbove ?? ""}
              onChange={(e) =>
                onChange({ requireCustomerAbove: numberOrNull(e.target.value) })
              }
            />
          )}
        </Field>
      </section>

      <section className="space-y-3" aria-label="الإيصال">
        <h3 className={heading}>الإيصال وبعد البيع</h3>
        <div className="grid grid-cols-2 gap-3">
          <Choice
            label="طباعة الإيصال"
            value={s.receiptPrint}
            options={[
              ["ask", "بزر بعد البيع"],
              ["auto", "تلقائية"],
              ["off", "بدون"],
            ]}
            onChange={(receiptPrint) => onChange({ receiptPrint })}
          />
          <Choice
            label="المقاس"
            value={s.receiptFormat}
            options={[
              ["thermal_80mm", "حراري 80 مم"],
              ["a4", "A4"],
            ]}
            onChange={(receiptFormat) => onChange({ receiptFormat })}
          />
        </div>
        <Field label="نص أسفل الإيصال">
          {({ id }) => (
            <Textarea
              id={id}
              rows={2}
              maxLength={300}
              placeholder="مثال: البضاعة المباعة تُستبدل خلال 3 أيام"
              value={s.receiptFooter}
              onChange={(e) => onChange({ receiptFooter: e.target.value })}
            />
          )}
        </Field>
        <Choice
          label="بعد إتمام البيع"
          value={s.afterSale}
          options={[
            ["new", "بيع جديد مباشرة"],
            ["stay", "البقاء على الإيصال"],
          ]}
          onChange={(afterSale) => onChange({ afterSale })}
        />
      </section>
    </div>
  );
};
