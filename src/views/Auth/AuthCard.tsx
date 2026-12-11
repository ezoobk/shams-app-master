import React from 'react';
import { AlertCircle, type LucideIcon } from 'lucide-react';

interface AuthCardProps {
  icon: LucideIcon;
  title: string;
  subtitle: React.ReactNode;
  children: React.ReactNode;
}

/** Centred card used by the password recovery screens, matching the login screen. */
export const AuthCard: React.FC<AuthCardProps> = ({ icon: Icon, title, subtitle, children }) => (
  <div className="min-h-screen bg-surface-app flex items-center justify-center p-4" dir="rtl">
    <main className="w-full max-w-sm">
      <div className="text-center mb-6">
        <div
          aria-hidden="true"
          className="w-16 h-16 mx-auto mb-4 rounded-card bg-brand-soft flex items-center justify-center"
        >
          <Icon className="w-8 h-8 text-brand-ink" />
        </div>
        <h1 className="text-2xl font-bold text-ink">{title}</h1>
        <p className="text-ink-muted text-sm mt-1 leading-relaxed">{subtitle}</p>
      </div>
      <div className="bg-surface-card border border-border-subtle rounded-card shadow-overlay p-6 sm:p-7 space-y-4">
        {children}
      </div>
    </main>
  </div>
);

export const AuthError: React.FC<{ message: string }> = ({ message }) =>
  message ? (
    <p
      role="alert"
      className="flex items-center gap-2 text-danger-ink bg-danger-soft rounded-control px-3 py-2 text-sm font-medium"
    >
      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  ) : null;
