import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import type { PurchasesPackage } from '@revenuecat/purchases-capacitor';
import { Check, Crown, CreditCard, ChevronRight, X } from 'lucide-react';
import type { PremiumPaywallModalProps } from '../../types';
import { PRICING } from '../../config/pricing';
import { IS_PAYWALL_ACTIVE } from '../../config/premiumFeatures';
import { fetchOfferings, purchasePackage, restorePurchases, REVENUECAT_ENTITLEMENT } from '../../services/revenuecat';
import { isNative } from '../../utils/isNative';
import { useAppStore, isAdminUser } from '../../store/useAppStore';
import { fetchUserSettings } from '../../services/dbService';

type PlanId = 'monthly' | 'annual' | 'lifetime';

export default function PremiumPaywallModal({ isOpen, onClose, featureName }: PremiumPaywallModalProps) {
  const user = useAppStore((s) => s.user);
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const setIsRevenueCatPro = useAppStore((s) => s.setIsRevenueCatPro);

  const [selectedPlan, setSelectedPlan] = useState<PlanId>('annual');
  const [isProcessing, setIsProcessing] = useState(false);
  const [packages, setPackages] = useState<PurchasesPackage[]>([]);

  const isIOS = isNative() && Capacitor.getPlatform() === 'ios';
  const storeName = isIOS ? 'App Store' : 'Google Play';

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (isNative()) {
      fetchOfferings()
        .then((loaded) => {
          if (loaded) setPackages(loaded);
        })
        .catch(() => {
          // Fallback to static PRICING display
        });
    }

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const features = [
    'Sınırsız CV Oluşturma & Düzenleme',
    'PDF & Excel Mesai Dışa Aktarımı',
    'Kıdem & İhbar Tazminatı Hesaplayıcı',
    'Gelişmiş Veri Görselleştirici',
    'Ay Dondurma & Toplu Temizleme',
    'Öncelikli Destek'
  ];

  const getPackageForPlan = (planId: PlanId): PurchasesPackage | undefined => {
    const targetIdentifier = `$rc_${planId}`;
    return packages.find((p) => p.identifier === targetIdentifier);
  };

  const handlePurchase = async () => {
    setIsProcessing(true);

    if (!isNative()) {
      alert("Premium abonelik işlemleri güvenliğiniz için mobil mağaza (App Store / Google Play) üzerinden yapılmaktadır. Lütfen telefonunuzdaki Vardiyo uygulamasından satın alma işlemini gerçekleştirin.");
      setIsProcessing(false);
      return;
    }

    if (!IS_PAYWALL_ACTIVE && !isAdminUser(user, settings)) {
      alert("Vardiyo Premium şu anda kapalı test aşamasındadır. Çok yakında resmi lansmanla birlikte tüm kullanıcılara açılacaktır! İlginiz için teşekkür ederiz.");
      setIsProcessing(false);
      return;
    }

    try {
      const available = packages.length > 0 ? packages : (await fetchOfferings()) || [];
      if (available.length === 0) {
        alert("Paketler yüklenemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.");
        setIsProcessing(false);
        return;
      }

      const targetIdentifier = `$rc_${selectedPlan}`;
      const selectedPackage = available.find((p) => p.identifier === targetIdentifier);

      if (!selectedPackage) {
        alert("Seçilen paket şu an kullanılamıyor.");
        setIsProcessing(false);
        return;
      }

      const customerInfo = await purchasePackage(selectedPackage);
      if (customerInfo && typeof customerInfo.entitlements.active[REVENUECAT_ENTITLEMENT] !== 'undefined') {
        setIsRevenueCatPro(true);

        if (user) {
          const refreshed = await fetchUserSettings(user.id);
          if (refreshed) setSettings(refreshed);
        }

        alert("Tebrikler! Premium özellikleriniz başarıyla aktif edildi.");
        onClose();
        window.location.reload();
      }
    } catch (error: unknown) {
      const cancelled =
        typeof error === 'object' &&
        error !== null &&
        'userCancelled' in error &&
        Boolean((error as { userCancelled?: unknown }).userCancelled);
      if (!cancelled) {
        alert("Satın alma işlemi sırasında bir hata oluştu.");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestore = async () => {
    setIsProcessing(true);

    if (!isNative()) {
      alert("Satın alımları geri yükleme işlemi sadece mobil uygulama (App Store / Google Play) üzerinden yapılabilmektedir.");
      setIsProcessing(false);
      return;
    }

    try {
      const customerInfo = await restorePurchases();
      if (customerInfo && typeof customerInfo.entitlements.active[REVENUECAT_ENTITLEMENT] !== 'undefined') {
        setIsRevenueCatPro(true);

        if (user) {
          const refreshed = await fetchUserSettings(user.id);
          if (refreshed) setSettings(refreshed);
        }

        alert("Satın alımlarınız başarıyla geri yüklendi! Premium aktif.");
        onClose();
        window.location.reload();
      } else {
        alert("Hesabınızda aktif bir Premium abonelik bulunamadı.");
      }
    } catch {
      alert("Geri yükleme işlemi başarısız oldu.");
    } finally {
      setIsProcessing(false);
    }
  };

  const monthlyPkg = getPackageForPlan('monthly');
  const annualPkg = getPackageForPlan('annual');
  const lifetimePkg = getPackageForPlan('lifetime');

  const plans: Array<{
    id: PlanId;
    title: string;
    priceDisplay: string;
    subtitle: string | null;
    badge: string | null;
    highlight: boolean;
  }> = [
    {
      id: 'monthly',
      title: 'Aylık',
      priceDisplay: monthlyPkg?.product?.priceString || `${PRICING.PLANS.MONTHLY.price} TL`,
      subtitle: 'Aylık yenilenir',
      badge: null,
      highlight: false,
    },
    {
      id: 'annual',
      title: 'Yıllık',
      priceDisplay: annualPkg?.product?.priceString || `${PRICING.PLANS.ANNUAL.price} TL`,
      subtitle: annualPkg?.product?.priceString ? 'Yıllık yenilenir' : `${(PRICING.PLANS.ANNUAL.price / 12).toFixed(2)} TL / ay`,
      badge: '%45 İNDİRİM',
      highlight: true,
    },
    {
      id: 'lifetime',
      title: 'Ömür Boyu',
      priceDisplay: lifetimePkg?.product?.priceString || `${PRICING.PLANS.LIFETIME.price} TL`,
      subtitle: 'Tek Seferlik',
      badge: 'SINIRSIZ',
      highlight: false,
    },
  ];

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 animate-fade-in">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />

      <div className="bg-[#1e2329] border border-amber-500/30 rounded-3xl p-5 sm:p-7 relative z-10 shadow-[0_0_80px_rgba(245,158,11,0.15)] w-full max-w-lg flex flex-col text-center max-h-[90vh] overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Kapat"
          className="btn btn-sm btn-circle btn-ghost absolute right-4 top-4 text-base-content/70 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Icon */}
        <div className="mx-auto bg-gradient-to-br from-amber-400 to-orange-600 p-3.5 rounded-full mb-4 shadow-lg shadow-amber-900/40">
          <Crown className="w-7 h-7 text-black" />
        </div>

        <h3 className="font-black text-2xl sm:text-3xl text-white mb-1.5">Vardiyo <span className="text-amber-400">Premium</span></h3>
        <p className="text-base-content/70 mb-5 text-xs sm:text-sm">
          <strong>"{featureName}"</strong> özelliği Premium'a özeldir. Mavi yakanın dijital asistanıyla tam güce ulaşın!
        </p>

        {/* Features List */}
        <div className="text-left bg-black/40 rounded-2xl p-4 mb-5 border border-white/5 space-y-2.5">
          {features.map((feat, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <div className="bg-emerald-500/20 p-1 rounded-full shrink-0">
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <span className="text-xs sm:text-sm font-medium text-white/90">{feat}</span>
            </div>
          ))}
        </div>

        {/* Pricing Selection */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3 mb-5">
          {plans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => !isProcessing && setSelectedPlan(plan.id)}
              disabled={isProcessing}
              className={`relative p-3 sm:p-4 rounded-2xl border-2 text-left transition-all overflow-hidden flex flex-col justify-center ${
                selectedPlan === plan.id
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-base-300 hover:border-amber-500/50 bg-black/20'
              } ${plan.id === 'lifetime' ? 'col-span-2 md:col-span-1' : ''} ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {plan.badge && (
                <div className={`absolute top-0 right-0 text-black text-[10px] font-black px-2 py-0.5 rounded-bl-lg ${plan.highlight ? 'bg-amber-500' : 'bg-indigo-400'}`}>
                  {plan.badge}
                </div>
              )}
              <div className={`text-xs font-bold uppercase tracking-wider mb-1 ${plan.highlight ? 'text-amber-400' : 'text-base-content/60'}`}>
                {plan.title}
              </div>
              <div className="text-lg sm:text-xl font-black text-white leading-tight">
                {plan.priceDisplay}
              </div>
              {plan.subtitle && (
                <div className="text-[10px] sm:text-xs text-base-content/50 mt-1">{plan.subtitle}</div>
              )}
            </button>
          ))}
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handlePurchase}
            disabled={isProcessing}
            className="btn bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black font-black text-base sm:text-lg border-none shadow-xl shadow-amber-900/30 w-full rounded-2xl h-12 sm:h-14"
          >
            {isProcessing ? <span className="loading loading-spinner"></span> : (
              <>
                <CreditCard className="w-5 h-5 mr-1" />
                Satın Al
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleRestore}
            disabled={isProcessing}
            className="text-xs sm:text-sm font-medium text-indigo-400 hover:text-indigo-300 flex items-center justify-center gap-1 mt-1 disabled:opacity-50"
          >
            {isProcessing ? 'İşleniyor...' : (
              <>
                Satın Alımları Geri Yükle <ChevronRight className="w-4 h-4" />
              </>
            )}
          </button>

          <p className="text-[10px] sm:text-[11px] text-base-content/45 leading-relaxed mt-2 px-1">
            Aylık ve yıllık abonelikler, dönem bitiminden en az 24 saat önce iptal edilmediği sürece otomatik olarak yenilenir. Aboneliğinizi {storeName} hesap ayarlarınızdan dilediğiniz zaman yönetebilir veya iptal edebilirsiniz.
          </p>

          <div className="flex items-center justify-center gap-4 text-[11px] text-base-content/60 mt-1">
            <Link to="/terms" onClick={onClose} className="hover:text-white underline">
              Kullanım Koşulları (EULA)
            </Link>
            <Link to="/privacy" onClick={onClose} className="hover:text-white underline">
              Gizlilik Politikası
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
