import { useEffect, useId, useState } from 'react';
import { Factory, LogIn, Menu, X } from 'lucide-react';
import { PLATFORM_NAME_AR, PLATFORM_TAGLINE_AR } from '../../config/platformBrand';
import { buttonClasses } from '../../components/ui/uiClasses';
import { LANDING_HREF, landingNavLinks, type LandingHeaderPage } from './landingNav';

interface LandingHeaderProps {
  current: LandingHeaderPage;
  /** On the landing page itself these switch screens in place; elsewhere the header links to `?mode=`. */
  onLogin?: () => void;
  onRegister?: () => void;
}

const focusRing = 'rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary';

/** Top bar of the public site: logo back to the landing page, its sections, public pages, login and trial. */
export function LandingHeader({ current, onLogin, onRegister }: LandingHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const links = landingNavLinks(current);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  const loginButton = onLogin ? (
    <button type="button" className={buttonClasses({ variant: 'ghost' })} onClick={onLogin}>
      <LogIn className="w-4 h-4" aria-hidden="true" />
      دخول
    </button>
  ) : (
    <a href="?mode=login" className={buttonClasses({ variant: 'ghost' })}>
      <LogIn className="w-4 h-4" aria-hidden="true" />
      دخول
    </a>
  );

  const registerProps = onRegister
    ? { as: 'button' as const, onClick: onRegister }
    : { as: 'a' as const, href: '?mode=register' };

  const renderRegister = (className: string) =>
    registerProps.as === 'button' ? (
      <button
        type="button"
        className={buttonClasses({ className })}
        onClick={() => {
          closeMenu();
          registerProps.onClick();
        }}
      >
        جرّب مجاناً
      </button>
    ) : (
      <a href={registerProps.href} className={buttonClasses({ className })}>
        جرّب مجاناً
      </a>
    );

  return (
    <header className="sticky top-0 z-30 bg-surface-card/90 backdrop-blur border-b border-border-subtle">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
        <a href={current === 'landing' ? '#top' : LANDING_HREF} className={`flex items-center gap-2 min-w-0 ${focusRing}`}>
          <span className="w-9 h-9 rounded-control bg-brand-primary flex items-center justify-center shrink-0">
            <Factory className="w-5 h-5 text-white" aria-hidden="true" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block font-bold text-base truncate">{PLATFORM_NAME_AR}</span>
            <span className="block text-xs text-ink-muted truncate">{PLATFORM_TAGLINE_AR}</span>
          </span>
        </a>
        <nav aria-label="أقسام الموقع" className="hidden lg:flex items-center gap-6 text-sm font-medium text-ink-muted">
          {links.map((l) => (
            <a
              key={l.key}
              href={l.href}
              aria-current={l.active ? 'page' : undefined}
              className={`transition-colors hover:text-ink ${l.active ? 'text-brand-ink font-bold' : ''} ${focusRing}`}
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 shrink-0">
          {loginButton}
          {renderRegister('max-sm:hidden')}
          <button
            type="button"
            className={buttonClasses({ variant: 'ghost', iconOnly: true, className: 'lg:hidden' })}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav id={menuId} aria-label="أقسام الموقع" className="lg:hidden border-t border-border-subtle bg-surface-card">
          <div className="max-w-6xl mx-auto px-4 py-3 flex flex-col">
            {links.map((l) => (
              <a
                key={l.key}
                href={l.href}
                onClick={closeMenu}
                aria-current={l.active ? 'page' : undefined}
                className={`py-2.5 text-sm font-medium hover:text-ink ${l.active ? 'text-brand-ink font-bold' : 'text-ink-muted'} ${focusRing}`}
              >
                {l.label}
              </a>
            ))}
            {renderRegister('mt-2 sm:hidden')}
          </div>
        </nav>
      )}
    </header>
  );
}
