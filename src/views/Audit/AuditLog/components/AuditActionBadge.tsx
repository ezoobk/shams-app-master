import React from 'react';
import {
  Download,
  Edit3,
  PlusCircle,
  Printer,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-react';
import type { AuditActionType } from '../../../../context/AuditLogContext';

export const AuditActionBadge: React.FC<{ action: AuditActionType }> = ({ action }) => {
  switch (action) {
    case 'create':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <PlusCircle className="w-3.5 h-3.5" /> إضافة
        </span>
      );
    case 'edit':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
          <Edit3 className="w-3.5 h-3.5" /> تعديل
        </span>
      );
    case 'delete':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">
          <Trash2 className="w-3.5 h-3.5" /> حذف
        </span>
      );
    case 'print':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
          <Printer className="w-3.5 h-3.5" /> طباعة
        </span>
      );
    case 'status_change':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
          <RefreshCw className="w-3.5 h-3.5" /> تغيير حالة
        </span>
      );
    case 'login':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-300">
          <User className="w-3.5 h-3.5" /> تسجيل دخول
        </span>
      );
    case 'export':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-50 text-cyan-700 border border-cyan-200">
          <Download className="w-3.5 h-3.5" /> تصدير
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
          {action}
        </span>
      );
  }
};
