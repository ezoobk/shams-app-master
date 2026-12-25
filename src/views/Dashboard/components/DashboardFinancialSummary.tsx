import React from 'react';
import { Archive, ChevronLeft, Coins, FileCheck2, FileText, ShoppingBag } from 'lucide-react';
import { formatCurrency, numberToArabicWords } from '../../../utils/formatters';
import { Card, CardHeader } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { AmountInWords, DashboardMetricBox } from './DashboardMetricBox';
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
    <div data-guide="dash-finance" className={`grid grid-cols-1 ${canViewInvoicesSummary && canViewPurchasesSummary ? 'lg:grid-cols-2' : ''} gap-4`}>
      {canViewInvoicesSummary && (
        <Card as="section" className="flex flex-col">
          <CardHeader
            icon={FileCheck2}
            title={
              <span className="flex flex-wrap items-center gap-2">
                المبيعات — الفواتير النهائية
                <Badge tone="brand">{currentYear}</Badge>
              </span>
            }
            description={`الفواتير المعتمدة في سجل الصادر لعام ${currentYear}`}
            actions={
              <Button variant="secondary" size="sm" icon={Archive} iconEnd={ChevronLeft} onClick={() => onGoToInvoicesArchive('نهائية')}>
                أرشيف الفواتير
              </Button>
            }
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DashboardMetricBox
              label="عدد الفواتير"
              value={finalInvoicesCount}
              unit={`فاتورة (${allFinalInvoicesCount} الإجمالي)`}
              icon={FileCheck2}
            />
            <DashboardMetricBox
              label="المجموع الكلي"
              value={formatCurrency(finalInvoicesTotalAmount)}
              unit="د.ل"
              icon={Coins}
              tone="success"
            />
          </div>
          {finalInvoicesTotalAmount > 0 && (
            <AmountInWords label="المبلغ بالحروف:" words={numberToArabicWords(finalInvoicesTotalAmount)} />
          )}
        </Card>
      )}

      {canViewPurchasesSummary && (
        <Card as="section" className="flex flex-col">
          <CardHeader
            icon={ShoppingBag}
            title={
              <span className="flex flex-wrap items-center gap-2">
                المشتريات والتوريد
                <Badge tone="brand">{currentYear}</Badge>
              </span>
            }
            description={`فواتير شراء المواد والمصروفات من الموردين لعام ${currentYear}`}
            actions={
              <Button variant="secondary" size="sm" icon={ShoppingBag} iconEnd={ChevronLeft} onClick={onGoToPurchases}>
                سجل المشتريات
              </Button>
            }
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DashboardMetricBox
              label="عدد الفواتير"
              value={purchaseInvoicesCount}
              unit={`فاتورة (${allPurchaseInvoicesCount} الإجمالي)`}
              icon={FileText}
            />
            <DashboardMetricBox
              label="إجمالي المشتريات"
              value={formatCurrency(totalPurchasesSum)}
              unit="د.ل"
              icon={Coins}
              tone="danger"
            />
          </div>
          {totalPurchasesSum > 0 && (
            <AmountInWords label="المبلغ بالحروف:" words={numberToArabicWords(totalPurchasesSum)} />
          )}
        </Card>
      )}
    </div>
  );
};
