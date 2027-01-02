import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../context/I18nContext';
import { placeCard, type Box, type GuideAction, type GuideStep } from '../../config/pageGuides';
import { Button } from '../ui/Button';
import { findGuideTarget } from './guideTargets';

const RING = 6;

function readBox(step: GuideStep): Box | null {
  const rect = step.target ? findGuideTarget(step.target)?.getBoundingClientRect() : undefined;
  if (!rect) return null;
  // Only the part inside the window is lit, so a long menu or table does not push the card away.
  const top = Math.max(rect.top - RING, 4);
  const left = Math.max(rect.left - RING, 4);
  const bottom = Math.min(rect.bottom + RING, window.innerHeight - 4);
  const right = Math.min(rect.right + RING, window.innerWidth - 4);
  return bottom > top && right > left ? { top, left, width: right - left, height: bottom - top } : null;
}

const sameBox = (a: Box | null, b: Box | null) =>
  a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

export interface GuideSpotlightProps {
  label: string;
  steps: GuideStep[];
  /** Finished, or skipped at any step. */
  onClose: () => void;
  /** Set when this opened by itself: stops everything that does. */
  onStopTours?: () => void;
  onAction: (action: GuideAction) => void;
}

/** One explanation at a time: the page is dimmed, the element is lit and a card beside it says what it does. */
export const GuideSpotlight: React.FC<GuideSpotlightProps> = ({ label, steps, onClose, onStopTours, onAction }) => {
  const { isRtl } = useI18n();
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const textId = useId();
  const step = steps[index];
  const isLast = index === steps.length - 1;

  const measure = useCallback(() => {
    const nextBox = readBox(step);
    setBox((prev) => (sameBox(prev, nextBox) ? prev : nextBox));
    const card = cardRef.current;
    if (!card) return;
    const place = placeCard(
      nextBox,
      { width: card.offsetWidth, height: card.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight }
    );
    setPos((prev) => (prev && prev.top === place.top && prev.left === place.left ? prev : place));
  }, [step]);

  useLayoutEffect(() => {
    const el = step.target ? findGuideTarget(step.target) : null;
    if (el) {
      const tall = el.getBoundingClientRect().height > window.innerHeight * 0.6;
      el.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'nearest' });
      // Keep a tall element's start clear of the fixed top bar.
      if (tall) window.scrollBy(0, -80);
    }
    measure();
    // After the dialog that opened the guide has handed focus back.
    const focusTimer = window.setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 30);
    // The page may still be loading rows or images under the card.
    const timer = window.setInterval(measure, 250);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(focusTimer);
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step, measure]);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    // Page shortcuts (F9 completes a sale) must not run behind the dimmed page.
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab') {
        const items = Array.from(cardRef.current?.querySelectorAll<HTMLElement>('button') ?? []);
        if (items.length === 0) return;
        const at = items.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
        return;
      }
      // Enter and Space press the focused card button, never one on the page behind.
      const onCard = cardRef.current?.contains(document.activeElement);
      if ((e.key !== 'Enter' && e.key !== ' ') || !onCard) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div dir={isRtl ? 'rtl' : 'ltr'} className="print:hidden">
      {/* Catches clicks, so the page does not change under the explanation. */}
      <div className={`fixed inset-0 z-[125] ${box ? '' : 'bg-slate-900/55'}`} />
      {box && (
        <div
          aria-hidden="true"
          className="fixed z-[126] rounded-card ring-2 ring-brand-primary pointer-events-none"
          style={{ ...box, boxShadow: '0 0 0 2px var(--color-brand-primary), 0 0 0 9999px rgb(15 23 42 / 0.55)' }}
        />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="fixed z-[127] w-[min(22rem,calc(100vw-24px))] bg-surface-card border border-border-subtle rounded-card shadow-overlay p-4"
        style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: 'hidden' }}
      >
        <div aria-live="polite">
          <p className="text-xs text-ink-muted tabular-nums">
            {label} · {index + 1} من {steps.length}
          </p>
          <h2 id={titleId} className="text-base font-bold text-ink mt-1">
            {step.title}
          </h2>
          <p id={textId} className="text-sm text-ink mt-1.5 leading-relaxed">
            {step.text}
          </p>
        </div>
        {step.action && (
          <Button variant="soft" size="sm" className="mt-3" onClick={() => onAction(step.action!)}>
            {step.action.label}
          </Button>
        )}
        <div className="flex items-center gap-2 mt-4">
          {!isLast && (
            <Button variant="ghost" size="sm" onClick={onClose}>
              تخطَّ
            </Button>
          )}
          {onStopTours && (
            <Button variant="ghost" size="sm" onClick={onStopTours}>
              إيقاف الجولات
            </Button>
          )}
          <span className="flex-1" />
          {index > 0 && (
            <Button variant="secondary" size="sm" onClick={() => setIndex(index - 1)}>
              السابق
            </Button>
          )}
          <Button ref={nextRef} size="sm" onClick={() => (isLast ? onClose() : setIndex(index + 1))}>
            {isLast ? 'فهمت' : 'التالي'}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};
