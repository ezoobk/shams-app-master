import { API_BASE_URL, getAuthToken, type ApiResult } from "./client";
import type { PosDaySummary, PosSaleInput } from "../config/posSale";
import type { Invoice } from "../types";
import type { PaymentView } from "./paymentsApi";

export interface PosSaleResponse {
  /** The sale id was already used: this is the invoice the first attempt made. */
  duplicate: boolean;
  invoice: Invoice;
  payments: PaymentView[];
}

/** Quick sale: invoice, receipt vouchers and sold serials in one server transaction. */
export async function createPosSale(
  input: PosSaleInput,
): Promise<ApiResult<PosSaleResponse>> {
  const headers = new Headers({ "Content-Type": "application/json" });
  const token = getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  try {
    const res = await fetch(`${API_BASE_URL}/api/pos/sales`, {
      method: "POST",
      headers,
      body: JSON.stringify(input),
    });
    const json = (await res
      .json()
      .catch(() => ({}))) as ApiResult<PosSaleResponse>;
    if (!res.ok || !json.success) {
      return {
        success: false,
        status: res.status,
        code: json.code,
        error: json.error || `تعذر إتمام البيع (${res.status})`,
      };
    }
    return { ...json, status: res.status };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "تعذر الاتصال بالخادم.",
    };
  }
}

/** A day's quick sales (YYYY-MM-DD): count, total, per payment method and per cashier. */
export async function getPosDaySummary(date: string): Promise<ApiResult<PosDaySummary>> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/pos/summary?date=${encodeURIComponent(date)}`,
      { headers },
    );
    const json = (await res
      .json()
      .catch(() => ({}))) as ApiResult<PosDaySummary>;
    if (res.ok && json.success) return { ...json, status: res.status };
    return {
      success: false,
      status: res.status,
      code: json.code,
      error: json.error || `تعذر تحميل ملخص اليوم (${res.status})`,
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "تعذر الاتصال بالخادم.",
    };
  }
}
