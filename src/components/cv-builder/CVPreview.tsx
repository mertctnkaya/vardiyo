import { useState, useEffect, useRef } from 'react';
import { useCVStore } from '../../store/useCVStore';
import { useAppStore, isPremiumUser } from '../../store/useAppStore';
import { useToastStore } from '../../store/useToastStore';
import { supabase } from '../../lib/supabaseClient';
import { pdf } from '@react-pdf/renderer';
import CVPdfDocument from './CVPdfDocument';
import CVPdfWorkshop from './CVPdfWorkshop';
import CoverLetterPdf from './CoverLetterPdf';
import { FileDown, Building2, Wrench, CheckCircle2, Trash2, Mail } from 'lucide-react';
import PremiumPaywallModal from '../shared/PremiumPaywallModal';
import { IS_PAYWALL_ACTIVE, isFeaturePremium } from '../../config/premiumFeatures';
import { exportFile } from '../../utils/exportUtils';

type PdfFormat = 'kurumsal' | 'atolye' | 'onyazi';

export default function CVPreview() {
  const user = useAppStore((s) => s.user);
  const settings = useAppStore((s) => s.settings);
  const isRevenueCatPro = useAppStore((s) => s.isRevenueCatPro);
  const { formData, resetForm, savedCvId, setSavedCvId } = useCVStore();
  const addToast = useToastStore((s) => s.addToast);
  const [downloading, setDownloading] = useState<PdfFormat | null>(null);
  const [downloaded, setDownloaded] = useState<PdfFormat[]>([]);
  const hasSavedRef = useRef(false);

  const isPro = isPremiumUser(settings, isRevenueCatPro);
  // Optional: const isCvPremium = IS_PAYWALL_ACTIVE && isFeaturePremium('CV_UNLIMITED');

  const [isPaywallOpen, setIsPaywallOpen] = useState(false);

  useEffect(() => {
    const saveCVToProfile = async () => {
      if (!user || hasSavedRef.current) return;
      hasSavedRef.current = true;

      try {
        const { photo: _photo, ...formDataWithoutPhoto } = formData;

        if (savedCvId) {
          const { error } = await supabase.from('user_cvs').update({
            job_title: formData.jobTitleName || 'İsimsiz CV',
            form_data: formDataWithoutPhoto,
          }).eq('id', savedCvId).eq('user_id', user.id);
          if (error) throw error;
        } else {
          const { data, error } = await supabase.from('user_cvs').insert({
            user_id: user.id,
            job_title: formData.jobTitleName || 'İsimsiz CV',
            form_data: formDataWithoutPhoto,
          }).select().single();
          if (error) throw error;

          if (data && data.id) {
            setSavedCvId(data.id);
          }
        }
      } catch (err) {
        console.error('CV kaydetme hatası:', err);
      }
    };
    saveCVToProfile();
  }, [user, formData, savedCvId, setSavedCvId]);

  const handleDownload = async (format: PdfFormat) => {
    setDownloading(format);
    try {
      const doc = format === 'kurumsal'
        ? <CVPdfDocument data={formData} />
        : format === 'atolye' 
          ? <CVPdfWorkshop data={formData} /> 
          : <CoverLetterPdf data={formData} />;

      const blob = await pdf(doc).toBlob();
      const safeName = `${formData.firstName}_${formData.lastName}`.replace(/\s+/g, '_');
      const suffix = format === 'kurumsal' ? 'Kurumsal_ATS' : format === 'atolye' ? 'Atolye_Gorsel' : 'On_Yazi';
      await exportFile(`CV_${safeName}_${suffix}.pdf`, blob, 'application/pdf');

      if (!downloaded.includes(format)) {
        setDownloaded(prev => [...prev, format]);
      }
    } catch (err: unknown) {
      console.error('PDF oluşturma hatası:', err);
      const msg = err instanceof Error ? err.message : 'PDF oluşturulurken font hatası veya başka bir sorun oluştu.';
      addToast(`Hata: ${msg}`, 'error');
    } finally {
      setDownloading(null);
    }
  };

  // Özet bilgiler
  const allSkillCount = formData.selectedSkills.length + formData.customSkills.length;
  const expCount = formData.experiences.filter(e => e.company.trim()).length;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Başarı Mesajı */}
      <div className="text-center py-4">
        <div className="w-16 h-16 mx-auto bg-emerald-900/20 rounded-full flex items-center justify-center mb-4 border border-emerald-500/30">
          <CheckCircle2 className="w-8 h-8 text-emerald-400" />
        </div>
        <h2 className="text-2xl font-bold text-white">CV'niz Hazır!</h2>
        <p className="text-base-content/60 mt-2 max-w-md mx-auto">
          Aşağıdaki 2 farklı formattan dilediğinizi (veya ikisini birden) indirebilirsiniz.
          İhtiyacınıza göre doğru formatı seçin.
        </p>
      </div>

      {/* CV Özet Kartı */}
      <div className="bg-[#0f1115] rounded-xl border border-white/10 p-5">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-bold text-white">{formData.firstName} {formData.lastName}</h3>
            <p className="text-indigo-400 font-medium">{formData.jobTitleName}</p>
            <p className="text-base-content/50 text-sm mt-1">
              {formData.city}{formData.district ? ` / ${formData.district}` : ''}
            </p>
          </div>
          <div className="text-right">
            <div className="badge badge-ghost badge-sm">{expCount} Deneyim</div>
            <div className="badge badge-ghost badge-sm ml-1">{allSkillCount} Yetenek</div>
          </div>
        </div>
        {formData.summary && (
          <p className="text-xs text-base-content/40 mt-3 line-clamp-2 border-t border-white/5 pt-3">{formData.summary}</p>
        )}
      </div>

      {/* İndirme Kartları */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Kurumsal / ATS Format */}
        <div className="bg-[#1e2329] rounded-xl border border-white/10 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Building2 className="w-5 h-5 text-indigo-400" />
              <h3 className="font-bold text-white">Kurumsal Format</h3>
            </div>
            <p className="text-xs text-base-content/60 mb-4">
              ATS (Aday Takip Sistemi) robotlarının %100 okuyabildiği, metin tabanlı, tek sütunlu,
              sade ve profesyonel CV. Ford, Arçelik, THY gibi kurumsal şirketlere başvuruda ideal.
            </p>
            <ul className="text-xs text-base-content/50 space-y-1 mb-4">
              <li>✓ Metin tabanlı — makine okumasına uygun</li>
              <li>✓ Tek sütun — düz akış</li>
              <li>✓ Fotoğrafsız — ayrımcılık riski sıfır</li>
            </ul>
          </div>
          <button
            onClick={() => handleDownload('kurumsal')}
            disabled={downloading === 'kurumsal'}
            className={`btn w-full border-none shadow-lg ${downloaded.includes('kurumsal')
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-900/40'
              : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-900/50'
              }`}
          >
            {downloading === 'kurumsal' ? (
              <span className="loading loading-spinner loading-sm"></span>
            ) : downloaded.includes('kurumsal') ? (
              <><CheckCircle2 className="w-4 h-4 mr-1" /> İndirildi — Tekrar İndir</>
            ) : (
              <><FileDown className="w-4 h-4 mr-1" /> Kurumsal PDF İndir</>
            )}
          </button>
        </div>

        {/* Atölye / Usta Format */}
        <div className="bg-[#1e2329] rounded-xl border border-white/10 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Wrench className="w-5 h-5 text-amber-400" />
              <h3 className="font-bold text-white">Atölye & Usta Formatı</h3>
            </div>
            <p className="text-xs text-base-content/60 mb-4">
              Görsel yetkinlik rozetli, fotoğraf destekli, dikkat çekici saha profili.
              OSB, KOBİ ve ustabaşı/patron mülakatlarına elden verilecek CV için ideal.
            </p>
            <ul className="text-xs text-base-content/50 space-y-1 mb-4">
              <li>✓ Koyu başlık banner'ı — göz alıcı</li>
              <li>✓ Yetkinlik rozetleri — hızlı tarama</li>
              <li>✓ Fotoğraf destekli — kişisel izlenim</li>
            </ul>
          </div>
          <button
            onClick={() => handleDownload('atolye')}
            disabled={downloading === 'atolye'}
            className={`btn w-full border-none shadow-lg ${downloaded.includes('atolye')
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-900/40'
              : 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-900/50'
              }`}
          >
            {downloading === 'atolye' ? (
              <span className="loading loading-spinner loading-sm"></span>
            ) : downloaded.includes('atolye') ? (
              <><CheckCircle2 className="w-4 h-4 mr-1" /> İndirildi — Tekrar İndir</>
            ) : (
              <><FileDown className="w-4 h-4 mr-1" /> Atölye PDF İndir</>
            )}
          </button>
        </div>

        {/* Ön Yazı Formatı */}
        <div className="bg-[#1e2329] rounded-xl border border-white/10 p-6 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 bg-emerald-600/20 text-emerald-400 text-[10px] font-bold px-3 py-1 rounded-bl-xl border-b border-l border-emerald-500/30">
            YENİ
          </div>
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Mail className="w-5 h-5 text-emerald-400" />
              <h3 className="font-bold text-white">Akıllı Ön Yazı</h3>
            </div>
            <p className="text-xs text-base-content/60 mb-4">
              Kurumsal başvurularda sizi bir adım öne çıkaracak, seçtiğiniz mesleğe uygun profesyonel kapak mektubu (Cover Letter).
            </p>
            <ul className="text-xs text-base-content/50 space-y-1 mb-4">
              <li>✓ Seçtiğiniz mesleğe özel metin</li>
              <li>✓ Dil seçiminize (TR/EN) göre dil desteği</li>
              <li>✓ Profesyonel mektup standartlarında</li>
            </ul>
          </div>
          <button
            onClick={() => handleDownload('onyazi')}
            disabled={downloading === 'onyazi'}
            className={`btn w-full border-none shadow-lg ${downloaded.includes('onyazi')
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-900/40'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-900/40'
              }`}
          >
            {downloading === 'onyazi' ? (
              <span className="loading loading-spinner loading-sm"></span>
            ) : downloaded.includes('onyazi') ? (
              <><CheckCircle2 className="w-4 h-4 mr-1" /> İndirildi — Tekrar İndir</>
            ) : (
              <><FileDown className="w-4 h-4 mr-1" /> Ön Yazı İndir</>
            )}
          </button>
        </div>
      </div>

      {/* Navigasyon / Temizleme */}
      <div className="flex justify-center pt-8 border-t border-white/5">
        <button
          onClick={() => {
            if (window.confirm('Tüm CV form verileriniz (eğitim, deneyim vb.) silinecek ve en başa döneceksiniz. Emin misiniz?')) {
              const isCvPremium = IS_PAYWALL_ACTIVE && isFeaturePremium('CV_UNLIMITED');
              if (isCvPremium && !isPro) {
                setIsPaywallOpen(true);
                return;
              }
              resetForm();
              window.scrollTo(0, 0);
            }
          }}
          className="btn btn-outline border-red-500/50 text-red-400 hover:bg-red-600 hover:border-red-600 hover:text-white w-full sm:w-auto"
        >
          <Trash2 className="w-4 h-4 mr-1" /> Temizle & Yeni CV Oluştur {IS_PAYWALL_ACTIVE && isFeaturePremium('CV_UNLIMITED') && !isPro && '(PRO)'}
        </button>
      </div>
      <PremiumPaywallModal
        isOpen={isPaywallOpen}
        onClose={() => setIsPaywallOpen(false)}
        featureName="Sınırsız Yeni CV Oluşturma"
      />
    </div>
  );
}

