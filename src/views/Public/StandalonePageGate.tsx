import React, { useEffect, useState } from 'react';
import { ResetPasswordView } from '../Auth/ResetPasswordView';
import { LegalView } from './LegalView';
import { ShowcaseView } from './ShowcaseView';
import { PurchaseRequestsPublicView } from './PurchaseRequestsPublicView';
import { resolveStandalonePage } from './standalonePage';

/** Shows recovery links and legal pages ahead of the sign-in gate; otherwise renders the app. */
export const StandalonePageGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [page, setPage] = useState(() => resolveStandalonePage(window.location));

  useEffect(() => {
    // A recovery link pasted into a tab that is already open only changes the hash.
    const onHashChange = () => {
      const next = resolveStandalonePage(window.location);
      if (next) setPage(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    // Keep the single-use token out of the address bar and browser history.
    if (page?.kind === 'reset') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, [page]);

  if (page?.kind === 'reset') return <ResetPasswordView key={page.token} token={page.token} />;
  if (page?.kind === 'legal') return <LegalView page={page.page} />;
  if (page?.kind === 'customers') return <ShowcaseView />;
  if (page?.kind === 'requests') return <PurchaseRequestsPublicView />;
  return <>{children}</>;
};
