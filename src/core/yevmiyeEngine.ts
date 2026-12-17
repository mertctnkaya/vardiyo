import type { WorkLog, UserSettings } from '../types';
import type { YevmiyePaymentConfig, YevmiyePaymentFrequency, YevmiyeStats } from '../types/yevmiye';

/**
 * Settings'den rest_days array'ini parse eder.
 * Varsayılan: [0] (yalnızca Pazar)
 */
const parseRestDays = (settings: UserSettings): number[] => {
  if (Array.isArray(settings.rest_days) && settings.rest_days.length > 0) {
    return settings.rest_days.map(Number);
  }
  return [0];
};

const addDays = (date: Date, days: number): Date => {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  next.setHours(0, 0, 0, 0);
  return next;
};

const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
};

export interface PaymentCycleWindow {
  periodStart: Date;
  periodEnd: Date;
  payDate: Date;
}

/**
 * Aylık sabit dönem (Örn: 5'inden 5'ine veya 1-30/31 arası çalışıp sonraki ayın 5'inde ödeme) penceresini hesaplar.
 */
export const getMonthlyCycleWindow = (
  referenceDate: Date,
  config?: YevmiyePaymentConfig | null
): PaymentCycleWindow => {
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const cutoffDay = clampInt(config?.monthlyCutoffDay, 1, 28, 1);
  const payDelayDays = clampInt(config?.monthlyPayDelayDays, 0, 15, 0);

  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();

  let periodStart: Date;
  let periodEnd: Date;

  if (d >= cutoffDay) {
    periodStart = new Date(y, m, cutoffDay);
    periodEnd = new Date(y, m + 1, cutoffDay - 1);
  } else {
    periodStart = new Date(y, m - 1, cutoffDay);
    periodEnd = new Date(y, m, cutoffDay - 1);
  }
  periodStart.setHours(0, 0, 0, 0);
  periodEnd.setHours(0, 0, 0, 0);

  const payDate =
    cutoffDay === 1 && payDelayDays > 0
      ? new Date(periodEnd.getFullYear(), periodEnd.getMonth() + 1, payDelayDays)
      : addDays(periodEnd, payDelayDays === 0 ? 1 : payDelayDays);
  payDate.setHours(0, 0, 0, 0);

  return { periodStart, periodEnd, payDate };
};

/**
 * Ayda 3 kez ödeme (Örn: 2 - 12 - 22 ve 2 gün önce puantaj kesimi) penceresini hesaplar.
 */
export const getTriMonthlyWindow = (
  referenceDate: Date,
  config?: YevmiyePaymentConfig | null
): PaymentCycleWindow => {
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const rawPayDays = Array.isArray(config?.triMonthlyPayDays) ? config.triMonthlyPayDays : [2, 12, 22];
  const uniqueSorted = Array.from(
    new Set(rawPayDays.map((day) => clampInt(day, 1, 31, 10)))
  ).sort((a, b) => a - b);
  const payDays: [number, number, number] =
    uniqueSorted.length === 3
      ? [uniqueSorted[0], uniqueSorted[1], uniqueSorted[2]]
      : [2, 12, 22];

  const offset = clampInt(config?.cutoffOffsetDays, 0, 5, 2);

  const baseY = today.getFullYear();
  const baseM = today.getMonth();
  const payDates: Date[] = [];

  for (let mOffset = -1; mOffset <= 2; mOffset++) {
    const targetMonthDate = new Date(baseY, baseM + mOffset, 1);
    const ty = targetMonthDate.getFullYear();
    const tm = targetMonthDate.getMonth();
    const maxDay = new Date(ty, tm + 1, 0).getDate();
    for (const pd of payDays) {
      const candidate = new Date(ty, tm, Math.min(pd, maxDay));
      candidate.setHours(0, 0, 0, 0);
      payDates.push(candidate);
    }
  }

  for (let i = 1; i < payDates.length; i++) {
    const prevCutoff = addDays(payDates[i - 1], -offset);
    const currentCutoff = addDays(payDates[i], -offset);
    const periodStart = addDays(prevCutoff, 1);
    const periodEnd = currentCutoff;

    if (today >= periodStart && today <= periodEnd) {
      return {
        periodStart,
        periodEnd,
        payDate: payDates[i],
      };
    }
  }

  const fallbackEnd = addDays(payDates[1], -offset);
  return {
    periodStart: addDays(addDays(payDates[0], -offset), 1),
    periodEnd: fallbackEnd,
    payDate: payDates[1],
  };
};

/**
 * Bir günün yevmiye kazancını hesaplar.
 * Log yoksa kazanç 0'dır — sadece takvime girilen günler hesaba katılır.
 */
export const calculateDailyEarning = (
  log: WorkLog | undefined,
  date: Date,
  defaultYevmiye: number,
  baseHours: number,
  settings?: UserSettings
): number => {
  // Log yoksa: giriş yapılmamış gün → 0
  if (!log) {
    return 0;
  }

  const dayYevmiye = log.custom_yevmiye != null ? Number(log.custom_yevmiye) : defaultYevmiye;
  const safeBaseHours = Number.isFinite(baseHours) && baseHours > 0 ? baseHours : 12;

  switch (log.status) {
    case 'normal':
    case 'holiday_work':
      return dayYevmiye;

    case 'late':
    case 'partial_leave':
      if (log.worked_hours != null) {
        return Math.max(0, dayYevmiye * (Number(log.worked_hours) / safeBaseHours));
      } else if (log.hours != null) {
        const eksikSaat = Number(log.hours);
        const calisilanSaat = Math.max(0, safeBaseHours - eksikSaat);
        return dayYevmiye * (calisilanSaat / safeBaseHours);
      }
      return dayYevmiye;

    case 'absent':
    case 'annual_leave':
    case 'leave':
      return 0;

    case 'overtime': {
      let multiplier = 1.0;
      if (settings) {
        const restDays = parseRestDays(settings);
        const sortedRestDays = [...restDays].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
        const dayOfWeek = date.getDay();
        const lastIdx = sortedRestDays.length - 1;

        if (sortedRestDays.length >= 2 && dayOfWeek === sortedRestDays[lastIdx]) {
          multiplier = Number(settings.weekend_multiplier) || 2.0;
        } else if (sortedRestDays.length >= 2 && sortedRestDays.includes(dayOfWeek)) {
          multiplier = Number(settings.saturday_multiplier) || 1.5;
        } else if (sortedRestDays.length === 1 && dayOfWeek === sortedRestDays[0]) {
          multiplier = Number(settings.weekend_multiplier) || 2.0;
        } else {
          multiplier = 1.5;
        }
      }

      if (log.hours != null && Number(log.hours) > 0 && Number(log.hours) !== safeBaseHours) {
         return dayYevmiye * (Number(log.hours) / safeBaseHours) * multiplier;
      }
      return dayYevmiye * multiplier;
    }

    default:
      return dayYevmiye;
  }
};

/**
 * Aylık yevmiye istatistiklerini hesaplar.
 * Yalnızca takvime giriş yapılan günler fiili kazanca yansır.
 * Projeksiyon (tam ay çalışılırsa) ayrı hesaplanır.
 */
export const calculateMonthlyYevmiyeStats = (
  logsMap: Record<string, WorkLog>,
  settings: UserSettings,
  year: number,
  month: number,
  referenceDate: Date = new Date()
): YevmiyeStats => {
  const defaultYevmiye = Number(settings.daily_yevmiye) || 0;
  const rawBaseHours = Number(settings.yevmiye_base_hours);
  const baseHours = Number.isFinite(rawBaseHours) && rawBaseHours > 0 ? rawBaseHours : 12;
  const restDays = parseRestDays(settings);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let totalEarned = 0;
  let totalDaysWorked = 0;
  let deductionsTL = 0;
  let workableDaysInMonth = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const log = logsMap[dateStr];

    const isRestDay = restDays.includes(date.getDay());

    // Tatil günleri hariç çalışılabilir günleri say
    if (!isRestDay) workableDaysInMonth++;

    const dayYevmiye = (log?.custom_yevmiye != null) ? Number(log.custom_yevmiye) : defaultYevmiye;

    // Potansiyel tam kazanç (log varsa ve çalışma statüsündeyse)
    let potentialEarning = 0;
    if (log) {
      if (['normal', 'late', 'partial_leave', 'holiday_work', 'overtime'].includes(log.status)) {
        potentialEarning = dayYevmiye;
      }
    }

    const actualEarning = calculateDailyEarning(log, date, defaultYevmiye, baseHours, settings);

    if (actualEarning > 0) {
      totalEarned += actualEarning;
      totalDaysWorked += 1;

      if (potentialEarning > actualEarning) {
        deductionsTL += (potentialEarning - actualEarning);
      }
    }
  }

  const netMonthly = totalEarned;
  const avgDailyRate = totalDaysWorked > 0 ? (totalEarned / totalDaysWorked) : defaultYevmiye;

  // Haftalık ve 15 günlük TAHMİNİ projeksiyonlar (tatil günleri hariç)
  const workableDaysPerWeek = 7 - restDays.length;
  const weeklyEarning = workableDaysPerWeek * defaultYevmiye;
  const biweeklyEarning = workableDaysPerWeek * 2 * defaultYevmiye;

  // Tam ay projeksiyonu: Tüm çalışılabilir günler × varsayılan yevmiye
  const fullMonthProjection = workableDaysInMonth * defaultYevmiye;

  // Ödeme dönemi hesaplaması
  const frequency: YevmiyePaymentFrequency =
    (settings.payment_frequency as YevmiyePaymentFrequency) || 'weekly';
  const rawPayDay = settings.payment_day_of_week;
  const dayOfWeek = rawPayDay != null && !Number.isNaN(Number(rawPayDay)) ? Number(rawPayDay) : 3;
  const { periodStart, periodEnd, periodEarning, periodDaysWorked, nextPaymentDate } =
    calculatePaymentPeriodEarning(
      logsMap,
      frequency,
      dayOfWeek,
      defaultYevmiye,
      baseHours,
      settings,
      referenceDate
    );

  return {
    totalEarned,
    totalDaysWorked,
    weeklyEarning,
    biweeklyEarning,
    deductionsTL,
    netMonthly,
    avgDailyRate,
    paymentPeriodEarning: periodEarning,
    paymentPeriodStart: periodStart,
    paymentPeriodEnd: periodEnd,
    paymentPeriodDaysWorked: periodDaysWorked,
    fullMonthProjection,
    workableDaysInMonth,
    nextPaymentDate
  };
};

/**
 * Ödeme dönemi kazancını hesaplar.
 * Yalnızca takvime giriş yapılan günlerin kazancını toplar.
 */
const calculatePaymentPeriodEarning = (
  logsMap: Record<string, WorkLog>,
  frequency: YevmiyePaymentFrequency,
  dayOfWeek: number,
  defaultYevmiye: number,
  baseHours: number,
  settings: UserSettings,
  referenceDate: Date = new Date()
): {
  periodStart: string;
  periodEnd: string;
  periodEarning: number;
  periodDaysWorked: number;
  nextPaymentDate: string;
} => {
  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);

  if (frequency === 'daily') {
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const log = logsMap[dateStr];
    const earning = calculateDailyEarning(log, today, defaultYevmiye, baseHours, settings);
    const todayStr = formatDateTR(today);
    const nextPay = getNextPaymentDate('daily', dayOfWeek, today, settings.yevmiye_payment_config);
    return {
      periodStart: todayStr,
      periodEnd: todayStr,
      periodEarning: earning,
      periodDaysWorked: earning > 0 ? 1 : 0,
      nextPaymentDate: formatDateTR(nextPay),
    };
  }

  let periodStart: Date;
  let periodEnd: Date;
  let payDate: Date;

  if (frequency === 'monthly_cycle') {
    const win = getMonthlyCycleWindow(today, settings.yevmiye_payment_config);
    periodStart = win.periodStart;
    periodEnd = win.periodEnd;
    payDate = win.payDate;
  } else if (frequency === 'tri_monthly') {
    const win = getTriMonthlyWindow(today, settings.yevmiye_payment_config);
    periodStart = win.periodStart;
    periodEnd = win.periodEnd;
    payDate = win.payDate;
  } else {
    const periodDays = frequency === 'weekly' ? 7 : 14;
    const lastPayDay = new Date(today);
    const diff = (today.getDay() - dayOfWeek + 7) % 7;
    lastPayDay.setDate(today.getDate() - diff);

    periodStart = new Date(lastPayDay);
    periodStart.setDate(lastPayDay.getDate() - periodDays + 1);
    periodEnd = new Date(lastPayDay);
    payDate = getNextPaymentDate(frequency, dayOfWeek, today, settings.yevmiye_payment_config);
  }

  const effectiveEnd = today < periodEnd ? today : periodEnd;

  let periodEarning = 0;
  let periodDaysWorked = 0;

  const cursor = new Date(periodStart);
  while (cursor <= effectiveEnd) {
    const dateStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    const log = logsMap[dateStr];
    const earning = calculateDailyEarning(log, cursor, defaultYevmiye, baseHours, settings);
    if (earning > 0) {
      periodEarning += earning;
      periodDaysWorked++;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return {
    periodStart: formatDateTR(periodStart),
    periodEnd: formatDateTR(periodEnd),
    periodEarning,
    periodDaysWorked,
    nextPaymentDate: formatDateTR(payDate),
  };
};

/** Tarih formatlama yardımcısı: "17 Eyl" gibi kısa Türkçe format */
const formatDateTR = (date: Date): string => {
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
};

/**
 * Sonraki ödeme tarihini hesaplar
 */
export const getNextPaymentDate = (
  frequency: YevmiyePaymentFrequency,
  dayOfWeek: number,
  from: Date = new Date(),
  config?: YevmiyePaymentConfig | null
): Date => {
  const next = new Date(from);
  next.setHours(0, 0, 0, 0);

  if (frequency === 'monthly_cycle') {
    return getMonthlyCycleWindow(next, config).payDate;
  }

  if (frequency === 'tri_monthly') {
    return getTriMonthlyWindow(next, config).payDate;
  }

  if (frequency === 'daily') {
    next.setDate(next.getDate() + 1);
    if (next.getDay() === 0) next.setDate(next.getDate() + 1);
    return next;
  }

  if (frequency === 'weekly' || frequency === 'biweekly') {
    let daysToAdd = (dayOfWeek - next.getDay() + 7) % 7;
    if (daysToAdd === 0) {
      daysToAdd = frequency === 'weekly' ? 7 : 14;
    } else if (frequency === 'biweekly') {
      daysToAdd += 7;
    }
    next.setDate(next.getDate() + daysToAdd);
    return next;
  }

  return next;
};
