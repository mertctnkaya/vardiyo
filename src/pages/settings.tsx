import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { fetchUserSettings, updateUserSettings } from '../services/dbService';

import SettingsHeader from '../components/settings/SettingsHeader';
import ShiftSystemSection from '../components/settings/ShiftSystemSection';
import DateReferencesSection from '../components/settings/DateReferencesSection';
import PayrollSection from '../components/settings/PayrollSection';
import YevmiyeSection from '../components/settings/YevmiyeSection';
import { usePageTitle } from '../hooks/usePageTitle';
import { triggerHaptic } from '../utils/haptics';
import { useToastStore } from '../store/useToastStore';
import type { YevmiyePaymentConfig } from '../types';

export default function Settings() {
  usePageTitle('Ayarlar');
  const { user, setSettings } = useAppStore();
  const addToast = useToastStore((s) => s.addToast);
  const [_showAuthModal, setShowAuthModal] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [workType, setWorkType] = useState('3-shift');
  const [shiftPattern, setShiftPattern] = useState<number[]>([]);
  const [restDays, setRestDays] = useState<number[]>([0]);
  const [isSaturdayWorkday, setIsSaturdayWorkday] = useState(false);
  const [employmentStartDate, setEmploymentStartDate] = useState('2026-06-09');
  const [shiftEpochDate, setShiftEpochDate] = useState('2026-07-06');

  const [shiftStartTime, setShiftStartTime] = useState('08:00');
  const [shiftEndTime, setShiftEndTime] = useState('16:00');
  const [shiftDuration, setShiftDuration] = useState('12');

  const [monthlyGross, setMonthlyGross] = useState('0');
  const [baseWorkHours, setBaseWorkHours] = useState('7.5');
  const [nightBonus, setNightBonus] = useState('10');

  const [saturdayMultiplier, setSaturdayMultiplier] = useState('1.5');
  const [weekendMultiplier, setWeekendMultiplier] = useState('2');
  const [holidayMultiplier, _setHolidayMultiplier] = useState('2');

  const [dailyYevmiye, setDailyYevmiye] = useState('0');
  const [yevmiyeBaseHours, setYevmiyeBaseHours] = useState('12');
  const [paymentFrequency, setPaymentFrequency] = useState('weekly');
  const [paymentDayOfWeek, setPaymentDayOfWeek] = useState('3');
  const [yevmiyePaymentConfig, setYevmiyePaymentConfig] = useState<YevmiyePaymentConfig>({
    monthlyCutoffDay: 1,
    monthlyPayDelayDays: 5,
    triMonthlyPayDays: [2, 12, 22],
    cutoffOffsetDays: 2,
  });
  const [startingTaxBase, setStartingTaxBase] = useState('0');

  const hasLoadedRef = useRef(false);
  const lastSavedSnapshotRef = useRef<string>('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const calculateEndTime = useCallback((startTime: string, hoursToAdd: number) => {
    if (!startTime) return '';
    const [h, m] = startTime.split(':').map(Number);
    const totalMinutes = (h * 60) + m + (hoursToAdd * 60);
    const newH = Math.floor(totalMinutes / 60) % 24;
    const newM = Math.round(totalMinutes % 60);
    return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
  }, []);

  const validateAndBuildPayload = useCallback(() => {
    const grossVal = Number(monthlyGross);
    const hoursVal = Number(baseWorkHours);
    const nightBonusVal = Number(nightBonus);
    const yevmiyeVal = Number(dailyYevmiye);
    const durationVal = Number(shiftDuration);
    const yevmiyeHoursVal = Number(yevmiyeBaseHours);
    const satMultVal = Number(saturdayMultiplier);
    const weekendMultVal = Number(weekendMultiplier);
    const holMultVal = Number(holidayMultiplier);

    let error: string | undefined;
    if (workType !== 'yevmiye') {
      if (isNaN(grossVal) || grossVal <= 0 || grossVal > 2000000) {
        error = 'Lütfen geçerli bir aylık brüt maaş girin (0 - 2.000.000 ₺ arası).';
      } else if (isNaN(hoursVal) || hoursVal <= 0 || hoursVal > 24) {
        error = 'Günlük normal çalışma süresi 0 ile 24 saat arasında olmalıdır.';
      } else if (isNaN(nightBonusVal) || nightBonusVal < 0 || nightBonusVal > 500) {
        error = 'Gece zammı oranı mantıksız. Lütfen geçerli bir yüzde girin (0 - 500 arası).';
      }
    } else {
      if (isNaN(yevmiyeVal) || yevmiyeVal <= 0 || yevmiyeVal > 100000) {
        error = 'Lütfen geçerli bir günlük yevmiye girin (0 - 100.000 ₺ arası).';
      } else if (isNaN(yevmiyeHoursVal) || yevmiyeHoursVal <= 0 || yevmiyeHoursVal > 24) {
        error = 'Yevmiye günlük çalışma süresi 0 ile 24 saat arasında olmalıdır.';
      }
    }

    if (!error && workType === 'fixed') {
      if (isNaN(durationVal) || durationVal <= 0 || durationVal > 24) {
        error = 'Vardiya süresi 0 ile 24 saat arasında olmalıdır.';
      }
    }

    if (!error) {
      if (isNaN(satMultVal) || satMultVal < 1 || satMultVal > 10) {
        error = 'Cumartesi mesai çarpanı mantıksız (En az 1, en fazla 10 olmalıdır).';
      } else if (isNaN(weekendMultVal) || weekendMultVal < 1 || weekendMultVal > 10) {
        error = 'Hafta tatili (Pazar) çarpanı mantıksız (En az 1, en fazla 10 olmalıdır).';
      } else if (isNaN(holMultVal) || holMultVal < 1 || holMultVal > 10) {
        error = 'Resmi tatil çarpanı mantıksız (En az 1, en fazla 10 olmalıdır).';
      }
    }

    const grossNumLocal = Number(monthlyGross) || 0;
    const hoursNumLocal = Number(baseWorkHours) || 7.5;
    const normalHourlyLocal = (grossNumLocal / 30) / hoursNumLocal;
    const overtimeHourlyLocal = normalHourlyLocal * 1.5;
    const displayOvertimeLocal = overtimeHourlyLocal > 0 ? overtimeHourlyLocal.toFixed(2) : '0.00';

    const calculatedDaily = grossNumLocal / 30;
    const finalEndTime = (workType === 'fixed' || workType === 'yevmiye')
      ? shiftEndTime
      : calculateEndTime(shiftStartTime, Number(shiftDuration) || 8);

    const corePayload = {
      work_type: workType,
      shift_pattern: shiftPattern,
      rest_days: restDays,
      is_saturday_workday: isSaturdayWorkday,
      employment_start_date: employmentStartDate,
      shift_epoch_date: shiftEpochDate,
      shift_start_time: shiftStartTime,
      shift_end_time: finalEndTime,
      shift_duration: Number(shiftDuration) || 8,
      base_work_hours: Number(baseWorkHours) || 7.5,
      daily_wage: calculatedDaily,
      hourly_overtime: Number(displayOvertimeLocal),
      night_bonus_percent: Number(nightBonus) || 0,
      saturday_multiplier: Number(saturdayMultiplier) || 1.5,
      weekend_multiplier: Number(weekendMultiplier) || 2,
      holiday_multiplier: Number(holidayMultiplier) || 2,
      daily_yevmiye: Number(dailyYevmiye) || 0,
      yevmiye_base_hours: Number(yevmiyeBaseHours) || 12,
      payment_frequency: paymentFrequency,
      payment_day_of_week: paymentDayOfWeek !== '' && !Number.isNaN(Number(paymentDayOfWeek)) ? Number(paymentDayOfWeek) : 3,
      yevmiye_payment_config: yevmiyePaymentConfig,
      starting_tax_base: Number(startingTaxBase) || 0,
    };

    const snapshot = JSON.stringify(corePayload);
    const payload = {
      ...corePayload,
      updated_at: new Date().toISOString(),
    };

    return {
      valid: !error,
      error,
      payload,
      snapshot,
      finalEndTime,
    };
  }, [
    monthlyGross, baseWorkHours, nightBonus, dailyYevmiye, shiftDuration,
    yevmiyeBaseHours, saturdayMultiplier, weekendMultiplier, holidayMultiplier,
    workType, shiftEndTime, shiftStartTime, calculateEndTime, shiftPattern,
    restDays, isSaturdayWorkday, employmentStartDate, shiftEpochDate,
    paymentFrequency, paymentDayOfWeek, yevmiyePaymentConfig, startingTaxBase,
  ]);

  const currentBuilt = validateAndBuildPayload();
  const latestAutoSaveRef = useRef({
    user,
    snapshot: currentBuilt.snapshot,
    valid: currentBuilt.valid,
    payload: currentBuilt.payload,
  });

  useEffect(() => {
    latestAutoSaveRef.current = {
      user,
      snapshot: currentBuilt.snapshot,
      valid: currentBuilt.valid,
      payload: currentBuilt.payload,
    };
  }, [user, currentBuilt.snapshot, currentBuilt.valid, currentBuilt.payload]);


  useEffect(() => {
    async function loadSettings() {
      if (!user) return;
      setIsLoading(true);
      const data = await fetchUserSettings(user.id);

      if (data) {
        const nextWorkType = data.work_type || '3-shift';
        const nextShiftPattern = data.shift_pattern || [];
        const nextRestDays = data.rest_days || [0];
        const nextIsSat = data.is_saturday_workday || false;
        const nextEmpStart = data.employment_start_date || '2026-06-09';
        const nextEpoch = data.shift_epoch_date || '2026-07-06';
        const nextStart = data.shift_start_time || '08:00';
        const nextEnd = data.shift_end_time || '16:00';
        const nextDuration = data.shift_duration ? data.shift_duration.toString() : '12';
        const nextBaseHours = data.base_work_hours ? data.base_work_hours.toString() : '7.5';
        const nextNightBonus = data.night_bonus_percent ? data.night_bonus_percent.toString() : '10';
        const nextSatMult = data.saturday_multiplier ? data.saturday_multiplier.toString() : '1.5';
        const nextWeekendMult = data.weekend_multiplier ? data.weekend_multiplier.toString() : '2';
        const nextMonthlyGross = data.daily_wage ? (data.daily_wage * 30).toFixed(2).replace(/\.00$/, '') : '0';
        const nextDailyYevmiye = data.daily_yevmiye ? data.daily_yevmiye.toString() : '0';
        const nextYevmiyeHours = data.yevmiye_base_hours ? data.yevmiye_base_hours.toString() : '12';
        const nextPayFreq = data.payment_frequency || 'weekly';
        const nextPayDay = (data.payment_day_of_week !== undefined && data.payment_day_of_week !== null) ? data.payment_day_of_week.toString() : '3';
        const nextPayConfig: YevmiyePaymentConfig = data.yevmiye_payment_config
          ? {
              monthlyCutoffDay: data.yevmiye_payment_config.monthlyCutoffDay ?? 1,
              monthlyPayDelayDays: data.yevmiye_payment_config.monthlyPayDelayDays ?? 5,
              triMonthlyPayDays: data.yevmiye_payment_config.triMonthlyPayDays ?? [2, 12, 22],
              cutoffOffsetDays: data.yevmiye_payment_config.cutoffOffsetDays ?? 2,
            }
          : {
              monthlyCutoffDay: 1,
              monthlyPayDelayDays: 5,
              triMonthlyPayDays: [2, 12, 22],
              cutoffOffsetDays: 2,
            };
        const nextStartingTax = data.starting_tax_base ? data.starting_tax_base.toString() : '0';

        setWorkType(nextWorkType);
        if (data.shift_pattern) setShiftPattern(nextShiftPattern);
        if (data.rest_days) setRestDays(nextRestDays);
        setIsSaturdayWorkday(nextIsSat);
        if (data.employment_start_date) setEmploymentStartDate(nextEmpStart);
        if (data.shift_epoch_date) setShiftEpochDate(nextEpoch);
        if (data.shift_start_time) setShiftStartTime(nextStart);
        if (data.shift_end_time) setShiftEndTime(nextEnd);
        if (data.shift_duration) setShiftDuration(nextDuration);
        if (data.base_work_hours) setBaseWorkHours(nextBaseHours);
        if (data.night_bonus_percent) setNightBonus(nextNightBonus);
        if (data.saturday_multiplier) setSaturdayMultiplier(nextSatMult);
        if (data.weekend_multiplier) setWeekendMultiplier(nextWeekendMult);
        if (data.daily_wage) setMonthlyGross(nextMonthlyGross);
        if (data.daily_yevmiye) setDailyYevmiye(nextDailyYevmiye);
        if (data.yevmiye_base_hours) setYevmiyeBaseHours(nextYevmiyeHours);
        if (data.payment_frequency) setPaymentFrequency(nextPayFreq);
        if (data.payment_day_of_week !== undefined && data.payment_day_of_week !== null) setPaymentDayOfWeek(nextPayDay);
        if (data.yevmiye_payment_config) setYevmiyePaymentConfig(nextPayConfig);
        if (data.starting_tax_base) setStartingTaxBase(nextStartingTax);
      }
      setIsLoading(false);
      setTimeout(() => {
        lastSavedSnapshotRef.current = latestAutoSaveRef.current.snapshot;
        hasLoadedRef.current = true;
      }, 0);
    }
    loadSettings();
  }, [user]);

  // Değişiklik olduğunda 1.2sn sonra arka planda otomatik kaydet
  useEffect(() => {
    if (!hasLoadedRef.current || isLoading || !user || !currentBuilt.valid) return;
    if (currentBuilt.snapshot === lastSavedSnapshotRef.current) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const snapshotToSave = currentBuilt.snapshot;
    const payloadToSave = currentBuilt.payload;
    const userId = user.id;

    debounceTimerRef.current = setTimeout(async () => {
      const { error, data } = await updateUserSettings(userId, payloadToSave);
      if (!error) {
        lastSavedSnapshotRef.current = snapshotToSave;
        if (data) setSettings(data);
        addToast('Ayarlarınız otomatik kaydedildi.', 'success');
      }
    }, 1200);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [currentBuilt.snapshot, currentBuilt.valid, currentBuilt.payload, isLoading, user, setSettings, addToast]);

  // Sayfadan çıkarken bekleyen değişiklik varsa hemen kaydet
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      const { user: currentUser, snapshot, valid, payload } = latestAutoSaveRef.current;
      if (hasLoadedRef.current && currentUser && valid && snapshot !== lastSavedSnapshotRef.current) {
        lastSavedSnapshotRef.current = snapshot;
        updateUserSettings(currentUser.id, payload).then(({ error, data }) => {
          if (!error) {
            if (data) useAppStore.getState().setSettings(data);
            useToastStore.getState().addToast('Değişiklikleriniz otomatik kaydedildi.', 'success');
          }
        });
      }
    };
  }, []);

  const grossNum = Number(monthlyGross) || 0;
  const hoursNum = Number(baseWorkHours) || 7.5;
  const normalHourly = (grossNum / 30) / hoursNum;
  const overtimeHourly = normalHourly * 1.5;
  const displayOvertime = overtimeHourly > 0 ? overtimeHourly.toFixed(2) : '0.00';

  const handleSaveSettings = async () => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const { valid, error: validationError, payload, snapshot, finalEndTime } = validateAndBuildPayload();
    if (!valid && validationError) {
      triggerHaptic('error');
      addToast(validationError, 'error');
      setIsSaving(false);
      return;
    }

    triggerHaptic('medium');
    setIsSaving(true);

    const { error, data } = await updateUserSettings(user.id, payload);

    if (error) {
      triggerHaptic('error');
      addToast('Hata: ' + error.message, 'error');
    } else {
      lastSavedSnapshotRef.current = snapshot;
      triggerHaptic('success');
      const msg = typeof navigator !== 'undefined' && !navigator.onLine
        ? 'Ayarlarınız cihaza kaydedildi. İnternet bağlantısı sağlandığında sunucuya aktarılacaktır.'
        : 'Ayarlarınız başarıyla kaydedildi.';

      addToast(msg, 'success');

      if (data) setSettings(data);
      setShiftEndTime(finalEndTime);
    }
    setIsSaving(false);
  };

  return (
    <div className="flex flex-col items-center animate-fade-in w-full pb-10">
      <div className="w-full max-w-3xl bg-[#16191d] rounded-xl shadow-2xl border border-base-300 overflow-hidden relative">

        {isLoading && (
          <div className="absolute inset-0 bg-base-100/50 backdrop-blur-sm z-10 flex items-center justify-center">
            <span className="loading loading-spinner loading-lg text-indigo-500"></span>
          </div>
        )}

        <SettingsHeader user={user} />

        <div className="p-6 sm:p-8 space-y-8 pt-0">

          <ShiftSystemSection
            workType={workType} setWorkType={setWorkType}
            shiftStartTime={shiftStartTime} setShiftStartTime={setShiftStartTime}
            shiftEndTime={shiftEndTime} setShiftEndTime={setShiftEndTime}
            shiftDuration={shiftDuration} setShiftDuration={setShiftDuration}
            setShiftPattern={setShiftPattern}
            restDays={restDays} setRestDays={setRestDays}
          />

          {workType !== 'yevmiye' && (
            <DateReferencesSection
              workType={workType}
              employmentStartDate={employmentStartDate} setEmploymentStartDate={setEmploymentStartDate}
              shiftEpochDate={shiftEpochDate} setShiftEpochDate={setShiftEpochDate}
            />
          )}

          {workType === 'yevmiye' ? (
            <YevmiyeSection
              dailyYevmiye={dailyYevmiye} setDailyYevmiye={setDailyYevmiye}
              paymentFrequency={paymentFrequency} setPaymentFrequency={setPaymentFrequency}
              paymentDayOfWeek={paymentDayOfWeek} setPaymentDayOfWeek={setPaymentDayOfWeek}
              yevmiyePaymentConfig={yevmiyePaymentConfig} setYevmiyePaymentConfig={setYevmiyePaymentConfig}
            />
          ) : (
            <PayrollSection
              workType={workType}
              monthlyGross={monthlyGross} setMonthlyGross={setMonthlyGross}
              displayOvertime={displayOvertime}
              baseWorkHours={baseWorkHours} setBaseWorkHours={setBaseWorkHours}
              nightBonus={nightBonus} setNightBonus={setNightBonus}
              saturdayMultiplier={saturdayMultiplier} setSaturdayMultiplier={setSaturdayMultiplier}
              weekendMultiplier={weekendMultiplier} setWeekendMultiplier={setWeekendMultiplier}
              restDays={restDays}
              startingTaxBase={startingTaxBase}
              setStartingTaxBase={setStartingTaxBase}
            />
          )}

          <div className="sticky bottom-4 z-40 mt-8 flex justify-end pt-4 pb-2 sm:pt-6 sm:pb-0 border-t border-base-300 bg-[#16191d]/80 backdrop-blur-xl sm:bg-transparent sm:backdrop-blur-none rounded-2xl sm:rounded-none px-4 sm:px-0 -mx-4 sm:mx-0 shadow-[0_-10px_20px_-10px_rgba(0,0,0,0.5)] sm:shadow-none">
            <button onClick={handleSaveSettings} disabled={isSaving || isLoading} className="btn w-full sm:btn-wide bg-indigo-600 hover:bg-indigo-700 text-white border-none shadow-lg shadow-indigo-900/50 h-14 sm:h-12 text-lg sm:text-base">
              {isSaving ? <span className="loading loading-spinner"></span> : 'Ayarları Kaydet'}
            </button>
          </div>

          <div className="pt-6 border-t border-base-300">
            <h3 className="text-lg font-bold text-base-content mb-4 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              Hesap & Bildirim Ayarları
            </h3>
            <p className="text-sm text-base-content/70 mb-4">
              Hesap bilgileriniz, kayıtlı CV'leriniz, veri indirme/silme işlemleri ve bildirim tercihleri için Profil sayfanıza gidin.
            </p>
            <Link to="/profile" className="btn bg-[#1e2329] border border-base-300 hover:bg-indigo-600 hover:border-indigo-600 text-base-content hover:text-white transition-all w-full sm:w-auto">
              Hesabıma Git
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          </div>
        </div>
      </div>

    </div>
  );
}
