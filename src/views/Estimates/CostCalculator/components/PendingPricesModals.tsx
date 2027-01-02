import React from 'react';
import { Save } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import type { PendingPriceUpdateState, PendingSaveState, PriceChangeEntry } from '../types';
import { Button } from '../../../../components/ui/Button';
import { Input, Select } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';

interface ChangeRowProps {
  change: PriceChangeEntry;
  oldLabel: string;
  newLabel: string;
  options: { value: string; label: string }[];
  modifyPlaceholder: string;
  onPatch: (patch: Partial<PriceChangeEntry>) => void;
}

/** One material whose price differs from the reference: shows both prices and the chosen action. */
function ChangeRow({ change, oldLabel, newLabel, options, modifyPlaceholder, onPatch }: ChangeRowProps) {
  return (
    <li className="bg-surface-card p-3 rounded-control border border-border-subtle flex flex-col md:flex-row md:items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-ink">{change.name}</div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs text-ink-muted">
          <span>
            {oldLabel}:{' '}
            <span className="font-semibold text-ink tabular-nums whitespace-nowrap">
              {formatCurrency(change.oldPrice)}
            </span>
          </span>
          <span>
            {newLabel}:{' '}
            <span className="font-semibold text-brand-ink tabular-nums whitespace-nowrap">
              {formatCurrency(change.newPrice)}
            </span>
          </span>
        </div>
      </div>
      <div className="w-full md:w-72 space-y-2">
        <Select
          aria-label={`الإجراء لـ ${change.name}`}
          className="text-sm"
          value={change.action}
          onChange={(e) => onPatch({ action: e.target.value })}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        {change.action === 'modify' && (
          <Input
            type="number"
            min="0"
            step="any"
            dir="ltr"
            aria-label={`السعر المخصص لـ ${change.name}`}
            placeholder={modifyPlaceholder}
            className="text-sm tabular-nums"
            value={change.modifiedPrice}
            onChange={(e) => onPatch({ modifiedPrice: Math.max(0, Number(e.target.value)) })}
          />
        )}
      </div>
    </li>
  );
}

export interface PendingSavePricesModalProps {
  pendingSaveData: PendingSaveState;
  onChange: (next: PendingSaveState) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export const PendingSavePricesModal: React.FC<PendingSavePricesModalProps> = ({
  pendingSaveData,
  onChange,
  onCancel,
  onConfirm,
}) => {
  const updateEntry = (idx: number, patch: Partial<PriceChangeEntry>) => {
    onChange({
      ...pendingSaveData,
      changedMaterials: pendingSaveData.changedMaterials.map((entry, i) =>
        i === idx ? { ...entry, ...patch } : entry,
      ),
    });
  };

  return (
    <Modal
      isOpen
      onClose={onCancel}
      size="xl"
      closeOnBackdrop={false}
      title="تأكيد تحديث أسعار المواد"
      description="لقد قمت بتغيير أسعار بعض المواد عن السعر المرجعي المحفوظ. يرجى تحديد الإجراء المناسب لكل مادة قبل الحفظ:"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            إلغاء الحفظ والعودة
          </Button>
          <Button icon={Save} onClick={onConfirm}>
            تأكيد الإجراءات وحفظ التقدير
          </Button>
        </>
      }
    >
      <ul className="space-y-2">
        {pendingSaveData.changedMaterials.map((change, i) => (
          <ChangeRow
            key={i}
            change={change}
            oldLabel="السعر المرجعي"
            newLabel="السعر الجديد المدخل"
            modifyPlaceholder="أدخل السعر الجديد هنا..."
            onPatch={(patch) => updateEntry(i, patch)}
            options={[
              { value: 'update', label: `تحديث السعر المرجعي بالجديد (${change.newPrice})` },
              { value: 'ignore', label: `استخدام الجديد (${change.newPrice}) هنا فقط` },
              { value: 'revert', label: `إرجاع السعر للمرجعي القديم (${change.oldPrice})` },
              { value: 'modify', label: 'تعديل واعتماد سعر آخر يدويًا...' },
            ]}
          />
        ))}
      </ul>
    </Modal>
  );
};

export interface PendingPriceUpdateModalProps {
  pendingPriceUpdate: PendingPriceUpdateState;
  onChange: (next: PendingPriceUpdateState) => void;
  onCancel: () => void;
  onConfirm: (resolvedChanges: PriceChangeEntry[]) => void;
}

export const PendingPriceUpdateModal: React.FC<PendingPriceUpdateModalProps> = ({
  pendingPriceUpdate,
  onChange,
  onCancel,
  onConfirm,
}) => {
  const updateEntry = (idx: number, patch: Partial<PriceChangeEntry>) => {
    onChange({
      ...pendingPriceUpdate,
      changedMaterials: pendingPriceUpdate.changedMaterials.map((entry, i) =>
        i === idx ? { ...entry, ...patch } : entry,
      ),
    });
  };

  return (
    <Modal
      isOpen
      onClose={onCancel}
      size="xl"
      closeOnBackdrop={false}
      title="تحديث أسعار المواد من الدليل"
      description="بعض المواد في هذا التقدير تختلف أسعارها عن الأسعار الحالية في الدليل المرجعي. يمكنك مراجعتها وتحديثها أدناه:"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            إلغاء وإغلاق (عدم التحديث)
          </Button>
          <Button icon={Save} onClick={() => onConfirm(pendingPriceUpdate.changedMaterials)}>
            تطبيق التحديثات المختارة في المحرر
          </Button>
        </>
      }
    >
      <ul className="space-y-2">
        {pendingPriceUpdate.changedMaterials.map((change, i) => (
          <ChangeRow
            key={i}
            change={change}
            oldLabel="السعر القديم (المحفوظ بالتقدير)"
            newLabel="السعر الجديد (في الدليل)"
            modifyPlaceholder="أدخل السعر المخصص..."
            onPatch={(patch) => updateEntry(i, patch)}
            options={[
              { value: 'accept', label: `تحديث واعتماد السعر الجديد (${change.newPrice})` },
              { value: 'reject', label: `إبقاء السعر القديم دون تغيير (${change.oldPrice})` },
              { value: 'modify', label: 'اعتماد سعر آخر مخصص...' },
            ]}
          />
        ))}
      </ul>
    </Modal>
  );
};
