import { Badge } from '../../../components/ui/Badge';
import type { MasterMaterial } from '../../../types';

/** Beside a material's name: its code, its category and whether it is stopped. */
export function MaterialDetailBadges({ material, categoryName }: { material: MasterMaterial; categoryName?: string }) {
  return (
    <>
      {material.code && (
        <span className="font-mono text-xs font-normal text-ink-muted" dir="ltr">
          {material.code}
        </span>
      )}
      {categoryName && <Badge tone="neutral">{categoryName}</Badge>}
      {material.isActive === false && <Badge tone="warning">موقوفة</Badge>}
    </>
  );
}
