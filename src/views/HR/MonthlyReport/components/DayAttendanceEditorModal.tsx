import React from 'react';
import { DayAttendanceMeta, DayAttendanceTitle } from './DayAttendanceModalHeader';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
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
  if (!editingDayDate || !selectedEmployee || !editingDayAnalysis) return null;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={
        <DayAttendanceTitle
          editingDayDate={editingDayDate}
          currentDayIndex={currentDayIndex}
          employeeTimecardData={employeeTimecardData}
          onPrevDay={onPrevDay}
          onNextDay={onNextDay}
        />
      }
      description={<DayAttendanceMeta selectedEmployee={selectedEmployee} />}
      footer={
        <>
          <p className="me-auto hidden text-xs text-ink-muted sm:block">
            يتم احتساب ساعات العمل والغياب والتأخير فوراً وبشكل تلقائي بمجرد التعديل.
          </p>
          <Button onClick={onClose}>تم / إغلاق</Button>
        </>
      }
    >
      <div className="space-y-4">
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
    </Modal>
  );
};
