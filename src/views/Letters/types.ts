import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import type { LetterBlock } from '../../types';

export type LetterSortKey = 'id' | 'date' | 'customerName' | 'subject';

export interface LetterSortConfig {
  key: LetterSortKey;
  direction: 'asc' | 'desc';
}

export type LetterViewMode = ResponsiveViewMode;

export interface LetterFormState {
  subject: string;
  customerId: string;
  customerName: string;
  senderUserId: string;
  senderName: string;
  senderTitle: string;
  senderSignature: string;
  senderStamp: string;
  blocks: LetterBlock[];
}

export interface LegacyLetterFormState {
  id: string;
  date: string;
  customerName: string;
  subject: string;
}
