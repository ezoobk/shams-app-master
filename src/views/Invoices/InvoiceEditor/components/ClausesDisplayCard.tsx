import React, { useState } from 'react';
import { Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Card } from '../../../../components/ui/Card';
import { Textarea } from '../../../../components/ui/Field';

export interface ClausesDisplayCardProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  onOpenModal: () => void;
  placeholder: string;
}

export const ClausesDisplayCard: React.FC<ClausesDisplayCardProps> = ({
  label,
  value,
  onChange,
  onOpenModal,
  placeholder,
}) => {
  const [isRaw, setIsRaw] = useState(false);
  const lines = (value || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const handleRemoveLine = (idx: number) => {
    const newLines = [...lines];
    newLines.splice(idx, 1);
    onChange(newLines.join('\n'));
  };

  return (
    <Card className="flex flex-col">
      <div className="flex flex-wrap justify-between items-center gap-2 mb-3 pb-2.5 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-ink text-sm">{label}</h3>
          <Badge tone="neutral">
            <span className="tabular-nums">{lines.length}</span> مدرج
          </Badge>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => setIsRaw(!isRaw)} aria-pressed={isRaw}>
            {isRaw ? 'عرض القائمة' : 'نص حر'}
          </Button>
          <Button variant="soft" size="sm" icon={SlidersHorizontal} onClick={onOpenModal}>
            نقل وتخصيص السطور
          </Button>
        </div>
      </div>

      {isRaw ? (
        <Textarea
          aria-label={label}
          className="h-28 resize-none text-sm"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      ) : lines.length === 0 ? (
        <button
          type="button"
          onClick={onOpenModal}
          className="h-28 w-full border border-dashed border-border-strong rounded-control flex flex-col items-center justify-center gap-1 p-3 text-center cursor-pointer hover:bg-surface-muted transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary"
        >
          <span className="text-xs text-ink-muted">لا توجد سطور مدرجة حالياً.</span>
          <span className="text-xs text-brand-ink font-semibold flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> انقر هنا لاختيار النماذج ونقلها
          </span>
        </button>
      ) : (
        <ol className="min-h-28 max-h-40 overflow-y-auto space-y-1.5">
          {lines.map((line, idx) => (
            <li
              key={idx}
              className="flex items-start justify-between gap-2 ps-2 py-1 pe-1 bg-surface-muted rounded-control text-sm group"
            >
              <span className="flex items-start gap-1.5 flex-1 min-w-0 py-1">
                <span className="text-ink-muted text-xs mt-0.5 tabular-nums">{idx + 1}.</span>
                <span className="text-ink leading-relaxed">{line}</span>
              </span>
              <IconButton
                icon={Trash2}
                label="استبعاد السطر"
                size="sm"
                onClick={() => handleRemoveLine(idx)}
                className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100 hover:text-danger-ink"
              />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
};
