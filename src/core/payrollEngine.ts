import { TAX_CONSTANTS } from '../constants/taxRates';
import type { UserSettings, WorkLog } from '../types';
import {
  calculateProgressiveIncomeTax,
  calculateSgkDeductions,
  type TaxBracketBreakdownItem,
} from './taxEngine';

export const calculateNightHours = (startTimeStr: string, durationHours: number): number => {
  if (!startTimeStr || durationHours <= 0) return 0;
  const [h, m] = startTimeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;

  let nightMins = 0;
  const currentMin = h * 60 + m;

  for (let i = 0; i < durationHours * 60; i++) {
    const minOfDay = (currentMin + i) % (24 * 60);
    if (minOfDay >= 1320 || minOfDay < 360) {
      nightMins++;
    }
  }
  return nightMins / 60;
};

export const generatePayrollData = (
  settings: Partial<UserSettings> | null | undefined,
  fetchedLogs: Array<Partial<WorkLog>>,
  payrollDate: Date,
  besDeduction: string,
  otherDeductions: string,
  cumulativeTaxBaseBeforeMonth: number = 0,
  referenceDate: Date = new Date()
) => {
  const defaultData = {
    baseGrossInfo: { daily: 0, hourly: 0 },
    incomes: { baseMonth: 0, overtime: 0, nightBonus: 0, holidayWork: 0, totalGrossHakedis: 0, extra: 0 },
    deductionsGross: { absent: 0, late: 0, totalGrossKesinti: 0 },
    newGrossMatrah: 0,
    taxes: { sgk: 0, unemployment: 0, incomeTax: 0, stampTax: 0, totalYasalKesinti: 0 },
    netMaaş: 0,
    netKesintiler: { bes: 0, other: 0, total: 0 },
    hesabaYatanNet: 0,
    calculatedNightHours: 0,
    stats: {
      payrollDays: 0,
      activeDays: 0,
      passedDays: 0,
      absentDays: 0,
      lateHours: 0,
      overtimeHours: 0,
      weekdayOvertimeHours: 0,
      firstOffDayOvertimeHours: 0,
      secondOffDayOvertimeHours: 0,
      holidayWorkDays: 0,
      annualLeaveDays: 0,
    },
    taxBase: 0,
    cumulativeTaxBase: 0,
    previousCumulativeBase: 0,
    taxBracketLabel: '%15',
    isBracketCrossed: false,
    isSgkCapped: false,
    bracketBreakdown: [] as TaxBracketBreakdownItem[],
  };

  if (!settings) return defaultData;

  const year = payrollDate.getFullYear();
  const month = payrollDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const logsMap: Record<string, Partial<WorkLog>> = {};
  fetchedLogs.forEach(log => {
    if (log.log_date) logsMap[log.log_date] = log;
  });

  const dailyGross = Math.max(0, Number(settings.daily_wage) || 0);
  const rawBaseHours = Number(settings.base_work_hours);
  const baseWorkHours = Number.isFinite(rawBaseHours) && rawBaseHours > 0 ? rawBaseHours : 7.5;
  const hourlyGross = dailyGross / baseWorkHours;

  const nightBonusPercent = Math.max(0, Number(settings.night_bonus_percent) || 0);
  const hourlyNightBonus = hourlyGross * (nightBonusPercent / 100);
  const holidayMultiplier = Number(settings.holiday_multiplier) || 2;

  let employmentStart: Date | null = null;
  if (settings.employment_start_date) {
    const [eYear, eMonth, eDay] = settings.employment_start_date.split('-').map(Number);
    if (eYear && eMonth && eDay) {
      employmentStart = new Date(eYear, eMonth - 1, eDay);
    }
  }

  let epochDate: Date;
  if (settings.shift_epoch_date) {
    const [epYear, epMonth, epDay] = settings.shift_epoch_date.split('-').map(Number);
    epochDate = new Date(epYear, epMonth - 1, epDay);
  } else {
    // Varsayılan referans Pazartesi: yılın ilk Pazartesi günü
    const jan1 = new Date(year, 0, 1);
    const jan1Day = jan1.getDay();
    const offsetToMon = jan1Day === 1 ? 0 : jan1Day === 0 ? 1 : 8 - jan1Day;
    epochDate = new Date(year, 0, 1 + offsetToMon);
  }
  epochDate.setHours(0, 0, 0, 0);

  const workType = settings.work_type || '3-shift';
  const shiftStartTime = settings.shift_start_time || '08:00';
  const MS_PER_WEEK = 1000 * 60 * 60 * 24 * 7;

  const stats = {
    payrollDays: 30,
    activeDays: 0,
    passedDays: 0,
    absentDays: 0,
    lateHours: 0,
    overtimeHours: 0,
    weekdayOvertimeHours: 0,
    firstOffDayOvertimeHours: 0,
    secondOffDayOvertimeHours: 0,
    holidayWorkDays: 0,
    annualLeaveDays: 0,
  };
  let calculatedNightHours = 0;

  const actualToday = new Date(referenceDate);
  actualToday.setHours(0, 0, 0, 0);

  const restDays = Array.isArray(settings.rest_days) && settings.rest_days.length > 0
    ? settings.rest_days.map(Number)
    : [0];
  const sortedRestDays = [...restDays].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
  const lastRestIdx = sortedRestDays.length - 1;

  for (let i = 1; i <= daysInMonth; i++) {
    const currentDate = new Date(year, month, i);
    if (employmentStart && currentDate < employmentStart) continue;

    stats.activeDays++;
    if (currentDate <= actualToday) stats.passedDays++;

    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
    const log = logsMap[dateKey];

    const dayOfWeek = currentDate.getDay();
    let isFirstOffDay = false;
    let isSecondOffDay = false;

    if (sortedRestDays.length >= 2 && dayOfWeek === sortedRestDays[lastRestIdx]) {
      isSecondOffDay = true;
    } else if (sortedRestDays.length >= 2 && sortedRestDays.includes(dayOfWeek)) {
      isFirstOffDay = true;
    } else if (sortedRestDays.length === 1 && dayOfWeek === sortedRestDays[0]) {
      isSecondOffDay = true;
    }
    const isOffDay = isFirstOffDay || isSecondOffDay;

    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(currentDate);
    monday.setDate(currentDate.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);
    const diffMs = monday.getTime() - epochDate.getTime();
    const deltaWeeks = Math.round(diffMs / MS_PER_WEEK);

    let currentShiftStart = shiftStartTime;
    const shiftPhysicalDuration = workType === '3-shift' ? 8 : (Number(settings.shift_duration) || 12);

    if (workType === '3-shift') {
      const shiftIndex = ((deltaWeeks % 3) + 3) % 3;
      const [sh, sm] = shiftStartTime.split(':').map(Number);
      if (shiftIndex === 1) currentShiftStart = `${String((sh + 16) % 24).padStart(2, '0')}:${String(sm).padStart(2, '0')}`;
      else if (shiftIndex === 2) currentShiftStart = `${String((sh + 8) % 24).padStart(2, '0')}:${String(sm).padStart(2, '0')}`;
    } else if (workType === '2-shift') {
      const shiftIndex = ((deltaWeeks % 2) + 2) % 2;
      const [sh, sm] = shiftStartTime.split(':').map(Number);
      if (shiftIndex === 1) currentShiftStart = `${String((sh + 12) % 24).padStart(2, '0')}:${String(sm).padStart(2, '0')}`;
    }

    const processNightHours = () => {
      calculatedNightHours += calculateNightHours(currentShiftStart, shiftPhysicalDuration);
    };

    if (log) {
      if (log.status === 'absent') {
        stats.absentDays++;
      } else if (log.status === 'late' || log.status === 'partial_leave') {
        stats.lateHours += Number(log.hours) || 0;
        if (!isOffDay) processNightHours();
      } else if (log.status === 'overtime') {
        const h = Number(log.hours) || 0;
        stats.overtimeHours += h;
        if (isFirstOffDay) stats.firstOffDayOvertimeHours += h;
        else if (isSecondOffDay) stats.secondOffDayOvertimeHours += h;
        else stats.weekdayOvertimeHours += h;

        if (!isOffDay) processNightHours();
      } else if (log.status === 'holiday_work') {
        stats.holidayWorkDays++;
        if (!isOffDay) processNightHours();
      } else if (log.status === 'annual_leave') {
        stats.annualLeaveDays++;
      } else if (log.status === 'normal') {
        if (!isOffDay) processNightHours();
      }
    } else {
      if (currentDate <= actualToday && !isOffDay) {
        processNightHours();
      }
    }
  }

  const isPastMonth =
    year < actualToday.getFullYear() ||
    (year === actualToday.getFullYear() && month < actualToday.getMonth());

  let basePayrollDays: number;
  if (isPastMonth) {
    basePayrollDays = stats.activeDays === daysInMonth ? 30 : Math.min(30, stats.activeDays);
  } else if (stats.passedDays === daysInMonth && stats.activeDays === daysInMonth) {
    basePayrollDays = 30;
  } else {
    basePayrollDays = Math.min(30, stats.passedDays);
  }

  const satMult = Number(settings.saturday_multiplier) || 1.5;
  const sunMult = Number(settings.weekend_multiplier) || 2.0;

  const baseGrossPay = basePayrollDays * dailyGross;
  const overtimeGrossPay =
    stats.weekdayOvertimeHours * hourlyGross * 1.5 +
    stats.firstOffDayOvertimeHours * hourlyGross * satMult +
    stats.secondOffDayOvertimeHours * hourlyGross * sunMult;
  const holidayWorkGrossPay = stats.holidayWorkDays * dailyGross * holidayMultiplier;
  const nightBonusGrossPay = calculatedNightHours * hourlyNightBonus;

  const totalGrossHakedis = baseGrossPay + overtimeGrossPay + holidayWorkGrossPay + nightBonusGrossPay;
  const absentDeductionGross = stats.absentDays * dailyGross;
  const lateDeductionGross = stats.lateHours * hourlyGross;
  const totalGrossKesinti = absentDeductionGross + lateDeductionGross;
  const newGrossMatrah = Math.max(0, totalGrossHakedis - totalGrossKesinti);

  const sgkResult = calculateSgkDeductions(newGrossMatrah);
  const sgkCut = sgkResult.sgk;
  const unempCut = sgkResult.unemployment;
  const taxBase = Math.max(0, newGrossMatrah - sgkCut - unempCut);

  // Dinamik Kümülatif Vergi Matrahı ve Dilim Geçiş Motoru
  const taxCalcResult = calculateProgressiveIncomeTax({
    previousCumulativeBase: cumulativeTaxBaseBeforeMonth,
    currentMonthBase: taxBase,
    monthIndex: month,
  });

  const incomeTaxFinal = taxCalcResult.taxFinal;
  const stampTaxRaw = newGrossMatrah * TAX_CONSTANTS.STAMP_TAX_RATE;
  const stampTaxFinal = newGrossMatrah > 0
    ? Math.max(0, stampTaxRaw - TAX_CONSTANTS.MIN_WAGE_DV_EXEMPTION)
    : 0;

  const totalYasalKesinti = sgkCut + unempCut + incomeTaxFinal + stampTaxFinal;
  const netMaaş = Math.max(0, newGrossMatrah - totalYasalKesinti);

  const bes = Math.max(0, Number(besDeduction) || 0);
  const others = Math.max(0, Number(otherDeductions) || 0);
  const hesabaYatanNet = Math.max(0, netMaaş - bes - others);

  return {
    baseGrossInfo: { daily: dailyGross, hourly: hourlyGross },
    incomes: {
      baseMonth: baseGrossPay,
      overtime: overtimeGrossPay,
      nightBonus: nightBonusGrossPay,
      holidayWork: holidayWorkGrossPay,
      totalGrossHakedis,
      extra: 0,
    },
    deductionsGross: { absent: absentDeductionGross, late: lateDeductionGross, totalGrossKesinti },
    newGrossMatrah,
    taxes: {
      sgk: sgkCut,
      unemployment: unempCut,
      incomeTax: incomeTaxFinal,
      stampTax: stampTaxFinal,
      totalYasalKesinti,
    },
    netMaaş,
    netKesintiler: { bes, other: others, total: bes + others },
    hesabaYatanNet,
    calculatedNightHours,
    stats: { ...stats, payrollDays: basePayrollDays },
    taxBase,
    cumulativeTaxBase: taxCalcResult.newCumulativeBase,
    previousCumulativeBase: taxCalcResult.previousCumulativeBase,
    taxBracketLabel: taxCalcResult.activeBracketLabel,
    isBracketCrossed: taxCalcResult.isBracketCrossed,
    isSgkCapped: sgkResult.isCapped,
    bracketBreakdown: taxCalcResult.breakdown,
  };
};
