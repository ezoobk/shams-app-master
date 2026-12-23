import React from 'react';
import { Check, Clock, CheckCheck, RotateCcw, Factory, AlertCircle } from 'lucide-react';
import type { WorkOrderSectionStatus } from '../../types';
import { calculateDurationDays, formatDurationDaysAr } from '../../utils/formatters';
import { useWorkOrderStatus, formatReadableDateTime } from './hooks/useWorkOrderStatus';
import { WorkOrderStatusProductInfo } from './components/WorkOrderStatusProductInfo';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Field';

export interface WorkOrderStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: {
    serialNumber?: string;
    desc?: string;
    chassis?: string;
    length?: number | string;
    width?: number | string;
    height?: number | string;
    _woDate?: string;
    date?: string;
    materials?: Array<{ worksOf?: string | number; worksOfName?: string; isVisible?: boolean; qty?: number | string }>;
    sectionStatuses?: WorkOrderSectionStatus[];
    sectionIds?: string[] | null;
    mfgStatus?: string;
    status?: string;
    completedAt?: string;
  } | null;
  woId?: string;
  woDate?: string;
  worksOf: Array<{ id: string | number; name?: string }>;
  onSave: (statuses: WorkOrderSectionStatus[], newMfgStatus: string) => void;
}

export const WorkOrderStatusModal: React.FC<WorkOrderStatusModalProps> = ({
  isOpen,
  onClose,
  item,
  woId,
  woDate,
  worksOf,
  onSave,
}) => {
  const {
    sections,
    startDateRef,
    sectionMaterialCounts,
    completedCount,
    totalCount,
    isAllCompleted,
    progressPercent,
    totalDurationText,
    handleToggleSection,
    handleDateChange,
    handleToggleAll,
    handleSave,
  } = useWorkOrderStatus({
    isOpen,
    item,
    woDate,
    worksOf,
    onSave,
  });

  if (!isOpen || !item) return null;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Factory className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          متابعة حالة أقسام التصنيع
        </span>
      }
      description="تحديد حالة كل قسم بدقة وتوثيق تاريخ الإنجاز"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <p
            className={`text-xs font-bold flex items-center gap-1.5 ${
              isAllCompleted ? 'text-success-ink' : 'text-warning-ink'
            }`}
          >
            {isAllCompleted ? (
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            سيتم حفظ حالة المنتج كـ &quot;{isAllCompleted ? 'جاهز' : 'قيد التصنيع'}&quot;
          </p>
          <div className="flex items-center gap-2 justify-end">
            <Button variant="ghost" onClick={onClose}>
              إلغاء
            </Button>
            <Button icon={Check} onClick={handleSave}>
              حفظ وتحديث الحالة
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <WorkOrderStatusProductInfo
          item={item}
          woId={woId}
          startDateRef={startDateRef}
          isAllCompleted={isAllCompleted}
          totalDurationText={totalDurationText}
          progressPercent={progressPercent}
          completedCount={completedCount}
          totalCount={totalCount}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-ink">قائمة أقسام التصنيع</h3>
          <div className="flex flex-wrap items-center gap-2">
            {isAllCompleted ? (
              <Button
                size="sm"
                variant="secondary"
                icon={RotateCcw}
                onClick={() => handleToggleAll(false)}
                title="إرجاع كافة الأقسام إلى حالة قيد التصنيع"
              >
                إرجاع جميع الأقسام لقيد التصنيع
              </Button>
            ) : (
              <Button
                size="sm"
                variant="soft"
                icon={CheckCheck}
                onClick={() => handleToggleAll(true)}
                title="تعليم كافة الأقسام كمكتملة وتحديث الحالة إلى جاهز"
              >
                اكتمال جميع الأقسام دفعة واحدة
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => handleToggleAll(!isAllCompleted)} title="تبديل الكل">
              {isAllCompleted ? 'إلغاء الكل' : 'تحديد الكل'}
            </Button>
          </div>
        </div>

        {sections.length === 0 ? (
          <p className="text-center py-8 text-ink-muted text-sm">
            لم يتم العثور على أقسام تصنيع مسجلة. يرجى مراجعة «التقديرات ← أقسام الأعمال والبنود».
          </p>
        ) : (
          <ol className="space-y-2.5">
            {sections.map((sec, idx) => {
              const matCount = sectionMaterialCounts.get(sec.sectionId) || 0;
              const secDurationDays = sec.isCompleted ? calculateDurationDays(startDateRef, sec.completedAt) : null;
              const secDurationText = secDurationDays !== null ? formatDurationDaysAr(secDurationDays) : '';
              return (
                <li
                  key={sec.sectionId}
                  className={`p-3.5 rounded-control border transition-colors ${
                    sec.isCompleted
                      ? 'bg-success-soft/40 border-success-ink/25'
                      : 'bg-surface-card border-border-subtle'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-surface-muted text-ink-muted text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-ink text-sm">{sec.sectionName}</h4>
                          <Badge tone={matCount > 0 ? 'info' : 'neutral'}>
                            {matCount > 0 ? `المواد: ${matCount}` : 'بدون مواد'}
                          </Badge>
                          {sec.isCompleted && secDurationText && (
                            <Badge tone="success">مدة التنفيذ: {secDurationText}</Badge>
                          )}
                        </div>
                        {sec.isCompleted && sec.completedAt && (
                          <p className="flex items-center gap-1 text-xs text-success-ink mt-1">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            تاريخ الإنجاز: {formatReadableDateTime(sec.completedAt)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 justify-end shrink-0">
                      {sec.isCompleted && (
                        <Input
                          type="datetime-local"
                          aria-label={`تاريخ ووقت اكتمال ${sec.sectionName}`}
                          title="تعديل تاريخ ووقت الاكتمال"
                          value={sec.completedAt ? sec.completedAt.slice(0, 16) : ''}
                          onChange={(e) => handleDateChange(sec.sectionId, e.target.value)}
                          className="w-auto text-xs"
                        />
                      )}
                      <Button
                        size="sm"
                        variant={sec.isCompleted ? 'primary' : 'secondary'}
                        icon={sec.isCompleted ? Check : Clock}
                        aria-pressed={sec.isCompleted}
                        onClick={() => handleToggleSection(sec.sectionId)}
                        className={sec.isCompleted ? 'bg-success-ink! hover:opacity-90' : ''}
                      >
                        {sec.isCompleted ? 'مكتمل' : 'قيد التصنيع'}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </Modal>
  );
};
