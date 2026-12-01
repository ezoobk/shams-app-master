import React, { useEffect } from 'react';
import { Cloud, Key, RefreshCw, Save, UploadCloud } from 'lucide-react';
import type { BackupTestResult, GoogleDriveCloudConfig } from '../types';

interface GDriveCloudModalProps {
  isOpen: boolean;
  gDriveConfig: GoogleDriveCloudConfig;
  isTestingGDrive: boolean;
  gDriveTestResult: BackupTestResult | null;
  onChangeConfig: (next: GoogleDriveCloudConfig) => void;
  onUploadJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onTestConnection: () => void;
  onSave: () => void;
  onClose: () => void;
}

export const GDriveCloudModal: React.FC<GDriveCloudModalProps> = ({
  isOpen,
  gDriveConfig,
  isTestingGDrive,
  gDriveTestResult,
  onChangeConfig,
  onUploadJson,
  onTestConnection,
  onSave,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="الربط السحابي المباشر مع Google Drive"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200">
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 font-bold text-slate-800 text-sm sm:text-base">
            <Cloud className="w-5 h-5 text-blue-600 shrink-0" />
            <span>الربط السحابي المباشر مع Google Drive (Cloud API)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] text-slate-400 hover:text-slate-600 font-bold text-lg cursor-pointer rounded-lg hover:bg-slate-200/60"
            aria-label="إغلاق"
          >
            ✕
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          <label className="flex items-center gap-3 p-3 bg-blue-50/50 border border-blue-200 rounded-xl cursor-pointer hover:bg-blue-50 transition-colors">
            <input
              type="checkbox"
              className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500 shrink-0"
              checked={gDriveConfig.enabled}
              onChange={(e) => onChangeConfig({ ...gDriveConfig, enabled: e.target.checked })}
            />
            <div>
              <div className="font-bold text-slate-800 text-sm">
                تفعيل الرفع التلقائي إلى سحابة Google Drive
              </div>
              <div className="text-xs text-slate-500">
                يقوم النظام برفع نسخة احتياطية مباشرة لحسابك على Google Drive فور إنشائها.
              </div>
            </div>
          </label>

          <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-center">
            <UploadCloud className="w-8 h-8 text-blue-600 mx-auto mb-2" />
            <div className="text-xs font-bold text-slate-700 mb-1">
              استيراد بيانات الاعتماد من ملف Google Service Account JSON
            </div>
            <div className="text-[11px] text-slate-500 mb-3">
              يمكنك استخراج ملف المفتاح الخاص بحساب الخدمة من Google Cloud Console وتحميله مباشرة هنا.
            </div>
            <label className="min-h-[38px] inline-flex items-center gap-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-4 py-2 rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-colors">
              <Key className="w-4 h-4 text-amber-600 shrink-0" />
              <span>اختيار ملف JSON الاعتماد</span>
              <input type="file" accept=".json" className="hidden" onChange={onUploadJson} />
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              بريد حساب الخدمة (Service Account Email)
            </label>
            <input
              type="text"
              dir="ltr"
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-mono text-xs text-end"
              placeholder="shams-backup@project.iam.gserviceaccount.com"
              value={gDriveConfig.serviceAccountEmail || ''}
              onChange={(e) =>
                onChangeConfig({ ...gDriveConfig, serviceAccountEmail: e.target.value.trim() })
              }
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">المفتاح الخاص (Private Key)</label>
            <textarea
              dir="ltr"
              rows={3}
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-mono text-[11px] text-end"
              placeholder="-----BEGIN RSA PRIVATE KEY-----&#10;...&#10;-----END RSA PRIVATE KEY-----"
              value={gDriveConfig.serviceAccountKey || ''}
              onChange={(e) => onChangeConfig({ ...gDriveConfig, serviceAccountKey: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              معرّف مجلد Google Drive (اختياري لحفظ النسخ داخل مجلد معين)
            </label>
            <input
              type="text"
              dir="ltr"
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-mono text-xs text-end"
              placeholder="مثال: 1a2B3c4D5e6F7g8H9..."
              value={gDriveConfig.folderId || ''}
              onChange={(e) => onChangeConfig({ ...gDriveConfig, folderId: e.target.value.trim() })}
            />
            <div className="text-[11px] text-slate-500 mt-1">
              تنبيه: تأكد من مشاركة المجلد في Google Drive مع بريد حساب الخدمة مع منحه صلاحية (محرر - Editor).
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={onTestConnection}
              disabled={isTestingGDrive || !gDriveConfig.serviceAccountEmail}
              className="min-h-[38px] text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isTestingGDrive ? 'animate-spin' : ''}`} />
              <span>{isTestingGDrive ? 'جاري فحص الاتصال بجوجل درايف...' : 'فحص واختبار الاتصال بالسحابة'}</span>
            </button>

            {gDriveTestResult && (
              <div
                className={`mt-2 p-3 rounded-lg text-xs font-bold ${
                  gDriveTestResult.success
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {gDriveTestResult.text}
              </div>
            )}
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 py-2 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onSave}
            className="min-h-[38px] px-6 py-2 rounded-lg text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>حفظ التعديلات</span>
          </button>
        </div>
      </div>
    </div>
  );
};
