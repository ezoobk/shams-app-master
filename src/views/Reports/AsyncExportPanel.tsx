import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Download, FileSpreadsheet, Loader2, Lock, RefreshCw, XCircle } from 'lucide-react';
import { Card, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Field, Select } from '../../components/ui/Field';
import {
  downloadBackgroundJobFile,
  enqueueReportExportJob,
  getBackgroundJobById,
  listBackgroundJobs,
  type BackgroundJobItem,
  type ReportExportFormat,
  type ReportJobCategory,
} from '../../api/jobsApi';
import { useSubscription } from '../../context/SubscriptionContext';

interface AsyncExportPanelProps {
  startDate: string;
  endDate: string;
  canExport: boolean;
  canViewFinancials: boolean;
}

const CATEGORY_LABELS: Record<ReportJobCategory, string> = {
  financial_summary: 'الملخص المالي الشهري',
  sales_invoices: 'سجل فواتير المبيعات',
  purchase_invoices: 'سجل فواتير المشتريات',
  hr_payroll_monthly: 'كشوفات الرواتب الشهرية',
};

function mergeJobUpdate(prev: BackgroundJobItem[], incoming: BackgroundJobItem): BackgroundJobItem[] {
  const existingIdx = prev.findIndex((item) => item.id === incoming.id);
  if (existingIdx === -1) {
    return [incoming, ...prev].slice(0, 12);
  }
  const next = [...prev];
  next[existingIdx] = { ...next[existingIdx], ...incoming };
  return next;
}

function renderStatusBadge(job: BackgroundJobItem) {
  if (job.status === 'completed') {
    return (
      <Badge tone="success">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
        مكتمل ({job.progress}%)
      </Badge>
    );
  }
  if (job.status === 'failed') {
    return (
      <Badge tone="danger">
        <XCircle className="h-3.5 w-3.5" aria-hidden />
        فشل
      </Badge>
    );
  }
  if (job.status === 'processing') {
    return (
      <Badge tone="info">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        قيد المعالجة ({job.progress}%)
      </Badge>
    );
  }
  return (
    <Badge tone="warning">
      <Clock className="h-3.5 w-3.5" aria-hidden />
      في الطابور
    </Badge>
  );
}

export const AsyncExportPanel: React.FC<AsyncExportPanelProps> = ({
  startDate,
  endDate,
  canExport,
  canViewFinancials,
}) => {
  const { hasFeature } = useSubscription();
  const hasHrFeature = hasFeature('hr');

  const [category, setCategory] = useState<ReportJobCategory>(
    canViewFinancials ? 'financial_summary' : 'sales_invoices'
  );
  const [format, setFormat] = useState<ReportExportFormat>('csv');
  const [jobs, setJobs] = useState<BackgroundJobItem[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const fetchJobs = useCallback(async () => {
    setIsLoadingList(true);
    const res = await listBackgroundJobs();
    if (res.success && res.data) {
      setJobs(res.data.slice(0, 12));
    }
    setIsLoadingList(false);
  }, []);

  useEffect(() => {
    if (!canExport) return;
    void fetchJobs();
  }, [canExport, fetchJobs]);

  useEffect(() => {
    if (!canExport) return;
    const handleSseJobUpdate = (ev: Event) => {
      const customEv = ev as CustomEvent<BackgroundJobItem>;
      const updated = customEv.detail;
      if (!updated || !updated.id) return;
      setJobs((prev) => mergeJobUpdate(prev, updated));
      if (updated.status === 'completed' && !updated.downloadUrl) {
        void getBackgroundJobById(updated.id).then((res) => {
          if (res.success && res.data) {
            setJobs((prev) => mergeJobUpdate(prev, res.data!));
          }
        });
      }
    };
    window.addEventListener('shams-job-updated', handleSseJobUpdate);
    return () => {
      window.removeEventListener('shams-job-updated', handleSseJobUpdate);
    };
  }, [canExport]);

  const hasActiveJobs = jobs.some((j) => j.status === 'queued' || j.status === 'processing');

  useEffect(() => {
    if (!canExport || !hasActiveJobs) return;
    const timer = window.setInterval(() => {
      void fetchJobs();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [canExport, hasActiveJobs, fetchJobs]);

  if (!canExport) {
    return null;
  }

  const handleRequestExport = async () => {
    setFeedbackError(null);
    setIsSubmitting(true);
    const res = await enqueueReportExportJob({
      category,
      format,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    });
    setIsSubmitting(false);

    if (!res.success || !res.data) {
      setFeedbackError(res.error || 'تعذر بدء مهمة التصدير في الخلفية.');
      return;
    }
    setJobs((prev) => mergeJobUpdate(prev, res.data!));
  };

  const handleDownload = async (job: BackgroundJobItem) => {
    setFeedbackError(null);
    setDownloadingId(job.id);
    try {
      let target = job;
      if (!target.downloadUrl) {
        const refreshed = await getBackgroundJobById(job.id);
        if (!refreshed.success || !refreshed.data?.downloadUrl) {
          throw new Error(refreshed.error || 'تعذر تجهيز رابط التنزيل المؤقت.');
        }
        target = refreshed.data;
        setJobs((prev) => mergeJobUpdate(prev, target));
      }
      await downloadBackgroundJobFile(target);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'تعذر تنزيل ملف التقرير.');
    } finally {
      setDownloadingId(null);
    }
  };

  const isHrBlocked = category === 'hr_payroll_monthly' && !hasHrFeature;

  return (
    <Card as="section">
      <CardHeader
        icon={FileSpreadsheet}
        title="التصدير الخلفي للتقارير (Queue & Signed Export)"
        description="جهّز ملفات CSV / JSON كبيرة في الخلفية مع روابط تنزيل موقّعة ومعزولة لكل شركة."
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} loading={isLoadingList} onClick={() => void fetchJobs()}>
            تحديث القائمة
          </Button>
        }
      />

      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_12rem_auto]">
        <Field label="نوع التقرير">
          {({ id }) => (
            <Select id={id} value={category} onChange={e => setCategory(e.target.value as ReportJobCategory)}>
              {canViewFinancials && <option value="financial_summary">الملخص المالي الشهري</option>}
              <option value="sales_invoices">سجل فواتير المبيعات</option>
              <option value="purchase_invoices">سجل فواتير المشتريات</option>
              {canViewFinancials && (
                <option value="hr_payroll_monthly">
                  {hasHrFeature ? 'كشوفات الرواتب الشهرية' : 'كشوفات الرواتب الشهرية (تتطلب باقة أعلى)'}
                </option>
              )}
            </Select>
          )}
        </Field>
        <Field label="صيغة الملف">
          {({ id }) => (
            <Select id={id} value={format} onChange={e => setFormat(e.target.value as ReportExportFormat)}>
              <option value="csv">CSV (متوافق مع Excel)</option>
              <option value="json">JSON مهيكَل</option>
            </Select>
          )}
        </Field>
        <Button
          icon={isHrBlocked ? Lock : Download}
          loading={isSubmitting}
          disabled={isHrBlocked}
          onClick={() => void handleRequestExport()}
        >
          تجهيز التقرير في الخلفية
        </Button>
      </div>

      {isHrBlocked && (
        <p className="mt-3 rounded-control bg-warning-soft px-3 py-2 text-xs text-warning-ink">
          تصدير كشوفات الرواتب غير مشمول في باقة البداية (starter). قم بالترقية إلى الباقة الاحترافية أو الشركات.
        </p>
      )}

      {feedbackError && (
        <p role="alert" className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-xs text-danger-ink">
          {feedbackError}
        </p>
      )}

      {jobs.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-border-subtle pt-3">
          {jobs.slice(0, 6).map(job => (
            <li
              key={job.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-semibold text-ink">{CATEGORY_LABELS[job.params.category] ?? job.params.category}</span>
                <Badge tone="neutral">
                  <span className="font-mono uppercase">{job.params.format}</span>
                </Badge>
                {renderStatusBadge(job)}
                {job.status === 'failed' && job.errorMessage && (
                  <span className="text-danger-ink">{job.errorMessage}</span>
                )}
              </div>
              {job.status === 'completed' && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={Download}
                  loading={downloadingId === job.id}
                  onClick={() => void handleDownload(job)}
                >
                  تنزيل الملف
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};
