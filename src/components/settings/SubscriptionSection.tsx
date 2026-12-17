import { useState } from 'react';
import { useAppStore, isAdminUser } from '../../store/useAppStore';
import PremiumPaywallModal from '../shared/PremiumPaywallModal';
import { IS_PAYWALL_ACTIVE } from '../../config/premiumFeatures';
import { useToastStore } from '../../store/useToastStore';

export default function SubscriptionSection() {
  const user = useAppStore((s) => s.user);
  const settings = useAppStore((s) => s.settings);
  const isRevenueCatPro = useAppStore((s) => s.isRevenueCatPro);
  const [isPaywallOpen, setIsPaywallOpen] = useState(false);
  const addToast = useToastStore((s) => s.addToast);

  if (!user || !settings) return null;

  const isLifetime = settings.premium_until?.includes('2099');

  // Real active subscription check (ignoring admin bypass)
  const hasActiveSubscription = isRevenueCatPro || (settings.premium_until && new Date(settings.premium_until) > new Date());
  const isAdmin = isAdminUser(user, settings);

  const getPlanName = () => {
    if (isLifetime) return '✨ Sınırsız (Ömür Boyu)';

    if (isRevenueCatPro) {
      return '⭐ Vardiyo Premium (Mobil Abonelik)';
    }

    if (!hasActiveSubscription) return 'Ücretsiz (Free)';

    if (settings.premium_until) {
      const endDate = new Date(settings.premium_until);
      const now = new Date();
      const diffDays = Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      if (diffDays <= 7) return `1 Haftalık (${Math.max(0, diffDays)} gün kaldı)`;
      if (diffDays <= 31) return `1 Aylık (${Math.max(0, diffDays)} gün kaldı)`;
      if (diffDays <= 93) return `3 Aylık (${Math.max(0, diffDays)} gün kaldı)`;
      if (diffDays <= 186) return `6 Aylık (${Math.max(0, diffDays)} gün kaldı)`;
      return `Yıllık (${Math.max(0, diffDays)} gün kaldı)`;
    }

    return 'Premium';
  };

  const planName = getPlanName();
  const endDateStr = (hasActiveSubscription && !isLifetime && settings.premium_until)
    ? new Date(settings.premium_until).toLocaleDateString('tr-TR', { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  const handlePremiumClick = () => {
    if (!IS_PAYWALL_ACTIVE && !isAdmin) {
      addToast('Vardiyo Premium şu anda kapalı test aşamasındadır.', 'info');
      return;
    }
    setIsPaywallOpen(true);
  };

  return (
    <div className="space-y-6 pt-6 border-t border-base-300">
      <h3 className="text-lg font-bold text-base-content flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
        </svg>
        Aboneliğim
      </h3>

      <div className="bg-[#1e2329] rounded-xl p-5 border border-base-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm text-base-content/60 mb-1">Mevcut Planınız</p>
          <div className="flex items-center gap-2">
            <h4 className={`text-xl font-black ${hasActiveSubscription ? (isLifetime ? 'text-emerald-400' : 'text-indigo-400') : 'text-base-content'}`}>
              {planName}
            </h4>
            {isAdmin && (
              <span className="badge badge-sm bg-red-900/30 text-red-400 border-red-500/30">Kurucu</span>
            )}
          </div>
          {endDateStr && (
            <p className="text-xs text-base-content/50 mt-1">
              Bitiş Tarihi: {endDateStr}
            </p>
          )}
        </div>

        {(!isLifetime || isAdmin) && (
          <button
            onClick={handlePremiumClick}
            className={`btn btn-sm sm:btn-md px-4 ${hasActiveSubscription && !isAdmin ? 'bg-base-300/30 text-base-content/70 hover:bg-base-300 hover:text-white border-none' : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-900/50 border-none'}`}
          >
            {isAdmin
              ? '💳 Ödeme Test Et (Admin)'
              : (hasActiveSubscription ? 'Paketi Uzat / Yönet' : 'Premium\'a Geç')}
          </button>
        )}
      </div>

      <PremiumPaywallModal
        isOpen={isPaywallOpen}
        onClose={() => setIsPaywallOpen(false)}
        featureName="Vardiyo Premium"
      />
    </div>
  );
}
