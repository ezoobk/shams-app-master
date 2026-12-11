import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { LANGUAGE_SWITCHER_ENABLED, useI18n } from '../../context/I18nContext';
import { getPublicBranding } from '../../api/client';
import { resolveUrlTenantSlug } from '../../api/onboardingApi';
import { resolveStorageAssetUrl } from '../../api/storageApi';
import { ForgotPasswordView } from './ForgotPasswordView';
import { RegisterTenantView } from './RegisterTenantView';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { LogIn, AlertCircle, Clock, Sparkles, ShieldCheck, ArrowRight, ArrowLeft, Globe, Factory } from 'lucide-react';

interface LoginViewProps {
  /** Screen to open on (defaults to the `?mode=` query, then the login form). */
  initialMode?: 'login' | 'register';
  /** Shows a link back to the public landing page. */
  onShowLanding?: () => void;
}

export const LoginView = ({ initialMode, onShowLanding }: LoginViewProps = {}) => {
  const { login, verifyTwoFactorLogin, sessionExpiredNotice, completeOnboardingSession } = useAuth();
  const { language, isRtl, toggleLanguage, t } = useI18n();

  const [urlTenantSlug] = useState<string | undefined>(() => resolveUrlTenantSlug());
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(() => {
    if (initialMode) return initialMode;
    if (typeof window !== 'undefined') {
      const m = new URLSearchParams(window.location.search).get('mode');
      if (m === 'register') return 'register';
    }
    return 'login';
  });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [branding, setBranding] = useState<{ companyName: string | null; logoUrl?: string | null }>({
    companyName: null,
    logoUrl: null,
  });

  useEffect(() => {
    let mounted = true;
    getPublicBranding(urlTenantSlug)
      .then((res) => {
        if (mounted && res.success && res.data) {
          setBranding({
            companyName: res.data.companyName || null,
            logoUrl: res.data.logoUrl ? resolveStorageAssetUrl(res.data.logoUrl) : null,
          });
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [urlTenantSlug]);

  if (mode === 'register') {
    return (
      <RegisterTenantView
        onBackToLogin={() => setMode('login')}
        onComplete={(user, newSlug) => {
          completeOnboardingSession(user, newSlug);
        }}
      />
    );
  }

  if (mode === 'forgot') {
    return <ForgotPasswordView initialUsername={username.trim()} onBack={() => setMode('login')} />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await login(username.trim(), password, urlTenantSlug);
      if (result.success && result.requiresTwoFactor && result.challengeToken) {
        setChallengeToken(result.challengeToken);
        setTwoFactorCode('');
        return;
      }
      if (!result.success) {
        setError(result.error || t('auth.loginErrorDefault'));
      }
    } catch (err: unknown) {
      console.error('[LoginView] Error submitting form:', err);
      const message = err instanceof Error ? err.message : undefined;
      setError(message || t('auth.loginUnexpectedError'));
    } finally {
      setLoading(false);
    }
  };

  const handleTwoFactorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken) return;
    setError('');
    setLoading(true);
    try {
      const result = await verifyTwoFactorLogin(challengeToken, twoFactorCode.trim(), urlTenantSlug);
      if (!result.success) {
        setError(result.error || t('auth.loginErrorDefault'));
      }
    } catch (err: unknown) {
      console.error('[LoginView] Error verifying 2FA:', err);
      const message = err instanceof Error ? err.message : undefined;
      setError(message || t('auth.loginUnexpectedError'));
    } finally {
      setLoading(false);
    }
  };

  const displayBrandName = branding.companyName || t('auth.loginTitle');
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;

  const errorBox = error ? (
    <p
      role="alert"
      className="flex items-center gap-2 text-danger-ink bg-danger-soft rounded-control px-3 py-2 text-sm font-medium"
    >
      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      {error}
    </p>
  ) : null;

  return (
    <div
      className="min-h-screen bg-surface-app flex items-center justify-center p-4 relative"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {LANGUAGE_SWITCHER_ENABLED && (
        <button
          type="button"
          onClick={toggleLanguage}
          aria-label={t('app.switchLangAria')}
          className="absolute top-4 end-4 inline-flex items-center gap-1.5 px-3 h-9 rounded-control bg-surface-card border border-border-subtle text-ink text-xs font-bold hover:bg-surface-muted transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <Globe className="w-3.5 h-3.5 text-brand-ink" aria-hidden="true" />
          <span>{language === 'ar' ? 'EN' : 'AR'}</span>
        </button>
      )}

      <main className="w-full max-w-sm">
        <div className="text-center mb-6">
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              crossOrigin="anonymous"
              alt={displayBrandName}
              className="w-20 h-20 mx-auto mb-4 rounded-card shadow-card object-contain bg-surface-card p-1"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-20 h-20 mx-auto mb-4 rounded-card bg-brand-soft flex items-center justify-center"
            >
              <Factory className="w-10 h-10 text-brand-ink" />
            </div>
          )}
          <h1 className="text-2xl font-bold text-ink">{displayBrandName}</h1>
          <p className="text-ink-muted text-sm mt-1">
            {challengeToken ? t('auth.twoFactorTitle') : t('auth.loginSubtitle')}
          </p>
        </div>

        <div className="bg-surface-card border border-border-subtle rounded-card shadow-overlay p-6 sm:p-7">
          {sessionExpiredNotice && !challengeToken && (
            <p
              role="status"
              className="mb-5 flex items-start gap-2.5 text-warning-ink bg-warning-soft rounded-control p-3 text-sm font-medium leading-relaxed"
            >
              <Clock className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="flex-1">{sessionExpiredNotice}</span>
            </p>
          )}

          {challengeToken ? (
            <form onSubmit={handleTwoFactorSubmit} className="space-y-4">
              <p className="flex items-start gap-2.5 bg-brand-soft rounded-control p-3 text-brand-ink text-xs leading-relaxed">
                <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{t('auth.twoFactorSubtitle')}</span>
              </p>

              <Field label={t('auth.twoFactorCodeLabel')}>
                {({ id }) => (
                  <Input
                    id={id}
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(e.target.value)}
                    className="font-mono text-center tracking-widest"
                    placeholder={t('auth.twoFactorCodePlaceholder')}
                    autoFocus
                    autoComplete="one-time-code"
                  />
                )}
              </Field>

              {errorBox}

              <Button
                type="submit"
                size="lg"
                fullWidth
                icon={ShieldCheck}
                loading={loading}
                disabled={loading || !twoFactorCode.trim()}
              >
                {loading ? t('auth.verifying') : t('auth.twoFactorVerifyBtn')}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                fullWidth
                icon={BackArrow}
                onClick={() => {
                  setChallengeToken(null);
                  setTwoFactorCode('');
                  setError('');
                }}
              >
                {t('auth.twoFactorBackBtn')}
              </Button>
            </form>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Field label={t('auth.username')}>
                  {({ id }) => (
                    <Input
                      id={id}
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={t('auth.usernamePlaceholder')}
                      autoFocus
                      autoComplete="username"
                    />
                  )}
                </Field>
                <Field label={t('auth.password')}>
                  {({ id }) => (
                    <Input
                      id={id}
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('auth.passwordPlaceholder')}
                      autoComplete="current-password"
                    />
                  )}
                </Field>

                {errorBox}

                <Button
                  type="submit"
                  size="lg"
                  fullWidth
                  icon={LogIn}
                  loading={loading}
                  disabled={loading || !username || !password}
                >
                  {loading ? t('auth.verifying') : t('auth.submitLogin')}
                </Button>
                <Button variant="ghost" size="sm" fullWidth onClick={() => setMode('forgot')}>
                  {t('auth.forgotPassword')}
                </Button>
              </form>

              <div className="mt-5 pt-4 border-t border-border-subtle text-center space-y-2">
                <Button variant="soft" fullWidth icon={Sparkles} onClick={() => setMode('register')}>
                  {t('auth.registerCompanyPrompt')}
                </Button>
                {onShowLanding && (
                  <Button variant="ghost" size="sm" onClick={onShowLanding}>
                    {t('auth.aboutPlatform')}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
