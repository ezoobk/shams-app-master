import React from 'react';
import {
  X,
  Check,
  Clock,
  CheckCheck,
  RotateCcw,
  Factory,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import type { WorkOrderSectionStatus } from '../../types';
import { calculateDurationDays, formatDurationDaysAr } from '../../utils/formatters';
import {
  useWorkOrderStatus,
  formatReadableDateTime,
} from './hooks/useWorkOrderStatus';
import { WorkOrderStatusProductInfo } from './components/WorkOrderStatusProductInfo';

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
    materials?: Array<{ worksOf?: string | number; worksOfName?: string; isVisible?: boolean }>;
    sectionStatuses?: WorkOrderSectionStatus[];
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
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      dir="rtl"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90dvh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200 my-auto">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/40 flex items-center justify-center">
              <Factory className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">متابعة حالة أقسام التصنيع</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                تحديد حالة كل قسم بدقة وتوثيق تاريخ الإنجاز
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Product Info Card */}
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

        {/* Master Toolbar (Button to change all sections) */}
        <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-700">قائمة أقسام التصنيع:</div>
          <div className="flex items-center gap-2">
            {isAllCompleted ? (
              <button
                type="button"
                onClick={() => handleToggleAll(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-50 text-amber-700 border border-amber-300 hover:bg-amber-100 transition-colors shadow-2xs"
                title="إرجاع كافة الأقسام إلى حالة قيد التصنيع"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إرجاع جميع الأقسام لقيد التصنيع</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleToggleAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs"
                title="تعليم كافة الأقسام كمكتملة وتحديث الحالة إلى جاهز"
              >
                <CheckCheck className="w-4 h-4" />
                <span>اكتمال جميع الأقسام دفعة واحدة</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleToggleAll(!isAllCompleted)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 border border-slate-200 transition-colors"
              title="تبديل الكل"
            >
              {isAllCompleted ? 'إلغاء الكل' : 'تحديد الكل'}
            </button>
          </div>
        </div>

        {/* Sections List */}
        <div className="p-4 max-h-[50vh] overflow-y-auto space-y-3 bg-slate-50/50">
          {sections.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-sm">
              لم يتم العثور على أقسام تصنيع مسجلة. يرجى مراجعة إعدادات أنواع الأعمال.
            </div>
          ) : (
            sections.map((sec, idx) => {
              const matCount = sectionMaterialCounts.get(sec.sectionId) || 0;
              const secDurationDays = sec.isCompleted
                ? calculateDurationDays(startDateRef, sec.completedAt)
                : null;
              const secDurationText =
                secDurationDays !== null ? formatDurationDaysAr(secDurationDays) : '';
              return (
                <div
                  key={sec.sectionId}
                  className={`p-3.5 rounded-xl border transition-all ${
                    sec.isCompleted
                      ? 'bg-emerald-50/40 border-emerald-200 shadow-2xs'
                      : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {/* Section Info */}
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-slate-800 text-sm">{sec.sectionName}</h4>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              matCount > 0
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {matCount > 0 ? `${matCount} مواد مسجلة` : 'بدون مواد'}
                          </span>
                          {sec.isCompleted && secDurationText && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">
                              مدة التنفيذ: {secDurationText}
                            </span>
                          )}
                        </div>
                        {sec.isCompleted && sec.completedAt && (
                          <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-medium mt-1">
                            <Clock className="w-3 h-3 text-emerald-600" />
                            <span>تاريخ الإنجاز: {formatReadableDateTime(sec.completedAt)}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Section Controls */}
                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      {/* Date Picker (visible when completed) */}
                      {sec.isCompleted && (
                        <div
                          className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-slate-200"
                          title="تعديل تاريخ ووقت الاكتمال"
                        >
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <input
                            type="datetime-local"
                            value={sec.completedAt ? sec.completedAt.slice(0, 16) : ''}
                            onChange={(e) => handleDateChange(sec.sectionId, e.target.value)}
                            className="text-xs bg-transparent text-slate-700 font-mono outline-none cursor-pointer"
                          />
                        </div>
                      )}

                      {/* Status Toggle Button */}
                      <button
                        type="button"
                        onClick={() => handleToggleSection(sec.sectionId)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                          sec.isCompleted
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300'
                        }`}
                      >
                        {sec.isCompleted ? (
                          <>
                            <Check className="w-4 h-4 stroke-[3]" />
                            <span>مكتمل</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span>قيد التصنيع</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500 font-medium">
            {isAllCompleted ? (
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <Check className="w-4 h-4 text-emerald-600" /> سيتم حفظ حالة المنتج كـ &quot;جاهز&quot;
              </span>
            ) : (
              <span className="text-amber-700 font-bold flex items-center gap-1">
                <AlertCircle className="w-4 h-4 text-amber-600" /> سيتم حفظ حالة المنتج كـ &quot;قيد
                التصنيع&quot;
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 transition-colors"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-6 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-sm flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>حفظ وتحديث الحالة</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
