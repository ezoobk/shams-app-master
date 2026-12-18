import React, { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Field, Input, Select } from "../../../components/ui/Field";
import { Modal } from "../../../components/ui/Modal";
import { normalizeSearchText } from "../../../components/layout/navItems";
import { normalizePriceTiers } from "../../../config/linePricing";
import { POS_BUTTON_COLORS } from "../../../config/posBoards";
import type { PosButton, PosPage } from "../../../config/posSale";
import type { MasterMaterial } from "../../../types";

const KINDS: Array<{ value: PosButton["kind"]; label: string }> = [
  { value: "material", label: "مادة" },
  { value: "fixed", label: "بند ثابت" },
  { value: "product", label: "منتج جاهز" },
  { value: "custom", label: "بند حر" },
];

export interface PosButtonEditorProps {
  button: PosButton;
  isNew: boolean;
  pages: PosPage[];
  pageId: string;
  materials: ReadonlyArray<MasterMaterial>;
  onSave: (button: PosButton, pageId: string) => void;
  /** Moves the button one place in its page: the way to arrange by keyboard or touch. */
  onMove: (step: -1 | 1) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** One board button: what it sells, how it looks, and where it sits. */
export const PosButtonEditor: React.FC<PosButtonEditorProps> = ({
  button,
  isNew,
  pages,
  pageId,
  materials,
  onSave,
  onMove,
  onDelete,
  onClose,
}) => {
  const [draft, setDraft] = useState<PosButton>(button);
  const [price, setPrice] = useState(button.price ? String(button.price) : "");
  const [targetPage, setTargetPage] = useState(pageId);
  const [query, setQuery] = useState("");
  const patch = (p: Partial<PosButton>) => setDraft((d) => ({ ...d, ...p }));

  const material = materials.find((m) => String(m.id) === String(draft.refId));
  const tiers = normalizePriceTiers(material?.priceTiers);
  const shown = useMemo(() => {
    const q = normalizeSearchText(query);
    const hits = q
      ? materials.filter((m) => normalizeSearchText(m.name).includes(q))
      : [...materials];
    // The chosen material stays in the list whatever the search says.
    return material && !hits.includes(material) ? [material, ...hits] : hits;
  }, [materials, material, query]);

  const changeKind = (kind: PosButton["kind"]) =>
    patch({
      kind,
      refId: null,
      tier: null,
      label:
        kind === "product" ? "منتج جاهز" : kind === "custom" ? "بند حر" : "",
    });

  const chooseMaterial = (id: string) => {
    const mat = materials.find((m) => String(m.id) === id);
    const previousName = material ? material.shortName || material.name : "";
    patch({
      refId: id || null,
      tier: null,
      // A label the user wrote stays; one filled from the last material follows the new one.
      ...(mat && (!draft.label.trim() || draft.label === previousName)
        ? { label: mat.shortName || mat.name }
        : {}),
    });
  };

  const priceNumber = Number(price);
  const error =
    draft.kind === "material" && !material
      ? "اختر المادة."
      : !draft.label.trim()
        ? "اكتب الاسم الظاهر على الزر."
        : draft.kind === "fixed" &&
            price.trim() !== "" &&
            !(Number.isFinite(priceNumber) && priceNumber >= 0)
          ? "السعر غير صالح."
          : null;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (error) return;
    onSave(
      {
        ...draft,
        label: draft.label.trim(),
        price: draft.kind === "fixed" ? priceNumber || 0 : null,
        unit: draft.kind === "fixed" ? draft.unit?.trim() || "بند" : null,
      },
      targetPage,
    );
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isNew ? "زر جديد" : "تعديل الزر"}
      footer={
        <>
          {!isNew && (
            <Button
              variant="danger"
              icon={Trash2}
              className="me-auto"
              onClick={onDelete}
            >
              حذف الزر
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            type="submit"
            form="pos-button-form"
            icon={Check}
            disabled={Boolean(error)}
          >
            {isNew ? "إضافة" : "تطبيق"}
          </Button>
        </>
      }
    >
      <form id="pos-button-form" onSubmit={save} className="space-y-4">
        <div
          className="flex flex-wrap gap-1.5"
          role="radiogroup"
          aria-label="نوع الزر"
        >
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={draft.kind === k.value}
              onClick={() => draft.kind !== k.value && changeKind(k.value)}
              className={`px-3 py-1.5 rounded-control text-sm font-semibold border transition-colors ${
                draft.kind === k.value
                  ? "bg-brand-primary text-white border-brand-primary"
                  : "bg-surface-card text-ink border-border-subtle hover:border-brand-primary"
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        {draft.kind === "material" && (
          <>
            <Field label="المادة" required>
              {({ id }) => (
                <div className="space-y-1.5">
                  {materials.length > 10 && (
                    <Input
                      aria-label="بحث عن مادة"
                      placeholder="بحث عن مادة…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  )}
                  <Select
                    id={id}
                    value={String(draft.refId ?? "")}
                    onChange={(e) => chooseMaterial(e.target.value)}
                  >
                    <option value="">اختر المادة</option>
                    {shown.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.name} ({m.unit || "قطعة"})
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </Field>
            {tiers.length > 0 && (
              <Field label="فئة السعر">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.tier ?? ""}
                    onChange={(e) => patch({ tier: e.target.value || null })}
                  >
                    <option value="">الأولى ({tiers[0].name})</option>
                    {tiers.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
          </>
        )}

        <Field label="الاسم الظاهر على الزر" required>
          {({ id }) => (
            <Input
              id={id}
              maxLength={60}
              value={draft.label}
              onChange={(e) => patch({ label: e.target.value })}
            />
          )}
        </Field>

        {draft.kind === "fixed" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="السعر" hint="اتركه فارغاً ليكتبه الكاشير">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  inputMode="decimal"
                  className="tabular-nums"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              )}
            </Field>
            <Field label="الوحدة">
              {({ id }) => (
                <Input
                  id={id}
                  maxLength={40}
                  placeholder="بند"
                  value={draft.unit ?? ""}
                  onChange={(e) => patch({ unit: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}

        {(draft.kind === "material" || draft.kind === "fixed") && (
          <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 accent-brand-primary"
              checked={draft.showPrice !== false}
              onChange={(e) => patch({ showPrice: e.target.checked })}
            />
            إظهار السعر على الزر
          </label>
        )}

        <div
          className="flex flex-wrap items-center gap-2"
          role="radiogroup"
          aria-label="لون الزر"
        >
          <span className="text-sm font-medium text-ink">اللون</span>
          <button
            type="button"
            role="radio"
            aria-checked={!draft.color}
            onClick={() => patch({ color: null })}
            className={`h-8 px-2 rounded-control border text-xs ${!draft.color ? "border-brand-primary font-bold text-ink" : "border-border-subtle text-ink-muted"}`}
          >
            بلا
          </button>
          {POS_BUTTON_COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={draft.color === c}
              aria-label={`لون ${i + 1}`}
              onClick={() => patch({ color: c })}
              className={`w-8 h-8 rounded-full border-2 ${draft.color === c ? "border-ink" : "border-transparent"}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>

        {!isNew && (
          <div className="flex flex-wrap items-end gap-3 border-t border-border-subtle pt-3">
            {pages.length > 1 && (
              <Field label="الصفحة" className="flex-1 min-w-[10rem]">
                {({ id }) => (
                  <Select
                    id={id}
                    value={targetPage}
                    onChange={(e) => setTargetPage(e.target.value)}
                  >
                    {pages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            <div className="flex gap-1.5">
              <Button variant="soft" icon={ArrowRight} onClick={() => onMove(-1)}>
                تقديم
              </Button>
              <Button variant="soft" iconEnd={ArrowLeft} onClick={() => onMove(1)}>
                تأخير
              </Button>
            </div>
          </div>
        )}
        {error && <p className="text-xs text-ink-muted">{error}</p>}
      </form>
    </Modal>
  );
};
