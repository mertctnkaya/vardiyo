import { describe, it, expect } from 'vitest';
import { generatePayrollData, calculateNightHours } from '../payrollEngine';
import type { UserSettings, WorkLog } from '../../types';

const baseSettings: Partial<UserSettings> = {
  daily_wage: 1101, // 2026 Asgari Ücret (33.030 TL)
  base_work_hours: 7.5,
  work_type: 'fixed',
  shift_start_time: '08:00',
  shift_duration: 8,
  night_bonus_percent: 0,
  holiday_multiplier: 2,
  saturday_multiplier: 1.5,
  weekend_multiplier: 2.0,
  rest_days: [0],
  employment_start_date: '2026-01-01',
  shift_epoch_date: '2026-01-05',
};

describe('payrollEngine', () => {
  it('computes exact 2026 minimum wage net (28,075.50 TL) for a full past month', () => {
    const res = generatePayrollData(
      baseSettings,
      [],
      new Date(2026, 0, 15), // Ocak 2026
      '0',
      '0',
      0,
      new Date(2026, 1, 10) // 10 Şubat referans -> Ocak geçmiş ay
    );
    expect(res.stats.payrollDays).toBe(30);
    expect(res.incomes.baseMonth).toBeCloseTo(33030, 2);
    expect(res.taxes.incomeTax).toBe(0);
    expect(res.taxes.stampTax).toBe(0);
    expect(res.hesabaYatanNet).toBeCloseTo(28075.5, 2);
  });

  it('treats full February (28 days) as statutory 30 payroll days', () => {
    const res = generatePayrollData(
      baseSettings,
      [],
      new Date(2026, 1, 10), // Şubat 2026
      '0',
      '0',
      0,
      new Date(2026, 2, 5) // Mart referans -> Şubat tam ay
    );
    expect(res.stats.payrollDays).toBe(30);
    expect(res.incomes.baseMonth).toBeCloseTo(33030, 2);
  });

  it('caps SGK deductions at 2026 9x ceiling (297,270 TL) for high earners', () => {
    const highSettings: Partial<UserSettings> = {
      ...baseSettings,
      daily_wage: 12000, // 360.000 TL/ay
    };
    const res = generatePayrollData(
      highSettings,
      [],
      new Date(2026, 0, 15),
      '0',
      '0',
      0,
      new Date(2026, 1, 10)
    );
    expect(res.isSgkCapped).toBe(true);
    expect(res.taxes.sgk).toBeCloseTo(297270 * 0.14, 2);
    expect(res.taxes.unemployment).toBeCloseTo(297270 * 0.01, 2);
  });

  it('clamps negative gross matrah to 0 and does not yield negative net salary', () => {
    const logs: Array<Partial<WorkLog>> = Array.from({ length: 10 }, (_, idx) => ({
      log_date: `2026-01-${String(idx + 1).padStart(2, '0')}`,
      status: 'absent',
      hours: 0,
    }));
    const res = generatePayrollData(
      baseSettings,
      logs,
      new Date(2026, 0, 5), // sadece 5 gün geçmiş -> 5 gün hakediş - 10 gün kesinti
      '0',
      '0',
      0,
      new Date(2026, 0, 5)
    );
    expect(res.newGrossMatrah).toBe(0);
    expect(res.taxes.stampTax).toBe(0);
    expect(res.hesabaYatanNet).toBe(0);
  });

  it('does not accrue night bonus on paid leave days', () => {
    const nightSettings: Partial<UserSettings> = {
      ...baseSettings,
      shift_start_time: '22:00',
      shift_duration: 8,
      night_bonus_percent: 20,
    };
    const logs: Array<Partial<WorkLog>> = [
      { log_date: '2026-01-05', status: 'leave', hours: 0 },
    ];
    const withoutLeave = generatePayrollData(
      nightSettings,
      [],
      new Date(2026, 0, 5),
      '0',
      '0',
      0,
      new Date(2026, 0, 5)
    );
    const withLeave = generatePayrollData(
      nightSettings,
      logs,
      new Date(2026, 0, 5),
      '0',
      '0',
      0,
      new Date(2026, 0, 5)
    );
    expect(calculateNightHours('22:00', 8)).toBe(8);
    expect(withLeave.calculatedNightHours).toBe(withoutLeave.calculatedNightHours - 8);
  });

  it('handles 3 rest days overtime multipliers properly', () => {
    const multiRestSettings: Partial<UserSettings> = {
      ...baseSettings,
      rest_days: [5, 6, 0], // Cuma, Cumartesi, Pazar
      saturday_multiplier: 1.5,
      weekend_multiplier: 2.0,
    };
    const logs: Array<Partial<WorkLog>> = [
      { log_date: '2026-01-02', status: 'overtime', hours: 4 }, // Cuma (ilk tatil -> 1.5x)
      { log_date: '2026-01-04', status: 'overtime', hours: 5 }, // Pazar (son tatil -> 2.0x)
    ];
    const res = generatePayrollData(
      multiRestSettings,
      logs,
      new Date(2026, 0, 10),
      '0',
      '0',
      0,
      new Date(2026, 1, 1)
    );
    expect(res.stats.firstOffDayOvertimeHours).toBe(4);
    expect(res.stats.secondOffDayOvertimeHours).toBe(5);
  });
});
