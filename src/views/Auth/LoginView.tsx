import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getPublicBranding } from '../../api/client';
import { LogIn, AlertCircle, Clock } from 'lucide-react';
import shamsLogo from '../../assets/shamsLogo.png';

export const LoginView = () => {
  const { login, sessionExpiredNotice } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [branding, setBranding] = useState<{ companyName: string; logoUrl?: string | null }>({
    companyName: 'شمس للأعمال المعدنية',
    logoUrl: null
  });

  useEffect(() => {
    let mounted = true;
    getPublicBranding().then(res => {
      if (mounted && res.success && res.data) {
        setBranding({
          companyName: res.data.companyName || 'شمس للأعمال المعدنية',
          logoUrl: res.data.logoUrl || null
        });
      }
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await login(username.trim(), password);
      if (!result.success) {
        setError(result.error || 'اسم المستخدم أو كلمة المرور غير صحيحة');
      }
    } catch (err: unknown) {
      console.error('[LoginView] Error submitting form:', err);
      const message = err instanceof Error ? err.message : undefined;
      setError(message || 'حدث خطأ غير متوقع أثناء تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <img
            src={branding.logoUrl || shamsLogo}
            alt={branding.companyName}
            className="w-20 h-20 mx-auto mb-4 rounded-2xl shadow-lg object-contain bg-white/5 p-1"
          />
          <h1 className="text-2xl font-black text-white">{branding.companyName}</h1>
          <p className="text-slate-400 text-sm mt-1">سجّل دخولك للمتابعة</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          {sessionExpiredNotice && (
            <div className="mb-5 flex items-start gap-2.5 text-amber-800 bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-sm font-bold shadow-sm">
              <Clock className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
              <div className="flex-1 leading-relaxed">{sessionExpiredNotice}</div>
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">اسم المستخدم</label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full p-3 border border-slate-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition text-sm"
                placeholder="أدخل اسم المستخدم"
                autoFocus
                autoComplete="username"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">كلمة المرور</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full p-3 border border-slate-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition text-sm"
                placeholder="أدخل كلمة المرور"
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
              {loading ? 'جارٍ التحقق...' : 'تسجيل الدخول'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
