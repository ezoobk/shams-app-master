import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useI18n } from './I18nContext';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastType, durationMs?: number) => string;
  success: (message: string, durationMs?: number) => string;
  error: (message: string, durationMs?: number) => string;
  warning: (message: string, durationMs?: number) => string;
  info: (message: string, durationMs?: number) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

/**
 * Pure helper for queue insertion (capped at 5 visible toasts).
 */
export function enqueueToast(queue: ToastItem[], item: ToastItem, maxItems = 5): ToastItem[] {
  const next = [...queue, item];
  return next.length > maxItems ? next.slice(next.length - maxItems) : next;
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isRtl, t } = useI18n();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info', durationMs = 4000): string => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => enqueueToast(prev, { id, message, type }));
      if (durationMs > 0) {
        const timer = setTimeout(() => dismissToast(id), durationMs);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismissToast],
  );

  const success = useCallback((m: string, d?: number) => showToast(m, 'success', d), [showToast]);
  const error = useCallback((m: string, d?: number) => showToast(m, 'error', d), [showToast]);
  const warning = useCallback((m: string, d?: number) => showToast(m, 'warning', d), [showToast]);
  const info = useCallback((m: string, d?: number) => showToast(m, 'info', d), [showToast]);

  const value = useMemo<ToastContextValue>(
    () => ({ toasts, showToast, success, error, warning, info, dismissToast }),
    [toasts, showToast, success, error, warning, info, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="true"
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[130] flex flex-col gap-2 w-11/12 max-w-md pointer-events-none print:hidden"
        >
          {toasts.map((toast) => {
            const styleMap: Record<ToastType, { bg: string; icon: React.ReactNode }> = {
              success: {
                bg: 'border-s-success-ink',
                icon: <CheckCircle2 className="w-5 h-5 shrink-0 text-success-ink" aria-hidden="true" />,
              },
              error: {
                bg: 'border-s-danger-ink',
                icon: <AlertCircle className="w-5 h-5 shrink-0 text-danger-ink" aria-hidden="true" />,
              },
              warning: {
                bg: 'border-s-warning-ink',
                icon: <AlertTriangle className="w-5 h-5 shrink-0 text-warning-ink" aria-hidden="true" />,
              },
              info: {
                bg: 'border-s-info-ink',
                icon: <Info className="w-5 h-5 shrink-0 text-info-ink" aria-hidden="true" />,
              },
            };
            const current = styleMap[toast.type];
            return (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-card shadow-overlay bg-surface-card text-ink border border-border-subtle border-s-4 text-sm font-bold animate-in fade-in slide-in-from-top-2 duration-150 ${current.bg}`}
              >
                {current.icon}
                <span className="flex-1">{toast.message}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label={t('ui.closeBtn')}
                  className="p-1.5 rounded-control text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-brand-primary"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};
