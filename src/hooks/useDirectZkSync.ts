import { useEffect, useState } from 'react';
import { fetchServerCapabilities, getCachedServerCapabilities } from '../api/client';

/**
 * True only in the desktop app, whose own server reads the fingerprint device. On the website the company's
 * agent does the reading, so buttons that pull directly from the device are not shown there.
 */
export function useDirectZkSync(): boolean {
  const [direct, setDirect] = useState(() => getCachedServerCapabilities()?.directZkSync ?? false);
  useEffect(() => {
    let active = true;
    void fetchServerCapabilities().then((caps) => {
      if (active) setDirect(caps?.directZkSync ?? false);
    });
    return () => {
      active = false;
    };
  }, []);
  return direct;
}
