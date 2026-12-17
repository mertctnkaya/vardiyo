import { TAX_BRACKETS, MONTHLY_MIN_WAGE_GV_EXEMPTIONS, TAX_CONSTANTS, type TaxBracket } from '../constants/taxRates';
import type { UserSettings, WorkLog } from '../types';

export interface TaxCalculationParams {
  previousCumulativeBase: number;
  currentMonthBase: number;
  monthIndex: number; // 0: Ocak, ..., 11: Aralık
}

export interface TaxBracketBreakdownItem {
  bracketRate: number; // örn: 0.15
  portionAmount: number; // örn: 20000
  taxAmount: number; // örn: 3000
}

export interface CumulativeTaxResult {
  taxBase: number;                    // Bu ayın saf vergi matrahı
  previousCumulativeBase: number;     // Önceki aylardan devreden kümülatif matrah
  newCumulativeBase: number;          // Bu ay sonu yeni kümülatif matrah
  taxRaw: number;                     // İstisna öncesi hesaplanan brüt gelir vergisi
  exemption: number;                  // Asgari ücret vergi istisnası
  taxFinal: number;                   // Net maaştan kesilecek nihai gelir vergisi
  effectiveRate: number;              // Efektif vergi oranı (%)
  activeBracketLabel: string;         // Örn: "%15", "%20", "%15 -> %20 (Dilim Geçişi)"
  isBracketCrossed: boolean;          // Bu ay dilim atlandı mı?
  breakdown: TaxBracketBreakdownItem[]; // Parçalı vergi hesabı detayı
}

/**
 * 0'dan x kümülatif matrahına kadar olan toplam kümülatif gelir vergisini hesaplar.
 */
export const calculateTotalTaxUpTo = (cumulativeAmount: number, brackets: TaxBracket[] = TAX_BRACKETS): number => {
  if (cumulativeAmount <= 0) return 0;
  
  let totalTax = 0;
  let lowerLimit = 0;

  for (const bracket of brackets) {
    if (cumulativeAmount <= lowerLimit) break;

    const taxableChunk = Math.min(cumulativeAmount, bracket.limit) - lowerLimit;
    if (taxableChunk > 0) {
      totalTax += taxableChunk * bracket.rate;
    }

    if (cumulativeAmount <= bracket.limit) {
      break;
    }
    lowerLimit = bracket.limit;
  }

  return totalTax;
};

/**
 * Kümülatif Gelir Vergisi Matrahı Dilim ve İstisna Motoru
 * Türk Vergi Mevzuatı (GVK 103 ve 23/18) uyarınca parçalı dilim ve asgari ücret istisnası işletir.
 */
export const calculateProgressiveIncomeTax = ({
  previousCumulativeBase,
  currentMonthBase,
  monthIndex
}: TaxCalculationParams): CumulativeTaxResult => {
  const safePrev = Math.max(0, Number(previousCumulativeBase) || 0);
  const safeBase = Math.max(0, Number(currentMonthBase) || 0);
  const newCumulative = safePrev + safeBase;

  if (safeBase <= 0) {
    return {
      taxBase: 0,
      previousCumulativeBase: safePrev,
      newCumulativeBase: safePrev,
      taxRaw: 0,
      exemption: 0,
      taxFinal: 0,
      effectiveRate: 0,
      activeBracketLabel: '%15',
      isBracketCrossed: false,
      breakdown: []
    };
  }

  // 1. Dilim bazlı parçalı hesaplama ve döküm
  const breakdown: TaxBracketBreakdownItem[] = [];
  let lowerLimit = 0;
  let initialBracketRate: number | null = null;
  let finalBracketRate: number | null = null;

  for (const bracket of TAX_BRACKETS) {
    const chunkStart = Math.max(safePrev, lowerLimit);
    const chunkEnd = Math.min(newCumulative, bracket.limit);

    if (chunkEnd > chunkStart) {
      const portion = chunkEnd - chunkStart;
      const tax = portion * bracket.rate;
      breakdown.push({
        bracketRate: bracket.rate,
        portionAmount: portion,
        taxAmount: tax
      });

      if (initialBracketRate === null) initialBracketRate = bracket.rate;
      finalBracketRate = bracket.rate;
    }

    if (newCumulative <= bracket.limit) {
      break;
    }
    lowerLimit = bracket.limit;
  }

  // 2. Ham Vergi Tutarı
  const taxRaw = breakdown.reduce((sum, item) => sum + item.taxAmount, 0);

  // 3. Dilim etiketi ve geçiş durumu
  const isBracketCrossed = breakdown.length > 1;
  let activeBracketLabel = '%15';
  if (breakdown.length === 1 && finalBracketRate !== null) {
    activeBracketLabel = `%${Math.round(finalBracketRate * 100)}`;
  } else if (breakdown.length > 1 && initialBracketRate !== null && finalBracketRate !== null) {
    activeBracketLabel = `%${Math.round(initialBracketRate * 100)} → %${Math.round(finalBracketRate * 100)} (Geçiş)`;
  }

  // 4. Asgari Ücret Vergi İstisnası Mahsubu (GVK 23/18)
  const safeMonth = Math.min(11, Math.max(0, monthIndex));
  const rawExemption = MONTHLY_MIN_WAGE_GV_EXEMPTIONS[safeMonth] ?? TAX_CONSTANTS.MIN_WAGE_GV_EXEMPTION;
  
  // İstisna tutarı ham vergiden fazla olamaz (vergi eksiye düşemez)
  const taxFinal = Math.max(0, taxRaw - rawExemption);
  const actualExemptionApplied = Math.min(taxRaw, rawExemption);

  // 5. Efektif vergi oranı
  const effectiveRate = safeBase > 0 ? (taxFinal / safeBase) * 100 : 0;

  return {
    taxBase: safeBase,
    previousCumulativeBase: safePrev,
    newCumulativeBase: newCumulative,
    taxRaw,
    exemption: actualExemptionApplied,
    taxFinal,
    effectiveRate: Number(effectiveRate.toFixed(2)),
    activeBracketLabel,
    isBracketCrossed,
    breakdown
  };
};

export interface SgkDeductionResult {
  sgkBase: number;
  sgk: number;
  unemployment: number;
  isCapped: boolean;
}

/**
 * 5510 sayılı Kanun m.82 (2026: 9 kat tavan) uyarınca SGK ve İşsizlik primlerini hesaplar.
 */
export const calculateSgkDeductions = (grossAmount: number): SgkDeductionResult => {
  const safeGross = Math.max(0, Number(grossAmount) || 0);
  const sgkBase = Math.min(safeGross, TAX_CONSTANTS.SGK_MONTHLY_CEILING);
  const isCapped = safeGross > TAX_CONSTANTS.SGK_MONTHLY_CEILING;

  return {
    sgkBase,
    sgk: sgkBase * TAX_CONSTANTS.SGK_RATE,
    unemployment: sgkBase * TAX_CONSTANTS.UNEMPLOYMENT_RATE,
    isCapped,
  };
};

/**
 * Kullanıcının seçili aydan önceki aylardaki kümülatif vergi matrahını hesaplar.
 * settings.starting_tax_base varsa üzerine ekler ve starting_tax_base_month'tan itibaren biriktirir.
 * Geçmiş ayların takvim puantajından veya aylık standart brütünden (30 gün) matrah türetir.
 */
export const estimatePriorMonthsTaxBase = (
  settings: Partial<UserSettings> | null | undefined,
  year: number,
  currentMonthIndex: number, // 0: Ocak, 1: Şubat...
  priorLogs: Array<Partial<WorkLog>> = []
): number => {
  const startingOverride = Math.max(0, Number(settings?.starting_tax_base) || 0);
  if (currentMonthIndex <= 0) {
    return startingOverride;
  }

  const dailyGross = Math.max(0, Number(settings?.daily_wage) || 0);
  const rawBaseHours = Number(settings?.base_work_hours);
  const baseWorkHours = Number.isFinite(rawBaseHours) && rawBaseHours > 0 ? rawBaseHours : 7.5;
  const hourlyGross = dailyGross / baseWorkHours;
  const holidayMultiplier = Number(settings?.holiday_multiplier) || 2;
  const satMult = Number(settings?.saturday_multiplier) || 1.5;
  const sunMult = Number(settings?.weekend_multiplier) || 2.0;

  const restDays = Array.isArray(settings?.rest_days) && settings.rest_days.length > 0
    ? settings.rest_days.map(Number)
    : [0];
  const sortedRestDays = [...restDays].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
  const lastRestIdx = sortedRestDays.length - 1;

  let accumulatedBase = startingOverride;

  const logsByMonth: Record<number, Array<Partial<WorkLog>>> = {};
  priorLogs.forEach(log => {
    if (!log.log_date) return;
    const [lY, lM] = log.log_date.split('-').map(Number);
    if (lY === year && lM - 1 < currentMonthIndex) {
      const mIdx = lM - 1;
      if (!logsByMonth[mIdx]) logsByMonth[mIdx] = [];
      logsByMonth[mIdx].push(log);
    }
  });

  const empDateStr = settings?.employment_start_date;
  let empMonthIndex = 0;
  let empStartDay = 1;
  if (empDateStr) {
    const [eY, eM, eD] = empDateStr.split('-').map(Number);
    if (eY === year) {
      empMonthIndex = Math.max(0, eM - 1);
      empStartDay = Math.max(1, Math.min(30, eD || 1));
    } else if (eY > year) {
      return startingOverride;
    }
  }

  const startingMonthIndex =
    startingOverride > 0 && settings?.starting_tax_base_month
      ? Math.min(currentMonthIndex, Math.max(0, Number(settings.starting_tax_base_month) - 1))
      : 0;

  const loopStartMonth = Math.max(empMonthIndex, startingMonthIndex);

  for (let m = loopStartMonth; m < currentMonthIndex; m++) {
    const isStartMonth = empDateStr && m === empMonthIndex && empStartDay > 1;
    const activeDays = isStartMonth ? Math.max(1, 30 - empStartDay + 1) : 30;
    const monthBaseGross = dailyGross * activeDays;
    const monthLogs = logsByMonth[m];

    let monthGross = monthBaseGross;

    if (monthLogs && monthLogs.length > 0) {
      let absentDays = 0;
      let lateHours = 0;
      let overtimePay = 0;
      let holidayWorkDays = 0;

      monthLogs.forEach(l => {
        if (l.status === 'absent') {
          absentDays++;
        } else if (l.status === 'late' || l.status === 'partial_leave') {
          lateHours += Number(l.hours) || 0;
        } else if (l.status === 'holiday_work') {
          holidayWorkDays++;
        } else if (l.status === 'overtime') {
          const h = Number(l.hours) || 0;
          let mult = 1.5;
          if (l.log_date) {
            const [ly, lm, ld] = l.log_date.split('-').map(Number);
            const dayOfWeek = new Date(ly, lm - 1, ld).getDay();
            if (sortedRestDays.length >= 2 && dayOfWeek === sortedRestDays[lastRestIdx]) {
              mult = sunMult;
            } else if (sortedRestDays.length >= 2 && sortedRestDays.includes(dayOfWeek)) {
              mult = satMult;
            } else if (sortedRestDays.length === 1 && dayOfWeek === sortedRestDays[0]) {
              mult = sunMult;
            }
          }
          overtimePay += h * hourlyGross * mult;
        }
      });

      const deductions = (absentDays * dailyGross) + (lateHours * hourlyGross);
      const holidayPay = holidayWorkDays * dailyGross * holidayMultiplier;
      monthGross = Math.max(0, monthBaseGross - deductions + overtimePay + holidayPay);
    }

    const sgkRes = calculateSgkDeductions(monthGross);
    accumulatedBase += Math.max(0, monthGross - sgkRes.sgk - sgkRes.unemployment);
  }

  return Math.round(accumulatedBase * 100) / 100;
};
