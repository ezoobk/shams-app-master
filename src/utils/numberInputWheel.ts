/**
 * Browsers change a focused number field when the mouse wheel turns over it, so scrolling a form could
 * silently turn 600 into 599.956. Leaving the field first keeps the value and lets the page scroll.
 */
export function releaseNumberInputOnWheel(event: Pick<Event, 'target'>, active: Element | null): void {
  if (!active || event.target !== active) return;
  const input = active as HTMLInputElement;
  if (input.tagName === 'INPUT' && input.type === 'number') input.blur();
}

/** One listener for every number field in the app, including fields added later. */
export function installNumberInputWheelGuard(doc: Document = document): void {
  doc.addEventListener('wheel', (event) => releaseNumberInputOnWheel(event, doc.activeElement), {
    capture: true,
    passive: true,
  });
}
