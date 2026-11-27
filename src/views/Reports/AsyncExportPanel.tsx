import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Loader2,
  Lock,
  RefreshCw,
  XCircle,
} from 'lucide-react';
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
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        مكتمل ({job.progress}%)
      </span>
    );
  }
  if (job.status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:text-red-300">
        <XCircle className="h-3.5 w-3.5" />
        فشل
      </span>
    );
  }
  if (job.status === 'processing') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        قيد المعالجة ({job.progress}%)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
      <Clock className="h-3.5 w-3.5" />
      في الطابور
    </span>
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
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-800/80">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              التصدير الخلفي للتقارير (Queue &amp; Signed Export)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              جهّز ملفات CSV / JSON كبيرة في الخلفية مع روابط تنزيل موقّعة ومعزولة لكل شركة.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void fetchJobs()}
          disabled={isLoadingList}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoadingList ? 'animate-spin' : ''}`} />
          تحديث القائمة
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex min-w-[210px] flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
          نوع التقرير
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ReportJobCategory)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
          >
            {canViewFinancials && (
              <option value="financial_summary">الملخص المالي الشهري</option>
            )}
            <option value="sales_invoices">سجل فواتير المبيعات</option>
            <option value="purchase_invoices">سجل فواتير المشتريات</option>
            {canViewFinancials && (
              <option value="hr_payroll_monthly">
                {hasHrFeature
                  ? 'كشوفات الرواتب الشهرية'
                  : 'كشوفات الرواتب الشهرية (تتطلب باقة أعلى)'}
              </option>
            )}
          </select>
        </label>

        <label className="flex w-44 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
          صيغة الملف
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as ReportExportFormat)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="csv">CSV (متوافق مع Excel)</option>
            <option value="json">JSON مهيكَل</option>
          </select>
        </label>

        <button
          type="button"
          onClick={() => void handleRequestExport()}
          disabled={isSubmitting || isHrBlocked}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : isHrBlocked ? (
            <Lock className="h-4 w-4" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          تجهيز التقرير في الخلفية
        </button>
      </div>

      {isHrBlocked && (
        <div className="mt-3 rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-700/60 dark:bg-amber-900/20 dark:text-amber-300">
          تصدير كشوفات الرواتب غير مشمول في باقة البداية (starter). قم بالترقية إلى الباقة الاحترافية أو الشركات.
        </div>
      )}

      {feedbackError && (
        <div className="mt-3 rounded-lg border border-red-300/70 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800/60 dark:bg-red-900/20 dark:text-red-300">
          {feedbackError}
        </div>
      )}

      {jobs.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700/70">
          {jobs.slice(0, 6).map((job) => (
            <div
              key={job.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-700/50 dark:bg-slate-900/50"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {CATEGORY_LABELS[job.params.category] ?? job.params.category}
                </span>
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] uppercase text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                  {job.params.format}
                </span>
                {renderStatusBadge(job)}
                {job.status === 'failed' && job.errorMessage && (
                  <span className="text-red-600 dark:text-red-400">{job.errorMessage}</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {job.status === 'completed' && (
                  <button
                    type="button"
                    onClick={() => void handleDownload(job)}
                    disabled={downloadingId === job.id}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {downloadingId === job.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    تنزيل الملف
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
