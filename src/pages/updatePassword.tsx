import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useAppStore } from '../store/useAppStore';
import { usePageTitle } from '../hooks/usePageTitle';
import Alert from '../components/shared/Alert';

export default function UpdatePassword() {
  usePageTitle('Şifreyi Güncelle');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const navigate = useNavigate();
  const { user } = useAppStore();

  useEffect(() => {
    const hash = window.location.hash;
    if (!user && !hash.includes('access_token') && !hash.includes('recovery')) {
      navigate('/login');
      return;
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((event, _session) => {
      if (event === 'PASSWORD_RECOVERY') {
        // Recovery session active; user can submit new password below
      }
    });

    return () => authListener.subscription.unsubscribe();
  }, [user, navigate]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;

    setLoading(true);
    setMessage(null);

    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setMessage({ type: 'error', text: 'Hata: ' + error.message });
    } else {
      setMessage({ type: 'success', text: 'Şifreniz başarıyla güncellendi! Giriş yapabilirsiniz...' });
      setTimeout(() => {
        supabase.auth.signOut().then(() => {
          navigate('/login');
        });
      }, 3000);
    }
    setLoading(false);
  };

  return (
    <div className="flex flex-col items-center justify-center animate-fade-in w-full pb-10 pt-10">
      <div className="w-full max-w-md bg-[#16191d] rounded-2xl shadow-2xl border border-base-300 p-8">
        <div className="text-center mb-8">
          <h2 className="text-3xl font-black text-white mb-2">Yeni Şifre Belirle</h2>
          <p className="text-base-content/60 text-sm">Lütfen hesabınız için kullanacağınız yeni şifrenizi girin.</p>
        </div>

        {message && (
          <Alert color={message.type === 'success' ? 'emerald' : 'red'} icon={message.type === 'success' ? 'check' : 'warning'} className="mb-6">
            {message.text}
          </Alert>
        )}

        <form onSubmit={handleUpdate} className="space-y-4">
          <div className="form-control w-full">
            <label className="label"><span className="label-text font-bold text-base-content/80">Yeni Şifre</span></label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="En az 6 karakter"
                className="input input-bordered w-full h-12 pl-4 pr-12 bg-base-200 focus:ring-2 focus:ring-indigo-500"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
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

          <button
            type="submit"
            disabled={loading}
            className="btn w-full bg-emerald-600 hover:bg-emerald-700 text-white border-none shadow-lg shadow-emerald-900/40 mt-4 h-12"
          >
            {loading ? <span className="loading loading-spinner"></span> : 'Şifreyi Güncelle'}
          </button>
        </form>
      </div>
    </div>
  );
}
