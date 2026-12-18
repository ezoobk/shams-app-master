import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import net from 'node:net';

export const SAFE_PRINTER_NAME_REGEX = /^[A-Za-z0-9._ \-\u0600-\u06FF()]{1,80}$/;

export type PrintBridgeTransportMode = 'mock' | 'raw_tcp' | 'os_spooler';

export interface PrintBridgeConfig {
  enabled: boolean;
  host: '127.0.0.1';
  port: number;
  token: string;
  allowedOrigins: string[];
  printerName: string | null;
  transportMode: PrintBridgeTransportMode;
  rawTcpHost: string;
  rawTcpPort: number;
}

export interface ThermalBridgeLineItem {
  desc: string;
  qty: number;
  unitPrice: number;
  total: number;
}

export interface ThermalBridgeReceipt {
  invoiceId: string;
  dateStr: string;
  timeStr: string;
  invoiceTypeLabel?: string;
  customerName: string;
  companyNameAr: string;
  companySubtitle?: string;
  companyPhones?: string;
  items: ThermalBridgeLineItem[];
  subtotal: number;
  discount: number;
  netTotal: number;
  tafqeet?: string;
  notes?: string;
  footer?: string;
}

export interface PrintBridgeTransport {
  readonly transportName: string;
  sendThermalReceipt(
    printerName: string | undefined,
    receipt: ThermalBridgeReceipt
  ): Promise<{ jobId: string }>;
}

/**
 * Formats an ESC/POS receipt binary payload containing ESC `@` initialization,
 * UTF-8 text lines, feed bytes, and standard full-cut command `GS V 0` (`0x1D 0x56 0x00`).
 * Note: Hardware thermal printers require firmware Arabic UTF-8/codepage support for raw bytes;
 * browser isolated iframe printing remains the automatic RTL fallback when raw printing is unavailable.
 */
export function buildEscPosReceiptBuffer(receipt: ThermalBridgeReceipt): Buffer {
  const escInit = Buffer.from([0x1b, 0x40]); // ESC @
  const gsCutFull = Buffer.from([0x1d, 0x56, 0x00]); // GS V 0
  const textBody = buildPlainReceiptText(receipt);
  const bodyBuf = Buffer.from(`${textBody}\n\n\n`, 'utf8');
  return Buffer.concat([escInit, bodyBuf, gsCutFull]);
}

export function buildPlainReceiptText(receipt: ThermalBridgeReceipt): string {
  const lines: string[] = [
    receipt.companyNameAr,
    receipt.companySubtitle || '',
    receipt.companyPhones || '',
    '--------------------------------',
    `${receipt.invoiceTypeLabel || 'إيصال مبيعات'} #${receipt.invoiceId}`,
    `التاريخ: ${receipt.dateStr} ${receipt.timeStr}`,
    `العميل: ${receipt.customerName}`,
    '--------------------------------',
  ].filter(Boolean);

  for (const item of receipt.items) {
    lines.push(item.desc);
    lines.push(`  ${item.qty} x ${item.unitPrice.toFixed(3)} = ${item.total.toFixed(3)} LYD`);
  }

  lines.push('--------------------------------');
  lines.push(`المجموع الفرعي: ${receipt.subtotal.toFixed(3)} LYD`);
  if (receipt.discount > 0) {
    lines.push(`الخصم: -${receipt.discount.toFixed(3)} LYD`);
  }
  lines.push(`الصافي النهائي: ${receipt.netTotal.toFixed(3)} LYD`);
  if (receipt.tafqeet) lines.push(receipt.tafqeet);
  if (receipt.notes) lines.push(`ملاحظة: ${receipt.notes}`);
  if (receipt.footer) lines.push(receipt.footer);
  return lines.join('\n');
}

export class MockPrintBridgeTransport implements PrintBridgeTransport {
  readonly transportName = 'mock';
  readonly printedJobs: Array<{
    printerName?: string;
    receipt: ThermalBridgeReceipt;
    escPosBytes: Buffer;
  }> = [];

  async sendThermalReceipt(
    printerName: string | undefined,
    receipt: ThermalBridgeReceipt
  ): Promise<{ jobId: string }> {
    const escPosBytes = buildEscPosReceiptBuffer(receipt);
    this.printedJobs.push({ printerName, receipt, escPosBytes });
    return { jobId: `mock-job-${crypto.randomUUID().slice(0, 8)}` };
  }
}

export class RawTcpPrintBridgeTransport implements PrintBridgeTransport {
  readonly transportName = 'raw_tcp';
  constructor(
    private readonly host: string,
    private readonly port: number
  ) {}

  async sendThermalReceipt(
    _printerName: string | undefined,
    receipt: ThermalBridgeReceipt
  ): Promise<{ jobId: string }> {
    const payload = buildEscPosReceiptBuffer(receipt);
    await new Promise<void>((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port }, () => {
        socket.end(payload);
      });
      socket.setTimeout(5000);
      socket.on('timeout', () => {
        socket.destroy();
        reject(new Error('انتهت مهلة الاتصال بطابعة الشبكة الحرارية.'));
      });
      socket.on('error', (err) => reject(err));
      socket.on('close', (hadError) => {
        if (!hadError) resolve();
      });
    });
    return { jobId: `tcp-${crypto.randomUUID().slice(0, 8)}` };
  }
}

export class OsSpoolerPrintBridgeTransport implements PrintBridgeTransport {
  readonly transportName = 'os_spooler';

  async sendThermalReceipt(
    printerName: string | undefined,
    receipt: ThermalBridgeReceipt
  ): Promise<{ jobId: string }> {
    const cleanPrinter = printerName?.trim() || '';
    if (cleanPrinter && !SAFE_PRINTER_NAME_REGEX.test(cleanPrinter)) {
      throw new Error('اسم الطابعة غير صالح أمنياً.');
    }
    const text = buildPlainReceiptText(receipt);

    await new Promise<void>((resolve, reject) => {
      if (process.platform === 'win32') {
        const psScript =
          '$p = $env:SHAMS_THERMAL_PRINTER; $body = [Console]::In.ReadToEnd(); if ($p) { $body | Out-Printer -Name $p } else { $body | Out-Printer }';
        const child = execFile(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', psScript],
          {
            timeout: 8000,
            env: { ...process.env, SHAMS_THERMAL_PRINTER: cleanPrinter },
          },
          (err) => (err ? reject(err) : resolve())
        );
        child.stdin?.end(text, 'utf8');
        return;
      }

      const lpArgs = cleanPrinter ? ['-d', cleanPrinter, '-'] : ['-'];
      const child = execFile('lp', lpArgs, { timeout: 8000 }, (err) =>
        err ? reject(err) : resolve()
      );
      child.stdin?.end(text, 'utf8');
    });

    return { jobId: `spool-${crypto.randomUUID().slice(0, 8)}` };
  }
}
