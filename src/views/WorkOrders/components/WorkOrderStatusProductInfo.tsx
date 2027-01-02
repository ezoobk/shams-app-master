import React from 'react';
import { Calendar, Check, Clock, Sparkles } from 'lucide-react';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';
import { Badge } from '../../../components/ui/Badge';

export interface WorkOrderStatusProductInfoProps {
  item: {
    serialNumber?: string;
    desc?: string;
    chassis?: string;
    length?: number | string;
    width?: number | string;
    height?: number | string;
  };
  woId?: string;
  startDateRef?: string;
  isAllCompleted: boolean;
  totalDurationText: string;
  progressPercent: number;
  completedCount: number;
  totalCount: number;
  /** A batch line's state comes from its ready pieces, not from its sections. */
  batch?: { ready: number; total: number };
}

export const WorkOrderStatusProductInfo: React.FC<WorkOrderStatusProductInfoProps> = ({
  item,
  woId,
  startDateRef,
  isAllCompleted,
  totalDurationText,
  progressPercent,
  completedCount,
  totalCount,
  batch,
}) => {
  const isReady = batch ? batch.ready >= batch.total : isAllCompleted;
  return (
    <div className="p-4 bg-surface-muted rounded-control space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {woId && (
              <Badge tone="neutral" className="font-mono">
                <bdi>{woId}</bdi>
              </Badge>
            )}
            <Badge tone="info" className="font-mono">
              <bdi>SN: {item.serialNumber}</bdi>
            </Badge>
            <ProductSpecsInline
              item={item}
              exclude={['length', 'width', 'height']}
              className="text-xs text-ink-muted"
              valueClassName=""
            />
          </div>
          <h3 className="font-bold text-ink text-base truncate">{item.desc}</h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted mt-0.5">
            <ProductSpecsInline item={item} exclude={['chassis']} valueClassName="" />
            {startDateRef && (
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" aria-hidden="true" />
                تاريخ البدء: {new Date(startDateRef).toLocaleDateString('en-GB')}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <span className="text-xs text-ink-muted">الحالة الإجمالية الحالية</span>
          <Badge tone={isReady ? 'success' : 'warning'}>
            {isReady ? (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {batch ? `جاهز ${batch.ready} من ${batch.total}` : isAllCompleted ? 'جاهز بالكامل' : 'قيد التصنيع'}
          </Badge>
          {isAllCompleted && totalDurationText && (
            <span className="text-xs font-bold text-success-ink">مدة الإنجاز: {totalDurationText}</span>
          )}
        </div>
      </div>

      <div className="pt-3 border-t border-border-subtle">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold mb-1.5">
          <span className="text-ink-muted flex items-center gap-1">
            نسبة الإنجاز:
            <span className="text-brand-ink">{progressPercent}%</span>
            <span className="font-normal">
              ({completedCount} من {totalCount} أقسام مكتملة)
            </span>
          </span>
          {isAllCompleted ? (
            <span className="text-success-ink flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> {batch ? 'اكتملت الأقسام' : 'جاهز للتسليم'}
            </span>
          ) : (
            <span className="text-warning-ink font-medium">متبقي {totalCount - completedCount} قسم</span>
          )}
        </div>
        <div
          className="w-full h-2 bg-border-subtle rounded-full overflow-hidden"
          role="progressbar"
          aria-label="نسبة الإنجاز"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full transition-all duration-300 rounded-full ${
              isAllCompleted ? 'bg-success-ink' : 'bg-brand-primary'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
};
