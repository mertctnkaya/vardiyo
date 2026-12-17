import { describe, it, expect } from 'vitest';
import {
  calculateUnemploymentPay,
  calculateShortWorkPay,
  calculateMaternityLeave,
  calculateReportPay,
  calculateRaiseSimulation,
  calculateAnnualLeaveRights,
} from '../laborCalculators';
import { TAX_CONSTANTS } from '../../constants/taxRates';
import { getTurkishHoliday, isTurkishHoliday } from '../../constants/holidays';

describe('laborCalculators & Turkish holidays', () => {
  it('caps unemployment allowance at 80% of 2026 gross minimum wage', () => {
    const res = calculateUnemploymentPay({ salary: 100000, salaryType: 'gross', premiumDays: 1080 });
    const expectedGrossCap = TAX_CONSTANTS.GROSS_MIN_WAGE * 0.8;
    expect(res.isMaxCapped).toBe(true);
    expect(Number(res.grossAllowance)).toBeCloseTo(expectedGrossCap, 2);
    expect(res.duration).toBe(10);
  });

  it('caps short work allowance at 150% of 2026 gross minimum wage', () => {
    const res = calculateShortWorkPay({ grossSalary: 120000, workType: 'kisa' });
    expect(res.type).toBe('kisa');
    if (res.type === 'kisa') {
      const cap = TAX_CONSTANTS.GROSS_MIN_WAGE * 1.5;
      expect(res.maxCapped).toBe(true);
      expect(Number(res.netAllowance)).toBeCloseTo(cap * (1 - TAX_CONSTANTS.STAMP_TAX_RATE), 2);
    }
  });

  it('caps maternity and report pay at 2026 SGK monthly ceiling (297,270 TL)', () => {
    const mat = calculateMaternityLeave({ grossSalary: 400000, birthDate: '2026-10-01' });
    expect(mat.isSgkCapped).toBe(true);
    expect(Number(mat.totalAllowance)).toBeCloseTo((297270 / 30) * (2 / 3) * 112, 1);

    const repShort = calculateReportPay({ grossSalary: 40000, reportDays: 2, treatmentType: 'ayakta' });
    expect(repShort.error).toBeTruthy();

    const repHigh = calculateReportPay({ grossSalary: 400000, reportDays: 5, treatmentType: 'yatarak' });
    expect(repHigh.error).toBeNull();
    expect(repHigh.isSgkCapped).toBe(true);
    expect(repHigh.paidDays).toBe(3);
    expect(Number(repHigh.sgkPayment)).toBeCloseTo((297270 / 30) * 0.5 * 3, 2);
  });

  it('computes raise simulation and annual leave tiers (4857 m.53)', () => {
    const raise = calculateRaiseSimulation({ currentSalary: 40000, raiseType: 'percent', raiseValue: 25 });
    expect(raise.newSalary).toBe('50000.00');
    expect(raise.effectivePercent).toBe('25.0');

    const leave6Y = calculateAnnualLeaveRights({
      employmentStartDate: '2020-01-01',
      pastUsedLeave: 10,
      calendarUsedLeave: 4,
      referenceDate: new Date(2026, 5, 1),
    });
    expect(leave6Y.yearsWorked).toBe(6);
    expect(leave6Y.earnedLeave).toBe(5 * 14 + 20);
    expect(leave6Y.remainingLeave).toBe(76);
  });

  it('resolves both 2026 and 2027 Turkish official holidays', () => {
    expect(isTurkishHoliday('2026-10-29')).toBe(true);
    expect(getTurkishHoliday('2027-03-09')).toContain('Ramazan Bayramı');
    expect(getTurkishHoliday('2027-05-19')).toContain('19 Mayıs');
    expect(isTurkishHoliday('2027-02-10')).toBe(false);
  });
});
