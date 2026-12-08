import { Layers } from 'lucide-react';
import type { MasterMaterial } from '../../../types';
import { isCompositeKind, normalizeComponents } from '../../../config/compositeMaterials';

/** Small "composite" tag shown next to a kit's name, with its component count. */
export function CompositeBadge({ material }: { material: MasterMaterial }) {
  if (!isCompositeKind(material.kind)) return null;
  const count = normalizeComponents(material.components).length;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-700 shrink-0"
      title="مادة مركبة: سعرها يُحسب تلقائياً من مكوناتها"
    >
      <Layers className="w-3 h-3" aria-hidden="true" />
      مركبة · {count} مكوّن
    </span>
  );
}
