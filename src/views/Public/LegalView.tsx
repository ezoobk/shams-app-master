import React, { useEffect } from 'react';
import { ArrowRight, Factory } from 'lucide-react';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';
import { SupportContact } from '../../components/ui/SupportContact';
import { LEGAL_DOCUMENTS } from './legalContent';
import type { LegalPageId } from './standalonePage';

const linkClass =
  'font-bold text-brand-ink hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary';

/** Public terms of use / privacy policy page (`?page=terms`, `?page=privacy`). */
export const LegalView: React.FC<{ page: LegalPageId }> = ({ page }) => {
  const doc = LEGAL_DOCUMENTS[page];
  const other: LegalPageId = page === 'terms' ? 'privacy' : 'terms';

  useEffect(() => {
    const previous = document.title;
    document.title = `${doc.title} | ${PLATFORM_NAME_AR}`;
    return () => {
      document.title = previous;
    };
  }, [doc.title]);

  return (
    <div dir="rtl" className="min-h-screen bg-surface-app text-ink">
      <header className="bg-surface-card border-b border-border-subtle">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-bold">
            <Factory className="w-5 h-5 text-brand-ink" aria-hidden="true" />
            {PLATFORM_NAME_AR}
          </span>
          <a href={window.location.pathname} className={`inline-flex items-center gap-1.5 text-sm ${linkClass}`}>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
            العودة إلى المنصة
          </a>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-8 sm:py-12">
        <h1 className="text-2xl sm:text-3xl font-bold">{doc.title}</h1>
        <p className="mt-1 text-xs text-ink-muted">
          آخر تحديث: <bdi className="tabular-nums">{doc.updatedAt}</bdi>
        </p>
        <p className="mt-4 leading-relaxed">{doc.intro}</p>
        {doc.sections.map((section) => (
          <section key={section.title} className="mt-8">
            <h2 className="text-lg font-bold">{section.title}</h2>
            <ul className="mt-2 space-y-2 list-disc ps-5 text-sm leading-relaxed">
              {section.body.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ))}
        <div className="mt-10 pt-4 border-t border-border-subtle space-y-2 text-sm">
          <SupportContact className="text-sm text-ink-muted" />
          <a href={`?page=${other}`} className={linkClass}>
            {LEGAL_DOCUMENTS[other].title}
          </a>
        </div>
      </main>
    </div>
  );
};
