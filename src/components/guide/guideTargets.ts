/**
 * The element a guide step points at: the first one marked with the name that is laid out within the window's
 * width. The closed mobile menu sits outside it, and hidden desktop or mobile copies have no size.
 */
export function findGuideTarget(target: string | string[]): HTMLElement | null {
  for (const name of [target].flat()) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-guide="${name}"]`)) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < window.innerWidth) return el;
    }
  }
  return null;
}
