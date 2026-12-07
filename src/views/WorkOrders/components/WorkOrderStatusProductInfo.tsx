import React from 'react';
import { Calendar, Check, Clock, Sparkles } from 'lucide-react';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';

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
}) => {
  return (
    <div className="p-4 bg-slate-50 border-b border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            {woId && (
              <span className="font-mono text-xs font-bold bg-white text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                {woId}
              </span>
            )}
            <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              SN: {item.serialNumber}
            </span>
            <ProductSpecsInline
              item={item}
              exclude={['length', 'width', 'height']}
              className="text-xs text-slate-500 font-medium"
              valueClassName=""
            />
          </div>
          <h3 className="font-black text-slate-800 text-base truncate">{item.desc}</h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-0.5">
            <ProductSpecsInline item={item} exclude={['chassis']} valueClassName="" />
            {startDateRef && (
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" />
                تاريخ البدء: {new Date(startDateRef).toLocaleDateString('en-GB')}
              </span>
            )}
          </div>
        </div>

        {/* Current / Projected Status Badge */}
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-bold text-slate-400 uppercase mb-1">
            الحالة الإجمالية الحالية
          </span>
          <span
            className={`px-3 py-1 rounded-full text-xs font-black border flex items-center gap-1.5 ${
              isAllCompleted
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                : 'bg-amber-50 text-amber-700 border-amber-300'
            }`}
          >
            {isAllCompleted ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
            {isAllCompleted ? 'جاهز بالكامل' : 'قيد التصنيع'}
          </span>
          {isAllCompleted && totalDurationText && (
            <span className="text-[11px] font-bold text-emerald-700 mt-1">
              مدة الإنجاز: {totalDurationText}
            </span>
          )}
        </div>
      </div>

      {/* Progress Bar & Summary */}
      <div className="mt-4 pt-3 border-t border-slate-200/80">
        <div className="flex items-center justify-between text-xs font-bold mb-1.5">
          <span className="text-slate-600 flex items-center gap-1">
            <span>نسبة الإنجاز:</span>
            <span className="text-blue-600 font-black">{progressPercent}%</span>
            <span className="text-slate-400 font-normal">
              ({completedCount} من {totalCount} أقسام مكتملة)
            </span>
          </span>
          {isAllCompleted ? (
            <span className="text-emerald-600 flex items-center gap-1 font-black">
              <Sparkles className="w-3.5 h-3.5" /> جاهز للتسليم
            </span>
          ) : (
            <span className="text-amber-600 font-medium">متبقي {totalCount - completedCount} قسم</span>
          )}
        </div>
        <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 rounded-full ${
              isAllCompleted ? 'bg-emerald-500' : 'bg-blue-600'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
};
