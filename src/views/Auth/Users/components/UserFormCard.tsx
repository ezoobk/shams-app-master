import React from 'react';
import {
  Edit,
  Eye,
  EyeOff,
  FileSignature,
  Loader2,
  Plus,
  Save,
  Shield,
  ShieldOff,
  Stamp,
  Upload,
  X,
} from 'lucide-react';
import { resolveStorageAssetUrl } from '../../../../api/storageApi';
import type { UserFormState } from '../types';
import { UserPermissionsMatrix } from './UserPermissionsMatrix';

interface UserFormCardProps {
  form: UserFormState;
  setForm: React.Dispatch<React.SetStateAction<UserFormState>>;
  editingId: string | null;
  isEditingProtectedOwner: boolean;
  isReadOnly: boolean;
  isSeatLimitReached: boolean;
  showPassword: boolean;
  setShowPassword: React.Dispatch<React.SetStateAction<boolean>>;
  error: string;
  uploadingField: 'signature' | 'stamp' | null;
  onImageUpload: (field: 'signature' | 'stamp', e: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleAction: (pageId: string, action: string) => void;
  onToggleAllPageActions: (pageId: string, enableAll: boolean) => void;
  onSave: () => void;
  onReset: () => void;
}

/** Add/Edit user card containing credentials, owner-protected role selection, digital assets, and permissions matrix. */
export const UserFormCard: React.FC<UserFormCardProps> = ({
  form,
  setForm,
  editingId,
  isEditingProtectedOwner,
  isReadOnly,
  isSeatLimitReached,
  showPassword,
  setShowPassword,
  error,
  uploadingField,
  onImageUpload,
  onToggleAction,
  onToggleAllPageActions,
  onSave,
  onReset,
}) => {
  return (
    <div
      className={`bg-white rounded-2xl border shadow-sm mb-8 p-4 sm:p-6 transition-all ${
        editingId ? 'border-blue-300 ring-4 ring-blue-50' : 'border-slate-200'
      }`}
    >
      <h3 className="font-bold text-slate-700 flex items-center gap-2 mb-5">
        {editingId ? (
          <>
            <Edit className="w-4 h-4 text-blue-500" /> تعديل مستخدم
          </>
        ) : (
          <>
            <Plus className="w-4 h-4 text-emerald-500" /> إضافة مستخدم جديد
          </>
        )}
      </h3>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <div>
          <label className="block text-sm font-bold text-slate-600 mb-1">
            الاسم الظاهر <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={form.displayName}
            onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
            className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm text-start"
            placeholder="مثال: أحمد محمد"
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-slate-600 mb-1">الصفة / المسمى الوظيفي</label>
          <input
            type="text"
            value={form.jobTitle}
            onChange={(e) => setForm((f) => ({ ...f, jobTitle: e.target.value }))}
            className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm text-start"
            placeholder="مثال: المدير العام، مسؤول المبيعات، مسؤول الحركة"
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-slate-600 mb-1">
            اسم المستخدم <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={form.username}
            onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
            className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm"
            placeholder="مثال: ahmed"
            dir="ltr"
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-slate-600 mb-1">
            كلمة المرور <span className="text-red-500">*</span>
          </label>
          <div className="relative" dir="ltr">
            <input
              type={showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm pe-10"
              placeholder="أدخل كلمة المرور"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute end-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <div className="lg:col-span-2">
          <label className="block text-sm font-bold text-slate-600 mb-1">الدور والصلاحيات العامة</label>
          <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, role: 'admin' }))}
              className={`flex-1 py-2.5 min-h-[42px] rounded-lg border text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                form.role === 'admin'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400'
              }`}
            >
              <Shield className="w-4 h-4" /> مدير (تحكم كامل)
            </button>
            <button
              type="button"
              disabled={isEditingProtectedOwner}
              onClick={() => {
                if (!isEditingProtectedOwner) setForm((f) => ({ ...f, role: 'user' }));
              }}
              title={isEditingProtectedOwner ? 'لا يمكن خفض دور المالك الأساسي' : undefined}
              className={`flex-1 py-2.5 min-h-[42px] rounded-lg border text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                isEditingProtectedOwner
                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                  : form.role === 'user'
                    ? 'bg-slate-700 text-white border-slate-700'
                    : 'bg-white text-slate-600 border-slate-300 hover:border-slate-500'
              }`}
            >
              <ShieldOff className="w-4 h-4" /> مستخدم مخصص
            </button>
          </div>
          {isEditingProtectedOwner && (
            <div className="text-[11px] text-amber-700 font-bold mt-1">
              المالك الأساسي محمي بصلاحية المدير دائماً ولا يمكن خفض دوره أو تعطيله.
            </div>
          )}
        </div>
      </div>

      {/* التوقيع والختم الرقمي */}
      <div className="mb-6 bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200">
        <label className="block text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
          <FileSignature className="w-5 h-5 text-blue-600 shrink-0" />
          <span>التوقيع والختم الرقمي للمستخدم (يظهر تلقائياً في الفواتير وأوامر النقل والمراسلات)</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white p-3.5 rounded-lg border border-slate-200 flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <FileSignature className="w-4 h-4 text-blue-500" /> صورة التوقيع (Signature)
              </div>
              <div className="text-[11px] text-slate-400 mb-3">
                صورة واضحة لتوقيع المستخدم بصيغة PNG أو JPEG
              </div>
              {form.signature ? (
                <div className="relative border border-slate-200 rounded-lg p-2 bg-slate-50/50 flex items-center justify-center h-28">
                  <img
                    src={resolveStorageAssetUrl(form.signature)}
                    crossOrigin="anonymous"
                    alt="توقيع"
                    className="max-h-full max-w-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, signature: '' }))}
                    className="absolute top-1.5 end-1.5 bg-red-500 text-white p-1 rounded-full hover:bg-red-600 transition-colors shadow-xs"
                    title="حذف التوقيع"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="border-2 border-dashed border-slate-200 rounded-lg p-4 text-center h-28 flex flex-col items-center justify-center">
                  <FileSignature className="w-6 h-6 text-slate-300 mb-1" />
                  <span className="text-xs text-slate-400">لا يوجد توقيع مسجل</span>
                </div>
              )}
            </div>
            <label
              className={`mt-3 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors border border-slate-300/80 ${
                uploadingField === 'signature' ? 'opacity-60 cursor-wait' : 'cursor-pointer'
              }`}
            >
              {uploadingField === 'signature' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {uploadingField === 'signature'
                  ? 'جاري رفع التوقيع...'
                  : form.signature
                    ? 'تغيير صورة التوقيع'
                    : 'رفع صورة التوقيع'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingField === 'signature'}
                onChange={(e) => onImageUpload('signature', e)}
                className="hidden"
              />
            </label>
          </div>

          <div className="bg-white p-3.5 rounded-lg border border-slate-200 flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Stamp className="w-4 h-4 text-indigo-500" /> صورة الختم (Stamp)
              </div>
              <div className="text-[11px] text-slate-400 mb-3">
                صورة الختم الرسمي للمستخدم أو الإدارة (يفضل خلفية شفافة PNG)
              </div>
              {form.stamp ? (
                <div className="relative border border-slate-200 rounded-lg p-2 bg-slate-50/50 flex items-center justify-center h-28">
                  <img
                    src={resolveStorageAssetUrl(form.stamp)}
                    crossOrigin="anonymous"
                    alt="ختم"
                    className="max-h-full max-w-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, stamp: '' }))}
                    className="absolute top-1.5 end-1.5 bg-red-500 text-white p-1 rounded-full hover:bg-red-600 transition-colors shadow-xs"
                    title="حذف الختم"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="border-2 border-dashed border-slate-200 rounded-lg p-4 text-center h-28 flex flex-col items-center justify-center">
                  <Stamp className="w-6 h-6 text-slate-300 mb-1" />
                  <span className="text-xs text-slate-400">لا يوجد ختم مسجل</span>
                </div>
              )}
            </div>
            <label
              className={`mt-3 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors border border-slate-300/80 ${
                uploadingField === 'stamp' ? 'opacity-60 cursor-wait' : 'cursor-pointer'
              }`}
            >
              {uploadingField === 'stamp' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {uploadingField === 'stamp'
                  ? 'جاري رفع الختم...'
                  : form.stamp
                    ? 'تغيير صورة الختم'
                    : 'رفع صورة الختم'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingField === 'stamp'}
                onChange={(e) => onImageUpload('stamp', e)}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>

      <UserPermissionsMatrix
        role={form.role}
        permissions={form.permissions}
        onToggleAction={onToggleAction}
        onToggleAllPageActions={onToggleAllPageActions}
      />

      {error && (
        <div className="text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm font-bold mb-3">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isReadOnly || isSeatLimitReached}
          onClick={onSave}
          className={`${
            editingId ? 'bg-blue-600 hover:bg-blue-700' : 'bg-emerald-600 hover:bg-emerald-700'
          } disabled:bg-slate-300 disabled:cursor-not-allowed text-white px-6 py-2.5 min-h-[42px] rounded-lg font-bold flex items-center gap-2 text-sm transition-colors`}
        >
          <Save className="w-4 h-4" /> {editingId ? 'حفظ التعديلات' : 'إضافة المستخدم'}
        </button>
        {editingId && (
          <button
            type="button"
            onClick={onReset}
            className="bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2.5 min-h-[42px] rounded-lg font-bold flex items-center gap-2 text-sm transition-colors"
          >
            <X className="w-4 h-4" /> إلغاء
          </button>
        )}
      </div>
    </div>
  );
};
