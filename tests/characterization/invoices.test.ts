import { describe, it, expect } from 'vitest';
import {
  formatCurrency,
  numberToArabicWords,
  calculateDurationDays,
  formatDurationDaysAr,
  parseDateSafely
} from '../../src/utils/formatters';
import {
  calculateInvoiceTotals,
  numberToArabicWords as serverNumberToArabicWords
} from '../../server/services/invoiceService';
import {
  calculateEstimateCost,
  calculateEstimatePricing
} from '../../server/services/estimateService';
import {
  getSafeAmount,
  isWithinDateRange,
  getMonthKey,
  formatMonthLabel,
  getPresetDates,
  toISODate
} from '../../src/views/Reports/reportUtils';
import {
  FIXTURE_CUSTOMERS,
  FIXTURE_MASTER_MATERIALS,
  FIXTURE_INVOICE_FINAL,
  FIXTURE_INVOICE_PRELIMINARY,
  FIXTURE_INVOICE_TECHNICIAN,
  FIXTURE_ESTIMATE_CALCULATION,
  FIXTURE_TAFQEET_CASES
} from './fixtures/invoices.fixture';
import type { Invoice, InvoiceItem, Estimate } from '../../src/types/index';

/**
 * T0.5.2: Characterization Tests for Invoices, Arabic Tafqeet, and Estimates.
 *
 * NOTE ON BUSINESS DOMAIN LOGIC:
 * 1. Taxes / VAT: In the current Libyan market implementation of Shams App,
 *    invoices do NOT include VAT or tax calculation (neither Invoice nor InvoiceItem
 *    has tax/vat fields). Invoices are calculated strictly as: netTotal = total - discount.
 * 2. React-embedded calculations: In the current codebase, the inline arithmetic for
 *    invoices (InvoiceEditorView.tsx) and estimate margins (CostCalculatorView.tsx)
 *    is embedded in React component state hooks (useEffect/useState) rather than exported
 *    as pure standalone utility functions. In Phase 1, we will extract them into dedicated
 *    pure domain services without changing their behavior.
 */

describe('T0.5.2: Invoices, Arabic Tafqeet & Estimates Characterization Tests', () => {

  // ─── 1. Real Formatter: formatCurrency & Libyan Dinar Decimal Precision ──
  describe('formatCurrency - Libyan Dinar (LYD) 3-Decimal Precision & Floating Point', () => {
    it('should format standard whole numbers with 2 decimal places by default', () => {
      expect(formatCurrency(100)).toBe('100.00');
      expect(formatCurrency(5500)).toBe('5,500.00');
      expect(formatCurrency(1000000)).toBe('1,000,000.00');
    });

    it('should format 2-decimal numbers with exactly 2 decimal places', () => {
      expect(formatCurrency(12.5)).toBe('12.50');
      expect(formatCurrency(12.50)).toBe('12.50');
      expect(formatCurrency(99.99)).toBe('99.99');
    });

    it('should preserve the 3rd decimal place for Libyan dirhams when present', () => {
      // In formatCurrency, hasThirdDecimal = Math.abs(Math.round(num * 1000)) % 10 !== 0
      expect(formatCurrency(10.125)).toBe('10.125');
      expect(formatCurrency(5630.255)).toBe('5,630.255');
      expect(formatCurrency(0.005)).toBe('0.005');
      expect(formatCurrency(0.001)).toBe('0.001'); // 1 dirham
    });

    it('should handle zero and falsy/empty values gracefully returning 0.00', () => {
      expect(formatCurrency(0)).toBe('0.00');
      expect(formatCurrency('0')).toBe('0.00');
      expect(formatCurrency(null)).toBe('0.00');
      expect(formatCurrency(undefined)).toBe('0.00');
      expect(formatCurrency('')).toBe('0.00');
      expect(formatCurrency('invalid_num')).toBe('0.00');
    });

    it('should handle negative amounts properly', () => {
      expect(formatCurrency(-150)).toBe('-150.00');
      expect(formatCurrency(-350.25)).toBe('-350.25');
      expect(formatCurrency(-350.125)).toBe('-350.125');
    });

    it('should handle floating-point precision edge cases without crashing', () => {
      // 0.1 + 0.2 in JS is 0.30000000000000004
      const sum = 0.1 + 0.2;
      expect(formatCurrency(sum)).toBe('0.30');

      // 1.0004 (4th decimal below half a dirham rounds down)
      expect(formatCurrency(1.0004)).toBe('1.00');
    });
  });

  // ─── 2. Real Formatter: numberToArabicWords (Arabic Tafqeet) ───────────────
  describe('numberToArabicWords - Comprehensive Arabic Currency Tafqeet', () => {
    it('should verify all pre-defined standard fixture cases', () => {
      for (const testCase of FIXTURE_TAFQEET_CASES) {
        const result = numberToArabicWords(testCase.amount);
        expect(result).toBe(testCase.expectedWords);
      }
    });

    it('should return exact string "صفر دينار ليبي" for zero values without prefix/suffix', () => {
      expect(numberToArabicWords(0)).toBe('صفر دينار ليبي');
      expect(numberToArabicWords('0')).toBe('صفر دينار ليبي');
      expect(numberToArabicWords(0.000)).toBe('صفر دينار ليبي');
    });

    it('should return empty string for null, undefined, and non-numeric inputs, and "صفر دينار ليبي" for empty string (due to Number("") === 0)', () => {
      expect(numberToArabicWords(null)).toBe('');
      expect(numberToArabicWords(undefined)).toBe('');
      expect(numberToArabicWords('not_a_number')).toBe('');
      // In JS, Number('') === 0, so numberToArabicWords('') returns 'صفر دينار ليبي'
      expect(numberToArabicWords('')).toBe('صفر دينار ليبي');
    });

    it('should correctly convert fractions only (Dirhams without Dinars)', () => {
      // 0.750 LYD = 750 dirhams
      expect(numberToArabicWords(0.750)).toBe('فقط سبعمائة وخمسون درهم لا غير');
      // 0.250 LYD = 250 dirhams
      expect(numberToArabicWords(0.250)).toBe('فقط مائتان وخمسون درهم لا غير');
      // 0.001 LYD = 1 dirham
      expect(numberToArabicWords(0.001)).toBe('فقط واحد درهم لا غير');
      // 0.015 LYD = 15 dirhams
      expect(numberToArabicWords(0.015)).toBe('فقط خمسة عشر درهم لا غير');
    });

    it('should correctly convert composite amounts (Dinars and Dirhams)', () => {
      // 1 dinar and 500 dirhams
      expect(numberToArabicWords(1.500)).toBe('فقط واحد دينار ليبي وخمسمائة درهم لا غير');
      // 2 dinars and 250 dirhams
      expect(numberToArabicWords(2.250)).toBe('فقط اثنان دينار ليبي ومائتان وخمسون درهم لا غير');
      // 100 dinars and 50 dirhams
      expect(numberToArabicWords(100.050)).toBe('فقط مائة دينار ليبي وخمسون درهم لا غير');
      // 5630.250 LYD (from FIXTURE_INVOICE_FINAL total with dirhams)
      expect(numberToArabicWords(5630.250)).toBe('فقط خمسة آلاف وستمائة وثلاثون دينار ليبي ومائتان وخمسون درهم لا غير');
    });

    it('should convert large numbers into millions correctly', () => {
      // 1,000,000 LYD
      expect(numberToArabicWords(1000000)).toBe('فقط مليون دينار ليبي لا غير');
      // 2,000,000 LYD
      expect(numberToArabicWords(2000000)).toBe('فقط مليونان دينار ليبي لا غير');
      // 5,000,000 LYD
      expect(numberToArabicWords(5000000)).toBe('فقط خمسة ملايين دينار ليبي لا غير');
      // 1,250,000 LYD
      expect(numberToArabicWords(1250000)).toBe('فقط مليون ومائتان وخمسون ألف دينار ليبي لا غير');
    });

    it('should convert negative amounts with "سالب" prefix', () => {
      expect(numberToArabicWords(-10)).toBe('فقط سالب عشرة دينار ليبي لا غير');
      expect(numberToArabicWords(-350)).toBe('فقط سالب ثلاثمائة وخمسون دينار ليبي لا غير');
      expect(numberToArabicWords(-0.500)).toBe('فقط سالب خمسمائة درهم لا غير');
    });
  });

  // ─── 3. Real Report Utils: Safe Amount Extraction & Date Calculations ──────
  describe('getSafeAmount & Invoice Financial Queries', () => {
    it('should extract netTotal, total, or amount from diverse invoice structures', () => {
      expect(getSafeAmount(FIXTURE_INVOICE_FINAL)).toBe(5500.000);
      expect(getSafeAmount(FIXTURE_INVOICE_PRELIMINARY)).toBe(5000.000);
      expect(getSafeAmount(FIXTURE_INVOICE_TECHNICIAN)).toBe(562.500);

      // Object with only total (no netTotal)
      expect(getSafeAmount({ total: 1200 }, ['total'])).toBe(1200);

      // Object with custom amount
      expect(getSafeAmount({ amount: '450.75' })).toBe(450.75);

      // Falsy or empty objects
      expect(getSafeAmount(null)).toBe(0);
      expect(getSafeAmount({})).toBe(0);
    });

    it('should filter invoices correctly within date ranges', () => {
      const invDate = FIXTURE_INVOICE_FINAL.date; // '2026-11-20'

      expect(isWithinDateRange(invDate, '2026-11-01', '2026-11-30')).toBe(true);
      expect(isWithinDateRange(invDate, '2026-11-20', '2026-11-20')).toBe(true);
      expect(isWithinDateRange(invDate, '2026-12-01', '2026-12-31')).toBe(false);
      expect(isWithinDateRange(invDate, '2026-10-01', '2026-10-31')).toBe(false);
      expect(isWithinDateRange(invDate, '', '')).toBe(true);
    });

    it('should extract month keys and Arabic month labels for invoices', () => {
      expect(getMonthKey(FIXTURE_INVOICE_FINAL.date)).toBe('2026-11');
      expect(formatMonthLabel('2026-11')).toBe('نوفمبر 2026');
      expect(formatMonthLabel('2026-01')).toBe('يناير 2026');
      expect(formatMonthLabel('2026-07')).toBe('يوليو 2026');
    });
  });

  // ─── 4. Real Date Utils: Calendar Duration Calculations ─────────────────────
  describe('calculateDurationDays & formatDurationDaysAr', () => {
    it('should calculate calendar day differences safely', () => {
      expect(calculateDurationDays('2026-11-01', '2026-11-10')).toBe(9);
      expect(calculateDurationDays('2026-11-01', '2026-11-01')).toBe(0);
      expect(calculateDurationDays('2026-11-10', '2026-11-01')).toBe(0); // Minimum 0
      expect(calculateDurationDays(null, '2026-11-10')).toBeNull();
    });

    it('should format duration in Arabic words', () => {
      expect(formatDurationDaysAr(0)).toBe('0 يوم (نفس اليوم)');
      expect(formatDurationDaysAr(1)).toBe('يوم واحد');
      expect(formatDurationDaysAr(2)).toBe('يومان');
      expect(formatDurationDaysAr(5)).toBe('5 أيام');
      expect(formatDurationDaysAr(15)).toBe('15 يوم');
      expect(formatDurationDaysAr(null)).toBe('');
    });
  });

  // ─── 5. Invoice Structure & Domain Integrity ──────────────────────────────
  describe('Invoice Schema, Types & Domain Contract', () => {
    it('should verify final invoice contract and fields', () => {
      const inv: Invoice = FIXTURE_INVOICE_FINAL;
      expect(inv.type).toBe('نهائية');
      expect(inv.customerName).toBe('شركة الأفق للمقاولات العامة');
      expect(inv.items.length).toBe(2);

      // Check item 1 dimensions and serial number
      const item1 = inv.items[0];
      expect(item1.serialNumber).toBe('SN-W-1001');
      expect(item1.length).toBe(250);
      expect(item1.width).toBe(500);
      expect(item1.height).toBe(12);
      expect(item1.sellPrice).toBe(380.000);
      expect(item1.requestedQty).toBe(12.5);
    });

    it('should verify preliminary invoice contract (quotes/offers)', () => {
      const inv: Invoice = FIXTURE_INVOICE_PRELIMINARY;
      expect(inv.type).toBe('مبدئية');
      expect(inv.terms).toContain('الدفعة الأولى 50%');
      expect(inv.items[0].requestedQty).toBe(8.0);
    });

    it('should verify technician production invoice contract', () => {
      const inv: Invoice = FIXTURE_INVOICE_TECHNICIAN;
      expect(inv.type).toBe('إنتاجية');
      expect(inv.items[0].technicianName).toBe('نوري الطرابلسي');
      expect(inv.items[0].specialty).toBe('فني واجهات');
    });

    it('should verify Tax/VAT status: Confirmed not supported in current business schema', () => {
      // Documenting explicitly: Neither Invoice nor InvoiceItem has tax fields
      const invObj: Record<string, unknown> = { ...FIXTURE_INVOICE_FINAL };
      expect(invObj.tax).toBeUndefined();
      expect(invObj.vat).toBeUndefined();
      expect(invObj.taxAmount).toBeUndefined();
      expect(invObj.taxRate).toBeUndefined();

      // Calculation in Shams App is strictly netTotal = total - discount
      expect(FIXTURE_INVOICE_FINAL.netTotal).toBe(FIXTURE_INVOICE_FINAL.total - FIXTURE_INVOICE_FINAL.discount);
    });
  });

  // ─── 6. Serial Numbers (S/N) Pattern Compliance ───────────────────────────
  describe('Serial Number (S/N) Patterns & Extraction', () => {
    it('should match standard Work Order serial number format: WO-YYYY-NNNN', () => {
      const woPattern = /^WO-(\d{4})-(\d{4})$/;
      const validWoId = 'WO-2026-0042';

      expect(woPattern.test(validWoId)).toBe(true);
      const match = validWoId.match(woPattern);
      expect(match?.[1]).toBe('2026'); // Year
      expect(match?.[2]).toBe('0042'); // 4-digit zero-padded sequence
      expect(parseInt(match![2], 10)).toBe(42);
    });

    it('should match standard Product Serial Number format: SN-YYYY-NNNN', () => {
      const snPattern = /^SN-(\d{4})-(\d{4})$/;
      const validSn = 'SN-2026-0105';

      expect(snPattern.test(validSn)).toBe(true);
      const match = validSn.match(snPattern);
      expect(match?.[1]).toBe('2026');
      expect(parseInt(match![2], 10)).toBe(105);
    });

    it('should match and extract sequence numbers as implemented in SettingsContext / idGenerator', () => {
      // In SettingsContext.tsx and idGenerator.cjs:
      // const m = snStr.match(/^SN-\d+-(\d+)/i);
      // const n = m ? parseInt(m[1], 10) : parseInt(snStr, 10);
      const extractSeq = (snStr: string) => {
        const m = snStr.match(/^SN-\d+-(\d+)/i);
        return m ? parseInt(m[1], 10) : parseInt(snStr, 10);
      };

      expect(extractSeq('SN-2026-0042')).toBe(42);
      expect(extractSeq('SN-2026-1000')).toBe(1000);
      expect(extractSeq('99')).toBe(99);
    });

    it('should match Invoice Reference formats (Final, Preliminary, Technician, Purchase)', () => {
      // Final invoice: Ref-001-INV-F-Customer-2026
      const invFPattern = /^Ref-(\d{3})-INV-F-(.*)-(\d{4})$/;
      const sampleInvF = 'Ref-001-INV-F-شركة الأفق-2026';
      expect(invFPattern.test(sampleInvF)).toBe(true);

      // Preliminary invoice: Ref-002-INV-P-Customer-2026
      const invPPattern = /^Ref-(\d{3})-INV-P-(.*)-(\d{4})$/;
      const sampleInvP = 'Ref-002-INV-P-عبد السلام-2026';
      expect(invPPattern.test(sampleInvP)).toBe(true);

      // Technician invoice: Ref-003-INV-T-Tech-2026
      const invTPattern = /^Ref-(\d{3})-INV-T-(.*)-(\d{4})$/;
      const sampleInvT = 'Ref-003-INV-T-نوري-2026';
      expect(invTPattern.test(sampleInvT)).toBe(true);

      // Purchase invoice: Ref-001-PINV-2026-Supplier
      const pinvPattern = /^Ref-(\d{3})-PINV-(\d{4})-(.*)$/;
      const samplePinv = 'Ref-001-PINV-2026-شركة التوريدات';
      expect(pinvPattern.test(samplePinv)).toBe(true);
    });
  });

  // ─── 7. Estimates & Cost Calculator Verification ───────────────────────────
  describe('Estimates & Cost Calculator Domain Model', () => {
    it('should verify estimate raw materials and dimensions', () => {
      const est: Estimate = FIXTURE_ESTIMATE_CALCULATION;
      expect(est.materials.length).toBe(4);
      expect(est.length).toBe(200);
      expect(est.width).toBe(150);
      expect(est.height).toBe(10);
      expect(est.specs?.length).toBe(2);
    });

    it('should calculate total materials cost accurately', () => {
      const est = FIXTURE_ESTIMATE_CALCULATION;
      // Profil: 2.5 * 90 = 225
      // Glass: 3.0 * 110 = 330
      // Wheels: 1.0 * 40 = 40
      // Silicon: 2.0 * 15 = 30
      // Sum = 225 + 330 + 40 + 30 = 625.000
      const totalCost = est.materials.reduce((sum, m) => sum + (m.qty * m.price), 0);
      expect(totalCost).toBe(625.000);
      expect(est.totalCost).toBe(totalCost);
    });

    it('should calculate profit and proposed sell price matching CostCalculatorView formula', () => {
      const est = FIXTURE_ESTIMATE_CALCULATION;
      const profitPct = est.profitPercentage || 0; // 28%
      const totalCost = est.totalCost;             // 625

      // In CostCalculatorView: calculatedPrice = totalCost * (1 + profitPercentage / 100)
      const calculatedSellPrice = totalCost * (1 + profitPct / 100);
      expect(calculatedSellPrice).toBe(800.000);
      expect(est.sellPrice).toBe(calculatedSellPrice);

      // Profit = sellPrice - totalCost = 800 - 625 = 175
      const profit = est.sellPrice - totalCost;
      expect(profit).toBe(175.000);

      // Profit percentage verification: (profit / totalCost) * 100
      const computedPct = (profit / totalCost) * 100;
      expect(Number(computedPct.toFixed(2))).toBe(28.0);
      expect(computedPct).toBeCloseTo(28.0, 5);
    });
  });

  // ─── 8. Server Services Contract Parity (T1.5A) ───────────────────────────
  describe('Server Service Contract Parity: Invoices & Estimates', () => {
    it('should verify calculateInvoiceTotals matches final invoice fixture', () => {
      const inv = FIXTURE_INVOICE_FINAL;
      const result = calculateInvoiceTotals({
        items: inv.items,
        discountType: inv.discountType || 'fixed',
        discountValue: inv.discountValue ?? inv.discount
      });

      expect(result.subtotal).toBe(inv.total);
      expect(result.discount).toBe(inv.discount);
      expect(result.netTotal).toBe(inv.netTotal);
      expect(result.tafqeet).toContain('دينار ليبي');
    });

    it('should verify calculateInvoiceTotals with percent discount', () => {
      const result = calculateInvoiceTotals({
        items: [{ sellPrice: 200, requestedQty: 5 }],
        discountType: 'percent',
        discountValue: 10
      });
      // subtotal = 1000, 10% = 100, netTotal = 900
      expect(result.subtotal).toBe(1000);
      expect(result.discount).toBe(100);
      expect(result.netTotal).toBe(900);
      expect(result.tafqeet).toBe('فقط تسعمائة دينار ليبي لا غير');
    });

    it('should verify server numberToArabicWords matches client formatter 100%', () => {
      for (const testCase of FIXTURE_TAFQEET_CASES) {
        const clientResult = numberToArabicWords(testCase.amount);
        const serverResult = serverNumberToArabicWords(testCase.amount);
        expect(serverResult).toBe(clientResult);
      }
    });

    it('should verify calculateEstimateCost matches estimate fixture', () => {
      const est = FIXTURE_ESTIMATE_CALCULATION;
      const cost = calculateEstimateCost(est.materials);
      expect(cost).toBe(est.totalCost);
      expect(cost).toBe(625);
    });

    it('should verify calculateEstimatePricing matches profitPercentage calculation', () => {
      const est = FIXTURE_ESTIMATE_CALCULATION;
      const pricing = calculateEstimatePricing({
        materials: est.materials,
        profitPercentage: est.profitPercentage
      });

      expect(pricing.totalCost).toBe(625);
      expect(pricing.sellPrice).toBe(800);
      expect(pricing.profit).toBe(175);
      expect(pricing.profitPercentage).toBe(28);
    });

    it('should verify calculateEstimatePricing matches target sellPrice calculation', () => {
      const est = FIXTURE_ESTIMATE_CALCULATION;
      const pricing = calculateEstimatePricing({
        materials: est.materials,
        sellPrice: 800
      });

      expect(pricing.totalCost).toBe(625);
      expect(pricing.sellPrice).toBe(800);
      expect(pricing.profit).toBe(175);
      expect(pricing.profitPercentage).toBe(28);
    });
  });
});

