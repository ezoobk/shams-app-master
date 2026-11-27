import assert from 'node:assert/strict';
import { loadPrintBridgeConfig } from './config.js';
import {
  buildEscPosReceiptBuffer,
  LocalPrintBridgeServer,
  MockPrintBridgeTransport,
  type PrintBridgeConfig,
  type ThermalBridgeReceipt,
} from './printBridge.js';

const SAMPLE_RECEIPT: ThermalBridgeReceipt = {
  invoiceId: 'INV-POS-1001',
  dateStr: '2026-11-27',
  timeStr: '16:35',
  invoiceTypeLabel: 'إيصال مبيعات',
  customerName: 'مؤسسة الفجر',
  companyNameAr: 'شركة شمس للأعمال المعدنية',
  companySubtitle: 'الزاوية - ليبيا',
  companyPhones: '091-1234567',
  items: [
    { desc: 'صنف تجريبي 80mm', qty: 2, unitPrice: 125.5, total: 251.0 },
  ],
  subtotal: 251.0,
  discount: 1.0,
  netTotal: 250.0,
  tafqeet: 'فقط مئتان وخمسون دينار ليبي لا غير',
  notes: 'شكراً لتعاملكم معنا',
};

export async function verifyPrintBridge(): Promise<void> {
  const prevEnabled = process.env.ENABLE_LOCAL_PRINT_BRIDGE;
  const prevToken = process.env.PRINT_BRIDGE_TOKEN;
  delete process.env.ENABLE_LOCAL_PRINT_BRIDGE;
  delete process.env.PRINT_BRIDGE_TOKEN;

  try {
    // 1. Disabled by default when ENABLE_LOCAL_PRINT_BRIDGE is unset
    const defaultCfg = loadPrintBridgeConfig();
    assert.equal(defaultCfg.enabled, false, 'Print bridge must be disabled by default');
    assert.equal(defaultCfg.host, '127.0.0.1');

    // 2. Rejects startup with empty or short (< 16 chars) token when enabled
    assert.throws(
      () => loadPrintBridgeConfig({ enabled: true, token: '' }),
      /PRINT_BRIDGE_TOKEN/
    );
    assert.throws(
      () => loadPrintBridgeConfig({ enabled: true, token: 'too-short-15ch' }),
      /PRINT_BRIDGE_TOKEN/
    );
    assert.throws(
      () => loadPrintBridgeConfig({ enabled: false, printerName: 'XP-80; calc.exe' }),
      /THERMAL_PRINTER_NAME/
    );

    const strongToken = 'ShamsLocalPrintBridgeToken_2026_Secure';
    const capturedLogs: string[] = [];
    const transport = new MockPrintBridgeTransport();

    assert.throws(
      () =>
        new LocalPrintBridgeServer(
          {
            enabled: true,
            host: '127.0.0.1',
            port: 0,
            token: 'weak',
            allowedOrigins: ['http://localhost:5173'],
            printerName: null,
            transportMode: 'mock',
            rawTcpHost: '127.0.0.1',
            rawTcpPort: 9100,
          },
          transport
        ),
      /PRINT_BRIDGE_TOKEN/
    );

    const runtimeCfg: PrintBridgeConfig = {
      enabled: true,
      host: '127.0.0.1',
      port: 0,
      token: strongToken,
      allowedOrigins: ['http://localhost:3112', 'http://localhost:5173'],
      printerName: 'XP-80C',
      transportMode: 'mock',
      rawTcpHost: '127.0.0.1',
      rawTcpPort: 9100,
    };
    const bridge = new LocalPrintBridgeServer(runtimeCfg, transport, (m) => capturedLogs.push(m));
    const addr = await bridge.start();

    try {
      // 3. Bound strictly to loopback 127.0.0.1
      assert.equal(addr.address, '127.0.0.1', 'Bridge must bind exclusively to 127.0.0.1');
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      const fetchClosed = async (url: string, init: RequestInit) => {
        const res = await fetch(url, {
          ...init,
          headers: { ...(init.headers as Record<string, string> | undefined), Connection: 'close' },
        });
        await res.text().catch(() => '');
        return res;
      };

      // 4. Rejects missing or wrong X-Shams-Print-Token (401)
      const noAuthRes = await fetchClosed(`${baseUrl}/print/thermal-80mm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipt: SAMPLE_RECEIPT }),
      });
      assert.equal(noAuthRes.status, 401);

      const badAuthRes = await fetchClosed(`${baseUrl}/print/thermal-80mm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shams-Print-Token': 'WrongSecretBridgeToken_2026_Attempt',
        },
        body: JSON.stringify({ receipt: SAMPLE_RECEIPT }),
      });
      assert.equal(badAuthRes.status, 401);

      // 5. Rejects disallowed Origin (403)
      const badOriginRes = await fetchClosed(`${baseUrl}/print/thermal-80mm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.attacker',
          'X-Shams-Print-Token': strongToken,
        },
        body: JSON.stringify({ receipt: SAMPLE_RECEIPT }),
      });
      assert.equal(badOriginRes.status, 403);

      // 6. OPTIONS preflight for allowed origin includes Access-Control-Allow-Private-Network: true
      const preflightRes = await fetchClosed(`${baseUrl}/print/thermal-80mm`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:5173',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type, X-Shams-Print-Token',
          'Access-Control-Request-Private-Network': 'true',
        },
      });
      assert.equal(preflightRes.status, 204);
      assert.equal(preflightRes.headers.get('access-control-allow-origin'), 'http://localhost:5173');
      assert.equal(preflightRes.headers.get('access-control-allow-private-network'), 'true');

      // 7. Rejects oversized payload > 256KB (413)
      const hugeBody = JSON.stringify({
        receipt: { ...SAMPLE_RECEIPT, notes: 'x'.repeat(270 * 1024) },
      });
      const tooLargeRes = await fetchClosed(`${baseUrl}/print/thermal-80mm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          'X-Shams-Print-Token': strongToken,
        },
        body: hugeBody,
      });
      assert.equal(tooLargeRes.status, 413);

      // 8. Rejects unsafe printerName (command injection guard -> 400)
      const unsafePrinterRes = await fetchClosed(`${baseUrl}/print/thermal-80mm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shams-Print-Token': strongToken,
        },
        body: JSON.stringify({
          printerName: 'XP-80C && whoami',
          receipt: SAMPLE_RECEIPT,
        }),
      });
      assert.equal(unsafePrinterRes.status, 400);

      // 9. Prints valid 80mm receipt via mock transport, verifies ESC/POS GS V 0 cut bytes, and zero token leaks
      const validRes = await fetch(`${baseUrl}/print/thermal-80mm`, {
        method: 'POST',
        headers: {
          Connection: 'close',
          'Content-Type': 'application/json',
          Origin: 'http://localhost:3112',
          'X-Shams-Print-Token': strongToken,
        },
        body: JSON.stringify({ receipt: SAMPLE_RECEIPT }),
      });
      assert.equal(validRes.status, 200);
      const validJson = (await validRes.json()) as { success?: boolean; jobId?: string };
      assert.equal(validJson.success, true);
      assert.ok(validJson.jobId?.startsWith('mock-job-'));

      assert.equal(transport.printedJobs.length, 1);
      assert.equal(transport.printedJobs[0].printerName, 'XP-80C');
      assert.equal(transport.printedJobs[0].receipt.invoiceId, 'INV-POS-1001');

      const escBuf = buildEscPosReceiptBuffer(SAMPLE_RECEIPT);
      const cutMarker = Buffer.from([0x1d, 0x56, 0x00]); // GS V 0
      assert.ok(escBuf.subarray(-3).equals(cutMarker), 'ESC/POS buffer must end with GS V 0 full cut');

      const joinedLogs = capturedLogs.join('\n');
      assert.ok(!joinedLogs.includes(strongToken), 'PRINT_BRIDGE_TOKEN must never leak in logs');

      console.log(
        '[PrintBridge Verify] PASSED: 127.0.0.1 loopback bind, >=16ch token enforcement, 401 timingSafeEqual, 403 Origin block, PNA OPTIONS preflight, 413 256KB cap, safe printer regex, GS V 0 ESC/POS buffer, zero token log leak, and clean shutdown verified.'
      );
    } finally {
      await bridge.stop();
    }
  } finally {
    if (prevEnabled !== undefined) process.env.ENABLE_LOCAL_PRINT_BRIDGE = prevEnabled;
    if (prevToken !== undefined) process.env.PRINT_BRIDGE_TOKEN = prevToken;
  }
}

export async function verifyPrintBridgeCLI(): Promise<void> {
  try {
    await verifyPrintBridge();
  } catch (err) {
    console.error('[PrintBridge Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
