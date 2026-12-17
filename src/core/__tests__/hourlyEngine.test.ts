import { describe, it, expect } from 'vitest';
import {
  calculateWageFromMonthlyTarget,
  calculateWageFromHourlyTarget,
  netToGrossMonthly,
} from '../hourlyEngine';
import { TAX_CONSTANTS } from '../../constants/taxRates';

describe('hourlyEngine', () => {
  it('converts 2026 net minimum wage (28,075.50 TL) back to 33,030.00 TL gross', () => {
    expect(netToGrossMonthly(TAX_CONSTANTS.NET_MIN_WAGE)).toBeCloseTo(TAX_CONSTANTS.GROSS_MIN_WAGE, 1);
    const res = calculateWageFromMonthlyTarget(28075.5, 'net', 7.5);
    expect(res.monthlyGross).toBeCloseTo(33030, 1);
    expect(res.dailyGross).toBeCloseTo(1101, 1);
  });

  it('handles net salaries below minimum wage using / 0.85 without discontinuity', () => {
    const res = calculateWageFromMonthlyTarget(20000, 'net', 7.5);
    expect(res.monthlyGross).toBeCloseTo(20000 / 0.85, 2);
  });

  it('handles net salaries above 2026 minimum wage and above SGK ceiling', () => {
    const mid = calculateWageFromMonthlyTarget(50000, 'net', 7.5);
    expect(mid.monthlyGross).toBeCloseTo((50000 - 4462.03) / 0.71491, 1);

    const high = calculateWageFromMonthlyTarget(300000, 'net', 7.5);
    expect(high.monthlyGross).toBeGreaterThan(TAX_CONSTANTS.SGK_MONTHLY_CEILING);
  });

  it('guards against baseHours <= 0 and non-positive target values', () => {
    const zeroVal = calculateWageFromMonthlyTarget(0, 'gross', 7.5);
    expect(zeroVal.monthlyGross).toBe(0);

    const negHours = calculateWageFromHourlyTarget(200, 'gross', 0);
    expect(negHours.monthlyGross).toBe(200 * 7.5 * 30);
    expect(Number.isFinite(negHours.hourlyGross)).toBe(true);
  });
});
