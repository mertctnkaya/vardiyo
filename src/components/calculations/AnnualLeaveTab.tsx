import { useState, useEffect } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { updateUserSettings, countUsedAnnualLeaveDays } from '../../services/dbService';
import { calculateAnnualLeaveRights } from '../../core/laborCalculators';
import Alert from '../shared/Alert';

export default function AnnualLeaveTab() {
  const settings = useAppStore((s) => s.settings);
  const user = useAppStore((s) => s.user);
  const setSettings = useAppStore((s) => s.setSettings);

  const [knownLeaveBalance, setKnownLeaveBalance] = useState('');
  const [isSavingLeave, setIsSavingLeave] = useState(false);
  const [leaveFeedback, setLeaveFeedback] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [calendarUsedLeave, setCalendarUsedLeave] = useState(0);

  useEffect(() => {
    const fetchCalendarLeaves = async () => {
      if (!user) return;
      const todayStr = new Date().toISOString().split('T')[0];
      const count = await countUsedAnnualLeaveDays(user.id, todayStr);
      setCalendarUsedLeave(count);
    };
    fetchCalendarLeaves();
  }, [user]);

  if (!settings?.employment_start_date) {
    return (
      <Alert color="amber" title="Eksik Bilgi" icon="warning">
        Yıllık izin hesaplayabilmek için Ayarlar sayfasından "İşe Başlama Tarihi" bilginizi doldurmanız gerekmektedir.
      </Alert>
    );
  }

  const pastUsed = settings.past_used_leave || 0;
  const {
    yearsWorked,
    earnedLeave,
    nextLeaveDate,
    nextLeaveDays,
    totalUsedLeave,
    remainingLeave,
  } = calculateAnnualLeaveRights({
    employmentStartDate: settings.employment_start_date,
    pastUsedLeave: pastUsed,
    calendarUsedLeave,
  });

  const saveLeaveBalance = async () => {
    if (!user || knownLeaveBalance === '') return;
    setIsSavingLeave(true);

    const targetBalance = Number(knownLeaveBalance);
    const requiredTotalUse = Math.max(0, earnedLeave - targetBalance);
    const pastUsedCalculated = Math.max(0, requiredTotalUse - calendarUsedLeave);

    const { error, data } = await updateUserSettings(user.id, { past_used_leave: pastUsedCalculated });

    if (!error && data) {
      setSettings(data);
      setLeaveFeedback({ type: 'success', message: 'İzin bakiyeniz kusursuzca eşitlendi!' });
      setTimeout(() => { setLeaveFeedback(null); setKnownLeaveBalance(''); }, 3000);
    } else {
      setLeaveFeedback({ type: 'error', message: 'Hata oluştu: ' + (error?.message || '') });
      setTimeout(() => setLeaveFeedback(null), 3000);
    }
    setIsSavingLeave(false);
  };

  const resetLeaveBalance = async () => {
    if (!user) return;
    setIsSavingLeave(true);
    const { error, data } = await updateUserSettings(user.id, { past_used_leave: 0 });

    if (!error && data) {
      setSettings(data);
      setLeaveFeedback({ type: 'success', message: 'Geçmiş izin kullanımları sıfırlandı!' });
      setTimeout(() => setLeaveFeedback(null), 3000);
    }
    setIsSavingLeave(false);
  };

  return (
    <div className="w-full space-y-6 animate-fade-in px-2 sm:px-0">
      <div className="bg-[#1e2329] rounded-xl border border-base-300 p-6 sm:p-8 shadow-lg">
        <div className="flex justify-between items-end mb-6">
          <h3 className="text-2xl font-bold text-pink-400">Yıllık İzin Durumu</h3>
          <div className="text-right">
            <p className="text-xs text-base-content/50">Sonraki Hakediş Tarihi</p>
            <p className="font-bold text-base-content/80">{nextLeaveDate.toLocaleDateString('tr-TR')} <span className="text-emerald-400">(+{nextLeaveDays} Gün)</span></p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-[#16191d] p-5 rounded-xl border border-base-300 shadow-md">
            <p className="text-xs text-base-content/60 font-bold mb-1">Mevcut Kıdem</p>
            <p className="text-3xl font-bold text-base-content">{yearsWorked} <span className="text-lg">Yıl</span></p>
          </div>
          <div className="bg-[#16191d] p-5 rounded-xl border border-base-300 shadow-md">
            <p className="text-xs text-base-content/60 font-bold mb-1">Yasal Toplam Hakediş</p>
            <p className="text-3xl font-bold text-emerald-400">{earnedLeave} <span className="text-lg">Gün</span></p>
          </div>
          <div className="bg-[#16191d] p-5 rounded-xl border border-base-300 shadow-md flex flex-col justify-center">
            <p className="text-[10px] text-base-content/60 font-bold mb-1">TOPLAM KULLANILAN İZİN</p>
            <p className="text-2xl font-bold text-amber-500">{totalUsedLeave} <span className="text-lg">Gün</span></p>
            <p className="text-[9px] text-base-content/40 mt-1">Takvim: {calendarUsedLeave} | Geçmiş: {pastUsed}</p>
          </div>
          <div className="bg-pink-900/10 p-5 rounded-xl border border-pink-500/30 ring-2 ring-pink-500/20 shadow-inner">
            <p className="text-xs text-pink-400/80 font-bold mb-1">Kalan Net İzin Bakiyesi</p>
            <p className="text-3xl font-black text-pink-400">{remainingLeave} <span className="text-lg">Gün</span></p>
          </div>
        </div>
      </div>

      <div className="bg-[#16191d] rounded-xl border border-base-300 p-6 shadow-lg flex flex-col md:flex-row gap-6 items-center">
        <div className="flex-1">
          <h4 className="text-lg font-bold text-base-content mb-1">Bakiye Eşitleme Aracı</h4>
          <p className="text-sm text-base-content/60">Eğer sistemdeki kalan izniniz gerçekle uyuşmuyorsa <strong>güncel kalan bakiyenizi</strong> girin. Sistem takvimdeki kullanımlarınızı hesaba katarak veritabanını eşitleyecektir.</p>
        </div>
        <div className="flex-1 w-full flex flex-col gap-2">
          <div className="flex gap-2 w-full">
            <input type="number" min="0" className="input px-4 input-bordered bg-base-200 flex-1 focus:ring-2 focus:ring-pink-500" placeholder="Gerçek bakiyem (Gün)" value={knownLeaveBalance} onChange={(e) => setKnownLeaveBalance(e.target.value)} />

            <button className="btn px-5 bg-pink-600 hover:bg-pink-700 text-white border-none shadow-lg shadow-pink-900/40" onClick={saveLeaveBalance} disabled={isSavingLeave || knownLeaveBalance === ''}>
              {isSavingLeave ? <span className="loading loading-spinner"></span> : 'Eşitle'}
            </button>

            <button className="btn px-5 bg-red-600 hover:bg-red-700 text-white border-none shadow-lg shadow-red-900/40" title="Sıfırla" onClick={resetLeaveBalance} disabled={isSavingLeave}>
              Sıfırla
            </button>
          </div>
          {leaveFeedback && <div className={`p-2 rounded-lg text-xs font-bold text-center animate-fade-in ${leaveFeedback.type === 'success' ? 'bg-emerald-900/30 text-emerald-400' : 'bg-red-900/30 text-red-400'}`}>{leaveFeedback.message}</div>}
        </div>
      </div>
    </div>
  );
}

