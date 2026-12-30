import type { PosSettings } from "../../config/posSale";

/**
 * Settings of this device only, kept in the browser: the counter screen and a phone may need another button
 * size or printer than the layout says. Empty means "as the layout says".
 */
export interface PosDeviceSettings {
  buttonSize: PosSettings["buttonSize"] | "";
  receiptFormat: PosSettings["receiptFormat"] | "";
  /** The warehouse this counter sells from; empty is the main one. */
  warehouseId: string;
}

const KEY = "shams_pos_device";
const EMPTY: PosDeviceSettings = { buttonSize: "", receiptFormat: "", warehouseId: "" };

export function normalizePosDevice(raw: unknown): PosDeviceSettings {
  const r =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    buttonSize: (["sm", "md", "lg"] as const).find((v) => v === r.buttonSize) ?? "",
    receiptFormat:
      (["thermal_80mm", "a4"] as const).find((v) => v === r.receiptFormat) ?? "",
    warehouseId: typeof r.warehouseId === "string" ? r.warehouseId : "",
  };
}

export function loadPosDevice(): PosDeviceSettings {
  try {
    return normalizePosDevice(JSON.parse(localStorage.getItem(KEY) || "{}"));
  } catch {
    return { ...EMPTY };
  }
}

export function savePosDevice(next: PosDeviceSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(normalizePosDevice(next)));
  } catch {
    // Storage may be blocked; the choice then lasts until the page closes.
  }
}

export function applyPosDevice(
  settings: PosSettings,
  device: PosDeviceSettings,
): PosSettings {
  return {
    ...settings,
    buttonSize: device.buttonSize || settings.buttonSize,
    receiptFormat: device.receiptFormat || settings.receiptFormat,
  };
}
