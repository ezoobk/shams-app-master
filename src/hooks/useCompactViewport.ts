import { useEffect, useState } from 'react';

export const COMPACT_VIEWPORT_BREAKPOINT = 860;

/**
 * Returns true when running on a mobile device or when the viewport width is narrower than 860px.
 */
export function computeIsCompactViewport(windowWidth: number, isMobileDevice: boolean): boolean {
  return isMobileDevice || windowWidth < COMPACT_VIEWPORT_BREAKPOINT;
}

/**
 * Tracks viewport width with a clean resize listener so PrintPreviewModal adapts below 860px.
 */
export function useCompactViewport(isMobileDevice: boolean): boolean {
  const [isCompact, setIsCompact] = useState<boolean>(() =>
    computeIsCompactViewport(
      typeof window !== 'undefined' ? window.innerWidth : COMPACT_VIEWPORT_BREAKPOINT,
      isMobileDevice
    )
  );

  useEffect(() => {
    const handleResize = () => {
      setIsCompact(computeIsCompactViewport(window.innerWidth, isMobileDevice));
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isMobileDevice]);

  return isCompact;
}
