import { describe, expect, it } from "vitest";
import type { Invoice, MasterMaterial, WorkOrder } from "../src/types";
import {
  addToCart,
  catalogPrice,
  customLine,
  defaultBoardPages,
  materialLine,
  patchLine,
  productLine,
  sellableProducts,
  toSaleLines,
  toSalePayments,
} from "../src/views/Pos/posCart";

const sticker: MasterMaterial = {
  id: "M1",
  name: "ستيكر",
  defaultPrice: 40,
  unit: "م²",
  priceTiers: [
    { name: "عادي", price: 45 },
    { name: "لامع", price: 55 },
  ],
} as MasterMaterial;
const screw: MasterMaterial = {
  id: "M2",
  name: "برغي",
  defaultPrice: 0.5,
  unit: "قطعة",
} as MasterMaterial;

const workOrders = [
  {
    id: "WO1",
    date: "2026-12-01",
    items: [
      { serialNumber: "SN1", desc: "باب", mfgStatus: "جاهز", sellPrice: 600 },
      {
        serialNumber: "SN2",
        desc: "باب",
        mfgStatus: "قيد التصنيع",
        sellPrice: 600,
      },
      {
        serialNumber: "SN3",
        desc: "خزانة",
        mfgStatus: "جاهز",
        status: "مباع",
        sellPrice: 900,
      },
      { serialNumber: "SN4", desc: "طاولة", mfgStatus: "جاهز", sellPrice: 300 },
    ],
  },
] as unknown as WorkOrder[];
const invoices = [
  {
    id: "I1",
    type: "نهائية",
    items: [
      { serialNumber: "SN4" },
      { materialId: "M2" },
      { materialId: "M2" },
    ],
  },
  {
    id: "I2",
    type: "مبدئية",
    items: [{ materialId: "M1" }, { materialId: "M1" }, { materialId: "M1" }],
  },
] as unknown as Invoice[];

describe("quick sale cart", () => {
  it("starts a material at its first grade and adds one more of a counted material", () => {
    const line = materialLine(sticker);
    expect(line).toMatchObject({
      kind: "material",
      sellPrice: 45,
      priceTier: "عادي",
      unit: "م²",
    });
    expect(materialLine(sticker, "لامع").sellPrice).toBe(55);
    const cart = addToCart(
      addToCart([], materialLine(screw)),
      materialLine(screw),
    );
    expect(cart).toHaveLength(1);
    expect(cart[0].requestedQty).toBe(2);
    // A measured material (m²) gets a line per piece set.
    expect(
      addToCart(addToCart([], materialLine(sticker)), materialLine(sticker)),
    ).toHaveLength(2);
  });

  it("never adds the same product twice and sets quantity from measured pieces", () => {
    const p = sellableProducts(workOrders, invoices)[0];
    const cart = addToCart(addToCart([], productLine(p)), productLine(p));
    expect(cart).toHaveLength(1);
    const measured = patchLine(materialLine(sticker), {
      dimensions: [{ width: 100, height: 50, count: 2 }],
    });
    expect(measured.requestedQty).toBe(1);
  });

  it("lists only ready, unsold products", () => {
    expect(
      sellableProducts(workOrders, invoices).map((p) => p.serialNumber),
    ).toEqual(["SN1"]);
  });

  it("knows the untouched price of each line, as the server does", () => {
    const p = sellableProducts(workOrders, invoices);
    expect(catalogPrice(materialLine(sticker, "لامع"), [sticker], p)).toBe(55);
    expect(
      catalogPrice(
        { ...materialLine(sticker), priceTier: undefined },
        [sticker],
        p,
      ),
    ).toBe(40);
    expect(catalogPrice(productLine(p[0]), [sticker], p)).toBe(600);
    expect(catalogPrice(customLine("تركيب", 30), [sticker], p)).toBeNull();
  });

  it("turns the cart and payments into what the server expects", () => {
    const lines = toSaleLines([materialLine(screw), customLine("  ", 10)]);
    expect(lines[0]).toMatchObject({
      kind: "material",
      materialId: "M2",
      qty: 1,
      unitPrice: 0.5,
      serialNumber: null,
    });
    expect(lines[1]).toMatchObject({
      kind: "custom",
      desc: "بند",
      materialId: null,
    });
    expect(
      toSalePayments([
        { method: "cash", amount: "10.0004" },
        { method: "card", amount: 0 },
      ]),
    ).toEqual([{ method: "cash", amount: 10 }]);
  });

  it("builds a default board from materials sold on final invoices", () => {
    const [page] = defaultBoardPages([sticker, screw], invoices, true);
    expect(page.buttons.map((b) => b.label)).toEqual([
      "برغي",
      "ستيكر",
      "منتج جاهز",
      "بند حر",
    ]);
  });
});
