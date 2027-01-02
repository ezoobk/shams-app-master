import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Map as MapIcon } from 'lucide-react';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';
import {
  NEW_COMPANY_STEPS,
  PAGE_GUIDES,
  TOUR_STEPS,
  WELCOME_KEY,
  visibleSteps,
  type GuideAction,
  type GuideContext,
  type GuideStep,
} from '../../config/pageGuides';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { SupportContact } from '../ui/SupportContact';
import { GuideSpotlight } from './GuideSpotlight';
import { findGuideTarget } from './guideTargets';
import type { useGuideState } from './useGuideState';

/** Lets the page settle (data, its own dialogs) before anything opens by itself. */
const SETTLE_MS = 900;
const RETRY_MS = 600;

type Running = { key: string; label: string; steps: GuideStep[] };

export interface GuideHostProps {
  guide: ReturnType<typeof useGuideState>;
  /** Guide of the page on screen; null when it has none. */
  pageKey: string | null;
  context: GuideContext;
  /** False while what `context` depends on is still loading. */
  contextReady: boolean;
  displayName: string;
  helpOpen: boolean;
  onCloseHelp: () => void;
  onOpenTab: (tab: string) => void;
}

const isOnScreen = (target: string) => findGuideTarget(target) !== null;

/** The first-use guide: one welcome with a short tour, and the «؟» help dialog that explains a page on request. */
export const GuideHost: React.FC<GuideHostProps> = ({
  guide,
  pageKey,
  context,
  contextReady,
  displayName,
  helpOpen,
  onCloseHelp,
  onOpenTab,
}) => {
  const { ready, state, markSeen, setAutoPages, stopTours } = guide;
  const toast = useToast();
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [running, setRunning] = useState<Running | null>(null);
  /** The page the welcome or tour was shown over: it explains itself on the next visit, not right after. */
  const restedPage = useRef<string | null>(null);
  /**
   * Shown while the company had no work sections, so its main step was missing: not saved as seen, only not
   * repeated until the app is opened again or sections are added.
   */
  const [postponed, setPostponed] = useState<string | null>(null);
  const contextRef = useRef(context);
  useEffect(() => {
    contextRef.current = context;
  });

  const start = useCallback((key: string, label: string, steps: GuideStep[]): boolean => {
    const shown = visibleSteps(steps, contextRef.current, isOnScreen);
    if (shown.length === 0) return false;
    setRunning({ key, label, steps: shown });
    return true;
  }, []);

  const welcomeSeen = state.seen.includes(WELCOME_KEY);
  const pageSeen = pageKey === null || state.seen.includes(pageKey) || (context.noSections && postponed === pageKey);
  const busy = welcomeOpen || running !== null || helpOpen;

  useEffect(() => {
    if (restedPage.current !== pageKey) restedPage.current = null;
    if (!ready || !contextReady || busy) return;
    const wantsPage = welcomeSeen && state.autoPages && pageKey !== null && !pageSeen && restedPage.current === null;
    if (welcomeSeen && !wantsPage) return;
    let timer = 0;
    const attempt = () => {
      // Never over another dialog: wait until it closes.
      if (document.querySelector('[aria-modal="true"]')) {
        timer = window.setTimeout(attempt, RETRY_MS);
      } else if (!welcomeSeen) {
        setWelcomeOpen(true);
      } else if (pageKey) {
        start(pageKey, PAGE_GUIDES[pageKey].label, PAGE_GUIDES[pageKey].steps);
      }
    };
    timer = window.setTimeout(attempt, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [ready, contextReady, busy, welcomeSeen, state.autoPages, pageKey, pageSeen, start]);

  // The page changed under a running guide (browser back): its elements are gone.
  const runningPage = useRef(pageKey);
  useEffect(() => {
    if (runningPage.current !== pageKey) setRunning(null);
    runningPage.current = pageKey;
  }, [pageKey]);

  const startTour = () => {
    restedPage.current = pageKey;
    start(WELCOME_KEY, 'جولة سريعة', TOUR_STEPS);
  };

  const closeWelcome = (withTour: boolean) => {
    restedPage.current = pageKey;
    setWelcomeOpen(false);
    if (withTour) {
      markSeen(WELCOME_KEY);
      startTour();
    } else {
      stopTours();
    }
  };

  const stopAll = () => {
    stopTours();
    setRunning(null);
  };

  const finish = () => {
    if (running?.key === 'calculator' && context.noSections) setPostponed(running.key);
    else if (running) markSeen(running.key);
    setRunning(null);
  };

  const runAction = (action: GuideAction) => {
    finish();
    onOpenTab(action.tab);
  };

  const page = pageKey ? PAGE_GUIDES[pageKey] : null;
  const newCompany = context.noSections && context.can('settings', 'manage') && context.can('estimates', 'create');

  return (
    <>
      <Modal
        isOpen={welcomeOpen}
        onClose={() => closeWelcome(false)}
        closeOnBackdrop={false}
        title={`أهلاً بك في ${PLATFORM_NAME_AR}`}
        description={displayName}
        footer={
          <>
            <Button variant="ghost" onClick={() => closeWelcome(false)}>
              إيقاف الجولات
            </Button>
            <Button data-autofocus icon={MapIcon} onClick={() => closeWelcome(true)}>
              ابدأ الجولة
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-ink leading-relaxed">
          <p>جولة قصيرة تعرّفك على القائمة والبحث وزر المساعدة. لن تتكرر، وتجد شرح أي صفحة متى أردته في زر المساعدة «؟».</p>
          {newCompany && (
            <>
              <p className="font-bold">شركتك جديدة؟ ابدأ بهذا الترتيب:</p>
              <ol className="list-decimal ps-5 space-y-1.5">
                {NEW_COMPANY_STEPS.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ol>
            </>
          )}
        </div>
      </Modal>

      <Modal isOpen={helpOpen} onClose={onCloseHelp} title="المساعدة" size="sm">
        <div className="space-y-3">
          <Button
            data-autofocus
            fullWidth
            variant="soft"
            icon={BookOpen}
            disabled={!page}
            onClick={() => {
              onCloseHelp();
              if (page && pageKey && !start(pageKey, page.label, page.steps)) toast.info('لا يوجد ما يُشرح في هذه الشاشة الآن.');
            }}
          >
            {page ? `اشرح هذه الصفحة: ${page.label}` : 'لا يوجد شرح لهذه الشاشة بعد'}
          </Button>
          <Button
            fullWidth
            variant="secondary"
            icon={MapIcon}
            onClick={() => {
              onCloseHelp();
              startTour();
            }}
          >
            أعد الجولة من البداية
          </Button>
          <label className="flex items-start gap-2.5 text-sm text-ink cursor-pointer pt-1">
            <input
              type="checkbox"
              className="w-4 h-4 mt-0.5 accent-brand-primary"
              checked={state.autoPages}
              disabled={!ready}
              onChange={(e) => setAutoPages(e.target.checked)}
            />
            اشرح كل صفحة تلقائياً أول مرة أفتحها
          </label>
          <SupportContact />
        </div>
      </Modal>

      {running && (
        <GuideSpotlight
          key={running.key}
          label={running.label}
          steps={running.steps}
          onClose={finish}
          onStopTours={running.key === WELCOME_KEY || state.autoPages ? stopAll : undefined}
          onAction={runAction}
        />
      )}
    </>
  );
};
