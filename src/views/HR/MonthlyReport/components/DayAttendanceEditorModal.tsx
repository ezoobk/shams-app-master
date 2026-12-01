import React, { useEffect } from 'react';
import { DayAttendanceModalHeader } from './DayAttendanceModalHeader';
import { DayAttendanceBanners } from './DayAttendanceBanners';
import { DayAttendanceSlotsTable } from './DayAttendanceSlotsTable';
import { DayAttendanceRawLogsSection } from './DayAttendanceRawLogsSection';
import type {
  HREmployee,
  HRAttendanceLog,
  HRDayAttendanceAnalysis,
  HRMonthAttendanceAnalysis,
} from '../../../../types';
import type { ViewingSlot } from '../types';

export interface DayAttendanceEditorModalProps {
  editingDayDate: string | null;
  onClose: () => void;
  selectedEmployee: HREmployee;
  employeeTimecardData: HRMonthAttendanceAnalysis | null;
  editingDayAnalysis: HRDayAttendanceAnalysis | null;
  editingDayLogs: HRAttendanceLog[];
  editingSlots: ViewingSlot[];
  currentDayIndex: number;
  onPrevDay: () => void;
  onNextDay: () => void;
  editingSlotId: string | null;
  setEditingSlotId: (id: string | null) => void;
  editTimeValue: string;
  setEditTimeValue: (val: string) => void;
  slotInputTimes: { [slotId: string]: string };
  setSlotInputTimes: React.Dispatch<React.SetStateAction<{ [slotId: string]: string }>>;
  inlineAddOpen: boolean;
  setInlineAddOpen: (open: boolean) => void;
  inlineAddTime: string;
  setInlineAddTime: (time: string) => void;
  inlineAddType: 'I' | 'O';
  setInlineAddType: (type: 'I' | 'O') => void;
  inlineAddNotes: string;
  setInlineAddNotes: (notes: string) => void;
  editingRawLogId: string | null;
  setEditingRawLogId: (id: string | null) => void;
  editingRawLogTime: string;
  setEditingRawLogTime: (time: string) => void;
  hasCreatePermission: boolean;
  onQuickToggleAttendance: (date: string, status: string) => void;
  onFillMissingSlotsInModal: () => void;
  onFillAllMissingForDay: (date: string) => void;
  onResetManualDay: (date: string) => void;
  onEditExistingPunch: (logId: string, newTime: string, dateStr: string) => void;
  onQuickFillSlot: (slot: ViewingSlot, timeStr: string, targetDate: string) => void;
  onDeleteOrUndoPunch: (logId: string) => void;
  onCustomAddPunch: () => void;
}

export const DayAttendanceEditorModal: React.FC<DayAttendanceEditorModalProps> = ({
  editingDayDate,
  onClose,
  selectedEmployee,
  employeeTimecardData,
  editingDayAnalysis,
  editingDayLogs,
  editingSlots,
  currentDayIndex,
  onPrevDay,
  onNextDay,
  editingSlotId,
  setEditingSlotId,
  editTimeValue,
  setEditTimeValue,
  slotInputTimes,
  setSlotInputTimes,
  inlineAddOpen,
  setInlineAddOpen,
  inlineAddTime,
  setInlineAddTime,
  inlineAddType,
  setInlineAddType,
  inlineAddNotes,
  setInlineAddNotes,
  editingRawLogId,
  setEditingRawLogId,
  editingRawLogTime,
  setEditingRawLogTime,
  hasCreatePermission,
  onQuickToggleAttendance,
  onFillMissingSlotsInModal,
  onFillAllMissingForDay,
  onResetManualDay,
  onEditExistingPunch,
  onQuickFillSlot,
  onDeleteOrUndoPunch,
  onCustomAddPunch,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!editingDayDate) return;
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingDayDate, onClose]);

  if (!editingDayDate || !selectedEmployee || !editingDayAnalysis) return null;

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95 border border-slate-200">
        {/* Modal Header with Day Switcher */}
        <DayAttendanceModalHeader
          editingDayDate={editingDayDate}
          currentDayIndex={currentDayIndex}
          employeeTimecardData={employeeTimecardData}
          selectedEmployee={selectedEmployee}
          onPrevDay={onPrevDay}
          onNextDay={onNextDay}
          onClose={onClose}
        />

        {/* Modal Body (Scrollable) */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Top KPI Summary Chips & Banners */}
          <DayAttendanceBanners
            editingDayDate={editingDayDate}
            editingDayAnalysis={editingDayAnalysis}
            editingDayLogs={editingDayLogs}
            onFillAllMissingForDay={onFillAllMissingForDay}
            onQuickToggleAttendance={onQuickToggleAttendance}
            onResetManualDay={onResetManualDay}
          />

          {/* Required Punch Slots Section */}
          <DayAttendanceSlotsTable
            editingSlots={editingSlots}
            editingDayDate={editingDayDate}
            editingDayAnalysis={editingDayAnalysis}
            editingDayLogs={editingDayLogs}
            editingSlotId={editingSlotId}
            setEditingSlotId={setEditingSlotId}
            editTimeValue={editTimeValue}
            setEditTimeValue={setEditTimeValue}
            slotInputTimes={slotInputTimes}
            setSlotInputTimes={setSlotInputTimes}
            hasCreatePermission={hasCreatePermission}
            onQuickToggleAttendance={onQuickToggleAttendance}
            onFillMissingSlotsInModal={onFillMissingSlotsInModal}
            onResetManualDay={onResetManualDay}
            onEditExistingPunch={onEditExistingPunch}
            onQuickFillSlot={onQuickFillSlot}
            onDeleteOrUndoPunch={onDeleteOrUndoPunch}
          />

          {/* Raw Punches of the Day Section */}
          <DayAttendanceRawLogsSection
            editingDayLogs={editingDayLogs}
            editingDayDate={editingDayDate}
            inlineAddOpen={inlineAddOpen}
            setInlineAddOpen={setInlineAddOpen}
            inlineAddTime={inlineAddTime}
            setInlineAddTime={setInlineAddTime}
            inlineAddType={inlineAddType}
            setInlineAddType={setInlineAddType}
            inlineAddNotes={inlineAddNotes}
            setInlineAddNotes={setInlineAddNotes}
            editingRawLogId={editingRawLogId}
            setEditingRawLogId={setEditingRawLogId}
            editingRawLogTime={editingRawLogTime}
            setEditingRawLogTime={setEditingRawLogTime}
            onCustomAddPunch={onCustomAddPunch}
            onEditExistingPunch={onEditExistingPunch}
            onDeletePunch={onDeleteOrUndoPunch}
          />
        </div>

        {/* Modal Footer */}
        <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs">
          <div className="text-slate-500">
            يتم احتساب ساعات العمل والغياب والتأخير فوراً وبشكل تلقائي بمجرد التعديل.
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl transition-colors shadow-xs"
          >
            تم / إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
