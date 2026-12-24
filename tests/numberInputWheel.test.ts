import { describe, expect, it, vi } from 'vitest';
import { releaseNumberInputOnWheel } from '../src/utils/numberInputWheel';

const field = (tagName: string, type: string) => ({ tagName, type, blur: vi.fn() });
const wheel = (target: unknown, active: unknown) =>
  releaseNumberInputOnWheel({ target: target as EventTarget }, active as Element | null);

describe('mouse wheel over number fields', () => {
  it('leaves the focused number field so the wheel cannot change its amount', () => {
    const amount = field('INPUT', 'number');
    wheel(amount, amount);
    expect(amount.blur).toHaveBeenCalledOnce();
  });

  it('keeps focus when the wheel turns elsewhere on the page', () => {
    const amount = field('INPUT', 'number');
    wheel(field('DIV', ''), amount);
    expect(amount.blur).not.toHaveBeenCalled();
  });

  it('does not touch other fields', () => {
    for (const other of [field('INPUT', 'text'), field('TEXTAREA', 'textarea'), field('SELECT', 'select-one')]) {
      wheel(other, other);
      expect(other.blur).not.toHaveBeenCalled();
    }
    expect(() => wheel(field('DIV', ''), null)).not.toThrow();
  });
});
