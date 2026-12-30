import { Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Button';
import { Input, NumberInput } from '../../../components/ui/Field';
import { extraCostsTotal } from '../../../config/purchaseCosts';
import type { PurchaseExtraCost } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';

interface Props {
  costs: PurchaseExtraCost[];
  onChange: (costs: PurchaseExtraCost[]) => void;
}

/** Transport, customs… paid to someone else: they raise what the materials cost, not what the supplier is owed. */
export function PurchaseExtraCosts({ costs, onChange }: Props) {
  const patch = (id: string, change: Partial<PurchaseExtraCost>) => onChange(costs.map((c) => (c.id === id ? { ...c, ...change } : c)));
  return (
    <section aria-label="نقل وجمارك على المواد" className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-ink text-sm">نقل وجمارك على المواد</h3>
          <p className="text-xs text-ink-muted mt-0.5">ما دفعته لغير المورد. يُضاف إلى تكلفة المواد ولا يدخل في حساب المورد.</p>
        </div>
        <Button variant="soft" size="sm" icon={Plus} onClick={() => onChange([...costs, { id: `c${Date.now().toString(36)}`, name: costs.length === 0 ? 'نقل' : '', amount: 0 }])}>
          إضافة تكلفة
        </Button>
      </div>
      {costs.map((c, i) => (
        <div key={c.id} className="flex items-center gap-2">
          <Input className="flex-1 min-w-0" aria-label={`اسم التكلفة ${i + 1}`} placeholder="مثال: جمارك" value={c.name} onChange={(e) => patch(c.id, { name: e.target.value })} />
          <NumberInput
            dir="ltr"
            className="w-32 text-center font-mono"
            min={0}
            step="any"
            aria-label={`مبلغ التكلفة ${i + 1}`}
            value={c.amount || ''}
            onChange={(e) => patch(c.id, { amount: Number(e.target.value) || 0 })}
          />
          <IconButton icon={Trash2} variant="ghost" className="text-danger-ink" label={`حذف التكلفة ${i + 1}`} onClick={() => onChange(costs.filter((x) => x.id !== c.id))} />
        </div>
      ))}
      {costs.length > 1 && (
        <p className="text-xs text-ink-muted">
          المجموع <bdi className="font-mono font-bold text-ink">{formatCurrency(extraCostsTotal(costs))}</bdi>
        </p>
      )}
    </section>
  );
}
