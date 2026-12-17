import Alert from '../shared/Alert';
import type { YevmiyeSectionProps } from '../../types';

export default function YevmiyeSection({
  dailyYevmiye,
  setDailyYevmiye,
  paymentFrequency,
  setPaymentFrequency,
  paymentDayOfWeek,
  setPaymentDayOfWeek,
  yevmiyePaymentConfig,
  setYevmiyePaymentConfig,
}: YevmiyeSectionProps) {
  const cutoffDay = yevmiyePaymentConfig.monthlyCutoffDay ?? 1;
  const payDelay = yevmiyePaymentConfig.monthlyPayDelayDays ?? 5;
  const triDays = yevmiyePaymentConfig.triMonthlyPayDays ?? [2, 12, 22];
  const cutoffOffset = yevmiyePaymentConfig.cutoffOffsetDays ?? 2;

  const updateTriDay = (index: 0 | 1 | 2, rawVal: string) => {
    const val = Math.max(1, Math.min(31, Number(rawVal) || 1));
    const next: [number, number, number] = [...triDays] as [number, number, number];
    next[index] = val;
    setYevmiyePaymentConfig({ ...yevmiyePaymentConfig, triMonthlyPayDays: next });
  };

  return (
    <div className="animate-fade-in">
      <h3 className="text-lg font-bold text-indigo-400 mb-4 border-b border-base-300 pb-2">
        2. Yevmiye Ayarları
      </h3>

      <Alert color="indigo" borderStyle="colored" bgStyle="colored" className="mb-6" title="Yevmiye Sistemi Aktif" icon="info">
        Takvimde çalıştığınızı işaretlediğiniz her gün için günlük yevmiye tutarınız birikir. İşe başlama tarihi, vardiya saati ve tatil kısıtlamaları olmadan dilediğiniz geçmiş günü girebilirsiniz.
      </Alert>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="form-control w-full">
          <label className="label pb-1">
            <span className="label-text font-bold text-base-content/80">Günlük Yevmiye (₺)</span>
          </label>
          <label className="input input-bordered flex items-center gap-2 bg-base-200 border-indigo-500/50 focus-within:ring-2 focus-within:ring-indigo-500">
            <span className="text-indigo-400 font-bold">₺</span>
            <input
              type="number"
              className="grow font-bold text-white"
              placeholder="Örn: 1300"
              value={dailyYevmiye}
              onChange={(e) => setDailyYevmiye(e.target.value)}
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
          </label>
          <div className="p-1 mt-1">
            <span className="text-xs text-base-content/50 whitespace-normal block leading-snug">
              Günlük standart yevmiyeniz. Takvimde "Çalıştım" dediğiniz her gün için bu tutar birikir.
            </span>
          </div>
        </div>

        <div className="form-control w-full">
          <label className="label">
            <span className="label-text font-bold text-base-content/80">Ödeme Sıklığı</span>
          </label>
          <select
            className="select select-bordered w-full bg-base-200 focus:ring-2 focus:ring-indigo-500"
            value={paymentFrequency}
            onChange={(e) => setPaymentFrequency(e.target.value)}
          >
            <option value="daily">Her Gün (Günlük)</option>
            <option value="weekly">Her Hafta (Haftalık)</option>
            <option value="biweekly">15 Günde Bir (2 Haftalık)</option>
            <option value="monthly_cycle">Aylık Sabit Dönem (Örn: 1-30 veya 5'inden 5'ine)</option>
            <option value="tri_monthly">Ayda 3 Ödeme (Örn: Ayın 2, 12, 22'si)</option>
          </select>
        </div>

        {(paymentFrequency === 'weekly' || paymentFrequency === 'biweekly') && (
          <div className="form-control w-full sm:col-span-2 animate-fade-in">
            <label className="label">
              <span className="label-text font-bold text-base-content/80">Ödeme Günü (Haftanın Hangi Günü)</span>
            </label>
            <select
              className="select select-bordered w-full bg-base-200 focus:ring-2 focus:ring-indigo-500"
              value={paymentDayOfWeek}
              onChange={(e) => setPaymentDayOfWeek(e.target.value)}
            >
              <option value="0">Pazar</option>
              <option value="1">Pazartesi</option>
              <option value="2">Salı</option>
              <option value="3">Çarşamba</option>
              <option value="4">Perşembe</option>
              <option value="5">Cuma</option>
              <option value="6">Cumartesi</option>
            </select>
          </div>
        )}

        {paymentFrequency === 'monthly_cycle' && (
          <div className="sm:col-span-2 bg-base-200/60 border border-indigo-500/30 rounded-xl p-4 sm:p-5 space-y-4 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-indigo-300">Aylık Dönem & Ödeme Günü</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setYevmiyePaymentConfig({ ...yevmiyePaymentConfig, monthlyCutoffDay: 1, monthlyPayDelayDays: 5 })}
                  className="btn btn-xs bg-indigo-900/50 border-indigo-500/40 text-indigo-200"
                >
                  1-30/31 (Ayın 5'i Yatar)
                </button>
                <button
                  type="button"
                  onClick={() => setYevmiyePaymentConfig({ ...yevmiyePaymentConfig, monthlyCutoffDay: 5, monthlyPayDelayDays: 0 })}
                  className="btn btn-xs bg-indigo-900/50 border-indigo-500/40 text-indigo-200"
                >
                  5'inden 5'ine
                </button>
                <button
                  type="button"
                  onClick={() => setYevmiyePaymentConfig({ ...yevmiyePaymentConfig, monthlyCutoffDay: 15, monthlyPayDelayDays: 0 })}
                  className="btn btn-xs bg-indigo-900/50 border-indigo-500/40 text-indigo-200"
                >
                  15'inden 15'ine
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="form-control">
                <label className="label pb-1">
                  <span className="label-text text-xs font-bold text-base-content/80">Dönem Başlangıç Günü (1-28)</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  className="input input-bordered bg-base-100"
                  value={cutoffDay}
                  onChange={(e) =>
                    setYevmiyePaymentConfig({
                      ...yevmiyePaymentConfig,
                      monthlyCutoffDay: Math.max(1, Math.min(28, Number(e.target.value) || 1)),
                    })
                  }
                />
              </div>

              <div className="form-control">
                <label className="label pb-1">
                  <span className="label-text text-xs font-bold text-base-content/80">
                    {cutoffDay === 1 ? "Sonraki Ay Ödeme Günü (0 = Aybaşı)" : "Dönem Sonu Ödeme Gecikmesi (Gün)"}
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={15}
                  className="input input-bordered bg-base-100"
                  value={payDelay}
                  onChange={(e) =>
                    setYevmiyePaymentConfig({
                      ...yevmiyePaymentConfig,
                      monthlyPayDelayDays: Math.max(0, Math.min(15, Number(e.target.value) || 0)),
                    })
                  }
                />
              </div>
            </div>

            <p className="text-xs text-base-content/60 leading-relaxed">
              {cutoffDay === 1
                ? payDelay > 0
                  ? `Her ayın 1'i ile son günü arası çalışılır, hak ediş sonraki ayın ${payDelay}. günü ödenir.`
                  : "Her ayın 1'i ile son günü arası çalışılır, ay bitiminde (1'inde) ödenir."
                : `Her ayın ${cutoffDay}'i ile sonraki ayın ${cutoffDay - 1}'i arası çalışılır; dönem kapanışından ${payDelay === 0 ? 'hemen sonraki gün' : `${payDelay} gün sonra`} ödenir.`}
            </p>
          </div>
        )}

        {paymentFrequency === 'tri_monthly' && (
          <div className="sm:col-span-2 bg-base-200/60 border border-emerald-500/30 rounded-xl p-4 sm:p-5 space-y-4 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-emerald-300">Ayda 3 Ödeme & Puantaj Kesimi</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setYevmiyePaymentConfig({ ...yevmiyePaymentConfig, triMonthlyPayDays: [2, 12, 22], cutoffOffsetDays: 2 })}
                  className="btn btn-xs bg-emerald-900/50 border-emerald-500/40 text-emerald-200"
                >
                  2 - 12 - 22 (2 gün kesim)
                </button>
                <button
                  type="button"
                  onClick={() => setYevmiyePaymentConfig({ ...yevmiyePaymentConfig, triMonthlyPayDays: [5, 15, 25], cutoffOffsetDays: 2 })}
                  className="btn btn-xs bg-emerald-900/50 border-emerald-500/40 text-emerald-200"
                >
                  5 - 15 - 25
                </button>
                <button
                  type="button"
                  onClick={() => setYevmiyePaymentConfig({ ...yevmiyePaymentConfig, triMonthlyPayDays: [10, 20, 30], cutoffOffsetDays: 2 })}
                  className="btn btn-xs bg-emerald-900/50 border-emerald-500/40 text-emerald-200"
                >
                  10 - 20 - 30
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="form-control">
                <label className="label pb-1"><span className="label-text text-xs font-bold">1. Ödeme Günü</span></label>
                <input type="number" min={1} max={31} className="input input-bordered bg-base-100" value={triDays[0]} onChange={(e) => updateTriDay(0, e.target.value)} />
              </div>
              <div className="form-control">
                <label className="label pb-1"><span className="label-text text-xs font-bold">2. Ödeme Günü</span></label>
                <input type="number" min={1} max={31} className="input input-bordered bg-base-100" value={triDays[1]} onChange={(e) => updateTriDay(1, e.target.value)} />
              </div>
              <div className="form-control">
                <label className="label pb-1"><span className="label-text text-xs font-bold">3. Ödeme Günü</span></label>
                <input type="number" min={1} max={31} className="input input-bordered bg-base-100" value={triDays[2]} onChange={(e) => updateTriDay(2, e.target.value)} />
              </div>
              <div className="form-control">
                <label className="label pb-1"><span className="label-text text-xs font-bold">Kesim (Gün Önce)</span></label>
                <input
                  type="number"
                  min={0}
                  max={5}
                  className="input input-bordered bg-base-100"
                  value={cutoffOffset}
                  onChange={(e) =>
                    setYevmiyePaymentConfig({
                      ...yevmiyePaymentConfig,
                      cutoffOffsetDays: Math.max(0, Math.min(5, Number(e.target.value) || 0)),
                    })
                  }
                />
              </div>
            </div>

            <p className="text-xs text-base-content/60 leading-relaxed">
              Her ödeme gününden <strong>{cutoffOffset} gün önce</strong> puantaj kesilir. Örn: 2-12-22 ve 2 gün kesimde ayın 1–10'u 12'sinde, 11–20'si 22'sinde, 21–ay sonu ise sonraki ayın 2'sinde yatar.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
