import { Layers } from 'lucide-react';
import type { MasterMaterial } from '../../../types';
import { isCompositeKind, normalizeComponents } from '../../../config/compositeMaterials';
import { Badge } from '../../../components/ui/Badge';

/** Small "composite" tag shown next to a kit's name, with its component count. */
export function CompositeBadge({ material }: { material: MasterMaterial }) {
  if (!isCompositeKind(material.kind)) return null;
  const count = normalizeComponents(material.components).length;
  return (
    <Badge tone="warning" className="shrink-0 whitespace-nowrap" title={material.kind === 'semi' ? 'شبه مصنّعة: تُصنع مسبقاً ولها رصيد، وسعرها يُحسب من مكوناتها' : 'مادة مركبة: سعرها يُحسب تلقائياً من مكوناتها'}>
      <Layers className="w-3 h-3" aria-hidden="true" />
      {material.kind === 'semi' ? 'شبه مصنّعة' : 'مركبة'} · {count} مكوّن
    </Badge>
  );
}
