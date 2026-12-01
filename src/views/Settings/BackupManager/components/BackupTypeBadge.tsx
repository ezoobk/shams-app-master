import React from 'react';
import { CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import type { BackupItem } from '../types';
import { getBackupTypeMeta } from '../utils/backupHelpers';

interface BackupTypeBadgeProps {
  type: BackupItem['type'] | string | undefined;
}

export const BackupTypeBadge: React.FC<BackupTypeBadgeProps> = ({ type }) => {
  const meta = getBackupTypeMeta(type);

  if (meta.tone === 'auto') {
    return (
      <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 shrink-0">
        <Clock className="w-3 h-3 shrink-0" />
        <span>{meta.label}</span>
      </span>
    );
  }

  if (meta.tone === 'pre_restore') {
    return (
      <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 shrink-0">
        <ShieldCheck className="w-3 h-3 shrink-0" />
        <span>{meta.label}</span>
      </span>
    );
  }

  return (
    <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 shrink-0">
      <CheckCircle2 className="w-3 h-3 shrink-0" />
      <span>{meta.label}</span>
    </span>
  );
};
