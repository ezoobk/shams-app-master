import React from 'react';
import { Check, UserCheck } from 'lucide-react';
import type { User } from '../../../context/AuthContext';
import type { LetterFormState } from '../types';

interface LetterSenderCardProps {
  letterForm: LetterFormState;
  setLetterForm: React.Dispatch<React.SetStateAction<LetterFormState>>;
  users: User[];
}

/** Displays signatory selection and digital signature/stamp verification badge inside the letter editor. */
export const LetterSenderCard: React.FC<LetterSenderCardProps> = ({
  letterForm,
  setLetterForm,
  users,
}) => {
  return (
    <div className="md:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b border-slate-200 pb-2.5">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-indigo-600" />
          <span className="font-bold text-slate-800 text-sm">
            المسؤول عن توقيع واعتماد الرسالة (المرسل)
          </span>
        </div>
        {users.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">اختيار من المستخدمين:</span>
            <select
              value={letterForm.senderUserId || ''}
              onChange={(e) => {
                const uId = e.target.value;
                if (!uId) {
                  setLetterForm((prev) => ({ ...prev, senderUserId: '' }));
                  return;
                }
                const selected = users.find((u) => u.id === uId);
                if (selected) {
                  setLetterForm((prev) => ({
                    ...prev,
                    senderUserId: selected.id,
                    senderName: selected.displayName || selected.username,
                    senderTitle: selected.jobTitle || 'المدير العام',
                    senderSignature: selected.signature || '',
                    senderStamp: selected.stamp || '',
                  }));
                }
              }}
              className="text-xs p-1.5 border border-slate-300 rounded-lg bg-white outline-none focus:border-indigo-500 font-semibold text-slate-700"
            >
              <option value="">-- إدخال مخصص --</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName || u.username} ({u.jobTitle || 'بدون صفة'})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            اسم المرسل / الموقّع *
          </label>
          <input
            type="text"
            className="w-full p-2.5 bg-white border border-slate-300 rounded-lg outline-none focus:border-indigo-500 text-sm font-semibold text-start"
            placeholder="مثال: م. أحمد محمد"
            value={letterForm.senderName}
            onChange={(e) => setLetterForm((prev) => ({ ...prev, senderName: e.target.value }))}
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            صفة المرسل (المسمى الوظيفي) *
          </label>
          <input
            type="text"
            className="w-full p-2.5 bg-white border border-slate-300 rounded-lg outline-none focus:border-indigo-500 text-sm font-semibold text-start"
            placeholder="مثال: المدير العام / مدير المبيعات"
            value={letterForm.senderTitle}
            onChange={(e) => setLetterForm((prev) => ({ ...prev, senderTitle: e.target.value }))}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 text-xs">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600">التوقيع الرقمي:</span>
            {letterForm.senderSignature ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-bold">
                <Check className="w-3.5 h-3.5" /> مرفق ومعتمد
              </span>
            ) : (
              <span className="text-slate-400 italic">غير متوفر (سيترك فراغ للتوقيع اليدوي)</span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600">الختم الرسمي:</span>
            {letterForm.senderStamp ? (
              <span className="inline-flex items-center gap-1 text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 font-bold">
                <Check className="w-3.5 h-3.5" /> مرفق ومعتمد
              </span>
            ) : (
              <span className="text-slate-400 italic">غير متوفر (سيتم الختم يدوياً)</span>
            )}
          </div>
        </div>

        {(letterForm.senderSignature || letterForm.senderStamp) && (
          <div className="flex items-center gap-3">
            {letterForm.senderSignature && (
              <div className="flex items-center gap-1 bg-white p-1 rounded border border-slate-200">
                <img
                  src={letterForm.senderSignature}
                  alt="توقيع"
                  className="h-6 max-w-[80px] object-contain"
                />
                <span className="text-[10px] text-slate-400">توقيع</span>
              </div>
            )}
            {letterForm.senderStamp && (
              <div className="flex items-center gap-1 bg-white p-1 rounded border border-slate-200">
                <img
                  src={letterForm.senderStamp}
                  alt="ختم"
                  className="h-6 max-w-[80px] object-contain"
                />
                <span className="text-[10px] text-slate-400">ختم</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
