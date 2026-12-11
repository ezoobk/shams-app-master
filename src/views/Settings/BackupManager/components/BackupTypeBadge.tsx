import React from 'react';
import { CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import type { BackupItem } from '../types';
import { Badge } from '../../../../components/ui/Badge';
import { getBackupTypeMeta } from '../utils/backupHelpers';

interface BackupTypeBadgeProps {
  type: BackupItem['type'] | string | undefined;
}

export const BackupTypeBadge: React.FC<BackupTypeBadgeProps> = ({ type }) => {
  const meta = getBackupTypeMeta(type);

  const tone = meta.tone === 'auto' ? 'success' : meta.tone === 'pre_restore' ? 'warning' : 'info';
  const Icon = meta.tone === 'auto' ? Clock : meta.tone === 'pre_restore' ? ShieldCheck : CheckCircle2;
  return (
    <Badge tone={tone} className="shrink-0">
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </Badge>
  );
};
