import type { HourlyCalcResult } from '../types';
import { TAX_CONSTANTS } from '../constants/taxRates';

/**
 * Aylık net hedeften aylık brüt maaşa dönüşüm (2026 asgari ücret istisnası ve SGK tavanı dahil).
 */
export const netToGrossMonthly = (monthlyNet: number): number => {
  if (!Number.isFinite(monthlyNet) || monthlyNet <= 0) return 0;

  if (monthlyNet <= TAX_CONSTANTS.NET_MIN_WAGE) {
    return monthlyNet / TAX_CONSTANTS.HOURLY_CALC_COEF_2;
  }

  const netAtSgkCeiling =
    TAX_CONSTANTS.SGK_MONTHLY_CEILING * TAX_CONSTANTS.HOURLY_CALC_COEF_1 +
    TAX_CONSTANTS.MIN_WAGE_TOTAL_TAX_EXEMPTION;

  if (monthlyNet <= netAtSgkCeiling) {
    return (monthlyNet - TAX_CONSTANTS.MIN_WAGE_TOTAL_TAX_EXEMPTION) / TAX_CONSTANTS.HOURLY_CALC_COEF_1;
  }

  const fixedSgkUnemp = TAX_CONSTANTS.SGK_MONTHLY_CEILING * (TAX_CONSTANTS.SGK_RATE + TAX_CONSTANTS.UNEMPLOYMENT_RATE);
  return (
    (monthlyNet + fixedSgkUnemp * 0.85 - TAX_CONSTANTS.MIN_WAGE_TOTAL_TAX_EXEMPTION) /
    (1 - TAX_CONSTANTS.INCOME_TAX_TIER_1 - TAX_CONSTANTS.STAMP_TAX_RATE)
  );
};

export const calculateWageFromMonthlyTarget = (val: number, type: 'net' | 'gross', baseHours: number): HourlyCalcResult => {
  if (!Number.isFinite(val) || val <= 0) {
    return { monthlyGross: 0, dailyGross: 0, hourlyGross: 0, overtimeGross: 0 };
  }

  const safeHours = Number.isFinite(baseHours) && baseHours > 0 ? baseHours : 7.5;
  const monthlyGross = type === 'gross' ? val : netToGrossMonthly(val);
  const dailyGross = monthlyGross / 30;
  const hourlyGross = dailyGross / safeHours;
  const overtimeGross = hourlyGross * 1.5;

  return {
    monthlyGross: Number(monthlyGross.toFixed(2)),
    dailyGross: Number(dailyGross.toFixed(2)),
    hourlyGross: Number(hourlyGross.toFixed(2)),
    overtimeGross: Number(overtimeGross.toFixed(2))
  };
};

export const calculateWageFromHourlyTarget = (val: number, type: 'net' | 'gross', baseHours: number): HourlyCalcResult => {
  if (!Number.isFinite(val) || val <= 0) {
    return { monthlyGross: 0, dailyGross: 0, hourlyGross: 0, overtimeGross: 0 };
  }

  const safeHours = Number.isFinite(baseHours) && baseHours > 0 ? baseHours : 7.5;
  let monthlyGross: number;
  let hourlyGross: number;

  if (type === 'gross') {
    hourlyGross = val;
    monthlyGross = hourlyGross * safeHours * 30;
  } else {
    const monthlyNet = val * safeHours * 30;
    monthlyGross = netToGrossMonthly(monthlyNet);
    hourlyGross = (monthlyGross / 30) / safeHours;
  }

  const dailyGross = monthlyGross / 30;
  const overtimeGross = hourlyGross * 1.5;

  return {
    monthlyGross: Number(monthlyGross.toFixed(2)),
    dailyGross: Number(dailyGross.toFixed(2)),
    hourlyGross: Number(hourlyGross.toFixed(2)),
    overtimeGross: Number(overtimeGross.toFixed(2))
  };
};
