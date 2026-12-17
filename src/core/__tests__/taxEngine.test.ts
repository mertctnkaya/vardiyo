import { describe, it, expect } from 'vitest';
import {
  calculateTotalTaxUpTo,
  calculateProgressiveIncomeTax,
  calculateSgkDeductions,
  estimatePriorMonthsTaxBase,
} from '../taxEngine';
import { TAX_CONSTANTS } from '../../constants/taxRates';
import type { UserSettings, WorkLog } from '../../types';

describe('taxEngine (2026 GVK 103 & 23/18)', () => {
  it('calculates total cumulative tax across 2026 brackets accurately', () => {
    expect(calculateTotalTaxUpTo(0)).toBe(0);
    expect(calculateTotalTaxUpTo(190000)).toBeCloseTo(28500, 2);
    expect(calculateTotalTaxUpTo(400000)).toBeCloseTo(70500, 2);
    expect(calculateTotalTaxUpTo(1500000)).toBeCloseTo(367500, 2);
  });

  it('applies zero final tax for 2026 minimum wage across Jan and Jul crossing', () => {
    // Ocak: 28.075,50 TL matrah -> %15 = 4211.325, istisna 4211.33 -> 0 TL
    const jan = calculateProgressiveIncomeTax({
      previousCumulativeBase: 0,
      currentMonthBase: 28075.5,
      monthIndex: 0,
    });
    expect(jan.taxFinal).toBe(0);
    expect(jan.isBracketCrossed).toBe(false);
    expect(jan.activeBracketLabel).toBe('%15');

    // Temmuz (7. ay): Önceki 6 ay = 6 * 28075.5 = 168453
    const jul = calculateProgressiveIncomeTax({
      previousCumulativeBase: 168453,
      currentMonthBase: 28075.5,
      monthIndex: 6,
    });
    expect(jul.isBracketCrossed).toBe(true);
    expect(jul.activeBracketLabel).toContain('%15 → %20');
    expect(jul.taxFinal).toBeCloseTo(0, 1);

    // Aralık: %20 tam dilim istisnası 5615.10
    const dec = calculateProgressiveIncomeTax({
      previousCumulativeBase: 308830.5,
      currentMonthBase: 28075.5,
      monthIndex: 11,
    });
    expect(dec.activeBracketLabel).toBe('%20');
    expect(dec.taxFinal).toBe(0);
  });

  it('splits bracket crossing portions accurately', () => {
    const res = calculateProgressiveIncomeTax({
      previousCumulativeBase: 180000,
      currentMonthBase: 30000,
      monthIndex: 3,
    });
    expect(res.isBracketCrossed).toBe(true);
    expect(res.breakdown).toHaveLength(2);
    expect(res.breakdown[0].portionAmount).toBe(10000);
    expect(res.breakdown[0].taxAmount).toBe(1500);
    expect(res.breakdown[1].portionAmount).toBe(20000);
    expect(res.breakdown[1].taxAmount).toBe(4000);
    expect(res.taxRaw).toBe(5500);
    expect(res.taxFinal).toBeCloseTo(5500 - 4211.33, 2);
  });

  it('caps SGK and unemployment deductions at 2026 9x ceiling (297,270 TL)', () => {
    const below = calculateSgkDeductions(50000);
    expect(below.isCapped).toBe(false);
    expect(below.sgk).toBeCloseTo(7000, 2);
    expect(below.unemployment).toBeCloseTo(500, 2);

    const above = calculateSgkDeductions(400000);
    expect(above.isCapped).toBe(true);
    expect(above.sgkBase).toBe(TAX_CONSTANTS.SGK_MONTHLY_CEILING);
    expect(above.sgk).toBeCloseTo(TAX_CONSTANTS.SGK_MONTHLY_CEILING * 0.14, 2);
    expect(above.unemployment).toBeCloseTo(TAX_CONSTANTS.SGK_MONTHLY_CEILING * 0.01, 2);
  });

  it('estimates prior months tax base honoring starting_tax_base_month and mid-month hire date', () => {
    const settings: Partial<UserSettings> = {
      daily_wage: 1101, // 33.030 TL aylık brüt -> 28.075,50 TL aylık matrah
      base_work_hours: 7.5,
      employment_start_date: '2026-01-16', // 15 gün aktif
      starting_tax_base: 50000,
      starting_tax_base_month: 3, // Mart'tan itibaren devir
    };
    const priorLogs: Array<Partial<WorkLog>> = [
      { log_date: '2026-03-10', status: 'absent', hours: 0 },
    ];
    // Mart (index 2) sadece hesaplanır; Nisan (index 3) için sorulur
    const result = estimatePriorMonthsTaxBase(settings, 2026, 3, priorLogs);
    const expectedMarchBase = (33030 - 1101) * 0.85;
    expect(result).toBeCloseTo(50000 + expectedMarchBase, 2);
  });
});
