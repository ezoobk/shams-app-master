import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import { Input } from "../../../components/ui/Field";
import { normalizeSearchText } from "../../../utils/searchText";
import { formatCurrency } from "../../../utils/formatters";
import type { SellableProduct } from "../posCart";

/** Ready, unsold products from work orders, by serial number. */
export const PosProductPicker: React.FC<{
  products: SellableProduct[];
  onPick: (p: SellableProduct) => void;
  onClose: () => void;
}> = ({ products, onPick, onClose }) => {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = normalizeSearchText(query);
    return q
      ? products.filter((p) =>
          normalizeSearchText(`${p.desc} ${p.serialNumber} ${p.woId}`).includes(
            q,
          ),
        )
      : products;
  }, [products, query]);

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title="منتج جاهز"
      description="المنتجات المكتملة غير المباعة من أوامر التصنيع."
    >
      <div className="relative mb-3">
        <Search
          className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3"
          aria-hidden="true"
        />
        <Input
          autoFocus
          aria-label="بحث بالوصف أو الرقم التسلسلي"
          placeholder="بحث بالوصف أو الرقم التسلسلي…"
          className="ps-9"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-ink-muted text-center py-6">
          لا توجد منتجات جاهزة مطابقة.
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle max-h-[60vh] overflow-y-auto">
          {shown.map((p) => (
            <li key={p.serialNumber}>
              <button
                type="button"
                onClick={() => onPick(p)}
                className="w-full flex items-center justify-between gap-3 px-2 py-2.5 text-start hover:bg-brand-soft/40 rounded-control"
              >
                <span className="min-w-0">
                  <span className="block font-semibold text-ink truncate">
                    {p.desc || p.serialNumber}
                  </span>
                  <span className="block text-xs text-ink-muted tabular-nums">
                    {p.serialNumber} · {p.woId}
                    {p.available !== undefined && ` · المتاح ${p.available}`}
                  </span>
                </span>
                <span className="font-bold tabular-nums text-ink shrink-0">
                  {formatCurrency(p.sellPrice)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};
