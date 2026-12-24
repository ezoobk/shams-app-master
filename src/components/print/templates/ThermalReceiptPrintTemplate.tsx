import React from 'react';
import type { AppSettings, Invoice } from '../../../types/index';
import {
  buildThermalReceiptData,
  formatThermalLyd,
} from '../thermalPrintUtils';

export interface ThermalReceiptPrintTemplateProps {
  data: Invoice & { isDraft?: boolean; receiptFooter?: string };
  appSettings: AppSettings;
}

/**
 * Pure black-and-white (`#000` on `#fff`) 80mm POS receipt preview component.
 * Uses a safe 72mm printable content width, compact 2-line items layout, and `tabular-nums`.
 */
export const ThermalReceiptPrintTemplate: React.FC<ThermalReceiptPrintTemplateProps> = ({
  data,
  appSettings,
}) => {
  const receipt = buildThermalReceiptData(data, appSettings);

  return (
    <div
      id="thermal-receipt-80mm"
      dir="rtl"
      className="mx-auto w-[80mm] max-w-full bg-[#fff] text-[#000] p-[4mm] border border-black font-sans leading-snug"
    >
      <div className="mx-auto w-[72mm] max-w-full">
        <div className="text-center pb-2 border-b border-dashed border-black">
          <div className="text-[15px] font-extrabold tracking-tight text-[#000]">
            {receipt.companyNameAr}
          </div>
          {receipt.companySubtitle && (
            <div className="text-[11px] text-[#000] mt-0.5 whitespace-pre-line">{receipt.companySubtitle}</div>
          )}
          {receipt.companyPhones && (
            <div className="text-[11px] text-[#000] mt-0.5 tabular-nums" dir="ltr">
              {receipt.companyPhones}
            </div>
          )}
        </div>

        <div className="py-2 border-b border-dashed border-black text-[11px] space-y-1">
          <div className="text-center font-bold text-[12px] text-[#000]">
            {receipt.invoiceTypeLabel}
          </div>
          <div className="flex justify-between gap-2">
            <span>رقم الفاتورة:</span>
            <span className="font-bold tabular-nums" dir="ltr">
              {receipt.invoiceId}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span>التاريخ والوقت:</span>
            <span className="tabular-nums" dir="ltr">
              {receipt.dateStr} {receipt.timeStr}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span>العميل:</span>
            <span className="font-bold text-left">{receipt.customerName}</span>
          </div>
        </div>

        <div className="divide-y divide-dotted divide-black border-b border-dashed border-black py-1">
          {receipt.items.map((item, idx) => (
            <div key={`${item.desc}-${idx}`} className="py-1.5">
              <div className="text-[12px] font-bold text-[#000] break-words whitespace-pre-line">
                {idx + 1}. {item.desc}
              </div>
              <div className="flex justify-between items-baseline gap-2 text-[11px] mt-0.5 text-[#000]">
                <span className="tabular-nums" dir="ltr">
                  {item.qty} × {formatThermalLyd(item.unitPrice)}
                </span>
                <span className="font-bold tabular-nums" dir="ltr">
                  {formatThermalLyd(item.total)} د.ل
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 space-y-1 text-[12px] text-[#000]">
          <div className="flex justify-between gap-2">
            <span>المجموع الفرعي:</span>
            <span className="tabular-nums" dir="ltr">
              {formatThermalLyd(receipt.subtotal)} د.ل
            </span>
          </div>
          {receipt.discount > 0 && (
            <div className="flex justify-between gap-2">
              <span>الخصم:</span>
              <span className="tabular-nums" dir="ltr">
                -{formatThermalLyd(receipt.discount)} د.ل
              </span>
            </div>
          )}
          <div className="flex justify-between gap-2 border-y border-black py-1.5 my-1 text-[14px] font-extrabold">
            <span>الصافي النهائي:</span>
            <span className="tabular-nums" dir="ltr">
              {formatThermalLyd(receipt.netTotal)} د.ل
            </span>
          </div>
          <div className="text-[11px] font-bold text-center pt-1 text-[#000]">
            {receipt.tafqeet}
          </div>
          {receipt.notes && (
            <div className="text-[10px] border-t border-dashed border-black pt-1.5 mt-1.5 break-words whitespace-pre-line">
              ملاحظة: {receipt.notes}
            </div>
          )}
        </div>

        {receipt.footer && (
          <div className="text-center text-[10px] mt-3 whitespace-pre-wrap text-[#000]">{receipt.footer}</div>
        )}
        <div className="text-center text-[10px] mt-3 pt-1.5 border-t border-dashed border-black text-[#000]">
          شكراً لتعاملكم معنا • {receipt.companyNameAr}
        </div>
      </div>
    </div>
  );
};
