import React, { useMemo, useState } from 'react';
import { Copy, FilePlus2, Search } from 'lucide-react';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Field';
import type { Estimate, WorksOf } from '../../../../types';
import { normalizeCalculatorText } from '../utils/costCalculatorMath';

export interface StartEstimateModalProps {
  worksOf: WorksOf[];
  /** Previous estimates that can be copied (newest first is not assumed). */
  estimates: Estimate[];
  onBlank: (sectionIds: string[]) => void;
  onCopy: (source: Estimate) => void;
}

const MAX_LISTED = 40;

function dims(e: Estimate): string {
  const parts = [e.length, e.width, e.height].filter((v) => v !== '' && v != null && Number(v) !== 0);
  return parts.length > 0 ? parts.join(' × ') : '';
}

/**
 * "How do you start this estimate?": blank with the ticked sections (all ticked by default), or a copy of
 * a previous estimate at today's material prices. Closing it starts blank with every section.
 */
export const StartEstimateModal: React.FC<StartEstimateModalProps> = ({ worksOf, estimates, onBlank, onCopy }) => {
  const allIds = useMemo(() => worksOf.map((w) => String(w.id)), [worksOf]);
  const [mode, setMode] = useState<'blank' | 'copy'>('blank');
  const [selected, setSelected] = useState<string[]>(allIds);
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    const q = normalizeCalculatorText(query);
    const list = [...estimates].sort((a, b) => Number(b.id) - Number(a.id) || String(b.id).localeCompare(String(a.id)));
    const filtered = q
      ? list.filter((e) => normalizeCalculatorText(`${e.desc || ''} ${e.chassis || ''} ${dims(e)}`).includes(q))
      : list;
    return filtered.slice(0, MAX_LISTED);
  }, [estimates, query]);

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const tab = (active: boolean) =>
    `flex-1 inline-flex items-center justify-center gap-2 rounded-control px-3 py-2 text-sm font-semibold transition-colors ${
      active ? 'bg-brand-primary text-white' : 'bg-surface-sunken text-ink hover:bg-brand-soft'
    }`;

  return (
    <Modal
      isOpen
      onClose={() => onBlank(allIds)}
      size="lg"
      title="كيف تبدأ هذا التقدير؟"
      description="ابدأ بالأقسام التي يمرّ بها هذا العمل فقط، أو انسخ تقديراً سابقاً مشابهاً."
      footer={
        mode === 'blank' ? (
          <Button icon={FilePlus2} disabled={allIds.length > 0 && selected.length === 0} onClick={() => onBlank(selected)}>
            ابدأ التقدير
          </Button>
        ) : undefined
      }
    >
      {estimates.length > 0 && (
        <div className="flex gap-2 mb-4" role="tablist" aria-label="طريقة البدء">
          <button type="button" role="tab" aria-selected={mode === 'blank'} className={tab(mode === 'blank')} onClick={() => setMode('blank')}>
            <FilePlus2 className="w-4 h-4" aria-hidden="true" />
            تقدير جديد
          </button>
          <button type="button" role="tab" aria-selected={mode === 'copy'} className={tab(mode === 'copy')} onClick={() => setMode('copy')}>
            <Copy className="w-4 h-4" aria-hidden="true" />
            نسخ من تقدير سابق
          </button>
        </div>
      )}

      {mode === 'blank' ? (
        allIds.length === 0 ? (
          <p className="text-sm text-ink-muted">
            لا توجد أقسام بعد. أضفها من «التقديرات ← أقسام الأعمال والبنود»، أو ابدأ وأضف البنود يدوياً.
          </p>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-ink">
                الأقسام <span className="text-ink-muted tabular-nums">({selected.length} من {allIds.length})</span>
              </span>
              <span className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setSelected(allIds)}>
                  تحديد الكل
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
                  إلغاء الكل
                </Button>
              </span>
            </div>
            <ul className="grid sm:grid-cols-2 gap-2 max-h-[50vh] overflow-y-auto">
              {worksOf.map((w) => {
                const id = String(w.id);
                return (
                  <li key={id}>
                    <label className="flex items-center gap-2 rounded-control border border-border-subtle bg-surface-card px-3 py-2 cursor-pointer hover:border-brand-primary">
                      <input
                        type="checkbox"
                        className="w-4 h-4 accent-brand-primary"
                        checked={selected.includes(id)}
                        onChange={() => toggle(id)}
                      />
                      <span className="text-sm text-ink">{w.name || 'قسم بدون اسم'}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        )
      ) : (
        <div>
          <div className="relative mb-3">
            <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
            <Input
              aria-label="ابحث في التقديرات السابقة"
              placeholder="ابحث بالوصف أو المقاس…"
              className="ps-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>
          {matches.length === 0 ? (
            <p className="text-sm text-ink-muted py-4 text-center">لا توجد تقديرات مطابقة.</p>
          ) : (
            <ul className="space-y-2 max-h-[50vh] overflow-y-auto">
              {matches.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    className="w-full text-start rounded-card border border-border-subtle bg-surface-card p-3 hover:border-brand-primary hover:bg-brand-soft/40 transition-colors"
                    onClick={() => onCopy(e)}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink truncate">{e.desc || 'تقدير بدون وصف'}</span>
                      <span className="text-sm text-ink-muted tabular-nums shrink-0">
                        {(Number(e.sellPrice) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}
                      </span>
                    </span>
                    <span className="block mt-1 text-xs text-ink-muted truncate">
                      {[e.chassis, dims(e), `${(e.materials || []).filter((m) => Number(m.qty) > 0).length} مادة`]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-ink-muted">تُنسخ الأقسام والمواد والكميات بأسعار المواد الحالية، دون العميل والمرفقات.</p>
        </div>
      )}
    </Modal>
  );
};
