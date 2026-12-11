import { useState, type ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Truck, Trash2, List, Grid, Edit, Save, X, Plus } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input } from '../../components/ui/Field';
import { useDrivers } from '../../context/DriversContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import type { Driver } from '../../types';

const EmbeddedWrapper = ({ children }: { children: ReactNode }) => <div className="space-y-6">{children}</div>;

/** `embedded`: rendered inside another page (Outbound → transport orders), so no outer page container. */
export const DriversView = ({ embedded = false }: { embedded?: boolean }) => {
  const { drivers, setDrivers } = useDrivers();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [viewMode, setViewMode] = useResponsiveViewMode('drivers_viewMode', 'table');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [dName, setDName] = useState('');
  const [dLicense, setDLicense] = useState('');
  const [dTruck, setDTruck] = useState('');
  const [dTrailer, setDTrailer] = useState('');

  const handleSaveDriver = () => {
    if (!dName || !dTruck) {
      toast.warning('يرجى إدخال اسم السائق ورقم المركبة');
      return;
    }

    if (editingId) {
      if (!hasPermission('drivers', 'edit')) {
        toast.error('ليس لديك صلاحية لتعديل بيانات السائق');
        return;
      }
      setDrivers(
        drivers.map((d) =>
          d.id === editingId
            ? { ...d, name: dName, license: dLicense, truckNumber: dTruck, trailerNumber: dTrailer }
            : d,
        ),
      );
      setEditingId(null);
      toast.success('تم تحديث بيانات السائق بنجاح');
    } else {
      if (!hasPermission('drivers', 'create')) {
        toast.error('ليس لديك صلاحية لإضافة سائق جديد');
        return;
      }
      setDrivers([
        { id: `D${Date.now()}`, name: dName, license: dLicense, truckNumber: dTruck, trailerNumber: dTrailer },
        ...drivers,
      ]);
      toast.success('تم إضافة السائق بنجاح');
    }

    setDName('');
    setDLicense('');
    setDTruck('');
    setDTrailer('');
  };

  const startEdit = (driver: Driver) => {
    if (!hasPermission('drivers', 'edit')) {
      toast.error('ليس لديك صلاحية لتعديل بيانات السائق');
      return;
    }
    setEditingId(driver.id);
    setDName(driver.name);
    setDLicense(driver.license || '');
    setDTruck(driver.truckNumber || '');
    setDTrailer(driver.trailerNumber || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDName('');
    setDLicense('');
    setDTruck('');
    setDTrailer('');
  };

  const handleDeleteDriver = async (driver: Driver) => {
    const ok = await confirm({
      title: 'حذف السائق',
      message: `متأكد من حذف هذا السائق (${driver.name})؟`,
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    setDrivers(drivers.filter((x) => x.id !== driver.id));
    toast.success('تم حذف السائق');
  };

  // Most companies deliver without a towed trailer, so the column shows only when someone uses it.
  const hasTrailers = drivers.some((d) => d.trailerNumber);
  const canEdit = hasPermission('drivers', 'edit');
  const canDelete = hasPermission('drivers', 'delete');
  const formField = (label: string, value: string, set: (v: string) => void, required = false, mono = false) => (
    <Field label={label} required={required} className="flex-1 min-w-[150px]">
      {({ id }) => (
        <Input
          id={id}
          type="text"
          dir={mono ? 'ltr' : undefined}
          className={mono ? 'font-mono text-end' : undefined}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </Field>
  );
  const empty = (
    <EmptyState
      icon={Truck}
      title="لا يوجد سائقين مسجلين بعد."
      description={hasPermission('drivers', 'create') ? 'أضف أول سائق من النموذج أعلاه.' : undefined}
    />
  );

  const Wrapper = embedded ? EmbeddedWrapper : PageContainer;
  return (
    <Wrapper>
      <PageHeader
        title="إدارة السائقين والمركبات"
        icon={Truck}
        actions={
          <div
            className="inline-flex items-center rounded-control bg-surface-muted p-0.5"
            role="group"
            aria-label="وضع العرض"
          >
            {[
              { mode: 'table' as const, label: 'عرض كجدول', icon: List },
              { mode: 'cards' as const, label: 'عرض كبطاقات', icon: Grid },
            ].map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                aria-pressed={viewMode === mode}
                aria-label={label}
                title={label}
                className={`h-9 w-9 inline-flex items-center justify-center rounded-control transition-colors ${
                  viewMode === mode ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </button>
            ))}
          </div>
        }
      />

      {(hasPermission('drivers', 'create') || editingId) && (
        <Card
          as="section"
          className={`mb-6 transition-colors ${editingId ? 'border-brand-primary ring-2 ring-brand-soft' : ''}`}
        >
          <h3 className="font-bold text-ink flex items-center gap-2 mb-4">
            {editingId ? (
              <>
                <Edit className="w-4 h-4 text-brand-ink" aria-hidden="true" /> تعديل بيانات السائق
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 text-brand-ink" aria-hidden="true" /> إضافة سائق جديد
              </>
            )}
          </h3>
          <div className="flex flex-wrap gap-4 items-end">
            {formField('الاسم الكامل', dName, setDName, true)}
            {formField('رقم الرخصة', dLicense, setDLicense, false, true)}
            {formField('رقم المركبة', dTruck, setDTruck, true, true)}
            {formField('لوحة المقطورة المسحوبة (إن وجدت)', dTrailer, setDTrailer, false, true)}
            <div className="flex gap-2 w-full md:w-auto">
              <Button icon={editingId ? Save : Plus} className="flex-1 md:flex-none" onClick={handleSaveDriver}>
                {editingId ? 'حفظ التعديلات' : 'إضافة سائق'}
              </Button>
              {editingId && (
                <Button variant="secondary" icon={X} onClick={cancelEdit}>
                  إلغاء
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {viewMode === 'table' ? (
        <Card flush>
          {drivers.length === 0 ? (
            empty
          ) : (
            <div className="relative overflow-x-auto w-full">
              <table className="w-full text-start text-sm min-w-[36rem]">
                <thead className="bg-surface-muted text-ink-muted text-xs border-b border-border-subtle">
                  <tr>
                    <th className="p-3 text-start">اسم السائق</th>
                    <th className="p-3 text-center">رقم الرخصة</th>
                    <th className="p-3 text-center">رقم المركبة</th>
                    {hasTrailers && <th className="p-3 text-center">لوحة المقطورة</th>}
                    <th className="p-3 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {drivers.map((d) => (
                    <tr
                      key={d.id}
                      className={`hover:bg-surface-muted/50 transition-colors ${editingId === d.id ? 'bg-brand-soft' : ''}`}
                    >
                      <td className="p-3 font-bold text-ink">{d.name}</td>
                      <td className="p-3 text-center font-mono text-ink-muted">
                        <bdi>{d.license || '-'}</bdi>
                      </td>
                      <td className="p-3 text-center font-mono font-bold text-ink">
                        <bdi>{d.truckNumber}</bdi>
                      </td>
                      {hasTrailers && (
                        <td className="p-3 text-center font-mono text-ink-muted">
                          <bdi>{d.trailerNumber || '-'}</bdi>
                        </td>
                      )}
                      <td className="p-3">
                        <div className="flex gap-1 justify-center">
                          {canEdit && (
                            <IconButton
                              icon={Edit}
                              label={`تعديل ${d.name}`}
                              title="تعديل"
                              size="sm"
                              variant="ghost"
                              onClick={() => startEdit(d)}
                            />
                          )}
                          {canDelete && (
                            <IconButton
                              icon={Trash2}
                              label={`حذف ${d.name}`}
                              title="حذف"
                              size="sm"
                              variant="ghost"
                              className="text-danger-ink"
                              onClick={() => void handleDeleteDriver(d)}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : drivers.length === 0 ? (
        <Card flush>{empty}</Card>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {drivers.map((d) => (
            <li key={d.id}>
              <Card
                as="article"
                className={`h-full flex flex-col ${editingId === d.id ? 'border-brand-primary ring-2 ring-brand-soft' : ''}`}
              >
                <div className="flex items-center gap-3 mb-4 pb-3 border-b border-border-subtle">
                  <span className="bg-surface-muted p-2 rounded-control">
                    <Truck className="w-5 h-5 text-ink-muted" aria-hidden="true" />
                  </span>
                  <h3 className="font-bold text-ink text-lg leading-tight">{d.name}</h3>
                </div>
                <dl className="flex-1 space-y-2 mb-4 text-sm">
                  <div className="bg-surface-muted p-2 rounded-control flex justify-between items-center gap-2">
                    <dt className="text-xs font-bold text-ink-muted">رقم المركبة</dt>
                    <dd className="font-mono font-bold text-ink">
                      <bdi>{d.truckNumber}</bdi>
                    </dd>
                  </div>
                  <div className="flex justify-between items-center gap-2 px-1">
                    <dt className="text-xs text-ink-muted">رقم الرخصة</dt>
                    <dd className="font-mono text-ink">
                      <bdi>{d.license || '—'}</bdi>
                    </dd>
                  </div>
                  {d.trailerNumber && (
                    <div className="flex justify-between items-center gap-2 px-1">
                      <dt className="text-xs text-ink-muted">لوحة المقطورة</dt>
                      <dd className="font-mono text-ink">
                        <bdi>{d.trailerNumber}</bdi>
                      </dd>
                    </div>
                  )}
                </dl>
                {(canEdit || canDelete) && (
                  <div className="flex gap-2 pt-3 border-t border-border-subtle mt-auto">
                    {canEdit && (
                      <Button variant="soft" size="sm" icon={Edit} className="flex-1" onClick={() => startEdit(d)}>
                        تعديل
                      </Button>
                    )}
                    {canDelete && (
                      <IconButton
                        icon={Trash2}
                        label={`حذف ${d.name}`}
                        title="حذف"
                        size="sm"
                        variant="ghost"
                        className="text-danger-ink"
                        onClick={() => void handleDeleteDriver(d)}
                      />
                    )}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </Wrapper>
  );
};
