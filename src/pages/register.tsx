import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { usePageTitle } from '../hooks/usePageTitle';
import Alert from '../components/shared/Alert';
import TurnstileWidget, { IS_TURNSTILE_ENABLED } from '../components/shared/TurnstileWidget';

export default function Register() {
  usePageTitle('Kayıt Ol');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const navigate = useNavigate();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (password.length < 6) {
      setErrorMsg('Şifreniz en az 6 karakter olmalıdır.');
      return;
    }

    if (password !== passwordConfirm) {
      setErrorMsg('Şifreler eşleşmiyor!');
      return;
    }

    if (IS_TURNSTILE_ENABLED && !captchaToken) {
      setErrorMsg('Lütfen güvenlik doğrulamasının tamamlanmasını bekleyin.');
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        captchaToken: captchaToken || undefined,
        data: {
          name: name.trim(),
          full_name: name.trim()
        }
      }
    });

    if (error) {
      const lowerMsg = (error.message || '').toLowerCase();
      const status = (error as { status?: number }).status;
      if (status === 429 || lowerMsg.includes('rate limit') || lowerMsg.includes('seconds')) {
        setErrorMsg('Çok fazla kayıt denemesi yaptınız. Lütfen 1-2 dakika bekleyip tekrar deneyin.');
      } else if (lowerMsg.includes('captcha')) {
        setErrorMsg('Güvenlik doğrulaması başarısız oldu, lütfen tekrar deneyin.');
      } else if (error.message.includes('already registered')) {
        setErrorMsg('Bu e-posta adresi zaten kullanımda.');
      } else {
        setErrorMsg(error.message);
      }
      setCaptchaToken(null);
      setCaptchaResetKey((k) => k + 1);
      setLoading(false);
    } else {
      setSuccessMsg('Kayıt başarılı! Ayarlar sayfasına yönlendiriliyorsunuz...');

      setName('');
      setEmail('');
      setPassword('');
      setPasswordConfirm('');

      setTimeout(() => {
        navigate('/settings');
      }, 2000);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center animate-fade-in w-full mt-10 sm:mt-12 px-4">
      <div className="w-full max-w-md bg-base-100 rounded-2xl shadow-2xl border border-base-300 overflow-hidden">

        <div className="bg-base-200 border-b border-base-300 p-6 text-center">
          <h2 className="text-2xl font-bold text-base-content">Yeni Hesap Oluştur</h2>
          <p className="text-sm text-base-content/60 mt-2">Mesai ve bordro takibine başlamak için kayıt olun.</p>
        </div>

        <form onSubmit={handleRegister} className="p-6 sm:p-8 space-y-4">

          {errorMsg && (
            <Alert color="red" icon="warning">
              {errorMsg}
            </Alert>
          )}

          {successMsg && (
            <Alert color="emerald" icon="check">
              {successMsg}
            </Alert>
          )}

          <div className="form-control w-full">
            <label className="label">
              <span className="label-text font-bold text-base-content/80">Ad Soyad</span>
            </label>
            <input
              type="text"
              placeholder="Adınız ve Soyadınız"
              className="input input-bordered w-full h-12 px-4 bg-base-200 focus:ring-2 focus:ring-indigo-500 transition-all"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              disabled={loading || successMsg.length > 0}
            />
          </div>

          <div className="form-control w-full">
            <label className="label">
              <span className="label-text font-bold text-base-content/80">E-posta Adresi</span>
            </label>
            <input
              type="email"
              placeholder="ornek@email.com"
              className="input input-bordered w-full h-12 px-4 bg-base-200 focus:ring-2 focus:ring-indigo-500 transition-all"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading || successMsg.length > 0}
            />
          </div>

          <div className="form-control w-full">
            <label className="label">
              <span className="label-text font-bold text-base-content/80">Şifre</span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="En az 6 karakter"
                className="input input-bordered w-full h-12 pl-4 pr-12 bg-base-200 focus:ring-2 focus:ring-indigo-500 transition-all"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading || successMsg.length > 0}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60 hover:text-base-content p-1"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <div className="form-control w-full">
            <label className="label">
              <span className="label-text font-bold text-base-content/80">Şifre (Tekrar)</span>
            </label>
            <div className="relative">
              <input
                type={showPasswordConfirm ? 'text' : 'password'}
                placeholder="••••••••"
                className="input input-bordered w-full h-12 pl-4 pr-12 bg-base-200 focus:ring-2 focus:ring-indigo-500 transition-all"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                required
                disabled={loading || successMsg.length > 0}
              />
              <button
                type="button"
                onClick={() => setShowPasswordConfirm((prev) => !prev)}
                aria-label={showPasswordConfirm ? 'Şifreyi gizle' : 'Şifreyi göster'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/60 hover:text-base-content p-1"
              >
                {showPasswordConfirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <TurnstileWidget onTokenChange={setCaptchaToken} resetKey={captchaResetKey} />

          <button
            type="submit"
            disabled={loading || successMsg.length > 0}
            className="btn w-full h-12 bg-indigo-600 hover:bg-indigo-700 text-white border-none shadow-lg shadow-indigo-900/50 mt-6"
          >
            {loading ? <span className="loading loading-spinner"></span> : 'Kayıt Ol'}
          </button>
        </form>

        <div className="bg-base-200 border-t border-base-300 p-4 text-center">
          <p className="text-sm text-base-content/70">
            Zaten hesabınız var mı?{' '}
            <Link to="/login" className="text-indigo-400 font-bold hover:text-indigo-300 transition-colors">
              Giriş Yapın
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
