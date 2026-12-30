import { Field, Select } from '../../components/ui/Field';
import { useInventory } from '../../context/InventoryContext';

interface Props {
  /** Empty means the main warehouse. */
  value: string | null | undefined;
  onChange: (id: string) => void;
  label?: string;
  hint?: string;
  className?: string;
  disabled?: boolean;
}

/** The warehouse of a document. Nothing while the company has only one. A stopped one stays on what already uses it. */
export function WarehouseField({ value, onChange, label = 'المخزن', hint, className, disabled }: Props) {
  const { enabled, state } = useInventory();
  const options = (state?.warehouses ?? []).filter((w) => w.isActive || w.id === value);
  if (!enabled || options.length < 2) return null;
  return (
    <Field label={label} hint={hint} className={className}>
      {({ id, describedBy }) => (
        <Select
          id={id}
          aria-describedby={describedBy}
          disabled={disabled}
          value={value || options.find((w) => w.isDefault)?.id || ''}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
              {w.isActive ? '' : ' (موقوف)'}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
