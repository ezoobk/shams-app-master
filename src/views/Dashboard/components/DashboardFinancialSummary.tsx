import React from 'react';
import { Archive, ChevronLeft, Coins, FileCheck2, FileText, ShoppingBag } from 'lucide-react';
import { formatCurrency, numberToArabicWords } from '../../../utils/formatters';
import type { FinancialSummaryMetrics } from '../types';

export interface DashboardFinancialSummaryProps {
  currentYear: number;
  canViewInvoicesSummary: boolean;
  canViewPurchasesSummary: boolean;
  metrics: FinancialSummaryMetrics;
  onGoToInvoicesArchive: (filter?: 'نهائية' | 'الكل') => void;
  onGoToPurchases: () => void;
}

export const DashboardFinancialSummary: React.FC<DashboardFinancialSummaryProps> = ({
  currentYear,
  canViewInvoicesSummary,
  canViewPurchasesSummary,
  metrics,
  onGoToInvoicesArchive,
  onGoToPurchases,
}) => {
  const {
    finalInvoicesCount,
    allFinalInvoicesCount,
    finalInvoicesTotalAmount,
    purchaseInvoicesCount,
    allPurchaseInvoicesCount,
    totalPurchasesSum,
  } = metrics;

  return (
    <div
      className={`grid grid-cols-1 ${canViewInvoicesSummary && canViewPurchasesSummary ? 'lg:grid-cols-2' : ''} gap-4`}
    >
      {/* بطاقة الفواتير النهائية (المبيعات) */}
      {canViewInvoicesSummary && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-slate-800 text-base">إجمالي الفواتير النهائية</h2>
                    <span className="text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                      عام {currentYear}
                    </span>
                    <span className="text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-0.5 rounded-full">
                      معتمدة
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    فواتير المبيعات الصادرة والمعتمدة بالسجل الصادر لعام {currentYear}
                  </p>
                </div>
              </div>

              <button
                onClick={() => onGoToInvoicesArchive('نهائية')}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto shrink-0"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>أرشيف الفواتير</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3.5">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-500 mb-1">عدد الفواتير ({currentYear})</div>
                  <div className="text-2xl font-black text-slate-800">
                    {finalInvoicesCount}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      فاتورة ({allFinalInvoicesCount} الإجمالي)
                    </span>
                  </div>
                </div>
                <div className="w-10 h-10 bg-white text-emerald-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm">
                  <FileCheck2 className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-500 mb-1">المجموع الكلي ({currentYear})</div>
                  <div className="text-2xl font-black text-emerald-600 font-mono dir-ltr">
                    {formatCurrency(finalInvoicesTotalAmount)}{' '}
                    <span className="text-xs font-bold text-slate-600 dir-rtl">د.ل</span>
                  </div>
                </div>
                <div className="w-10 h-10 bg-white text-emerald-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm">
                  <Coins className="w-5 h-5" />
                </div>
              </div>
            </div>
          </div>

          {finalInvoicesTotalAmount > 0 && (
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div className="truncate" title={numberToArabicWords(finalInvoicesTotalAmount)}>
                <span className="text-slate-400">المبلغ بالحروف ({currentYear}):</span>{' '}
                <span className="font-bold text-slate-700">
                  {numberToArabicWords(finalInvoicesTotalAmount)} دينار ليبي
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* بطاقة فواتير المشتريات */}
      {canViewPurchasesSummary && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-slate-800 text-base">إجمالي فواتير المشتريات</h2>
                    <span className="text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                      عام {currentYear}
                    </span>
                    <span className="text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-0.5 rounded-full">
                      المشتريات والتوريد
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    فواتير شراء المواد والمصروفات المسجلة من الموردين لعام {currentYear}
                  </p>
                </div>
              </div>

              <button
                onClick={onGoToPurchases}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>سجل المشتريات</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3.5">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-500 mb-1">عدد الفواتير ({currentYear})</div>
                  <div className="text-2xl font-black text-slate-800">
                    {purchaseInvoicesCount}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      فاتورة ({allPurchaseInvoicesCount} الإجمالي)
                    </span>
                  </div>
                </div>
                <div className="w-10 h-10 bg-white text-indigo-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm">
                  <FileText className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-500 mb-1">إجمالي المشتريات ({currentYear})</div>
                  <div className="text-2xl font-black text-indigo-600 font-mono dir-ltr">
                    {formatCurrency(totalPurchasesSum)}{' '}
                    <span className="text-xs font-bold text-slate-600 dir-rtl">د.ل</span>
                  </div>
                </div>
                <div className="w-10 h-10 bg-white text-indigo-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm">
                  <Coins className="w-5 h-5" />
                </div>
              </div>
            </div>
          </div>

          {totalPurchasesSum > 0 && (
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div className="truncate" title={numberToArabicWords(totalPurchasesSum)}>
                <span className="text-slate-400">المبلغ بالحروف ({currentYear}):</span>{' '}
                <span className="font-bold text-slate-700">
                  {numberToArabicWords(totalPurchasesSum)} دينار ليبي
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
