import React, { useState } from 'react';
import { CheckCircle2, KeyRound, LogIn } from 'lucide-react';
import { completePasswordReset } from '../../api/passwordResetApi';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { AuthCard, AuthError } from './AuthCard';

const MIN_LENGTH = 8;

/** Sets a new password from a single-use recovery link (`#reset=<token>`). */
export const ResetPasswordView: React.FC<{ token: string }> = ({ token }) => {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmation) {
      setError('كلمة المرور وتأكيدها غير متطابقتين.');
      return;
    }
    setError('');
    setLoading(true);
    const res = await completePasswordReset(token, password);
    setLoading(false);
    if (res.success && res.data) setUsername(res.data.username);
    else setError(res.error || 'تعذر حفظ كلمة المرور.');
  };

  const goToLogin = () => window.location.assign(`${window.location.pathname}?mode=login`);

  if (username !== null) {
    return (
      <AuthCard icon={CheckCircle2} title="تم تغيير كلمة المرور" subtitle="سجّل الدخول بكلمة المرور الجديدة">
        <p role="status" className="text-sm text-ink">
          اسم المستخدم: <bdi className="font-bold">{username}</bdi>
        </p>
        <Button size="lg" fullWidth icon={LogIn} onClick={goToLogin}>
          تسجيل الدخول
        </Button>
      </AuthCard>
    );
  }

  const passwordField = (label: string, value: string, onChange: (v: string) => void) => (
    <Field label={label} required>
      {({ id }) => (
        <Input
          id={id}
          type="password"
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          minLength={MIN_LENGTH}
          maxLength={128}
          required
        />
      )}
    </Field>
  );

  return (
    <AuthCard icon={KeyRound} title="كلمة مرور جديدة" subtitle="يعمل هذا الرابط مرة واحدة ولمدة محدودة">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {passwordField('كلمة المرور الجديدة (8 أحرف على الأقل)', password, setPassword)}
        {passwordField('تأكيد كلمة المرور', confirmation, setConfirmation)}
        <AuthError message={error} />
        <Button type="submit" size="lg" fullWidth icon={KeyRound} loading={loading}>
          حفظ كلمة المرور
        </Button>
      </form>
      <Button variant="ghost" size="sm" fullWidth onClick={goToLogin}>
        العودة لتسجيل الدخول
      </Button>
    </AuthCard>
  );
};
