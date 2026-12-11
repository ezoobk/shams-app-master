import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Download, Edit3, LogOut, PlusCircle, Printer, RefreshCw, Trash2, User } from 'lucide-react';
import type { AuditActionType } from '../../../../context/AuditLogContext';
import { Badge, type BadgeTone } from '../../../../components/ui/Badge';

const ACTION_META: Record<string, { label: string; tone: BadgeTone; icon: LucideIcon }> = {
  create: { label: 'إضافة', tone: 'success', icon: PlusCircle },
  edit: { label: 'تعديل', tone: 'brand', icon: Edit3 },
  delete: { label: 'حذف', tone: 'danger', icon: Trash2 },
  print: { label: 'طباعة', tone: 'info', icon: Printer },
  status_change: { label: 'تغيير حالة', tone: 'warning', icon: RefreshCw },
  login: { label: 'تسجيل دخول', tone: 'neutral', icon: User },
  logout: { label: 'تسجيل خروج', tone: 'neutral', icon: LogOut },
  export: { label: 'تصدير', tone: 'info', icon: Download },
};

export const AuditActionBadge: React.FC<{ action: AuditActionType }> = ({ action }) => {
  const meta = ACTION_META[action];
  if (!meta) return <Badge tone="neutral">{action}</Badge>;
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone} className="whitespace-nowrap">
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {meta.label}
    </Badge>
  );
};
