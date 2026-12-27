import React, { useState } from 'react';
import { Layers, PackagePlus, Plus } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Field';

export interface NoSectionsCardProps {
  activityLabel: string;
  canLoadStarter: boolean;
  canAddSection: boolean;
  isLoadingStarter: boolean;
  onLoadStarter: () => void;
  onAddSection: (name: string) => void;
}

/** Shown instead of an empty calculator when the company has no work sections yet. */
export const NoSectionsCard: React.FC<NoSectionsCardProps> = ({
  activityLabel,
  canLoadStarter,
  canAddSection,
  isLoadingStarter,
  onLoadStarter,
  onAddSection,
}) => {
  const [name, setName] = useState('');
  const trimmed = name.trim();

  return (
    <section
      aria-label="لا توجد أقسام أعمال بعد"
      className="bg-surface-card border border-border-subtle rounded-card shadow-card p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-start gap-3">
        <Layers className="w-6 h-6 text-brand-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <h3 className="font-bold text-ink text-base">لا توجد أقسام أعمال في شركتك بعد</h3>
          <p className="text-sm text-ink-muted mt-1">
            تُضاف المواد داخل أقسام، مثل «القص» أو «التجميع».{' '}
            {canLoadStarter || canAddSection
              ? 'ابدأ بإحدى الطريقتين، ثم أضف مواد المنتج هنا.'
              : 'اطلب من مدير الشركة إضافتها قبل عمل التقدير.'}
          </p>
        </div>
      </div>

      {canLoadStarter && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <Button icon={PackagePlus} loading={isLoadingStarter} onClick={onLoadStarter}>
            تحميل البيانات الأولية
          </Button>
          <span className="text-xs text-ink-muted">أقسام وبنود ومواد مقترحة لنشاط «{activityLabel}»، تعدّلها كما تشاء.</span>
        </div>
      )}

      {canAddSection && (
        <form
          className="flex gap-2 max-w-md"
          onSubmit={(e) => {
            e.preventDefault();
            if (trimmed) onAddSection(trimmed);
          }}
        >
          <Input
            aria-label="اسم القسم الأول"
            placeholder={canLoadStarter ? 'أو اكتب اسم قسمك الأول…' : 'اكتب اسم قسمك الأول…'}
            value={name}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" variant="secondary" icon={Plus} disabled={!trimmed || isLoadingStarter} className="shrink-0">
            إضافة قسم
          </Button>
        </form>
      )}
    </section>
  );
};
