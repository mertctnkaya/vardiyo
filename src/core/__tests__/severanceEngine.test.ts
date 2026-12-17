import { describe, it, expect } from 'vitest';
import { calculateSeverance } from '../severanceEngine';
import { TAX_CONSTANTS } from '../../constants/taxRates';
import type { UserSettings } from '../../types';

describe('severanceEngine', () => {
  it('returns zeroed result when terminationDate is before employment_start_date', () => {
    const settings: Partial<UserSettings> = {
      employment_start_date: '2026-06-01',
      daily_wage: 1500,
    };
    const res = calculateSeverance(settings, '2026-05-01', true);
    expect(res.yearsWorked).toBe(0);
    expect(res.severanceGross).toBe(0);
    expect(res.noticeWeeks).toBe(0);
    expect(res.totalNet).toBe(0);
  });

  it('denies severance for tenure under 1 year while keeping notice pay', () => {
    const settings: Partial<UserSettings> = {
      employment_start_date: '2026-01-01',
      daily_wage: 1000, // 30.000 TL
    };
    const res = calculateSeverance(settings, '2026-08-01', true);
    expect(res.yearsWorked).toBeLessThan(1);
    expect(res.severanceGross).toBe(0);
    expect(res.noticeWeeks).toBe(4); // 6 ay - 1.5 yıl arası 4 hafta
    expect(res.noticeGross).toBeCloseTo(28000, 2);
  });

  it('applies H1 2026 severance ceiling (64,948.77 TL) for Jan-Jun 2026 termination', () => {
    const settings: Partial<UserSettings> = {
      employment_start_date: '2024-01-01',
      daily_wage: 3000, // 90.000 TL/ay (> tavan)
    };
    const res = calculateSeverance(settings, '2026-05-01', false);
    expect(res.isCapped).toBe(true);
    expect(res.appliedCeiling).toBe(TAX_CONSTANTS.SEVERANCE_CEILING_H1_2026);
    expect(res.severanceGross).toBeCloseTo(res.yearsWorked * TAX_CONSTANTS.SEVERANCE_CEILING_H1_2026, 2);
    expect(res.noticeGross).toBe(0);
  });

  it('applies H2 2026 severance ceiling (73,729.87 TL) for Jul-Dec 2026 termination', () => {
    const settings: Partial<UserSettings> = {
      employment_start_date: '2024-01-01',
      daily_wage: 3000, // 90.000 TL/ay (> tavan)
    };
    const res = calculateSeverance(settings, '2026-10-01', true);
    expect(res.isCapped).toBe(true);
    expect(res.appliedCeiling).toBe(TAX_CONSTANTS.SEVERANCE_CEILING_H2_2026);
    expect(res.severanceGross).toBeCloseTo(res.yearsWorked * TAX_CONSTANTS.SEVERANCE_CEILING_H2_2026, 2);
  });

  it('computes progressive notice income tax when cumulativeTaxBase pushes into higher bracket', () => {
    const settings: Partial<UserSettings> = {
      employment_start_date: '2022-01-01',
      daily_wage: 2000, // 60.000 TL/ay
    };
    const lowCum = calculateSeverance(settings, '2026-09-01', true, { cumulativeTaxBase: 0 });
    const highCum = calculateSeverance(settings, '2026-09-01', true, { cumulativeTaxBase: 500000 });
    expect(highCum.noticeIncomeTax).toBeGreaterThan(lowCum.noticeIncomeTax);
  });
});
