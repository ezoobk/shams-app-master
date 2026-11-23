import React from 'react';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { PrintToolbar } from './PrintToolbar';
import {
  WorkOrderPrintTemplate,
  InvoicePrintTemplate,
  ShippingOrderPrintTemplate,
  LetterPrintTemplate,
  EstimatePrintTemplate,
  PurchaseInvoicePrintTemplate,
  HRPayrollPrintTemplate,
  HRTimecardPrintTemplate,
  HRPayslipsPrintTemplate,
  HRSettlementPrintTemplate,
  HROvertimePrintTemplate,
} from './templates';
import type { PrintStatsRecord } from '../../hooks/usePrintManager';

export interface PrintPreviewModalProps {
  printData: any;
  setPrintData: (val: any) => void;
  appSettings: any;
  setAppSettings: React.Dispatch<React.SetStateAction<any>>;
  worksOf: any[];
  users: any[];
  currentUser: any;
  logs: any[];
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
  if (!printData) return null;

  const availablePages: { id: string; title: string }[] = [];
  if (printData.type === 'LETTER') {
    availablePages.push({ id: 'letter-main', title: `رسالة: ${printData.data?.subject || ''}` });
  } else if (printData.type === 'ESTIMATE') {
    availablePages.push({ id: 'est-main', title: `تقدير تكلفة: ${printData.data?.desc || ''}` });
    if (printData.data?.attachments) {
      printData.data.attachments
        .filter((att: any) => att.type?.startsWith('image/'))
        .forEach((_: any, attIdx: number) => {
          availablePages.push({ id: `est-att-${attIdx}`, title: 'مرفق تقدير' });
        });
    }
  } else if (printData.type === 'WORK_ORDER') {
    (printData.data?.items || []).forEach((item: any) => {
      availablePages.push({ id: `wo-${item.serialNumber}`, title: `أمر تصنيع: ${item.desc}` });
      if (item.attachments) {
        item.attachments
          .filter((att: any) => att.type?.startsWith('image/') || att.data)
          .forEach((_: any, attIdx: number) => {
            availablePages.push({
              id: `wo-att-${item.serialNumber}-${attIdx}`,
              title: `مرفق صورة (${attIdx + 1}) - ${item.desc}`,
            });
          });
      }
    });
  } else if (printData.type.includes('INVOICE')) {
    availablePages.push({ id: 'main-invoice', title: 'الفاتورة الرئيسية' });
    (printData.data?.items || []).forEach((item: any, idx: number) => {
      if (!item.isCustom) {
        const visibleMaterials = (item.materials || []).filter((m: any) => m.isVisible !== false);
        if (visibleMaterials.length > 0) {
          availablePages.push({ id: `spec-${idx}`, title: `مواصفات: ${item.desc}` });
        }
      }
      if (item.attachments) {
        item.attachments
          .filter((att: any) => att.type?.startsWith('image/'))
          .forEach((_: any, attIdx: number) => {
            availablePages.push({ id: `att-${item.id}-${attIdx}`, title: 'مرفق الفاتورة' });
          });
      }
    });
  } else if (printData.type === 'SHIPPING_ORDER') {
    availablePages.push({ id: 'shipping-order-driver', title: 'أمر نقل - نسخة السائق' });
    availablePages.push({ id: 'shipping-order-customer', title: 'إيصال استلام - نسخة الزبون' });
    if (printData.data?.attachments) {
      printData.data.attachments
        .filter((att: any) => att.type?.startsWith('image/') || att.data)
        .forEach((_: any, attIdx: number) => {
          availablePages.push({ id: `shp-att-${attIdx}`, title: `مرفق صورة (${attIdx + 1})` });
        });
    }
  } else if (printData.type === 'HR_PAYROLL') {
    availablePages.push({ id: 'hr-payroll-sheet', title: `مسير رواتب: ${printData.data?.month || ''}` });
  } else if (printData.type === 'HR_TIMECARD') {
    availablePages.push({ id: 'hr-timecard-sheet', title: `بطاقة حضور: ${printData.data?.employee?.name || ''}` });
  } else if (printData.type === 'HR_PAYSLIPS') {
    (printData.data?.slips || []).forEach((slip: any, idx: number) => {
      availablePages.push({
        id: `hr-payslip-${slip.employee?.id || idx}`,
        title: `قسيمة راتب: ${slip.employee?.name || slip.item?.employeeName || idx + 1}`,
      });
    });
  } else if (printData.type === 'HR_SETTLEMENT') {
    availablePages.push({
      id: 'hr-settlement-sheet',
      title: `مخالصة نهائية: ${printData.data?.settlement?.employeeName || ''}`,
    });
  } else if (printData.type === 'HR_OVERTIME_DAILY') {
    availablePages.push({ id: 'hr-overtime-sheet', title: `كشف العمل الإضافي: ${printData.data?.date || ''}` });
  }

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
          style={{
            ['--print-zoom' as any]: (appSettings.printScale || 90) / 100,
            ...(isMobileDevice && mobileFitWidth
              ? {
                  zoom: Math.min(
                    1,
                    Math.max(0.35, ((typeof window !== 'undefined' ? window.innerWidth : 390) - 24) / 794)
                  ),
                }
              : {
                  zoom: (appSettings.printScale || 90) / 100,
                }),
          }}
        >
          {printData.type === 'WORK_ORDER' && (
            <WorkOrderPrintTemplate
              data={printData.data}
              appSettings={appSettings}
              worksOf={worksOf}
              excludedPages={excludedPages}
            />
          )}
          {printData.type.includes('INVOICE') && (
            <InvoicePrintTemplate
              data={printData.data}
              appSettings={appSettings}
              worksOf={worksOf}
              excludedPages={excludedPages}
              users={users}
              logs={logs}
              currentUser={currentUser}
              printStats={printStats}
            />
          )}
          {printData.type === 'SHIPPING_ORDER' && (
            <ShippingOrderPrintTemplate
              data={printData.data}
              appSettings={appSettings}
              excludedPages={excludedPages}
              currentUser={currentUser}
              logs={logs}
              printStats={printStats}
            />
          )}
          {printData.type === 'LETTER' && (
            <LetterPrintTemplate
              data={printData.data}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'ESTIMATE' && (
            <EstimatePrintTemplate
              data={printData.data}
              appSettings={appSettings}
              worksOf={worksOf}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'PURCHASE_INVOICE' && (
            <PurchaseInvoicePrintTemplate
              data={printData.data}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'HR_PAYROLL' && (
            <HRPayrollPrintTemplate
              data={printData.data}
              appSettings={appSettings}
              excludedPages={excludedPages}
              currentUser={currentUser}
            />
          )}
          {printData.type === 'HR_TIMECARD' && (
            <HRTimecardPrintTemplate
              data={printData.data}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'HR_PAYSLIPS' && (
            <HRPayslipsPrintTemplate
              data={printData.data}
              appSettings={appSettings}
              excludedPages={excludedPages}
            />
          )}
          {printData.type === 'HR_SETTLEMENT' && (
            <HRSettlementPrintTemplate
              data={printData.data}
              appSettings={appSettings}
              excludedPages={excludedPages}
              currentUser={currentUser}
            />
          )}
          {printData.type === 'HR_OVERTIME_DAILY' && (
            <HROvertimePrintTemplate
              data={printData.data}
              appSettings={appSettings}
              excludedPages={excludedPages}
              currentUser={currentUser}
            />
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
};
