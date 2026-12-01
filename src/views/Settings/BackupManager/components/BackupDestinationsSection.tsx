import React from 'react';
import { Check, Cloud, FolderSync, HardDrive, Layers, Network, Plus, Usb } from 'lucide-react';
import type { BackupDestination } from '../types';

interface BackupDestinationsSectionProps {
  destinations: BackupDestination[];
  activeCount: number;
  canEdit: boolean;
  testingDestPath: string | null;
  onDetectGoogleDrive: () => void;
  onOpenAddDestination: () => void;
  onToggleDestination: (destId: string, currentEnabled: boolean) => void;
  onTestDestination: (path: string) => void;
  onDeleteDestination: (destId: string, destName: string) => void;
}

export const BackupDestinationsSection: React.FC<BackupDestinationsSectionProps> = ({
  destinations,
  activeCount,
  canEdit,
  testingDestPath,
  onDetectGoogleDrive,
  onOpenAddDestination,
  onToggleDestination,
  onTestDestination,
  onDeleteDestination,
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-200 mb-4">
        <div className="min-w-0">
          <div className="font-bold text-slate-800 text-base flex items-center gap-2 flex-wrap">
            <Layers className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>مسارات الحفظ والتكرار المتعددة (Multi-Destinations)</span>
            <span className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full font-bold tabular-nums">
              {activeCount} مسارات مفعلة
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            يقوم النظام تلقائياً بنسخ كل نسخة احتياطية إلى كافة هذه المسارات في نفس اللحظة (هارد ديسك، فلاش USB، ومجلد Google Drive).
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <button
            type="button"
            disabled={!canEdit}
            onClick={onDetectGoogleDrive}
            className="min-h-[38px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            title="إضافة مجلد Google Drive المثبت على الجهاز"
          >
            <FolderSync className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>+ إضافة مجلد Google Drive</span>
          </button>

          <button
            type="button"
            disabled={!canEdit}
            onClick={onOpenAddDestination}
            className="min-h-[38px] bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>إضافة مسار حفظ جديد</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {destinations.map((dest) => {
          const isDefault = dest.isDefault;
          return (
            <div
              key={dest.id}
              className={`p-3.5 rounded-xl border transition-all min-w-0 ${
                dest.enabled ? 'bg-slate-50/70 border-slate-300' : 'bg-slate-100/40 border-slate-200 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  {dest.type === 'gdrive_folder' ? (
                    <Cloud className="w-5 h-5 text-emerald-600 shrink-0" />
                  ) : dest.type === 'external' ? (
                    <Usb className="w-5 h-5 text-amber-600 shrink-0" />
                  ) : dest.type === 'network' ? (
                    <Network className="w-5 h-5 text-purple-600 shrink-0" />
                  ) : (
                    <HardDrive className="w-5 h-5 text-blue-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-800 flex items-center gap-1.5 flex-wrap">
                      <span className="truncate">{dest.name}</span>
                      {isDefault && (
                        <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded shrink-0">
                          الرئيسي
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {dest.type === 'gdrive_folder'
                        ? 'Google Drive Sync'
                        : dest.type === 'external'
                          ? 'USB / خارجي'
                          : 'قرص محلي'}
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 min-h-[34px]">
                  <input
                    type="checkbox"
                    disabled={!canEdit || isDefault}
                    checked={dest.enabled}
                    onChange={() => onToggleDestination(dest.id, dest.enabled)}
                    className="w-4 h-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500 disabled:opacity-50"
                  />
                  <span className={dest.enabled ? 'text-emerald-700' : 'text-slate-400'}>
                    {dest.enabled ? 'مفعل' : 'معطل'}
                  </span>
                </label>
              </div>

              <div
                className="p-2 bg-white rounded border border-slate-200 text-xs font-mono text-slate-600 break-all dir-ltr text-start mb-2.5"
                title={dest.path}
              >
                {dest.path}
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200 gap-2 flex-wrap">
                <div className="text-[11px] text-slate-500 min-w-0">
                  {dest.lastStatus === 'success' ? (
                    <span className="text-emerald-600 font-bold flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" /> تم النسخ بنجاح
                    </span>
                  ) : dest.lastStatus ? (
                    <span className="text-red-500 font-bold truncate block max-w-[180px]" title={dest.lastStatus}>
                      ⚠️ {dest.lastStatus}
                    </span>
                  ) : (
                    <span className="text-slate-400">في انتظار أول نسخ</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onTestDestination(dest.path)}
                    className="min-h-[34px] px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:text-indigo-600 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                    title="فحص توفر المسار وصلاحية الكتابة"
                  >
                    {testingDestPath === dest.path ? 'فحص...' : 'فحص المسار'}
                  </button>
                  {!isDefault && canEdit && (
                    <button
                      type="button"
                      onClick={() => onDeleteDestination(dest.id, dest.name)}
                      className="min-h-[34px] px-2.5 py-1 text-[11px] font-bold text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors cursor-pointer"
                      title="إزالة هذا المسار"
                    >
                      إزالة
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
