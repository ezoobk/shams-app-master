import React from 'react';
import { HAS_SUPPORT_CONTACT, SUPPORT_EMAIL, SUPPORT_PHONE } from '../../config/platformContact';

const linkClass =
  'font-bold text-brand-ink hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary';

/** "Contact us" line with the configured phone / email; renders nothing when neither is set. */
export const SupportContact: React.FC<{ className?: string }> = ({ className = 'text-xs text-ink-muted' }) => {
  if (!HAS_SUPPORT_CONTACT) return null;
  return (
    <p className={className}>
      للتواصل مع إدارة المنصة:{' '}
      {SUPPORT_PHONE && (
        <a href={`tel:${SUPPORT_PHONE.replace(/[^\d+]/g, '')}`} dir="ltr" className={linkClass}>
          {SUPPORT_PHONE}
        </a>
      )}
      {SUPPORT_PHONE && SUPPORT_EMAIL && ' · '}
      {SUPPORT_EMAIL && (
        <a href={`mailto:${SUPPORT_EMAIL}`} dir="ltr" className={linkClass}>
          {SUPPORT_EMAIL}
        </a>
      )}
    </p>
  );
};
