import { batchHasList } from '../../config/productionBatch';
import React from 'react';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { isImageAttachment } from '../../api/storageApi';
import { usePrint } from '../../context/PrintContext';
import { useCompactViewport } from '../../hooks/useCompactViewport';
import { PrintToolbar } from './PrintToolbar';
import {
  WorkOrderPrintTemplate,
  InvoicePrintTemplate,
  ThermalReceiptPrintTemplate,
  ShippingOrderPrintTemplate,
  LetterPrintTemplate,
  EstimatePrintTemplate,
  PurchaseInvoicePrintTemplate,
  HRPayrollPrintTemplate,
  HRTimecardPrintTemplate,
  HRPayslipsPrintTemplate,
  HRSettlementPrintTemplate,
  HROvertimePrintTemplate,
  StatementPrintTemplate,
  OpenWorkOrderPrintTemplate,
  type OpenWorkOrderPrintData,
  PaymentVoucherPrintTemplate,
  type StatementPrintData,
  type PaymentVoucherPrintData,
  type WorkOrderPrintData,
  type InvoicePrintTemplateProps,
  type ShippingOrderPrintData,
  type LetterPrintData,
  type EstimatePrintData,
  type PurchaseInvoicePrintData,
  type HRPayrollPrintData,
  type HRTimecardPrintData,
  type HRPayslipsPrintData,
  type HRSettlementPrintData,
  type HROvertimePrintData,
} from './templates';
import type { PrintStatsRecord } from '../../hooks/usePrintManager';
import type {
  AppSettings,
  AuditLogEntry,
  PrintData,
  PrintPayload,
  User,
  WorksOf,
} from '../../types';

export interface PrintPreviewModalProps {
  printData: PrintData | null;
  setPrintData: React.Dispatch<React.SetStateAction<PrintData | null>>;
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  worksOf: WorksOf[];
  users: User[];
  currentUser: User | null;
  logs: AuditLogEntry[];
  printStats: Record<string, PrintStatsRecord>;
  excludedPages: string[];
  setExcludedPages: React.Dispatch<React.SetStateAction<string[]>>;
  isExportingPDF: boolean;
  showPrintScaleSettings: boolean;
  setShowPrintScaleSettings: React.Dispatch<React.SetStateAction<boolean>>;
  mobileFitWidth: boolean;
  setMobileFitWidth: React.Dispatch<React.SetStateAction<boolean>>;
  isMobileDevice: boolean;
  handleExportPDFBrowser: (asShare?: boolean) => Promise<void>;
  handlePrintDirect: () => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  printData,
  setPrintData,
  appSettings,
  setAppSettings,
  worksOf,
  users,
  currentUser,
  logs,
  printStats,
  excludedPages,
  setExcludedPages,
  isExportingPDF,
  showPrintScaleSettings,
  setShowPrintScaleSettings,
  mobileFitWidth,
  setMobileFitWidth,
  isMobileDevice,
  handleExportPDFBrowser,
  handlePrintDirect,
}) => {
  const { printMode, includeStampAndSignature } = usePrint();
  const isCompactViewport = useCompactViewport(isMobileDevice);
  if (!printData) return null;

  const isSalesInvoice = printData.type !== 'PURCHASE_INVOICE' && printData.type.includes('INVOICE');
  const isThermalInvoice = isSalesInvoice && printMode === 'thermal_80mm';

  const doc = (typeof printData.data === 'object' && printData.data !== null ? printData.data : {}) as PrintPayload;

  const availablePages: { id: string; title: string }[] = [];
  if (printData.type === 'LETTER') {
    availablePages.push({ id: 'letter-main', title: `رسالة: ${doc.subject || ''}` });
  } else if (printData.type === 'ESTIMATE') {
    availablePages.push({ id: 'est-main', title: `تقدير تكلفة: ${doc.desc || ''}` });
    if (doc.attachments) {
      doc.attachments
        .filter((att) => att.type?.startsWith('image/'))
        .forEach((_, attIdx) => {
          availablePages.push({ id: `est-att-${attIdx}`, title: 'مرفق تقدير' });
        });
    }
  } else if (printData.type === 'PURCHASE_INVOICE') {
    availablePages.push({ id: 'main-purchase-invoice', title: 'فاتورة المشتريات الرئيسية' });
    if (doc.attachments) {
      doc.attachments
        .filter((att) => isImageAttachment(att))
        .forEach((_, attIdx) => {
          availablePages.push({ id: `pur-att-${attIdx}`, title: `مرفق فاتورة (${attIdx + 1})` });
        });
    }
  } else if (printData.type === 'WORK_ORDER') {
    if (batchHasList((doc.items || []) as Array<{ batchQty?: number }>)) availablePages.push({ id: 'wo-batch-list', title: 'أصناف الدفعة' });
    (doc.items || []).forEach((item) => {
      availablePages.push({ id: `wo-${item.serialNumber}`, title: `أمر تصنيع: ${item.desc}` });
      if (item.attachments) {
        item.attachments
          .filter((att) => att.type?.startsWith('image/') || att.data)
          .forEach((_, attIdx) => {
            availablePages.push({
              id: `wo-att-${item.serialNumber}-${attIdx}`,
              title: `مرفق صورة (${attIdx + 1}) - ${item.desc}`,
            });
          });
      }
    });
  } else if (isSalesInvoice) {
    availablePages.push({ id: 'main-invoice', title: 'الفاتورة الرئيسية' });
    (doc.items || []).forEach((item, idx) => {
      if (!item.isCustom) {
        const visibleMaterials = (item.materials || []).filter((m) => m.isVisible !== false);
        if (visibleMaterials.length > 0) {
          availablePages.push({ id: `spec-${idx}`, title: `مواصفات: ${item.desc}` });
        }
      }
      if (item.attachments) {
        item.attachments
          .filter((att) => att.type?.startsWith('image/'))
          .forEach((_, attIdx) => {
            availablePages.push({ id: `att-${item.id}-${attIdx}`, title: 'مرفق الفاتورة' });
          });
      }
    });
  } else if (printData.type === 'SHIPPING_ORDER') {
    availablePages.push({ id: 'shipping-order-driver', title: 'أمر نقل - نسخة السائق' });
    availablePages.push({ id: 'shipping-order-customer', title: 'إيصال استلام - نسخة الزبون' });
    if (doc.attachments) {
      doc.attachments
        .filter((att) => att.type?.startsWith('image/') || att.data)
        .forEach((_, attIdx) => {
          availablePages.push({ id: `shp-att-${attIdx}`, title: `مرفق صورة (${attIdx + 1})` });
        });
    }
  } else if (printData.type === 'HR_PAYROLL') {
    availablePages.push({ id: 'hr-payroll-sheet', title: `مسير رواتب: ${doc.month || ''}` });
  } else if (printData.type === 'HR_TIMECARD') {
    availablePages.push({ id: 'hr-timecard-sheet', title: `بطاقة حضور: ${doc.employee?.name || ''}` });
  } else if (printData.type === 'HR_PAYSLIPS') {
    (doc.slips || []).forEach((slip, idx) => {
      availablePages.push({
        id: `hr-payslip-${slip.employee?.id || idx}`,
        title: `قسيمة راتب: ${slip.employee?.name || slip.item?.employeeName || idx + 1}`,
      });
    });
  } else if (printData.type === 'HR_SETTLEMENT') {
    availablePages.push({
      id: 'hr-settlement-sheet',
      title: `مخالصة نهائية: ${doc.settlement?.employeeName || ''}`,
    });
  } else if (printData.type === 'HR_OVERTIME_DAILY') {
    availablePages.push({ id: 'hr-overtime-sheet', title: `كشف العمل الإضافي: ${doc.date || ''}` });
  } else if (printData.type === 'STATEMENT') {
    availablePages.push({ id: 'party-statement', title: 'كشف حساب' });
  } else if (printData.type === 'PAYMENT_VOUCHER') {
    availablePages.push({ id: 'payment-voucher', title: 'سند قبض / صرف' });
  } else if (printData.type === 'OPEN_WORK_ORDER') {
    availablePages.push({ id: 'open-work-order', title: 'أمر عمل' });
  }

  const printContainerStyle: React.CSSProperties & { '--print-zoom': number } = {
    '--print-zoom': (appSettings.printScale || 90) / 100,
    ...(isCompactViewport && mobileFitWidth
      ? {
          zoom: Math.min(
            1,
            Math.max(0.35, ((typeof window !== 'undefined' ? window.innerWidth : 390) - 24) / 794)
          ),
        }
      : {
          zoom: (appSettings.printScale || 90) / 100,
        }),
  };

  return (
    <ErrorBoundary>
      <div
        className="bg-slate-800 min-h-screen text-black font-sans flex flex-col print:bg-white print:min-h-0 print:h-auto"
        dir="rtl"
      >
        <PrintToolbar
          onClose={() => setPrintData(null)}
          appSettings={appSettings}
          setAppSettings={setAppSettings}
          isExportingPDF={isExportingPDF}
          handleExportPDFBrowser={handleExportPDFBrowser}
          isCompactViewport={isCompactViewport}
          isMobileDevice={isMobileDevice}
          mobileFitWidth={mobileFitWidth}
          setMobileFitWidth={setMobileFitWidth}
          handlePrintDirect={handlePrintDirect}
          showPrintScaleSettings={showPrintScaleSettings}
          setShowPrintScaleSettings={setShowPrintScaleSettings}
          availablePages={availablePages}
          excludedPages={excludedPages}
          setExcludedPages={setExcludedPages}
        />

        {/* Print Content Area */}
        <div
          id="print-content-area"
          className="w-full flex-1 bg-slate-800 p-4 sm:p-8 md:p-12 print:p-0 print:pt-0 print:bg-white overflow-x-auto flex flex-col items-center print-scaled-container"
          style={printContainerStyle}
        >
          {printData.type === 'WORK_ORDER' && (
            <WorkOrderPrintTemplate
              data={printData.data as WorkOrderPrintData}
              appSettings={appSettings}
              worksOf={worksOf}
              excludedPages={excludedPages}
            />
          )}
          {isSalesInvoice && (
            isThermalInvoice ? (
              <ThermalReceiptPrintTemplate
                data={printData.data as InvoicePrintTemplateProps['data']}
                appSettings={appSettings}
              />
            ) : (
              <InvoicePrintTemplate
                data={printData.data as InvoicePrintTemplateProps['data']}
                appSettings={appSettings}
                worksOf={worksOf}
                excludedPages={excludedPages}
                users={users}
                logs={logs}
                currentUser={currentUser}
                printStats={printStats}
                includeStampAndSignature={includeStampAndSignature}
              />
            )
          )}
          {printData.type === 'SHIPPING_ORDER' && (
            <ShippingOrderPrintTemplate
              data={printData.data as ShippingOrderPrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
              currentUser={currentUser}
              logs={logs}
              printStats={printStats}
              includeStampAndSignature={includeStampAndSignature}
            />
          )}
          {printData.type === 'LETTER' && (
            <LetterPrintTemplate
              data={printData.data as LetterPrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
              includeStampAndSignature={includeStampAndSignature}
            />
          )}
          {printData.type === 'ESTIMATE' && (
            <EstimatePrintTemplate
              data={printData.data as EstimatePrintData}
              appSettings={appSettings}
              worksOf={worksOf}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'PURCHASE_INVOICE' && (
            <PurchaseInvoicePrintTemplate
              data={printData.data as PurchaseInvoicePrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'HR_PAYROLL' && (
            <HRPayrollPrintTemplate
              data={printData.data as HRPayrollPrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
              currentUser={currentUser}
              includeStampAndSignature={includeStampAndSignature}
            />
          )}
          {printData.type === 'HR_TIMECARD' && (
            <HRTimecardPrintTemplate
              data={printData.data as HRTimecardPrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'HR_PAYSLIPS' && (
            <HRPayslipsPrintTemplate
              data={printData.data as HRPayslipsPrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'HR_SETTLEMENT' && (
            <HRSettlementPrintTemplate
              data={printData.data as HRSettlementPrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
              currentUser={currentUser}
              includeStampAndSignature={includeStampAndSignature}
            />
          )}
          {printData.type === 'OPEN_WORK_ORDER' && (
            <OpenWorkOrderPrintTemplate
              data={printData.data as OpenWorkOrderPrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'STATEMENT' && (
            <StatementPrintTemplate
              data={printData.data as StatementPrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'PAYMENT_VOUCHER' && (
            <PaymentVoucherPrintTemplate
              data={printData.data as PaymentVoucherPrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'HR_OVERTIME_DAILY' && (
            <HROvertimePrintTemplate
              data={printData.data as HROvertimePrintData}
              appSettings={appSettings}
              excludedPages={excludedPages}
              currentUser={currentUser}
              includeStampAndSignature={includeStampAndSignature}
            />
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
};
