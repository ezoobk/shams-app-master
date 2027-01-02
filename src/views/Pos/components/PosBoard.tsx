import React, { useMemo, useState } from "react";
import { Boxes, PenLine, Search } from "lucide-react";
import { Input } from "../../../components/ui/Field";
import { materialByCode } from "../../../config/barcode";
import { normalizePriceTiers } from "../../../config/linePricing";
import type { PosButton } from "../../../config/posSale";
import { normalizeSearchText } from "../../../utils/searchText";
import { formatCurrency } from "../../../utils/formatters";
import { useInventory } from "../../../context/InventoryContext";
import { AvailableNote } from "../../Inventory/StockBadge";
import type { PosSaleState } from "../hooks/usePosSale";
import { customLine, materialLine, productLine } from "../posCart";
import { boardGridStyle, tileClass, tileColorStyle } from "../posTile";
import { PosProductPicker } from "./PosProductPicker";

/** Pages of buttons the company arranged (or the default board), plus search over every material and product. */
export const PosBoard: React.FC<{ pos: PosSaleState; compact: boolean }> = ({
  pos,
  compact,
}) => {
  const [pageId, setPageId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const { availableOf } = useInventory();
  const page = pos.pages.find((p) => p.id === pageId) ?? pos.pages[0];
  const columns = compact
    ? Math.min(pos.settings.columns, 3)
    : pos.settings.columns;
  const gridStyle = boardGridStyle(pos.settings.buttonSize, columns);

  const matById = useMemo(
    () => new Map(pos.materials.map((m) => [String(m.id), m])),
    [pos.materials],
  );

  const results = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) return null;
    const hit = (...texts: Array<string | undefined | null>) =>
      texts.some((t) => t && normalizeSearchText(t).includes(q));
    return {
      materials: pos.materials
        .filter((m) => hit(m.name, m.shortName, m.code, m.barcode))
        .slice(0, 24),
      products: pos.products
        .filter((p) => hit(p.desc, p.serialNumber))
        .slice(0, 12),
    };
  }, [query, pos.materials, pos.products]);

  const priceOf = (b: PosButton): number | null => {
    if (b.kind === "fixed") return Number(b.price) || 0;
    if (b.kind !== "material") return null;
    const mat = matById.get(String(b.refId));
    if (!mat) return null;
    const tiers = normalizePriceTiers(mat.priceTiers);
    const tier = (b.tier && tiers.find((t) => t.name === b.tier)) || tiers[0];
    return tier ? tier.price : Number(mat.defaultPrice) || 0;
  };

  const press = (b: PosButton) => {
    if (b.kind === "material") {
      const mat = matById.get(String(b.refId));
      if (mat) pos.addLine(materialLine(mat, b.tier));
    } else if (b.kind === "product") {
      setPickerOpen(true);
    } else if (b.kind === "fixed") {
      pos.addLine(customLine(b.label, Number(b.price) || 0, b.unit || "بند"));
    } else {
      pos.addLine(customLine());
    }
  };

  // Enter takes the first hit, so a code typed by a barcode reader sells without touching the mouse.
  const takeFirst = () => {
    if (!results) return;
    const scanned = materialByCode(query, pos.materials);
    if (scanned) {
      pos.addLine(materialLine(scanned));
      setQuery("");
      return;
    }
    const q = normalizeSearchText(query);
    const product =
      results.products.find((p) => normalizeSearchText(p.serialNumber) === q) ??
      (results.materials.length === 0 ? results.products[0] : undefined);
    if (product) pos.addLine(productLine(product));
    else if (results.materials[0])
      pos.addLine(materialLine(results.materials[0]));
    else return;
    setQuery("");
  };

  const tile = tileClass(pos.settings.buttonSize);

  return (
    <div data-guide="pos-board" className="flex flex-col gap-3 min-w-0">
      <div className="relative">
        <Search
          className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3"
          aria-hidden="true"
        />
        <Input
          id="pos-search"
          aria-label="بحث في المواد والمنتجات الجاهزة"
          placeholder="ابحث بالاسم، أو امسح الباركود…"
          className="ps-9"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              takeFirst();
            } else if (e.key === "Escape") setQuery("");
          }}
        />
      </div>

      {results ? (
        <div className="space-y-3">
          {results.materials.length === 0 && results.products.length === 0 && (
            <p className="text-sm text-ink-muted text-center py-6">
              لا توجد نتائج.
            </p>
          )}
          <div className="grid gap-2" style={gridStyle}>
            {results.materials.map((m) => (
              <button
                key={`m${m.id}`}
                type="button"
                className={tile}
                onClick={() => pos.addLine(materialLine(m))}
              >
                <span className="line-clamp-2">{m.name}</span>
                <span className="text-xs text-ink-muted tabular-nums">
                  {formatCurrency(
                    normalizePriceTiers(m.priceTiers)[0]?.price ??
                      (Number(m.defaultPrice) || 0),
                  )}{" "}
                  / {m.unit || "قطعة"}
                </span>
                <AvailableNote
                  available={availableOf(m.id, pos.warehouseId)}
                  unit={m.unit}
                  className="text-xs"
                />
              </button>
            ))}
            {results.products.map((p) => (
              <button
                key={`p${p.serialNumber}`}
                type="button"
                className={tile}
                onClick={() => pos.addLine(productLine(p))}
              >
                <span className="line-clamp-2">{p.desc || p.serialNumber}</span>
                <span className="text-xs text-ink-muted tabular-nums">
                  {p.serialNumber} · {formatCurrency(p.sellPrice)}
                  {p.available !== undefined && ` · المتاح ${p.available}`}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {pos.pages.length > 1 && (
            <div
              className="flex flex-wrap gap-1.5"
              role="tablist"
              aria-label="صفحات الأزرار"
            >
              {pos.pages.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={p.id === page?.id}
                  onClick={() => setPageId(p.id)}
                  className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition-colors ${
                    p.id === page?.id
                      ? "bg-brand-primary text-white border-brand-primary"
                      : "bg-surface-card text-ink border-border-subtle hover:border-brand-primary"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-2" style={gridStyle}>
            {(page?.buttons ?? []).map((b) => {
              const missing =
                b.kind === "material" && !matById.has(String(b.refId));
              const price = priceOf(b);
              const noProducts =
                b.kind === "product" && pos.products.length === 0;
              return (
                <button
                  key={b.id}
                  type="button"
                  className={tile}
                  disabled={missing || noProducts}
                  title={
                    missing
                      ? "المادة موقوفة أو لم تعد موجودة"
                      : noProducts
                        ? "لا توجد منتجات جاهزة غير مباعة"
                        : undefined
                  }
                  style={tileColorStyle(b.color)}
                  onClick={() => press(b)}
                >
                  <span className="flex items-start gap-1.5 line-clamp-2">
                    {b.kind === "product" && (
                      <Boxes
                        className="w-4 h-4 shrink-0 text-brand-primary"
                        aria-hidden="true"
                      />
                    )}
                    {b.kind === "custom" && (
                      <PenLine
                        className="w-4 h-4 shrink-0 text-brand-primary"
                        aria-hidden="true"
                      />
                    )}
                    {b.label}
                  </span>
                  {b.showPrice !== false &&
                    price !== null &&
                    (b.kind !== "fixed" || price > 0) && (
                    <span className="text-xs text-ink-muted tabular-nums">
                      {formatCurrency(price)}
                    </span>
                  )}
                  {b.kind === "material" && !missing && (
                    <AvailableNote
                      available={availableOf(b.refId, pos.warehouseId)}
                      unit={matById.get(String(b.refId))?.unit}
                      className="text-xs"
                    />
                  )}
                  {b.kind === "product" && (
                    <span className="text-xs text-ink-muted tabular-nums">
                      {pos.products.length} جاهز
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}

      {pickerOpen && (
        <PosProductPicker
          products={pos.products}
          onPick={(p) => {
            pos.addLine(productLine(p));
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
};
