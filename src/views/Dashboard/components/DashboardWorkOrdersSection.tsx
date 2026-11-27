import React from 'react';
import { Activity, ChevronLeft, Clock, Coins, Factory } from 'lucide-react';
import { formatCurrency, numberToArabicWords } from '../../../utils/formatters';
import { formatDashboardTimeAgo } from '../utils/dashboardMovements';
import type { WorkOrderMovement, WorkOrderSummaryMetrics } from '../types';

export interface DashboardWorkOrdersSectionProps {
  currentYear: number;
  metrics: WorkOrderSummaryMetrics;
  latestWOMovements: WorkOrderMovement[];
  onGoToWorkOrders: () => void;
  onMovementClick: (movement: WorkOrderMovement) => void;
}

export const DashboardWorkOrdersSection: React.FC<DashboardWorkOrdersSectionProps> = ({
  currentYear,
  metrics,
  latestWOMovements,
  onGoToWorkOrders,
  onMovementClick,
}) => {
  const {
    activeWorkOrdersCount,
    readyWorkOrdersCount,
    thisYearWorkOrders,
    thisYearWOTotalCost,
    thisYearWOItemsCount,
  } = metrics;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-slate-800 text-base">أوامر التصنيع والإنتاج</h2>
              <span className="text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                عام {currentYear}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              إجمالي تكاليف التصنيع للعام الحالي ومتابعة أحدث الحركات على خط الإنتاج
            </p>
          </div>
        </div>

        <button
          onClick={onGoToWorkOrders}
          className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto shrink-0"
        >
          <Factory className="w-3.5 h-3.5" />
          <span>سجل أوامر التصنيع</span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* مؤشرات التكلفة وأوامر التصنيع لهذا العام */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3.5">
        <div
          onClick={onGoToWorkOrders}
          className="bg-slate-50 hover:bg-indigo-50/40 p-3.5 rounded-xl border border-slate-200 hover:border-indigo-300 transition-colors flex items-center justify-between cursor-pointer group"
          title="عرض أوامر التصنيع"
        >
          <div>
            <div className="text-xs font-bold text-slate-500 group-hover:text-indigo-700 transition-colors mb-1">
              إجمالي التكلفة هذا العام ({currentYear})
            </div>
            <div className="text-2xl font-black text-indigo-600 font-mono dir-ltr">
              {formatCurrency(thisYearWOTotalCost)}{' '}
              <span className="text-xs font-bold text-slate-600 dir-rtl">د.ل</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-white group-hover:bg-indigo-100 text-indigo-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm transition-colors">
            <Coins className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={onGoToWorkOrders}
          className="bg-slate-50 hover:bg-slate-100/70 p-3.5 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors flex items-center justify-between cursor-pointer group"
          title="عرض أوامر التصنيع"
        >
          <div>
            <div className="text-xs font-bold text-slate-500 mb-1">أوامر التصنيع (عام {currentYear})</div>
            <div className="text-2xl font-black text-slate-800">
              {thisYearWorkOrders.length}{' '}
              <span className="text-xs font-normal text-slate-500">أمر ({thisYearWOItemsCount} قطعة)</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-white text-slate-700 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm">
            <Factory className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={onGoToWorkOrders}
          className="bg-slate-50 hover:bg-amber-50/50 p-3.5 rounded-xl border border-slate-200 hover:border-amber-300 transition-colors flex items-center justify-between cursor-pointer group"
          title="عرض أوامر التصنيع النشطة"
        >
          <div>
            <div className="text-xs font-bold text-slate-500 group-hover:text-amber-700 transition-colors mb-1">
              قيد الإنتاج حالياً
            </div>
            <div className="text-2xl font-black text-amber-600">
              {activeWorkOrdersCount}{' '}
              <span className="text-xs font-normal text-slate-500">أمر نشط ({readyWorkOrdersCount} جاهز)</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-white group-hover:bg-amber-100 text-amber-600 rounded-lg border border-slate-200 flex items-center justify-center font-bold shrink-0 shadow-sm transition-colors">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* المبلغ بالحروف للتكلفة */}
      {thisYearWOTotalCost > 0 && (
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="truncate" title={numberToArabicWords(thisYearWOTotalCost)}>
            <span className="text-slate-400">إجمالي التكلفة بالحروف ({currentYear}):</span>{' '}
            <span className="font-bold text-slate-700">
              {numberToArabicWords(thisYearWOTotalCost)} دينار ليبي
            </span>
          </div>
        </div>
      )}

      {/* قسم آخر 5 حركات */}
      <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
          <h3 className="font-bold text-slate-700 text-xs sm:text-sm">آخر حركات أوامر التصنيع</h3>
          <span className="text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full">
            آخر 5 حركات
          </span>
        </div>
        <span className="text-[11px] text-slate-400">تحديث لحظي لخط الإنتاج</span>
      </div>

      {/* قائمة آخر 5 حركات */}
      <div className="pt-2.5 space-y-2.5">
        {latestWOMovements.length > 0 ? (
          latestWOMovements.map((movement, idx) => {
            const IconComponent = movement.icon;
            return (
              <div
                key={`${movement.id}-${idx}`}
                onClick={() => onMovementClick(movement)}
                className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${movement.badgeClass}`}
                  >
                    <IconComponent className="w-4 h-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${movement.badgeClass}`}
                      >
                        {movement.actionLabel}
                      </span>
                      {movement.entityId && (
                        <span className="font-mono text-[11px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200 dir-ltr">
                          {movement.entityId}
                        </span>
                      )}
                      {movement.userName && (
                        <span className="text-[11px] text-slate-400 font-medium">
                          بواسطة: <span className="text-slate-600 font-bold">{movement.userName}</span>
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-bold text-slate-800 truncate" title={movement.title}>
                      {movement.title}
                    </div>

                    {movement.details && (
                      <div className="text-[11px] text-slate-500 truncate mt-0.5" title={movement.details}>
                        {movement.details}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 text-xs">
                  <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{formatDashboardTimeAgo(movement.timestamp)}</span>
                  </span>
                  <span className="text-xs font-bold text-indigo-600 group-hover:text-indigo-800 flex items-center gap-0.5 transition-colors">
                    <span>عرض التفاصيل</span>
                    <ChevronLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" />
                  </span>
                </div>
              </div>
            );
          })
        ) : (
          <div className="py-8 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
            <Factory className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="text-xs font-bold text-slate-500">لا توجد حركات مسجلة في أوامر التصنيع حتى الآن.</p>
          </div>
        )}
      </div>
    </div>
  );
};
