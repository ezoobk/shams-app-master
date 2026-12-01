import { Grid, List, Lock, Shield, UserCog } from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { UserFormCard } from './Users/components/UserFormCard';
import { UsersCardsGrid } from './Users/components/UsersCardsGrid';
import { UsersTable } from './Users/components/UsersTable';
import { useUsersView } from './Users/hooks/useUsersView';

/** User & permissions management view orchestrating form, seat quota banner, and responsive table/card registry. */
export const UsersView = () => {
  const vm = useUsersView();

  return (
    <PageContainer>
      <PageHeader
        title="إدارة المستخدمين والصلاحيات"
        icon={UserCog}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-200 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => vm.setViewMode('table')}
                className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                  vm.viewMode === 'table'
                    ? 'bg-white shadow-sm text-blue-600'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                title="عرض كجدول"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => vm.setViewMode('cards')}
                className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                  vm.viewMode === 'cards'
                    ? 'bg-white shadow-sm text-blue-600'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                title="عرض كبطاقات"
              >
                <Grid className="w-4 h-4" />
              </button>
            </div>
            {vm.subscription && (
              <div
                className={`px-3.5 py-2 min-h-[38px] rounded-xl border text-xs font-bold flex items-center gap-2 ${
                  vm.isSeatLimitReached
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                }`}
              >
                <span>المقاعد المستخدمة:</span>
                <span className="font-mono tabular-nums">
                  {vm.subscription.maxUsers === null
                    ? `${vm.subscription.activeUsersCount} / غير محدود`
                    : `${vm.subscription.activeUsersCount} / ${vm.subscription.maxUsers}`}
                </span>
              </div>
            )}
          </div>
        }
      />

      {vm.isSeatLimitReached && vm.canManage && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-xl mb-6 text-xs font-bold flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            تم استهلاك كافة مقاعد المستخدمين في باقتك الحالية ({vm.subscription?.maxUsers}). يمكنك تعديل المستخدمين الحاليين، أو ترقية الباقة لإضافة المزيد.
          </span>
        </div>
      )}

      {!vm.canManage && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl mb-6 text-sm font-bold flex items-center gap-2">
          <Shield className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            لديك صلاحية عرض قائمة المستخدمين فقط دون إمكانية التعديل أو إضافة مستخدمين جدد.
          </span>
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
          onSave={() => void vm.handleSave()}
          onReset={vm.resetForm}
        />
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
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
      </div>
    </PageContainer>
  );
};
