import type React from 'react';
import type { PrintData, PrintLayoutMode } from '../../types';

const STAMP_AND_SIGNATURE_TYPES = new Set([
  'INVOICE',
  'SHIPPING_ORDER',
  'LETTER',
  'HR_PAYROLL',
  'HR_SETTLEMENT',
  'HR_OVERTIME_DAILY',
]);

/**
 * Returns true when the active print job renders an electronic stamp/signature
 * and is NOT in isolated 80mm thermal receipt mode.
 */
export function supportsStampAndSignature(
  printJob: Pick<PrintData, 'type' | 'printMode'> | null | undefined,
  activePrintMode?: PrintLayoutMode
): boolean {
  if (!printJob || !printJob.type) return false;
  const effectiveMode = activePrintMode ?? printJob.printMode ?? 'a4';
  if (effectiveMode === 'thermal_80mm') return false;
  return STAMP_AND_SIGNATURE_TYPES.has(printJob.type);
}

export interface PrintSessionState {
  printData: PrintData | null;
  printMode: PrintLayoutMode;
  thermalNotice: string | null;
  includeStampAndSignature: boolean;
}

/**
 * Pure state transition for opening/closing a print preview; always resets `includeStampAndSignature` to `true`.
 */
export function computeNextPrintSessionState(
  prev: PrintSessionState,
  action: React.SetStateAction<PrintData | null>
): PrintSessionState {
  const next = typeof action === 'function' ? action(prev.printData) : action;
  if (!next) {
    return {
      printData: null,
      printMode: 'a4',
      thermalNotice: null,
      includeStampAndSignature: true,
    };
  }
  const isSalesInvoice = next.type !== 'PURCHASE_INVOICE' && next.type.includes('INVOICE');
  const nextMode: PrintLayoutMode = isSalesInvoice && next.printMode === 'thermal_80mm' ? 'thermal_80mm' : 'a4';
  return {
    printData: next,
    printMode: nextMode,
    thermalNotice: null,
    includeStampAndSignature: true,
  };
}
