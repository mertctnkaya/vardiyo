import type { SeveranceResult, UserSettings } from '../types';
import { TAX_CONSTANTS, getSeveranceCeiling } from '../constants/taxRates';
import { calculateTotalTaxUpTo } from './taxEngine';

export interface SeveranceOptions {
  applyCeiling?: boolean;
  cumulativeTaxBase?: number;
}

export const calculateSeverance = (
  settings: Partial<UserSettings> | null | undefined,
  terminationDate: string,
  payNotice: boolean,
  options?: SeveranceOptions
): SeveranceResult => {
  const appliedCeiling = getSeveranceCeiling(terminationDate);
  const emptyResult: SeveranceResult = {
    yearsWorked: 0,
    severanceGross: 0,
    severanceStampTax: 0,
    severanceNet: 0,
    noticeWeeks: 0,
    noticeGross: 0,
    noticeIncomeTax: 0,
    noticeStampTax: 0,
    noticeNet: 0,
    totalNet: 0,
    isCapped: false,
    appliedCeiling,
    uncappedSeveranceGross: 0,
  };

  if (!settings?.employment_start_date || !terminationDate) {
    return emptyResult;
  }

  const start = new Date(`${settings.employment_start_date}T00:00:00`);
  const end = new Date(`${terminationDate}T00:00:00`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return emptyResult;
  }

  const diffTime = end.getTime() - start.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    return emptyResult;
  }

  const yearsWorked = diffDays / 365.25;
  const monthlyGross = Math.max(0, (Number(settings.daily_wage) || 0) * 30);

  const shouldCap = options?.applyCeiling !== false;
  const effectiveMonthlyGross = shouldCap ? Math.min(monthlyGross, appliedCeiling) : monthlyGross;
  const isCapped = shouldCap && monthlyGross > appliedCeiling && yearsWorked >= 1;

  const uncappedSeveranceGross = yearsWorked >= 1 ? yearsWorked * monthlyGross : 0;
  const severanceGross = yearsWorked >= 1 ? yearsWorked * effectiveMonthlyGross : 0;
  const severanceStampTax = severanceGross * TAX_CONSTANTS.STAMP_TAX_RATE;
  const severanceNet = Math.max(0, severanceGross - severanceStampTax);

  let noticeWeeks: number;
  if (yearsWorked < 0.5) noticeWeeks = 2;
  else if (yearsWorked < 1.5) noticeWeeks = 4;
  else if (yearsWorked < 3) noticeWeeks = 6;
  else noticeWeeks = 8;

  const noticeGross = payNotice ? (monthlyGross / 30) * 7 * noticeWeeks : 0;
  const safeCumulative = Math.max(0, Number(options?.cumulativeTaxBase) || 0);
  const noticeIncomeTax = noticeGross > 0
    ? Math.max(0, calculateTotalTaxUpTo(safeCumulative + noticeGross) - calculateTotalTaxUpTo(safeCumulative))
    : 0;
  const noticeStampTax = noticeGross * TAX_CONSTANTS.STAMP_TAX_RATE;
  const noticeNet = Math.max(0, noticeGross - noticeIncomeTax - noticeStampTax);

  const totalNet = severanceNet + noticeNet;

  return {
    yearsWorked,
    severanceGross,
    severanceStampTax,
    severanceNet,
    noticeWeeks,
    noticeGross,
    noticeIncomeTax,
    noticeStampTax,
    noticeNet,
    totalNet,
    isCapped,
    appliedCeiling,
    uncappedSeveranceGross,
  };
};
