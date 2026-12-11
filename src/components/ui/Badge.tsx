import React from 'react';
import { BADGE_TONE, badgeClasses, type BadgeTone } from './uiClasses';

export type { BadgeTone } from './uiClasses';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  /** Small coloured dot before the label, for status lists. */
  dot?: boolean;
}

/** Status pill: invoice states, plan names, counts. */
export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', dot = false, className = '', children, ...rest }) => (
  <span className={badgeClasses(tone, className)} {...rest}>
    {dot && <span className={`w-1.5 h-1.5 rounded-full ${BADGE_TONE[tone].dot}`} aria-hidden="true" />}
    {children}
  </span>
);
