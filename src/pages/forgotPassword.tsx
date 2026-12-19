import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { usePageTitle } from '../hooks/usePageTitle';
import { isNative } from '../utils/isNative';
import Alert from '../components/shared/Alert';
import TurnstileWidget, { IS_TURNSTILE_ENABLED } from '../components/shared/TurnstileWidget';

export default function ForgotPassword() {
  usePageTitle('Şifremi Unuttum');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    if (IS_TURNSTILE_ENABLED && !captchaToken) {
      setMessage({ type: 'error', text: 'Lütfen güvenlik doğrulamasının tamamlanmasını bekleyin.' });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: isNative()
          ? 'https://vardiyo.vercel.app/update-password'
          : `${window.location.origin}/update-password`,
        captchaToken: captchaToken || undefined,
      });

      if (error) {
        const rawMsg = typeof error.message === 'string' ? error.message.trim() : '';
        const lowerMsg = rawMsg.toLowerCase();
        const status = (error as { status?: number }).status;
        if (status === 429 || lowerMsg.includes('rate limit') || lowerMsg.includes('seconds')) {
          setMessage({ type: 'error', text: 'Çok fazla şifre sıfırlama denemesi yaptınız. Lütfen 1-2 dakika bekleyip tekrar deneyin.' });
        } else if (lowerMsg.includes('captcha')) {
          setMessage({ type: 'error', text: 'Güvenlik doğrulaması başarısız oldu, lütfen tekrar deneyin.' });
        } else if (!rawMsg || rawMsg === '{}') {
          setMessage({ type: 'error', text: 'Şifre sıfırlama bağlantısı gönderilemedi. Lütfen internet bağlantınızı ve e-posta adresinizi kontrol edip tekrar deneyin.' });
        } else {
          setMessage({ type: 'error', text: 'Hata: ' + rawMsg });
        }
      } else {
        setMessage({ type: 'success', text: 'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi. Lütfen gelen kutunuzu (ve spam klasörünü) kontrol edin.' });
      }
    } catch {
      setMessage({ type: 'error', text: 'Şifre sıfırlama bağlantısı gönderilemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.' });
    } finally {
      setCaptchaToken(null);
      setCaptchaResetKey((k) => k + 1);
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center animate-fade-in w-full pb-10 pt-10">
      <div className="w-full max-w-md bg-[#16191d] rounded-2xl shadow-2xl border border-base-300 p-8">
        <div className="text-center mb-8">
          <h2 className="text-3xl font-black text-white mb-2">Şifremi Unuttum</h2>
          <p className="text-base-content/60 text-sm">Hesabınıza kayıtlı e-posta adresini girin, size şifre sıfırlama bağlantısı gönderelim.</p>
        </div>

        {message && (
          <Alert color={message.type === 'success' ? 'emerald' : 'red'} icon={message.type === 'success' ? 'check' : 'warning'} className="mb-6">
            {message.text}
          </Alert>
        )}

        <form onSubmit={handleReset} className="space-y-4">
          <div className="form-control w-full">
            <label className="label"><span className="label-text font-bold text-base-content/80">E-posta Adresi</span></label>
            <input
              type="email"
              placeholder="ornek@mail.com"
              className="input input-bordered w-full h-12 px-4 bg-base-200 focus:ring-2 focus:ring-indigo-500"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <TurnstileWidget onTokenChange={setCaptchaToken} resetKey={captchaResetKey} />

          <button
            type="submit"
            disabled={loading}
            className="btn w-full bg-indigo-600 hover:bg-indigo-700 text-white border-none shadow-lg shadow-indigo-900/40 mt-4 h-12"
          >
            {loading ? <span className="loading loading-spinner"></span> : 'Bağlantı Gönder'}
          </button>
        </form>

        <div className="divider my-6 opacity-50"></div>
        <div className="text-center">
          <Link to="/login" className="text-indigo-400 font-bold hover:text-indigo-300 hover:underline text-sm transition-colors">
            &larr; Giriş Ekranına Dön
          </Link>
        </div>
      </div>
    </div>
  );
}
