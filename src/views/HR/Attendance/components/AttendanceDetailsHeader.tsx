import React from 'react';
import { ChevronLeft, ChevronRight, Fingerprint, UserCheck, X } from 'lucide-react';
import type { HREmployee } from '../../../../types';

interface AttendanceDetailsHeaderProps {
  viewingEmp: HREmployee;
  selectedDate: string;
  navCount: number;
  currentEmpNavIndex: number;
  onPrevEmployee: () => void;
  onNextEmployee: () => void;
  onClose: () => void;
}

/** Header bar of AttendanceDetailsModal with employee carousel switcher, ZK status pill, and close button. */
export const AttendanceDetailsHeader: React.FC<AttendanceDetailsHeaderProps> = ({
  viewingEmp,
  selectedDate,
  navCount,
  currentEmpNavIndex,
  onPrevEmployee,
  onNextEmployee,
  onClose,
}) => (
  <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex justify-between items-start gap-3 shrink-0">
    <div className="flex items-center gap-3 min-w-0">
      <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center border border-white/10 shrink-0">
        {viewingEmp.isZkLinked === false ? (
          <UserCheck className="w-5 h-5 text-purple-300" />
        ) : (
          <Fingerprint className="w-5 h-5 text-blue-300" />
        )}
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-white/10 hover:bg-white/15 p-1 rounded-2xl border border-white/10 backdrop-blur-xs transition-colors shadow-xs">
            <button
              type="button"
              onClick={onPrevEmployee}
              disabled={navCount <= 1}
              className="p-1.5 hover:bg-white/20 active:scale-95 text-slate-200 hover:text-white rounded-xl transition-all disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              title="الموظف السابق (السهم الأيمن)"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <div className="px-2 flex items-center gap-2">
              <h3 className="font-black text-base sm:text-lg text-white tracking-wide select-none break-words">
                {viewingEmp.name}
              </h3>
              {navCount > 1 && (
                <span
                  className="text-[10px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-md bg-white/20 text-slate-200"
                  title="ترتيب الموظف في القائمة"
                >
                  {currentEmpNavIndex + 1}/{navCount}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onNextEmployee}
              disabled={navCount <= 1}
              className="p-1.5 hover:bg-white/20 active:scale-95 text-slate-200 hover:text-white rounded-xl transition-all disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              title="الموظف التالي (السهم الأيسر)"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>

          {viewingEmp.isZkLinked === false ? (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/30">
              غير مربوط بالبصمة
            </span>
          ) : viewingEmp.attendanceMode === 'overtime_only' ? (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/30 text-amber-200 border border-amber-400/30 tabular-nums">
              بصمة #{viewingEmp.badgeNumber || viewingEmp.id} (إضافي فقط)
            </span>
          ) : (
            <span className="text-[11px] font-mono tabular-nums font-bold px-2 py-0.5 rounded-full bg-blue-500/30 text-blue-200 border border-blue-400/30">
              #{viewingEmp.badgeNumber || viewingEmp.id}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
          <span>{viewingEmp.deptName || 'القسم العام'}</span>
          <span>•</span>
          <span>{viewingEmp.jobTitle || 'موظف'}</span>
          <span>•</span>
          <span className="font-bold text-amber-300 font-mono">
            {new Date(selectedDate + 'T00:00:00').toLocaleDateString('ar-LY', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </span>
        </p>
      </div>
    </div>

    <button
      type="button"
      onClick={onClose}
      className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors shrink-0 cursor-pointer"
      title="إغلاق النافذة"
    >
      <X className="w-5 h-5" />
    </button>
  </div>
);
