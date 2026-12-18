import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  SAFE_PRINTER_NAME_REGEX,
  type PrintBridgeConfig,
  type PrintBridgeTransport,
  type ThermalBridgeLineItem,
  type ThermalBridgeReceipt,
} from './printTransports.js';

export * from './printTransports.js';

export const MAX_BRIDGE_PAYLOAD_BYTES = 256 * 1024; // 256 KB strict cap

export interface PrintBridgeJobRequest {
  printerName?: string;
  receipt: ThermalBridgeReceipt;
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('تجاوز حجم حمولة الطباعة الحد الأقصى (256KB).');
  }
}

function constantTimeTokenMatch(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    crypto.timingSafeEqual(expectedBuf, expectedBuf);
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function isOriginAllowed(originHeader: string, allowedOrigins: string[]): boolean {
  try {
    const originNorm = new URL(originHeader.trim()).origin;
    return allowedOrigins.some((candidate) => {
      try {
        return new URL(candidate.trim()).origin === originNorm;
      } catch {
        return candidate.trim() === originHeader.trim();
      }
    });
  } catch {
    return false;
  }
}

function sendJson(res: http.ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  if (res.headersSent) return;
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function readBoundedBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader) {
      const parsedLen = Number.parseInt(String(contentLengthHeader), 10);
      if (Number.isFinite(parsedLen) && parsedLen > MAX_BRIDGE_PAYLOAD_BYTES) {
        reject(new PayloadTooLargeError());
        return;
      }
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_BRIDGE_PAYLOAD_BYTES) {
        settled = true;
        req.resume();
        reject(new PayloadTooLargeError());
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks).toString('utf8'));
      }
    });
    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function validateBridgeRequest(raw: unknown): PrintBridgeJobRequest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('بنية طلب الطباعة غير صالحة.');
  }
  const rec = raw as Record<string, unknown>;
  let printerName: string | undefined;
  if (rec.printerName !== undefined && rec.printerName !== null && rec.printerName !== '') {
    if (typeof rec.printerName !== 'string' || !SAFE_PRINTER_NAME_REGEX.test(rec.printerName.trim())) {
      throw new Error('اسم الطابعة يحتوي محارف غير مسموحة.');
    }
    printerName = rec.printerName.trim();
  }

  const r = rec.receipt as Record<string, unknown> | undefined;
  if (!r || typeof r !== 'object' || !Array.isArray(r.items) || r.items.length === 0 || r.items.length > 500) {
    throw new Error('بيانات بنود الإيصال غير صالحة.');
  }
  if (typeof r.invoiceId !== 'string' || typeof r.companyNameAr !== 'string' || typeof r.customerName !== 'string') {
    throw new Error('حقول الإيصال الأساسية مفقودة.');
  }

  const items: ThermalBridgeLineItem[] = r.items.map((item) => {
    const it = item as Record<string, unknown>;
    if (typeof it?.desc !== 'string' || !Number.isFinite(Number(it.qty)) || !Number.isFinite(Number(it.unitPrice))) {
      throw new Error('بند إيصال غير صالح.');
    }
    return {
      desc: it.desc.slice(0, 200),
      qty: Number(it.qty),
      unitPrice: Number(it.unitPrice),
      total: Number.isFinite(Number(it.total)) ? Number(it.total) : Number(it.qty) * Number(it.unitPrice),
    };
  });

  return {
    printerName,
    receipt: {
      invoiceId: r.invoiceId.slice(0, 80),
      dateStr: typeof r.dateStr === 'string' ? r.dateStr.slice(0, 32) : '',
      timeStr: typeof r.timeStr === 'string' ? r.timeStr.slice(0, 16) : '',
      invoiceTypeLabel: typeof r.invoiceTypeLabel === 'string' ? r.invoiceTypeLabel.slice(0, 60) : undefined,
      customerName: r.customerName.slice(0, 120),
      companyNameAr: r.companyNameAr.slice(0, 120),
      companySubtitle: typeof r.companySubtitle === 'string' ? r.companySubtitle.slice(0, 120) : undefined,
      companyPhones: typeof r.companyPhones === 'string' ? r.companyPhones.slice(0, 120) : undefined,
      items,
      subtotal: Number(r.subtotal ?? 0),
      discount: Number(r.discount ?? 0),
      netTotal: Number(r.netTotal ?? 0),
      tafqeet: typeof r.tafqeet === 'string' ? r.tafqeet.slice(0, 250) : undefined,
      notes: typeof r.notes === 'string' ? r.notes.slice(0, 300) : undefined,
      footer: typeof r.footer === 'string' ? r.footer.slice(0, 300) : undefined,
    },
  };
}

export class LocalPrintBridgeServer {
  private server: http.Server | null = null;

  constructor(
    private readonly config: PrintBridgeConfig,
    private readonly transport: PrintBridgeTransport,
    private readonly logFn: (msg: string) => void = (m) => console.log(m)
  ) {
    if (config.enabled && (!config.token || config.token.trim().length < 16)) {
      throw new Error('[PrintBridge] يتطلب تشغيل جسر الطباعة المحلي رمز PRINT_BRIDGE_TOKEN لا يقل عن 16 محرفاً.');
    }
  }

  async start(): Promise<AddressInfo> {
    if (!this.config.enabled) {
      throw new Error('[PrintBridge] جسر الطباعة المحلي معطّل في الإعدادات.');
    }
    this.server = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });

    await new Promise<void>((resolve, reject) => {
      this.server?.once('error', reject);
      this.server?.listen(this.config.port, '127.0.0.1', () => resolve());
    });

    const addr = this.server.address() as AddressInfo;
    this.logFn(
      `[PrintBridge] Listening strictly on 127.0.0.1:${addr.port} (transport=${this.transport.transportName}, allowedOrigins=${this.config.allowedOrigins.length})`
    );
    return addr;
  }

  async stop(): Promise<void> {
    const srv = this.server;
    this.server = null;
    if (!srv) return;
    await new Promise<void>((resolve) => {
      srv.close(() => resolve());
      srv.closeIdleConnections?.();
      srv.closeAllConnections?.();
    });
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (originHeader) {
      if (!isOriginAllowed(originHeader, this.config.allowedOrigins)) {
        sendJson(res, 403, { success: false, code: 'ORIGIN_NOT_ALLOWED', error: 'أصل الطلب (Origin) غير مصرح به.' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', new URL(originHeader).origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Shams-Print-Token');
    }

    if (req.method === 'OPTIONS') {
      if (originHeader) {
        res.setHeader('Access-Control-Allow-Private-Network', 'true');
      }
      res.writeHead(204);
      res.end();
      return;
    }

    const reqPath = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && reqPath === '/health') {
      sendJson(res, 200, { success: true, status: 'ok', host: '127.0.0.1', transport: this.transport.transportName });
      return;
    }

    if (req.method === 'POST' && reqPath === '/print/thermal-80mm') {
      const providedToken = String(req.headers['x-shams-print-token'] || '').trim();
      if (!providedToken || !constantTimeTokenMatch(providedToken, this.config.token)) {
        sendJson(res, 401, { success: false, code: 'INVALID_PRINT_TOKEN', error: 'رمز المصادقة المحلي مفقود أو غير صحيح.' });
        return;
      }

      let bodyStr = '';
      try {
        bodyStr = await readBoundedBody(req);
      } catch (err) {
        if (err instanceof PayloadTooLargeError) {
          res.setHeader('Connection', 'close');
          sendJson(res, 413, { success: false, code: 'PAYLOAD_TOO_LARGE', error: err.message });
          return;
        }
        sendJson(res, 400, { success: false, error: 'تعذر قراءة جسم الطلب.' });
        return;
      }

      let validated: PrintBridgeJobRequest;
      try {
        validated = validateBridgeRequest(JSON.parse(bodyStr || '{}'));
      } catch (err) {
        sendJson(res, 400, {
          success: false,
          code: 'INVALID_PRINT_PAYLOAD',
          error: err instanceof Error ? err.message : 'بيانات الإيصال غير صالحة.',
        });
        return;
      }

      try {
        const result = await this.transport.sendThermalReceipt(
          validated.printerName || this.config.printerName || undefined,
          validated.receipt
        );
        this.logFn(`[PrintBridge] Printed thermal receipt invoice=${validated.receipt.invoiceId} job=${result.jobId}`);
        sendJson(res, 200, { success: true, jobId: result.jobId });
      } catch (err) {
        this.logFn('[PrintBridge] Transport failed while printing receipt.');
        sendJson(res, 500, {
          success: false,
          code: 'PRINT_TRANSPORT_FAILED',
          error: err instanceof Error ? err.message : 'فشلت طباعة الإيصال محلياً.',
        });
      }
      return;
    }

    sendJson(res, 404, { success: false, error: 'المسار غير موجود.' });
  }
}
