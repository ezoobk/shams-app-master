import {
  printThermalReceiptInIsolatedIframe,
  type ThermalReceiptPayload,
} from '../components/print/thermalPrintUtils';

export const LOCAL_PRINT_BRIDGE_STORAGE_KEY = 'shams_local_print_bridge_settings_v1';
export const DEFAULT_LOCAL_PRINT_BRIDGE_URL = 'http://127.0.0.1:19191';

export interface LocalPrintBridgeSettings {
  enabled: boolean;
  bridgeUrl: string;
  token: string;
  printerName: string;
}

export const DEFAULT_PRINT_BRIDGE_SETTINGS: LocalPrintBridgeSettings = {
  enabled: false,
  bridgeUrl: DEFAULT_LOCAL_PRINT_BRIDGE_URL,
  token: '',
  printerName: '',
};

/**
 * Validates that a bridge URL points strictly to loopback (`127.0.0.1` or `localhost`)
 * so local printer credentials can never be transmitted off-device.
 */
export function isLoopbackBridgeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (host === '127.0.0.1' || host === 'localhost' || host === '[::1]')
    );
  } catch {
    return false;
  }
}

/** Reads POS terminal settings strictly from device `localStorage` (never synced to DB). */
export function loadLocalPrintBridgeSettings(): LocalPrintBridgeSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_PRINT_BRIDGE_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_PRINT_BRIDGE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PRINT_BRIDGE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<LocalPrintBridgeSettings>;
    const candidateUrl =
      typeof parsed.bridgeUrl === 'string' && isLoopbackBridgeUrl(parsed.bridgeUrl)
        ? parsed.bridgeUrl.trim().replace(/\/+$/, '')
        : DEFAULT_LOCAL_PRINT_BRIDGE_URL;
    return {
      enabled: Boolean(parsed.enabled),
      bridgeUrl: candidateUrl,
      token: typeof parsed.token === 'string' ? parsed.token : '',
      printerName: typeof parsed.printerName === 'string' ? parsed.printerName : '',
    };
  } catch {
    return { ...DEFAULT_PRINT_BRIDGE_SETTINGS };
  }
}

/** Persists POS terminal settings strictly to local `localStorage` on this machine. */
export function saveLocalPrintBridgeSettings(
  next: LocalPrintBridgeSettings
): LocalPrintBridgeSettings {
  const safeUrl = isLoopbackBridgeUrl(next.bridgeUrl)
    ? next.bridgeUrl.trim().replace(/\/+$/, '')
    : DEFAULT_LOCAL_PRINT_BRIDGE_URL;
  const sanitized: LocalPrintBridgeSettings = {
    enabled: Boolean(next.enabled),
    bridgeUrl: safeUrl,
    token: next.token.trim(),
    printerName: next.printerName.trim(),
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(LOCAL_PRINT_BRIDGE_STORAGE_KEY, JSON.stringify(sanitized));
  }
  return sanitized;
}

export interface BridgePrintAttemptResult {
  printed: boolean;
  jobId?: string;
  fallbackReason?: string;
}

export async function sendThermalReceiptToLocalBridge(
  receipt: ThermalReceiptPayload,
  settings: LocalPrintBridgeSettings = loadLocalPrintBridgeSettings(),
  fetchImpl: typeof fetch = fetch
): Promise<BridgePrintAttemptResult> {
  if (!settings.enabled) {
    return { printed: false, fallbackReason: 'الجسر المحلي غير مفعّل.' };
  }
  if (!isLoopbackBridgeUrl(settings.bridgeUrl)) {
    return { printed: false, fallbackReason: 'عنوان جسر الطباعة المحلي غير صالح.' };
  }
  if (!settings.token || settings.token.trim().length < 16) {
    return { printed: false, fallbackReason: 'رمز المصادقة المحلي (Token) غير مكتمل.' };
  }

  try {
    const res = await fetchImpl(`${settings.bridgeUrl}/print/thermal-80mm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shams-Print-Token': settings.token.trim(),
      },
      body: JSON.stringify({
        printerName: settings.printerName || undefined,
        receipt,
      }),
      signal: AbortSignal.timeout(3000),
    });
    const json = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      jobId?: string;
      error?: string;
    };
    if (!res.ok || !json.success) {
      return {
        printed: false,
        fallbackReason: json.error || `رفض الجسر المحلي الطلب (${res.status}).`,
      };
    }
    return { printed: true, jobId: json.jobId };
  } catch (err) {
    return {
      printed: false,
      fallbackReason: err instanceof Error ? err.message : 'تعذر الوصول إلى جسر الطباعة المحلي.',
    };
  }
}

export interface ThermalPrintExecutionResult {
  method: 'bridge' | 'browser_fallback' | 'browser_iframe';
  notice: string | null;
}

export async function executeThermalPrintWithFallback(
  receipt: ThermalReceiptPayload,
  options: {
    settings?: LocalPrintBridgeSettings;
    fetchImpl?: typeof fetch;
    iframePrintFn?: (payload: ThermalReceiptPayload) => Promise<void>;
  } = {}
): Promise<ThermalPrintExecutionResult> {
  const settings = options.settings ?? loadLocalPrintBridgeSettings();
  const iframePrint = options.iframePrintFn ?? printThermalReceiptInIsolatedIframe;

  if (settings.enabled) {
    const attempt = await sendThermalReceiptToLocalBridge(receipt, settings, options.fetchImpl);
    if (attempt.printed) {
      return {
        method: 'bridge',
        notice: 'تمت الطباعة المباشرة بنجاح عبر جسر الطابعة المحلية (80mm).',
      };
    }
    await iframePrint(receipt);
    return {
      method: 'browser_fallback',
      notice: `تعذر الاتصال بجسر الطابعة المحلي (${attempt.fallbackReason || 'غير متاح'})؛ تم التحويل تلقائياً إلى طباعة المتصفح الحرارية (80mm).`,
    };
  }

  await iframePrint(receipt);
  return {
    method: 'browser_iframe',
    notice: null,
  };
}
