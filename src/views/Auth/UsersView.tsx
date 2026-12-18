import { LayoutGrid, List, Lock, Shield, UserCog } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { UserFormCard } from './Users/components/UserFormCard';
import { UsersCardsGrid } from './Users/components/UsersCardsGrid';
import { UsersTable } from './Users/components/UsersTable';
import { useUsersView } from './Users/hooks/useUsersView';

const VIEW_OPTIONS = [
  { mode: 'table', label: 'عرض كجدول', icon: List },
  { mode: 'cards', label: 'عرض كبطاقات', icon: LayoutGrid },
] as const;

/** User & permissions management view orchestrating form, seat quota banner, and responsive table/card registry. */
export const UsersView = () => {
  const vm = useUsersView();

  return (
    <PageContainer>
      <div className="space-y-4">
        <PageHeader
          title="إدارة المستخدمين والصلاحيات"
          icon={UserCog}
          actions={
            <>
              {vm.subscription && (
                <Badge tone={vm.isSeatLimitReached ? 'warning' : 'brand'} className="whitespace-nowrap">
                  المقاعد المستخدمة:
                  <span className="font-mono tabular-nums">
                    {vm.subscription.activeUsersCount} /{' '}
                    {vm.subscription.maxUsers === null ? 'غير محدود' : vm.subscription.maxUsers}
                  </span>
                </Badge>
              )}
              <div
                role="group"
                aria-label="طريقة العرض"
                className="flex items-center gap-0.5 rounded-control bg-surface-muted p-0.5"
              >
                {VIEW_OPTIONS.map(({ mode, label, icon: Icon }) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={vm.viewMode === mode}
                    aria-label={label}
                    title={label}
                    onClick={() => vm.setViewMode(mode)}
                    className={`flex h-9 w-9 items-center justify-center rounded-control transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong ${
                      vm.viewMode === mode
                        ? 'bg-surface-card text-brand-ink shadow-card'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                  </button>
                ))}
              </div>
            </>
          }
        />

        {vm.isSeatLimitReached && vm.canManage && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-control bg-warning-soft px-4 py-3 text-xs font-bold text-warning-ink"
          >
            <Lock className="h-4 w-4 shrink-0" aria-hidden />
            تم استهلاك كافة مقاعد المستخدمين في باقتك الحالية ({vm.subscription?.maxUsers}). يمكنك تعديل المستخدمين
            الحاليين، أو ترقية الباقة لإضافة المزيد.
          </div>
        )}

        {!vm.canManage && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-control bg-warning-soft px-4 py-3 text-sm font-bold text-warning-ink"
          >
            <Shield className="h-4 w-4 shrink-0" aria-hidden />
            لديك صلاحية عرض قائمة المستخدمين فقط دون إمكانية التعديل أو إضافة مستخدمين جدد.
          </div>
        )}

        {vm.canManage && (
          <UserFormCard
            form={vm.form}
            setForm={vm.setForm}
            editingId={vm.editingId}
            isEditingProtectedOwner={vm.isEditingProtectedOwner}
            isReadOnly={vm.isReadOnly}
            isSeatLimitReached={vm.isSeatLimitReached}
            showPassword={vm.showPassword}
            setShowPassword={vm.setShowPassword}
            error={vm.error}
            uploadingField={vm.uploadingField}
            onImageUpload={vm.handleImageUpload}
            onToggleAction={vm.toggleAction}
            onToggleAllPageActions={vm.toggleAllPageActions}
            onSetPermissions={vm.setPermissions}
            onSave={() => void vm.handleSave()}
            onReset={vm.resetForm}
          />
        )}

        <Card flush className="overflow-hidden">
          {vm.viewMode === 'table' ? (
            <UsersTable
              users={vm.users}
              currentUser={vm.currentUser}
              canManage={vm.canManage}
              isReadOnly={vm.isReadOnly}
              onEdit={vm.startEdit}
              onDelete={(u) => void vm.handleDeleteUser(u)}
            />
          ) : (
            <UsersCardsGrid
              users={vm.users}
              currentUser={vm.currentUser}
              canManage={vm.canManage}
              isReadOnly={vm.isReadOnly}
              onEdit={vm.startEdit}
              onDelete={(u) => void vm.handleDeleteUser(u)}
            />
          )}
        </Card>
      </div>
    </PageContainer>
  );
};
