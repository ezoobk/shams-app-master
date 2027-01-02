import { useState, useEffect, useMemo } from 'react';
import type { WorkOrderSectionStatus } from '../../../types';
import { calculateDurationDays, formatDurationDaysAr, parseDateSafely } from '../../../utils/formatters';
import { batchQtyOf, isBatchLine, readyQtyOf } from '../../../config/productionBatch';
import { hasOwnSections, itemSections } from '../../../utils/itemSections';

export const getNowLocalISO = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

export const formatReadableDateTime = (isoString?: string) => {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleString('ar-LY', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
};

export interface UseWorkOrderStatusProps {
  isOpen: boolean;
  item: {
    _woDate?: string;
    date?: string;
    materials?: Array<{ worksOf?: string | number; worksOfName?: string; isVisible?: boolean; qty?: number | string }>;
    sectionStatuses?: WorkOrderSectionStatus[];
    /** Own section list of a product (its estimate was limited to some sections). */
    sectionIds?: string[] | null;
    mfgStatus?: string;
    status?: string;
    completedAt?: string;
    batchQty?: number;
    readyQty?: number;
  } | null;
  woDate?: string;
  worksOf: Array<{ id: string | number; name?: string }>;
  onSave: (statuses: WorkOrderSectionStatus[], newMfgStatus: string, readyQty?: number) => void;
}

export function useWorkOrderStatus({
  isOpen,
  item,
  woDate,
  worksOf,
  onSave,
}: UseWorkOrderStatusProps) {
  const [sections, setSections] = useState<WorkOrderSectionStatus[]>([]);
  /** Batch lines: the pieces finished so far, as typed. */
  const [readyInput, setReadyInput] = useState('');
  const isBatch = isBatchLine(item);
  const batchQty = item ? batchQtyOf(item) : 1;
  const readyQty = Math.min(batchQty, Math.max(0, Math.floor(Number(readyInput) || 0)));
  const startDateRef = woDate || item?._woDate || item?.date;

  useEffect(() => {
    if (!isOpen || !item) return;
    setReadyInput(String(readyQtyOf(item)));

    const existingStatuses = new Map<string, WorkOrderSectionStatus>();
    if (Array.isArray(item.sectionStatuses)) {
      item.sectionStatuses.forEach((s: WorkOrderSectionStatus) => {
        if (s?.sectionId) existingStatuses.set(String(s.sectionId), s);
      });
    }

    // A product with its own section list tracks only those stages, in its own order.
    const ownSections = hasOwnSections(item);
    const sectionsMap = new Map<string, string>();
    if (ownSections) {
      itemSections(item, worksOf || []).forEach((s) => {
        sectionsMap.set(s.id, s.isDeleted ? existingStatuses.get(s.id)?.sectionName || s.name : s.name);
      });
    } else {
      (worksOf || []).forEach((w) => {
        if (w?.id) sectionsMap.set(String(w.id), w.name || 'قسم بدون اسم');
      });

      if (Array.isArray(item.materials)) {
        item.materials.forEach((m) => {
          if (m?.worksOf && !sectionsMap.has(String(m.worksOf))) {
            sectionsMap.set(String(m.worksOf), m.worksOfName || `قسم ${m.worksOf}`);
          }
        });
      }
    }

    const isInitiallyReady = item.mfgStatus === 'جاهز' || item.status === 'جاهز';
    const fallbackReadyDate = item.completedAt || getNowLocalISO();

    const mergedSections: WorkOrderSectionStatus[] = [];
    sectionsMap.forEach((secName, secId) => {
      const existing = existingStatuses.get(secId);
      if (existing) {
        mergedSections.push({
          sectionId: secId,
          sectionName: secName,
          isCompleted: Boolean(existing.isCompleted),
          completedAt: existing.completedAt || (existing.isCompleted ? fallbackReadyDate : undefined),
          durationDays: existing.durationDays,
        });
      } else {
        mergedSections.push({
          sectionId: secId,
          sectionName: secName,
          isCompleted: isInitiallyReady,
          completedAt: isInitiallyReady ? fallbackReadyDate : undefined,
        });
      }
    });

    // Stages such a product no longer has are dropped; others keep statuses of removed sections.
    if (!ownSections) {
      existingStatuses.forEach((existing, secId) => {
        if (!sectionsMap.has(secId)) {
          mergedSections.push(existing);
        }
      });
    }

    setSections(mergedSections);
  }, [isOpen, item, worksOf]);

  const sectionMaterialCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (item && Array.isArray(item.materials)) {
      item.materials.forEach((m) => {
        if (m.isVisible === false || !(Number(m.qty) > 0)) return;
        const key = String(m.worksOf || 'other');
        counts.set(key, (counts.get(key) || 0) + 1);
      });
    }
    return counts;
  }, [item]);

  const completedCount = sections.filter((s) => s.isCompleted).length;
  const totalCount = sections.length;
  const isAllCompleted = totalCount > 0 && completedCount === totalCount;
  // A batch is ready when all its pieces are, whatever its sections say.
  const isReady = isBatch ? readyQty >= batchQty : isAllCompleted;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const latestCompletionDate = (() => {
    if (!isAllCompleted) return null;
    const dates = sections
      .filter((s) => s.isCompleted && s.completedAt)
      .map((s) => ({ raw: s.completedAt!, ts: parseDateSafely(s.completedAt).getTime() }))
      .filter((d) => d.ts > 0)
      .sort((a, b) => b.ts - a.ts);
    return dates.length > 0 ? dates[0].raw : null;
  })();

  const totalDurationDays = latestCompletionDate
    ? calculateDurationDays(startDateRef, latestCompletionDate)
    : null;
  const totalDurationText =
    totalDurationDays !== null ? formatDurationDaysAr(totalDurationDays) : '';

  const handleToggleSection = (sectionId: string) => {
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.sectionId === sectionId) {
          const nextState = !sec.isCompleted;
          const nextCompletedAt = nextState ? sec.completedAt || getNowLocalISO() : undefined;
          const durationDays =
            nextState && nextCompletedAt
              ? (calculateDurationDays(startDateRef, nextCompletedAt) ?? undefined)
              : undefined;
          return {
            ...sec,
            isCompleted: nextState,
            completedAt: nextCompletedAt,
            durationDays,
          };
        }
        return sec;
      })
    );
  };

  const handleDateChange = (sectionId: string, newDate: string) => {
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.sectionId === sectionId) {
          const durationDays =
            sec.isCompleted && newDate
              ? (calculateDurationDays(startDateRef, newDate) ?? undefined)
              : undefined;
          return {
            ...sec,
            completedAt: newDate,
            durationDays,
          };
        }
        return sec;
      })
    );
  };

  const handleToggleAll = (markAsCompleted: boolean) => {
    const nowIso = getNowLocalISO();
    setSections((prev) =>
      prev.map((sec) => {
        const nextCompletedAt = markAsCompleted ? sec.completedAt || nowIso : undefined;
        const durationDays =
          markAsCompleted && nextCompletedAt
            ? (calculateDurationDays(startDateRef, nextCompletedAt) ?? undefined)
            : undefined;
        return {
          ...sec,
          isCompleted: markAsCompleted,
          completedAt: nextCompletedAt,
          durationDays,
        };
      })
    );
  };

  const handleSave = () => {
    const newMfgStatus = isReady ? 'جاهز' : 'قيد التصنيع';
    const enrichedSections = sections.map((sec) => ({
      ...sec,
      durationDays:
        sec.isCompleted && sec.completedAt
          ? (calculateDurationDays(startDateRef, sec.completedAt) ?? sec.durationDays)
          : undefined,
    }));
    onSave(enrichedSections, newMfgStatus, isBatch ? readyQty : undefined);
  };

  return {
    sections,
    startDateRef,
    sectionMaterialCounts,
    completedCount,
    totalCount,
    isAllCompleted,
    isReady,
    isBatch,
    batchQty,
    readyQty,
    readyInput,
    setReadyInput,
    progressPercent,
    totalDurationText,
    handleToggleSection,
    handleDateChange,
    handleToggleAll,
    handleSave,
  };
}
