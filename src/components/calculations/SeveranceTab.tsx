import { useState } from 'react';
import { useAppStore, isPremiumUser } from '../../store/useAppStore';
import { calculateSeverance } from '../../core/severanceEngine';
import type { SeveranceResult } from '../../types';
import ExportPanel from '../shared/ExportPanel';
import Icon from '../shared/Icon';
import PremiumPaywallModal from '../shared/PremiumPaywallModal';
import Alert from '../shared/Alert';
import { downloadDataAsJSON, generateFileName, exportFile } from '../../utils/exportUtils';
import { IS_PAYWALL_ACTIVE } from '../../config/premiumFeatures';

export default function SeveranceTab() {
  const settings = useAppStore((s) => s.settings);
  const user = useAppStore((s) => s.user);
  const isRevenueCatPro = useAppStore((s) => s.isRevenueCatPro);

  const [terminationDate, setTerminationDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [payNotice, setPayNotice] = useState<boolean>(true);
  const [severanceResult, setSeveranceResult] = useState<SeveranceResult | null>(null);

  const [showPaywall, setShowPaywall] = useState(false);
  const isPremiumOrAdmin = isPremiumUser(settings, isRevenueCatPro);
  const hasAccess = !IS_PAYWALL_ACTIVE || isPremiumOrAdmin;

  const handleCalculate = () => {
    if (!hasAccess) {
      setShowPaywall(true);
      return;
    }

    if (!settings || !settings.employment_start_date) return;
    const result = calculateSeverance(settings, terminationDate, payNotice);
    setSeveranceResult(result);
  };

  const exportTazminatCSV = () => {
    if (!severanceResult) return;
    let csv = "\uFEFFKalem,Deger\n";
    csv += `Calisilan Sure (Yil),${severanceResult.yearsWorked.toFixed(2)}\n`;
    csv += `Brut Kidem,${severanceResult.severanceGross.toFixed(2)}\n`;
    csv += `Kidem Damga Vergisi,-${severanceResult.severanceStampTax.toFixed(2)}\n`;
    csv += `Net Kidem,${severanceResult.severanceNet.toFixed(2)}\n`;
    csv += `Ihbar Suresi (Hafta),${severanceResult.noticeWeeks}\n`;
    csv += `Brut Ihbar,${severanceResult.noticeGross.toFixed(2)}\n`;
    csv += `Ihbar Vergi Kesintisi,-${(severanceResult.noticeIncomeTax + severanceResult.noticeStampTax).toFixed(2)}\n`;
    csv += `Net Ihbar,${severanceResult.noticeNet.toFixed(2)}\n`;
    csv += `TOPLAM NET TAZMINAT,${severanceResult.totalNet.toFixed(2)}\n`;

    exportFile(
      `${generateFileName('Tazminat', new Date(), user?.user_metadata?.name || 'Kullanici', '')}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  };

  const exportTazminatJSON = () => {
    if (!severanceResult) return;
    downloadDataAsJSON(
      `${generateFileName('Tazminat', new Date(), user?.user_metadata?.name || 'Kullanici', '')}.json`,
      severanceResult
    );
  };

  if (!settings?.employment_start_date) {
    return (
      <Alert color="amber" title="Eksik Bilgi" icon="warning">
        Tazminat hesaplayabilmek için Ayarlar sayfasından "İşe Başlama Tarihi" ve "Aylık Brüt Maaş" bilgilerinizi doldurmanız gerekmektedir.
      </Alert>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in px-2 sm:px-0">

      {IS_PAYWALL_ACTIVE && !isPremiumOrAdmin && (
        <Alert color="amber" title="Premium Özellik" icon="warning" bgStyle="colored">
          Detaylı Kıdem ve İhbar Tazminatı hesaplama aracı Premium kullanıcılara özeldir. Hesapla butonuna basarak yükseltme seçeneklerini görüntüleyebilirsiniz.
        </Alert>
      )}

      <div className="bg-[#1e2329] rounded-xl border border-base-300 p-6 sm:p-8 shadow-lg">
        <h3 className="text-2xl font-bold text-amber-400 mb-6 flex items-center gap-2 border-b border-base-300 pb-4">
          <Icon name="calendar" className="w-6 h-6 text-amber-500" />
          Kıdem ve İhbar Tazminatı Hesaplama
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="form-control w-full">
            <label className="label">
              <span className="label-text font-bold text-base-content/80">İşe Başlama Tarihiniz</span>
            </label>
            <input
              type="date"
              className="input input-bordered w-full bg-base-200 opacity-60"
              value={settings.employment_start_date}
              disabled
            />
            <label className="label p-1">
              <span className="label-text-alt text-base-content/40">* Ayarlar sayfasından alınmıştır.</span>
            </label>
          </div>

          <div className="form-control w-full">
            <label className="label">
              <span className="label-text font-bold text-base-content/80">İşten Ayrılış / Çıkış Tarihi</span>
            </label>
            <input
              type="date"
              className="input input-bordered w-full bg-base-200 focus:ring-2 focus:ring-amber-500"
              value={terminationDate}
              onChange={(e) => setTerminationDate(e.target.value)}
            />
          </div>

          <div className="form-control w-full md:col-span-2">
            <label className="cursor-pointer label bg-base-200 p-4 rounded-xl border border-base-300/50 hover:border-amber-500/30 transition-colors flex justify-between items-center gap-4 w-full">
              <span className="label-text font-bold text-base-content/80 flex items-start sm:items-center gap-2 flex-1 whitespace-normal text-left leading-snug">
                <Icon name="info" className="w-5 h-5 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                İhbar Süresi Kullandırılacak Mı? (Hemen mi çıkıyorsunuz?)
              </span>
              <input
                type="checkbox"
                className="toggle bg-base-300 border-red-500 hover:bg-base-100 checked:bg-emerald-500 checked:border-emerald-500 hover:checked:bg-emerald-700 [--tglbg:white] shrink-0"
                checked={payNotice}
                onChange={(e) => setPayNotice(e.target.checked)}
              />
            </label>
            <p className="text-xs text-base-content/50 mt-2 ml-1">
              * Kapalı (Kırmızı) ise ihbar sürenizi çalışarak geçirirsiniz (İhbar tazminatı ödenmez). Açık (Yeşil) ise bugün çıkarılırsınız ve ihbar tazminatınız peşin ödenir.
            </p>
          </div>
        </div>

        <div className="mt-8">
          <button onClick={handleCalculate} className="btn w-full bg-amber-600 hover:bg-amber-700 text-white border-none shadow-lg shadow-amber-900/50 text-lg h-14">
            Tazminatımı Hesapla
            {IS_PAYWALL_ACTIVE && !isPremiumOrAdmin && <span className="ml-2 text-xs bg-amber-900/40 px-2 py-1 rounded text-amber-200">PRO</span>}
          </button>
        </div>
      </div>

      {severanceResult && (
        <div className="space-y-6 animate-fade-in mt-6">
          {/* Akıllı Uyarı / İpucu Sistemi */}
          {(() => {
            const start = new Date(settings.employment_start_date);
            const end = new Date(terminationDate);
            const diffDays = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
            const years = diffDays / 365.25;

            // Eğer 1 yılı doldurmaya çok az kaldıysa
            if (years < 1 && years > 0.8) {
              const daysLeft = Math.ceil(365.25 - diffDays);
              return (
                <Alert color="red" title="Kritik Uyarı!" icon="warning" bgStyle="colored" borderStyle="colored">
                  Kıdem tazminatı alabilmek için <strong>1 tam yılı</strong> doldurmanız şarttır.
                  Sadece <strong>{daysLeft} gün</strong> daha beklerseniz, yasal olarak kıdem tazminatına hak kazanacaksınız!
                </Alert>
              );
            }

            // 1 yılı geçmiş ama sonraki yıldönümüne 90 günden az kaldıysa
            if (years >= 1) {
              const nextAnniversaryDays = Math.ceil((Math.floor(years) + 1) * 365.25);
              const daysLeft = nextAnniversaryDays - diffDays;

              if (daysLeft > 0 && daysLeft <= 90) {
                return (
                  <Alert color="red" title="💡 Akıllı İpucu" icon="info" bgStyle="colored" borderStyle="left-colored">
                    Çalışma yıldönümünüze sadece <strong>{Math.ceil(daysLeft)} gün</strong> kaldı!
                    Eğer {Math.ceil(daysLeft)} gün daha beklerseniz, hem yeni dönem <strong>yıllık izin hakkınızı</strong> kazanıp çıkışta bunun parasını fazladan alabilirsiniz, hem de kıdem tazminatınız yeni bir tam yıl üzerinden hesaplanacağı için artış gösterir.
                  </Alert>
                );
              }
            }
            return null;
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-[#16191d] p-5 rounded-xl border border-base-300 shadow-lg">
              <h4 className="font-bold text-base-content/70 mb-4 border-b border-base-300 pb-2">Kıdem Tazminatı</h4>
              <div className="flex justify-between text-sm mb-2"><span className="text-base-content/60">Çalışılan Süre:</span> <span className="font-bold">{severanceResult.yearsWorked.toFixed(2)} Yıllık Hizmet Karşılığı</span></div>
              <div className="flex justify-between text-sm mb-2"><span className="text-base-content/60">Brüt Kıdem:</span> <span className="font-bold">{severanceResult.severanceGross.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</span></div>
              <div className="flex justify-between text-sm mb-2"><span className="text-base-content/60">Damga Vergisi Kesintisi:</span> <span className="text-red-400">-{severanceResult.severanceStampTax.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</span></div>
              <div className="flex justify-between text-lg mt-4 pt-2 border-t border-base-300"><span className="font-bold text-amber-500">Net Kıdem:</span> <span className="font-black text-amber-400">{severanceResult.severanceNet.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</span></div>
              {severanceResult.yearsWorked < 1 && <p className="text-xs text-red-400 mt-2">1 tam yılı doldurmadığınız için kıdem tazminatına hak kazanamazsınız.</p>}
              {severanceResult.isCapped && severanceResult.appliedCeiling && (
                <p className="text-xs text-amber-400 mt-2">
                  * Brüt maaşınız {severanceResult.appliedCeiling.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺ yasal kıdem tazminatı tavanını aştığı için tavan tutardan hesaplanmıştır.
                </p>
              )}
            </div>

            <div className={`bg-[#16191d] p-5 rounded-xl border border-base-300 shadow-lg transition-all ${!payNotice ? 'opacity-40 grayscale' : ''}`}>
              <h4 className="font-bold text-base-content/70 mb-4 border-b border-base-300 pb-2">İhbar Tazminatı</h4>
              <div className="flex justify-between text-sm mb-2"><span className="text-base-content/60">İhbar Süresi:</span> <span className="font-bold">{severanceResult.noticeWeeks} Haftalık Bildirim Karşılığı</span></div>
              <div className="flex justify-between text-sm mb-2"><span className="text-base-content/60">Brüt İhbar:</span> <span className="font-bold">{severanceResult.noticeGross.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</span></div>
              <div className="flex justify-between text-sm mb-2"><span className="text-base-content/60">Vergi (GV + DV):</span> <span className="text-red-400">-{(severanceResult.noticeIncomeTax + severanceResult.noticeStampTax).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</span></div>
              <div className="flex justify-between text-lg mt-4 pt-2 border-t border-base-300"><span className="font-bold text-amber-500">Net İhbar:</span> <span className="font-black text-amber-400">{severanceResult.noticeNet.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</span></div>
            </div>
          </div>

          <div className="bg-amber-900/10 border border-amber-500/30 rounded-xl p-6 text-center shadow-inner">
            <p className="text-sm font-bold text-amber-500/70 uppercase tracking-widest mb-1">Hesaba Yatacak Toplam Net Tazminat</p>
            <p className="text-5xl sm:text-6xl font-black text-amber-400">{severanceResult.totalNet.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺</p>
            <p className="text-xs text-base-content/40 mt-3">
              * 2026 yasal kıdem tavanı ({(severanceResult.appliedCeiling || 73729.87).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺) ve GVK 103 artan oranlı ihbar vergisi uygulanmıştır.
            </p>
          </div>

          <ExportPanel
            title="Raporu Dışa Aktar"
            description="Kıdem ve ihbar tazminatı dökümünüzü indirin veya yazdırın."
            onExportCSV={exportTazminatCSV}
            onPrintPDF={() => {
              import('../../utils/pdfGenerator').then(({ generateAdvancedSeverancePDF }) => {
                generateAdvancedSeverancePDF(
                  severanceResult,
                  generateFileName('Tazminat', new Date(), user?.user_metadata?.name || 'Kullanici', '.pdf'),
                  user?.user_metadata?.name || 'Kullanici',
                  settings?.employment_start_date || '',
                  terminationDate,
                  (settings?.daily_wage || 0) * 30
                );
              });
            }}
            onExportJSON={exportTazminatJSON}
          />
        </div>
      )}

      <PremiumPaywallModal
        isOpen={showPaywall}
        onClose={() => setShowPaywall(false)}
        featureName="Tazminat Hesaplama Motoru"
      />
    </div>
  );
}
