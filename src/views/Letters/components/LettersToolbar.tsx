import React from 'react';
import { Database, Grid, List, Plus } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { LetterViewMode } from '../types';

interface LettersToolbarProps {
  viewMode: LetterViewMode;
  onChangeViewMode: (mode: LetterViewMode) => void;
  canCreate: boolean;
  onOpenLegacyImport: () => void;
  onCreateNew: () => void;
}

/** Top action bar containing view-mode toggle and create/legacy-import buttons. */
export const LettersToolbar: React.FC<LettersToolbarProps> = ({
  viewMode,
  onChangeViewMode,
  canCreate,
  onOpenLegacyImport,
  onCreateNew,
}) => {
  return (
    <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
      <div role="group" aria-label="طريقة العرض" className="flex items-center p-0.5 rounded-control bg-surface-muted">
        {(
          [
            ['table', List, 'عرض كجدول'],
            ['cards', Grid, 'عرض كبطاقات'],
          ] as const
        ).map(([mode, Icon, label]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={viewMode === mode}
            aria-label={label}
            title={label}
            onClick={() => onChangeViewMode(mode)}
            className={`h-9 w-9 flex items-center justify-center rounded-[calc(var(--radius-control)-2px)] transition-colors ${
              viewMode === mode ? 'bg-surface-card text-brand-primary shadow-card' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
          </button>
        ))}
      </div>
      {canCreate && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" icon={Database} onClick={onOpenLegacyImport}>
            إدراج سجل خارجي
          </Button>
          <Button icon={Plus} onClick={onCreateNew}>
            رسالة جديدة
          </Button>
        </div>
      )}
    </div>
  );
};
