import { TAX_CONSTANTS } from '../constants/taxRates';
import { netToGrossMonthly } from './hourlyEngine';

export interface UnemploymentResult {
  netAllowance: string;
  stampDuty: string;
  grossAllowance: string;
  duration: number;
  totalPayment: string;
  estimatedGross: string;
  isMaxCapped: boolean;
}

export const calculateUnemploymentPay = (params: {
  salary: number;
  salaryType: 'net' | 'gross';
  premiumDays: 600 | 900 | 1080;
}): UnemploymentResult => {
  const gross = params.salaryType === 'net' ? netToGrossMonthly(params.salary) : params.salary;
  const rawAllowance = gross * 0.40;
  const maxLimit = TAX_CONSTANTS.GROSS_MIN_WAGE * 0.80;
  const isMaxCapped = rawAllowance >= maxLimit;
  const calculatedAllowance = Math.min(rawAllowance, maxLimit);

  const stampDuty = calculatedAllowance * TAX_CONSTANTS.STAMP_TAX_RATE;
  const netAllowance = calculatedAllowance - stampDuty;

  const duration = params.premiumDays === 1080 ? 10 : params.premiumDays === 900 ? 8 : 6;

  return {
    netAllowance: netAllowance.toFixed(2),
    stampDuty: stampDuty.toFixed(2),
    grossAllowance: calculatedAllowance.toFixed(2),
    duration,
    totalPayment: (netAllowance * duration).toFixed(2),
    estimatedGross: gross.toFixed(2),
    isMaxCapped,
  };
};

export type ShortWorkResult =
  | {
      type: 'kisa';
      netAllowance: string;
      stampDuty: string;
      maxCapped: boolean;
    }
  | {
      type: 'yarim';
      employerGross: string;
      iskurNet: string;
    };

export const calculateShortWorkPay = (params: {
  grossSalary: number;
  workType: 'kisa' | 'yarim';
}): ShortWorkResult => {
  if (params.workType === 'kisa') {
    const rawAllowance = params.grossSalary * 0.60;
    const maxLimit = TAX_CONSTANTS.GROSS_MIN_WAGE * 1.50;
    const maxCapped = rawAllowance >= maxLimit;
    const allowance = Math.min(rawAllowance, maxLimit);
    const stampDuty = allowance * TAX_CONSTANTS.STAMP_TAX_RATE;

    return {
      type: 'kisa',
      netAllowance: (allowance - stampDuty).toFixed(2),
      stampDuty: stampDuty.toFixed(2),
      maxCapped,
    };
  }

  const employerHalfGross = params.grossSalary / 2;
  const iskurHalfGross = TAX_CONSTANTS.GROSS_MIN_WAGE / 2;
  const iskurStampDuty = iskurHalfGross * TAX_CONSTANTS.STAMP_TAX_RATE;
  const iskurNet = iskurHalfGross - iskurStampDuty;

  return {
    type: 'yarim',
    employerGross: employerHalfGross.toFixed(2),
    iskurNet: iskurNet.toFixed(2),
  };
};

export interface MaternityLeaveResult {
  totalAllowance: string;
  startDate: string;
  endDate: string;
  lactationEnd: string;
  isSgkCapped: boolean;
}

export const calculateMaternityLeave = (params: {
  grossSalary: number;
  birthDate: string;
}): MaternityLeaveResult => {
  const date = new Date(params.birthDate);
  const totalDays = 112;
  const isSgkCapped = params.grossSalary > TAX_CONSTANTS.SGK_MONTHLY_CEILING;
  const cappedGross = Math.min(params.grossSalary, TAX_CONSTANTS.SGK_MONTHLY_CEILING);
  const dailyGross = cappedGross / 30;
  const totalAllowance = dailyGross * (2 / 3) * totalDays;

  const startDate = new Date(date);
  startDate.setDate(startDate.getDate() - 8 * 7);

  const endDate = new Date(date);
  endDate.setDate(endDate.getDate() + 8 * 7);

  const lactationEnd = new Date(date);
  lactationEnd.setFullYear(lactationEnd.getFullYear() + 1);

  const formatDate = (d: Date) =>
    d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });

  return {
    totalAllowance: totalAllowance.toFixed(2),
    startDate: formatDate(startDate),
    endDate: formatDate(endDate),
    lactationEnd: formatDate(lactationEnd),
    isSgkCapped,
  };
};

export interface ReportPayResult {
  dailyGross?: string;
  paidDays?: number;
  unpaidDays?: number;
  sgkPayment?: string;
  isSgkCapped?: boolean;
  error: string | null;
}

export const calculateReportPay = (params: {
  grossSalary: number;
  reportDays: number;
  treatmentType: 'ayakta' | 'yatarak';
}): ReportPayResult => {
  const days = Math.floor(params.reportDays);
  if (days < 3) {
    return {
      error:
        'SGK, 3 günden az (1 veya 2 günlük) raporlar için işgöremezlik ödeneği yatırmaz. Bu günlerin ücreti işveren insiyatifindedir.',
    };
  }

  const isSgkCapped = params.grossSalary > TAX_CONSTANTS.SGK_MONTHLY_CEILING;
  const cappedGross = Math.min(params.grossSalary, TAX_CONSTANTS.SGK_MONTHLY_CEILING);
  const dailyGross = cappedGross / 30;
  const paidDays = days - 2;
  const rate = params.treatmentType === 'ayakta' ? 2 / 3 : 1 / 2;
  const sgkPayment = dailyGross * rate * paidDays;

  return {
    dailyGross: dailyGross.toFixed(2),
    paidDays,
    unpaidDays: 2,
    sgkPayment: sgkPayment.toFixed(2),
    isSgkCapped,
    error: null,
  };
};

export interface RaiseSimulationResult {
  base: string;
  newSalary: string;
  raiseAmount: string;
  effectivePercent: string;
}

export const calculateRaiseSimulation = (params: {
  currentSalary: number;
  raiseType: 'percent' | 'flat';
  raiseValue: number;
}): RaiseSimulationResult => {
  const raiseAmount =
    params.raiseType === 'percent'
      ? params.currentSalary * (params.raiseValue / 100)
      : params.raiseValue;
  const newSalary = params.currentSalary + raiseAmount;
  const effectivePercent = params.currentSalary > 0 ? ((raiseAmount / params.currentSalary) * 100).toFixed(1) : '0.0';

  return {
    base: params.currentSalary.toFixed(2),
    newSalary: newSalary.toFixed(2),
    raiseAmount: raiseAmount.toFixed(2),
    effectivePercent,
  };
};

export interface AnnualLeaveRightsResult {
  yearsWorked: number;
  earnedLeave: number;
  nextLeaveDate: Date;
  nextLeaveDays: number;
  totalUsedLeave: number;
  remainingLeave: number;
}

/**
 * 4857 sayılı İş Kanunu Md. 53 uyarınca yıllık ücretli izin hak edişi:
 * 1-5 yıl (dahil): 14 gün
 * 6-14 yıl: 20 gün
 * 15 yıl ve üzeri: 26 gün
 */
export const calculateAnnualLeaveRights = (params: {
  employmentStartDate: string;
  pastUsedLeave?: number;
  calendarUsedLeave?: number;
  referenceDate?: Date;
}): AnnualLeaveRightsResult => {
  const start = new Date(`${params.employmentStartDate}T00:00:00`);
  const today = params.referenceDate ? new Date(params.referenceDate) : new Date();
  const rawYears = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 365.25));
  const yearsWorked = Math.max(0, Number.isFinite(rawYears) ? rawYears : 0);

  let earnedLeave = 0;
  for (let i = 1; i <= yearsWorked; i++) {
    if (i <= 5) earnedLeave += 14;
    else if (i < 15) earnedLeave += 20;
    else earnedLeave += 26;
  }

  const nextLeaveDate = new Date(start);
  nextLeaveDate.setFullYear(start.getFullYear() + yearsWorked + 1);
  const nextLeaveDays = yearsWorked + 1 <= 5 ? 14 : yearsWorked + 1 < 15 ? 20 : 26;

  const pastUsed = Math.max(0, Number(params.pastUsedLeave) || 0);
  const calendarUsed = Math.max(0, Number(params.calendarUsedLeave) || 0);
  const totalUsedLeave = pastUsed + calendarUsed;
  const remainingLeave = earnedLeave - totalUsedLeave;

  return {
    yearsWorked,
    earnedLeave,
    nextLeaveDate,
    nextLeaveDays,
    totalUsedLeave,
    remainingLeave,
  };
};
