import { useEffect, useState } from 'react';
import { getCollection } from '../../api/client';
import type { WorksOf } from '../../types';

/**
 * Whether the company really has no work sections. An empty list also means "not loaded yet" or "failed to
 * load", so the server is asked once before the guide says anything about it. `checked` holds the guide back
 * until the answer is known; a failed answer counts as having sections.
 */
export function useNoSections(userKey: string | null, sectionCount: number, enabled: boolean) {
  const [answer, setAnswer] = useState<{ userKey: string; empty: boolean } | null>(null);
  const isEmpty = sectionCount === 0;

  useEffect(() => {
    if (!userKey || !enabled || !isEmpty) return;
    let cancelled = false;
    void getCollection<WorksOf>('works_of').then((res) => {
      if (!cancelled) setAnswer({ userKey, empty: res.success && res.data?.length === 0 });
    });
    return () => {
      cancelled = true;
    };
  }, [userKey, enabled, isEmpty]);

  const known = answer?.userKey === userKey ? answer : null;
  return {
    checked: !enabled || !isEmpty || known !== null,
    noSections: enabled && isEmpty && known?.empty === true,
  };
}
