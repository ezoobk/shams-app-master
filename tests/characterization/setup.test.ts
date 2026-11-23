import { describe, it, expect } from 'vitest';
import {
  FIXTURE_CUSTOMERS,
  FIXTURE_MASTER_MATERIALS,
  FIXTURE_INVOICE_FINAL,
  FIXTURE_INVOICE_PRELIMINARY,
  FIXTURE_INVOICE_TECHNICIAN,
  FIXTURE_ESTIMATE_CALCULATION,
  FIXTURE_TAFQEET_CASES
} from './fixtures/invoices.fixture';
import {
  FIXTURE_HR_SETTINGS,
  FIXTURE_SHIFTS,
  FIXTURE_EMPLOYEES,
  FIXTURE_ATTENDANCE_LOGS,
  FIXTURE_HR_TRANSACTIONS,
  FIXTURE_HR_LEAVES,
  FIXTURE_OVERTIME_RECORDS,
  FIXTURE_PAYROLL_ITEM_MONTHLY,
  FIXTURE_END_OF_SERVICE_SETTLEMENT,
  FIXTURE_PAYROLL_RECORD
} from './fixtures/hr.fixture';
import { formatCurrency, numberToArabicWords } from '../../src/utils/formatters';

describe('T0.5.1: Characterization Environment Setup & Fixtures Verification', () => {
  describe('Vitest Test Runner & Environment', () => {
    it('should run tests successfully in node environment', () => {
      expect(true).toBe(true);
      expect(process.env.NODE_ENV).toBeDefined();
    });
  });

  describe('Invoices Fixtures Verification', () => {
    it('should have valid customer and material fixtures', () => {
      expect(FIXTURE_CUSTOMERS.length).toBeGreaterThan(0);
      expect(FIXTURE_CUSTOMERS[0].name).toContain('الأفق');
      expect(FIXTURE_MASTER_MATERIALS.length).toBeGreaterThan(0);
      expect(FIXTURE_MASTER_MATERIALS[0].unit).toBe('بار');
    });

    it('should verify final invoice math and item calculations', () => {
      const inv = FIXTURE_INVOICE_FINAL;
      const calculatedTotal = inv.items.reduce(
        (sum, item) => sum + (item.requestedQty * item.sellPrice),
        0
      );
      expect(calculatedTotal).toBe(inv.total);
      expect(inv.netTotal).toBe(inv.total - inv.discount);
      expect(inv.type).toBe('نهائية');
    });

    it('should verify preliminary and technician invoice fixtures', () => {
      expect(FIXTURE_INVOICE_PRELIMINARY.type).toBe('مبدئية');
      expect(FIXTURE_INVOICE_PRELIMINARY.netTotal).toBe(
        FIXTURE_INVOICE_PRELIMINARY.total - FIXTURE_INVOICE_PRELIMINARY.discount
      );

      expect(FIXTURE_INVOICE_TECHNICIAN.type).toBe('إنتاجية');
      expect(FIXTURE_INVOICE_TECHNICIAN.items[0].technicianName).toBeDefined();
    });

    it('should verify estimate calculation formula (cost + profit% = sell price)', () => {
      const est = FIXTURE_ESTIMATE_CALCULATION;
      const materialsCost = est.materials.reduce(
        (sum, mat) => sum + (mat.qty * mat.price),
        0
      );
      expect(materialsCost).toBe(est.totalCost);

      const calculatedSellPrice = est.totalCost * (1 + est.profitPercentage / 100);
      expect(Math.round(calculatedSellPrice)).toBe(Math.round(est.sellPrice));
    });

    it('should verify Arabic tafqeet conversion for Libyan Dinar and Dirham', () => {
      for (const testCase of FIXTURE_TAFQEET_CASES) {
        const result = numberToArabicWords(testCase.amount);
        expect(result).toBe(testCase.expectedWords);
      }
    });

    it('should verify currency formatting', () => {
      expect(formatCurrency(5500)).toBe('5,500.00');
      expect(formatCurrency(5630.25)).toBe('5,630.25');
      expect(formatCurrency(0)).toBe('0.00');
    });
  });

  describe('HR Fixtures Verification', () => {
    it('should verify HR settings fixture matches system defaults', () => {
      expect(FIXTURE_HR_SETTINGS.zkDeviceIp).toBe('192.168.16.200');
      expect(FIXTURE_HR_SETTINGS.zkDevicePort).toBe(4370);
      expect(FIXTURE_HR_SETTINGS.workDaysPerMonth).toBe(26);
      expect(FIXTURE_HR_SETTINGS.standardHoursPerDay).toBe(8);
      expect(FIXTURE_HR_SETTINGS.generalOvertimePercent).toBe(125);
    });

    it('should verify shifts (continuous, split, and night shifts)', () => {
      expect(FIXTURE_SHIFTS.length).toBe(3);

      const standardShift = FIXTURE_SHIFTS.find(s => s.id === 'SHIFT-STD-01');
      expect(standardShift).toBeDefined();
      expect(standardShift?.isSplitShift).toBe(false);
      expect(standardShift?.lateGraceMinutes).toBe(15);

      const splitShift = FIXTURE_SHIFTS.find(s => s.id === 'SHIFT-SPLIT-01');
      expect(splitShift).toBeDefined();
      expect(splitShift?.isSplitShift).toBe(true);
      expect(splitShift?.splitBreakStart).toBe('13:00');
      expect(splitShift?.splitBreakEnd).toBe('16:00');
    });

    it('should verify employee salary structures (monthly vs daily vs auto_present)', () => {
      const monthlyEmp = FIXTURE_EMPLOYEES.find(e => e.id === 'EMP-001');
      expect(monthlyEmp).toBeDefined();
      expect(monthlyEmp?.salaryType).toBe('monthly');
      // 2600 / 26 = 100/day -> 12.5/hr
      expect(monthlyEmp!.basicSalary / 26).toBe(monthlyEmp!.dailyRate);
      expect(monthlyEmp!.dailyRate / 8).toBe(monthlyEmp!.hourlyRate);

      const dailyEmp = FIXTURE_EMPLOYEES.find(e => e.id === 'EMP-003');
      expect(dailyEmp).toBeDefined();
      expect(dailyEmp?.salaryType).toBe('daily');
      expect(dailyEmp?.overtimeMode).toBe('fixed');
      expect(dailyEmp?.overtimeFixedAmount).toBe(14);

      const manualEmp = FIXTURE_EMPLOYEES.find(e => e.id === 'EMP-004');
      expect(manualEmp).toBeDefined();
      expect(manualEmp?.isZkLinked).toBe(false);
      expect(manualEmp?.attendanceMode).toBe('auto_present');
    });

    it('should verify attendance logs, transactions, and leaves fixtures', () => {
      expect(FIXTURE_ATTENDANCE_LOGS.length).toBeGreaterThan(5);
      expect(FIXTURE_HR_TRANSACTIONS.some(t => t.type === 'advance')).toBe(true);
      expect(FIXTURE_HR_TRANSACTIONS.some(t => t.type === 'bonus')).toBe(true);
      expect(FIXTURE_HR_TRANSACTIONS.some(t => t.type === 'deduction')).toBe(true);
      expect(FIXTURE_HR_LEAVES.length).toBeGreaterThan(0);
      expect(FIXTURE_OVERTIME_RECORDS.length).toBeGreaterThan(0);
    });

    it('should verify payroll item calculations match Libyan labor model', () => {
      const p = FIXTURE_PAYROLL_ITEM_MONTHLY;
      // earnedSalary = 2600 - (1 absence * 100) = 2500
      expect(p.earnedSalary).toBe(2500);

      // delayDeduction = lateDeduction + earlyDeduction
      expect(Math.round((p.lateDeduction + p.earlyDeduction) * 100) / 100).toBe(
        Math.round(p.delayDeduction * 100) / 100
      );

      // netSalary = earnedSalary + overtimeAmount + bonuses + allowances - lateDeduction - earlyDeduction - advances - deductions
      const expectedNet = Math.round(
        (p.earnedSalary + p.overtimeAmount + p.bonuses + p.allowances - p.lateDeduction - p.earlyDeduction - p.advances - p.deductions) * 100
      ) / 100;
      expect(p.netSalary).toBe(expectedNet);
    });

    it('should verify end-of-service settlement math', () => {
      const s = FIXTURE_END_OF_SERVICE_SETTLEMENT;
      expect(s.isSettled).toBe(true);
      expect(s.totalAdditions).toBe(
        s.overtimeAmount + s.bonuses + s.allowances + s.leaveBalancePayout + s.endOfServiceGratuity
      );
      expect(s.totalDeductions).toBe(
        s.delayDeduction + s.advances + s.deductions + s.otherDeductions
      );
      expect(s.netPayable).toBe(
        s.earnedSalary + s.totalAdditions - s.totalDeductions
      );
    });

    it('should verify approved monthly payroll record', () => {
      const record = FIXTURE_PAYROLL_RECORD;
      expect(record.isApproved).toBe(true);
      expect(record.month).toBe('2026-11');
      expect(record.data.length).toBeGreaterThan(0);
      expect(record.totalNet).toBe(FIXTURE_PAYROLL_ITEM_MONTHLY.netSalary);
    });
  });
});
