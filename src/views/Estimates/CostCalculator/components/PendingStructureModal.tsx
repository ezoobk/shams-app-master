import React from 'react';
import type { PendingStructureState } from '../types';
import { Button } from '../../../../components/ui/Button';
import { Select } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';

export interface PendingStructureModalProps {
  pendingStructureData: PendingStructureState;
  onChange: (next: PendingStructureState) => void;
  /** Work template of the estimate: items typed in its sections can be added to it too. */
  templateName?: string;
  templateSectionIds?: string[];
  onCancel: () => void;
  onConfirm: () => void;
}

export const PendingStructureModal: React.FC<PendingStructureModalProps> = ({
  pendingStructureData,
  onChange,
  templateName,
  templateSectionIds = [],
  onCancel,
  onConfirm,
}) => {
  type Action = 'delete' | 'keep' | 'restore';
  type ItemAction = Action | 'template';
  const row =
    'bg-surface-card p-3 rounded-control border border-border-subtle flex flex-col md:flex-row md:items-center gap-3';

  return (
    <Modal
      isOpen
      onClose={onCancel}
      size="xl"
      closeOnBackdrop={false}
      title="تأكيد هيكلة التقدير"
      description="يحتوي هذا التقدير على أقسام أو بنود غير مسجلة في النظام (ربما تم حذفها). يرجى تحديد الإجراء لكل منها:"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            إلغاء
          </Button>
          <Button onClick={onConfirm}>تأكيد ومتابعة</Button>
        </>
      }
    >
      <div className="space-y-5">
        {pendingStructureData.missingSections.length > 0 && (
          <section>
            <h3 className="font-bold text-ink text-sm mb-2">الأقسام المفقودة</h3>
            <ul className="space-y-2">
              {pendingStructureData.missingSections.map((sec, i) => (
                <li key={i} className={row}>
                  <div className="flex-1 font-semibold text-danger-ink">{sec.name}</div>
                  <Select
                    aria-label={`إجراء القسم ${sec.name}`}
                    className="md:w-auto text-sm"
                    value={sec.action}
                    onChange={(e) => {
                      const action = e.target.value as Action;
                      onChange({
                        ...pendingStructureData,
                        missingSections: pendingStructureData.missingSections.map((s, idx) =>
                          idx === i ? { ...s, action } : s,
                        ),
                      });
                    }}
                  >
                    <option value="delete">حذف القسم بجميع مواده من هذا التقدير</option>
                    <option value="keep">إبقاء مواد القسم في هذا التقدير فقط</option>
                    <option value="restore">استعادة القسم إلى النظام</option>
                  </Select>
                </li>
              ))}
            </ul>
          </section>
        )}

        {pendingStructureData.missingItems.length > 0 && (
          <section>
            <h3 className="font-bold text-ink text-sm mb-2">البنود المفقودة (أو المضافة يدويًا)</h3>
            <ul className="space-y-2">
              {pendingStructureData.missingItems.map((item, i) => (
                <li key={i} className={row}>
                  <div className="flex-1">
                    <div className="font-semibold text-ink">{item.name}</div>
                    <div className="text-xs text-ink-muted">القسم: {item.sectionName || 'قسم محذوف'}</div>
                  </div>
                  <Select
                    aria-label={`إجراء البند ${item.name}`}
                    className="md:w-auto text-sm"
                    value={item.action}
                    onChange={(e) => {
                      const action = e.target.value as ItemAction;
                      onChange({
                        ...pendingStructureData,
                        missingItems: pendingStructureData.missingItems.map((it, idx) =>
                          idx === i ? { ...it, action } : it,
                        ),
                      });
                    }}
                  >
                    <option value="delete">حذف البند ومواده من هذا التقدير</option>
                    <option value="keep">إبقاء في التقدير فقط دون إضافته للنظام</option>
                    <option value="restore">إضافة البند إلى النظام</option>
                    {templateName && templateSectionIds.includes(item.worksOfId) && (
                      <option value="template">إضافة البند إلى النظام وإلى قالب «{templateName}»</option>
                    )}
                  </Select>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
};
