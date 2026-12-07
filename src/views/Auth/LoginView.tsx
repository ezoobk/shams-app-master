import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { LANGUAGE_SWITCHER_ENABLED, useI18n } from '../../context/I18nContext';
import { getPublicBranding } from '../../api/client';
import { resolveUrlTenantSlug } from '../../api/onboardingApi';
import { resolveStorageAssetUrl } from '../../api/storageApi';
import { RegisterTenantView } from './RegisterTenantView';
import {
  LogIn,
  AlertCircle,
  Clock,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Globe,
  Factory,
} from 'lucide-react';

interface LoginViewProps {
  /** Screen to open on (defaults to the `?mode=` query, then the login form). */
  initialMode?: 'login' | 'register';
  /** Shows a link back to the public landing page. */
  onShowLanding?: () => void;
}

export const LoginView = ({ initialMode, onShowLanding }: LoginViewProps = {}) => {
  const {
    login,
    verifyTwoFactorLogin,
    sessionExpiredNotice,
    completeOnboardingSession,
  } = useAuth();
  const { language, isRtl, toggleLanguage, t } = useI18n();

  const [urlTenantSlug] = useState<string | undefined>(() => resolveUrlTenantSlug());
  const [mode, setMode] = useState<'login' | 'register'>(() => {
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

  return (
    <div
      className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {LANGUAGE_SWITCHER_ENABLED && (
        <button
          type="button"
          onClick={toggleLanguage}
          aria-label={t('app.switchLangAria')}
          className="absolute top-4 end-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 text-xs font-bold border border-white/15 transition"
        >
          <Globe className="w-3.5 h-3.5 text-sky-300" />
          <span>{language === 'ar' ? 'EN' : 'AR'}</span>
        </button>
      )}

      <div className="w-full max-w-sm">
        <div className="text-center mb-7">
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              crossOrigin="anonymous"
              alt={displayBrandName}
              className="w-20 h-20 mx-auto mb-4 rounded-2xl shadow-lg object-contain bg-white/5 p-1"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-20 h-20 mx-auto mb-4 rounded-2xl shadow-lg bg-white/10 border border-white/15 flex items-center justify-center"
            >
              <Factory className="w-10 h-10 text-sky-300" />
            </div>
          )}
          <h1 className="text-2xl font-black text-white">{displayBrandName}</h1>
          <p className="text-slate-400 text-sm mt-1">
            {challengeToken ? t('auth.twoFactorTitle') : t('auth.loginSubtitle')}
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl p-7">
          {sessionExpiredNotice && !challengeToken && (
            <div className="mb-5 flex items-start gap-2.5 text-amber-800 bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-sm font-bold shadow-sm">
              <Clock className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
              <div className="flex-1 leading-relaxed">{sessionExpiredNotice}</div>
            </div>
          )}

          {challengeToken ? (
            <form onSubmit={handleTwoFactorSubmit} className="space-y-4">
              <div className="flex items-start gap-2.5 bg-indigo-50 border border-indigo-200 rounded-xl p-3 text-indigo-900 text-xs leading-relaxed">
                <ShieldCheck className="w-5 h-5 flex-shrink-0 text-indigo-600 mt-0.5" />
                <span>{t('auth.twoFactorSubtitle')}</span>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  {t('auth.twoFactorCodeLabel')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  className="w-full p-3 border border-slate-300 rounded-xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition text-sm font-mono text-center tracking-widest"
                  placeholder={t('auth.twoFactorCodePlaceholder')}
                  autoFocus
                  autoComplete="one-time-code"
                />
              </div>

              {error && (
                <div className="flex items-center gap-2 text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm font-bold">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !twoFactorCode.trim()}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white py-3 rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                {loading ? t('auth.verifying') : t('auth.twoFactorVerifyBtn')}
              </button>

              <button
                type="button"
                onClick={() => {
                  setChallengeToken(null);
                  setTwoFactorCode('');
                  setError('');
                }}
                className="w-full py-2 text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1.5 transition"
              >
                <BackArrow className="w-3.5 h-3.5" />
                <span>{t('auth.twoFactorBackBtn')}</span>
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    {t('auth.username')}
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full p-3 border border-slate-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition text-sm"
                    placeholder={t('auth.usernamePlaceholder')}
                    autoFocus
                    autoComplete="username"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    {t('auth.password')}
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full p-3 border border-slate-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition text-sm"
                    placeholder={t('auth.passwordPlaceholder')}
                    autoComplete="current-password"
                  />
                </div>

                {error && (
                  <div className="flex items-center gap-2 text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm font-bold">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || !username || !password}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white py-3 rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  {loading ? t('auth.verifying') : t('auth.submitLogin')}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-slate-200 text-center">
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="w-full py-2.5 px-3 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t('auth.registerCompanyPrompt')}</span>
                </button>
                {onShowLanding && (
                  <button
                    type="button"
                    onClick={onShowLanding}
                    className="mt-3 text-xs font-bold text-slate-500 hover:text-slate-800 transition"
                  >
                    {t('auth.aboutPlatform')}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
