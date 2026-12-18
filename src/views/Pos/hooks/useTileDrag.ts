import { useCallback, useEffect, useRef, useState } from "react";

export type DropTarget = { type: "button" | "page"; id: string };

/** Movement, in pixels, before a press becomes a drag rather than a click. */
const THRESHOLD = 6;

const targetAt = (x: number, y: number): DropTarget | null => {
  const el = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-drop-button], [data-drop-page]");
  if (!el) return null;
  const { dropButton, dropPage } = el.dataset;
  if (dropButton) return { type: "button", id: dropButton };
  return dropPage ? { type: "page", id: dropPage } : null;
};

/**
 * Dragging board buttons with pointer events, so it works with a finger as well as a mouse (native HTML
 * drag and drop does not). By touch only the grip (`data-grip`) starts a drag, so the page still scrolls.
 */
export function useTileDrag(onDrop: (id: string, target: DropTarget) => void) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<DropTarget | null>(null);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;
  const stopRef = useRef<(() => void) | null>(null);
  const justDragged = useRef(false);

  useEffect(() => () => stopRef.current?.(), []);

  const start = useCallback((e: React.PointerEvent, id: string) => {
    justDragged.current = false;
    if (e.button !== 0) return;
    if (
      e.pointerType !== "mouse" &&
      !(e.target as Element).closest("[data-grip]")
    )
      return;
    stopRef.current?.();
    const { pointerId, clientX, clientY } = e;
    let dragging = false;

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!dragging) {
        if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < THRESHOLD)
          return;
        dragging = true;
        setDragId(id);
      }
      ev.preventDefault();
      setOver(targetAt(ev.clientX, ev.clientY));
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
      stopRef.current = null;
      setDragId(null);
      setOver(null);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const target = dragging ? targetAt(ev.clientX, ev.clientY) : null;
      justDragged.current = dragging;
      // Only the click of this very press is swallowed (none comes when it ended over another element).
      if (dragging) setTimeout(() => (justDragged.current = false), 0);
      stop();
      if (target) onDropRef.current(id, target);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
    stopRef.current = stop;
  }, []);

  /** True for the click the browser sends right after a drag, which must not open the button. */
  const wasDrag = useCallback(() => {
    const was = justDragged.current;
    justDragged.current = false;
    return was;
  }, []);

  return { dragId, over, start, wasDrag };
}
