import React from 'react';
import { Fingerprint, UserCheck } from 'lucide-react';
import type { HREmployee } from '../../../../types';

interface EmployeeZkModeSectionProps {
  editingEmp: HREmployee;
  employeesCount: number;
  onChange: (next: HREmployee) => void;
}

/** ZKTeco link vs manual tracking mode selector inside EmployeeFormModal. */
export const EmployeeZkModeSection: React.FC<EmployeeZkModeSectionProps> = ({
  editingEmp,
  employeesCount,
  onChange,
}) => (
  <div className="p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
    <div className="flex flex-wrap justify-between items-center gap-2">
      <label className="text-xs font-bold text-slate-800 flex items-center gap-2">
        <Fingerprint className="w-4 h-4 text-blue-600 shrink-0" />
        <span>نوع تسجيل الموظف وارتباطه بجهاز البصمة (ZKTeco)</span>
      </label>
      <span
        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
          editingEmp.isZkLinked === false
            ? 'bg-purple-100 text-purple-800'
            : editingEmp.attendanceMode === 'overtime_only'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-blue-100 text-blue-800'
        }`}
      >
        {editingEmp.isZkLinked === false
          ? 'موظف يدوي (بدون بصمة)'
          : editingEmp.attendanceMode === 'overtime_only'
            ? 'بصمة للإضافي فقط'
            : 'مربوط بالجهاز (حضور كامل)'}
      </span>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div
        onClick={() =>
          onChange({
            ...editingEmp,
            isZkLinked: true,
            attendanceMode: editingEmp.attendanceMode === 'overtime_only' ? 'overtime_only' : 'biometric',
            badgeNumber: editingEmp.badgeNumber || String(employeesCount + 1),
          })
        }
        className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-start gap-3 ${
          editingEmp.isZkLinked !== false
            ? 'bg-blue-50/90 border-blue-500 shadow-xs'
            : 'bg-white border-slate-200 hover:border-slate-300'
        }`}
      >
        <div
          className={`p-2 rounded-lg shrink-0 ${
            editingEmp.isZkLinked !== false ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
          }`}
        >
          <Fingerprint className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xs font-bold text-slate-900">مربوط بجهاز البصمة (ZKTeco)</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            مسجل في الجهاز برقم بصمة وتُسحب حركات حضوره وانصرافه آلياً
          </div>
        </div>
      </div>

      <div
        onClick={() =>
          onChange({
            ...editingEmp,
            isZkLinked: false,
            attendanceMode: editingEmp.salaryType === 'daily' ? 'manual' : 'auto_present',
            badgeNumber: '',
          })
        }
        className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-start gap-3 ${
          editingEmp.isZkLinked === false
            ? 'bg-purple-50/90 border-purple-500 shadow-xs'
            : 'bg-white border-slate-200 hover:border-slate-300'
        }`}
      >
        <div
          className={`p-2 rounded-lg shrink-0 ${
            editingEmp.isZkLinked === false ? 'bg-purple-600 text-white' : 'bg-slate-100 text-slate-500'
          }`}
        >
          <UserCheck className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xs font-bold text-slate-900">غير مربوط بجهاز البصمة (يدوي / معتمد)</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            يتقاضى مرتب شهري أو يومي دون الحاجة للبصم على الجهاز
          </div>
        </div>
      </div>
    </div>

    {editingEmp.isZkLinked !== false && (
      <div className="pt-3 border-t border-slate-200/80 space-y-2">
        <label className="block text-xs font-bold text-slate-700">نظام تسجيل وحساب البصمة للموظف:</label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label
            className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-start gap-2.5 transition-all ${
              editingEmp.attendanceMode !== 'overtime_only'
                ? 'bg-white border-blue-400 font-bold text-blue-900 shadow-2xs'
                : 'bg-slate-100/70 border-slate-200 text-slate-600'
            }`}
          >
            <input
              type="radio"
              name="zkAttendanceMode"
              checked={editingEmp.attendanceMode !== 'overtime_only'}
              onChange={() => onChange({ ...editingEmp, attendanceMode: 'biometric' })}
              className="text-blue-600 mt-0.5"
            />
            <div>
              <div>حضور وانصراف كامل بالبصمة (الافتراضي)</div>
              <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                مطالب ببصمة الدخول والخروج للدوام الرسمي، ويُخصم عليه التأخير والخروج المبكر والغياب إذا لم يبصم.
              </div>
            </div>
          </label>

          <label
            className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-start gap-2.5 transition-all ${
              editingEmp.attendanceMode === 'overtime_only'
                ? 'bg-white border-amber-400 font-bold text-amber-900 shadow-2xs'
                : 'bg-slate-100/70 border-slate-200 text-slate-600'
            }`}
          >
            <input
              type="radio"
              name="zkAttendanceMode"
              checked={editingEmp.attendanceMode === 'overtime_only'}
              onChange={() => onChange({ ...editingEmp, attendanceMode: 'overtime_only' })}
              className="text-amber-600 mt-0.5"
            />
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span>بصمة لاحتساب الإضافي فقط</span>
                <span className="bg-amber-100 text-amber-800 text-[9px] px-1.5 py-0.2 rounded-full font-bold">
                  دوام معتمد
                </span>
              </div>
              <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                غير مطالب بتسجيل الدخول والخروج للدوام الرسمي (حاضر تلقائياً وبدون أي خصم)، وبصماته تُسجل حصراً لاحتساب ساعات العمل الإضافي.
              </div>
            </div>
          </label>
        </div>
      </div>
    )}

    {editingEmp.isZkLinked === false && (
      <div className="pt-3 border-t border-slate-200/80 space-y-2">
        <label className="block text-xs font-bold text-slate-700">آلية احتساب الدوام والحضور للراتب:</label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label
            className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-start gap-2.5 transition-all ${
              editingEmp.attendanceMode !== 'manual'
                ? 'bg-white border-purple-400 font-bold text-purple-900 shadow-2xs'
                : 'bg-slate-100/70 border-slate-200 text-slate-600'
            }`}
          >
            <input
              type="radio"
              name="attendanceMode"
              checked={editingEmp.attendanceMode !== 'manual'}
              onChange={() => onChange({ ...editingEmp, attendanceMode: 'auto_present' })}
              className="text-purple-600 mt-0.5"
            />
            <div>
              <div>دوام كامل معتمد تلقائياً (الافتراضي للمرتب الشهري)</div>
              <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                يُعتبر حاضراً في كافة أيام العمل الرسمية وتُصرف مستحقاته كاملة ما لم تسجل إجازة أو غياب
              </div>
            </div>
          </label>

          <label
            className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-start gap-2.5 transition-all ${
              editingEmp.attendanceMode === 'manual'
                ? 'bg-white border-purple-400 font-bold text-purple-900 shadow-2xs'
                : 'bg-slate-100/70 border-slate-200 text-slate-600'
            }`}
          >
            <input
              type="radio"
              name="attendanceMode"
              checked={editingEmp.attendanceMode === 'manual'}
              onChange={() => onChange({ ...editingEmp, attendanceMode: 'manual' })}
              className="text-purple-600 mt-0.5"
            />
            <div>
              <div>تسجيل يدوي بحسب الأيام الفعلية (الأنسب لليومية)</div>
              <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                يُحسب الحضور فقط في الأيام التي يُسجل فيها حضوره من شاشة الحضور اليومي
              </div>
            </div>
          </label>
        </div>
      </div>
    )}
  </div>
);
