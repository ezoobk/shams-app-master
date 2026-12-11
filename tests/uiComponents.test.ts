import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { badgeClasses, buttonClasses, controlClasses } from '../src/components/ui/uiClasses';
import { BRAND_ACCENTS, DEFAULT_BRAND_ACCENT } from '../src/hooks/useUIPreferences';

describe('Duha shared UI components', () => {
  it('buttonClasses maps variants and sizes to design tokens', () => {
    expect(buttonClasses()).toContain('bg-brand-primary');
    expect(buttonClasses()).toContain('h-10');
    expect(buttonClasses({ variant: 'secondary', size: 'sm' })).toContain('border-border-subtle');
    expect(buttonClasses({ variant: 'secondary', size: 'sm' })).toContain('h-8');
    expect(buttonClasses({ variant: 'danger' })).toContain('bg-red-600');
    expect(buttonClasses({ fullWidth: true, className: 'mt-2' })).toMatch(/w-full.*mt-2$/);
  });

  it('badgeClasses gives each tone its own soft background', () => {
    expect(badgeClasses('success')).toContain('bg-success-soft');
    expect(badgeClasses('danger')).toContain('text-danger-ink');
    expect(badgeClasses()).toContain('bg-surface-muted');
  });

  it('controlClasses switches to the danger ring when invalid', () => {
    expect(controlClasses()).toContain('focus:border-brand-primary');
    expect(controlClasses({ invalid: true })).toContain('border-danger-ink');
    expect(controlClasses({ invalid: true })).not.toContain('focus:border-brand-primary');
  });

  it('every brand accent has a full colour scale in index.css', () => {
    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
    expect(BRAND_ACCENTS).toContain(DEFAULT_BRAND_ACCENT);
    for (const accent of BRAND_ACCENTS) {
      const start = css.indexOf(`:root[data-accent="${accent}"]`);
      expect(start, `missing scale for ${accent}`).toBeGreaterThan(-1);
      const block = css.slice(start, css.indexOf('}', start));
      for (const step of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]) {
        expect(block, `${accent} lacks --brand-${step}`).toContain(`--brand-${step}:`);
      }
    }
  });
});

describe('icon-only buttons', () => {
  it('are square with no horizontal padding, so the icon is never squeezed', () => {
    const cls = buttonClasses({ size: 'md', iconOnly: true });
    expect(cls).toContain('w-10');
    expect(cls).not.toMatch(/\bpx-/);
  });
});

describe('form control width', () => {
  it('is full width unless the caller sets a width', () => {
    expect(controlClasses()).toMatch(/(^|\s)w-full(\s|$)/);
    expect(controlClasses({ className: 'w-auto' })).not.toContain('w-full');
    expect(controlClasses({ className: 'ps-9 w-48 md:w-56' })).not.toContain('w-full');
    expect(controlClasses({ className: 'max-w-xs' })).toContain('w-full');
  });
});

describe('numbered pagination window', () => {
  it('lists every page up to seven', async () => {
    const { pageWindow } = await import('../src/components/ui/pageWindow');
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it('keeps first, last and neighbours with gaps for longer ranges', async () => {
    const { pageWindow } = await import('../src/components/ui/pageWindow');
    expect(pageWindow(5, 10)).toEqual([1, '...', 4, 5, 6, '...', 10]);
    expect(pageWindow(1, 10)).toEqual([1, 2, '...', 10]);
    expect(pageWindow(10, 10)).toEqual([1, '...', 9, 10]);
    expect(pageWindow(3, 10)).toEqual([1, 2, 3, 4, '...', 10]);
  });
});
