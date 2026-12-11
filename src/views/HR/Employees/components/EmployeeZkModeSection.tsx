import React from 'react';
import { Fingerprint, UserCheck } from 'lucide-react';
import type { HREmployee } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';
import { ChoiceCard } from './ChoiceCard';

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
}) => {
  const linked = editingEmp.isZkLinked !== false;
  const overtimeOnly = editingEmp.attendanceMode === 'overtime_only';

  return (
    <section className="space-y-3 rounded-card border border-border-subtle p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Fingerprint className="h-4 w-4 shrink-0 text-brand-primary" aria-hidden />
          <span>نوع تسجيل الموظف وارتباطه بجهاز البصمة (ZKTeco)</span>
        </h4>
        <Badge tone={!linked ? 'info' : overtimeOnly ? 'warning' : 'brand'}>
          {!linked ? 'موظف يدوي (بدون بصمة)' : overtimeOnly ? 'بصمة للإضافي فقط' : 'مربوط بالجهاز (حضور كامل)'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <ChoiceCard
          name="zkLinked"
          icon={Fingerprint}
          checked={linked}
          onSelect={() =>
            onChange({
              ...editingEmp,
              isZkLinked: true,
              attendanceMode: overtimeOnly ? 'overtime_only' : 'biometric',
              badgeNumber: editingEmp.badgeNumber || String(employeesCount + 1),
            })
          }
          title="مربوط بجهاز البصمة (ZKTeco)"
          description="مسجل في الجهاز برقم بصمة وتُسحب حركات حضوره وانصرافه آلياً"
        />
        <ChoiceCard
          name="zkLinked"
          icon={UserCheck}
          checked={!linked}
          onSelect={() =>
            onChange({
              ...editingEmp,
              isZkLinked: false,
              attendanceMode: editingEmp.salaryType === 'daily' ? 'manual' : 'auto_present',
              badgeNumber: '',
            })
          }
          title="غير مربوط بجهاز البصمة (يدوي / معتمد)"
          description="يتقاضى مرتب شهري أو يومي دون الحاجة للبصم على الجهاز"
        />
      </div>

      {linked && (
        <div className="space-y-2 border-t border-border-subtle pt-3">
          <p className="text-xs font-bold text-ink">نظام تسجيل وحساب البصمة للموظف:</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <ChoiceCard
              name="zkAttendanceMode"
              checked={!overtimeOnly}
              onSelect={() => onChange({ ...editingEmp, attendanceMode: 'biometric' })}
              title="حضور وانصراف كامل بالبصمة (الافتراضي)"
              description="مطالب ببصمة الدخول والخروج للدوام الرسمي، ويُخصم عليه التأخير والخروج المبكر والغياب إذا لم يبصم."
            />
            <ChoiceCard
              name="zkAttendanceMode"
              checked={overtimeOnly}
              onSelect={() => onChange({ ...editingEmp, attendanceMode: 'overtime_only' })}
              title={
                <span className="flex flex-wrap items-center gap-1.5">
                  بصمة لاحتساب الإضافي فقط <Badge tone="warning">دوام معتمد</Badge>
                </span>
              }
              description="غير مطالب بتسجيل الدخول والخروج للدوام الرسمي (حاضر تلقائياً وبدون أي خصم)، وبصماته تُسجل حصراً لاحتساب ساعات العمل الإضافي."
            />
          </div>
        </div>
      )}

      {!linked && (
        <div className="space-y-2 border-t border-border-subtle pt-3">
          <p className="text-xs font-bold text-ink">آلية احتساب الدوام والحضور للراتب:</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <ChoiceCard
              name="attendanceMode"
              checked={editingEmp.attendanceMode !== 'manual'}
              onSelect={() => onChange({ ...editingEmp, attendanceMode: 'auto_present' })}
              title="دوام كامل معتمد تلقائياً (الافتراضي للمرتب الشهري)"
              description="يُعتبر حاضراً في كافة أيام العمل الرسمية وتُصرف مستحقاته كاملة ما لم تسجل إجازة أو غياب"
            />
            <ChoiceCard
              name="attendanceMode"
              checked={editingEmp.attendanceMode === 'manual'}
              onSelect={() => onChange({ ...editingEmp, attendanceMode: 'manual' })}
              title="تسجيل يدوي بحسب الأيام الفعلية (الأنسب لليومية)"
              description="يُحسب الحضور فقط في الأيام التي يُسجل فيها حضوره من شاشة الحضور اليومي"
            />
          </div>
        </div>
      )}
    </section>
  );
};
