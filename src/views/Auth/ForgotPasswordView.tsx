import React, { useState } from 'react';
import { ArrowRight, KeyRound, Send } from 'lucide-react';
import { requestPasswordReset } from '../../api/passwordResetApi';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { SupportContact } from '../../components/ui/SupportContact';
import { AuthCard, AuthError } from './AuthCard';

interface ForgotPasswordViewProps {
  initialUsername?: string;
  onBack: () => void;
}

/** Company admin asks the platform for a recovery link; staff are pointed to their own admin. */
export const ForgotPasswordView: React.FC<ForgotPasswordViewProps> = ({ initialUsername = '', onBack }) => {
  const [username, setUsername] = useState(initialUsername);
  const [contact, setContact] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await requestPasswordReset(username.trim(), contact.trim());
    setLoading(false);
    if (res.success) setSent(true);
    else setError(res.error || 'تعذر إرسال الطلب.');
  };

  const back = (
    <Button variant="ghost" size="sm" fullWidth icon={ArrowRight} onClick={onBack}>
      العودة لتسجيل الدخول
    </Button>
  );

  if (sent) {
    return (
      <AuthCard icon={KeyRound} title="أُرسل الطلب" subtitle="الخطوة التالية عند إدارة المنصة">
        <p role="status" className="text-sm text-ink leading-relaxed">
          إذا كان الاسم يخص مدير شركة مسجّلة، فستتواصل معك إدارة المنصة للتأكد من هويتك، ثم ترسل لك رابطاً لتعيين كلمة
          مرور جديدة.
        </p>
        <SupportContact />
        {back}
      </AuthCard>
    );
  }

  return (
    <AuthCard icon={KeyRound} title="نسيت كلمة المرور؟" subtitle="اطلب رابطاً لتعيين كلمة مرور جديدة">
      <p className="bg-brand-soft rounded-control p-3 text-brand-ink text-xs leading-relaxed">
        هذه الخطوة لمدير الشركة. إذا كنت موظفاً، فاطلب من مدير شركتك تغيير كلمة مرورك من صفحة المستخدمين.
      </p>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <Field label="اسم المستخدم" required>
          {({ id }) => (
            <Input
              id={id}
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              maxLength={120}
              required
            />
          )}
        </Field>
        <Field label="رقم هاتفك" required hint="يُفضّل الرقم المسجّل في بيانات شركتك، ليسهل التأكد من هويتك.">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="tel"
              dir="ltr"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="091xxxxxxx"
              autoComplete="tel"
              minLength={6}
              maxLength={120}
              required
            />
          )}
        </Field>
        <AuthError message={error} />
        <Button type="submit" size="lg" fullWidth icon={Send} loading={loading}>
          إرسال الطلب
        </Button>
      </form>
      {back}
    </AuthCard>
  );
};
