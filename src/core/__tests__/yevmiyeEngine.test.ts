import { describe, it, expect } from 'vitest';
import {
  calculateDailyEarning,
  calculateMonthlyYevmiyeStats,
  getNextPaymentDate,
  getMonthlyCycleWindow,
  getTriMonthlyWindow,
} from '../yevmiyeEngine';
import type { UserSettings, WorkLog } from '../../types';

const baseYevmiyeSettings: UserSettings = {
  employment_start_date: '2026-01-01',
  daily_wage: 0,
  hourly_overtime: 0,
  base_work_hours: 12,
  past_used_leave: 0,
  shift_epoch_date: '2026-01-05',
  work_type: 'yevmiye',
  is_saturday_workday: true,
  shift_start_time: '08:00',
  shift_end_time: '20:00',
  shift_duration: 12,
  daily_yevmiye: 1500,
  yevmiye_base_hours: 12,
  payment_frequency: 'weekly',
  payment_day_of_week: 0, // Pazar (0) regresyon testi
  rest_days: [0],
};

describe('yevmiyeEngine', () => {
  it('honors payment_day_of_week = 0 (Sunday) without falling back to Wednesday (3)', () => {
    const logsMap: Record<string, WorkLog> = {
      '2026-09-14': {
        log_date: '2026-09-14',
        status: 'normal',
        hours: 0,
      },
      '2026-09-20': {
        log_date: '2026-09-20',
        status: 'normal',
        hours: 0,
      },
    };
    // 20 Eylül 2026 Pazar günüdür
    const stats = calculateMonthlyYevmiyeStats(
      logsMap,
      baseYevmiyeSettings,
      2026,
      8,
      new Date(2026, 8, 20)
    );
    expect(stats.paymentPeriodDaysWorked).toBe(2);
    expect(stats.paymentPeriodEarning).toBe(3000);
  });

  it('guards against yevmiye_base_hours <= 0', () => {
    const log: WorkLog = {
      log_date: '2026-09-10',
      status: 'late',
      hours: 2,
    };
    const earning = calculateDailyEarning(log, new Date(2026, 8, 10), 1200, 0, baseYevmiyeSettings);
    expect(Number.isFinite(earning)).toBe(true);
    expect(earning).toBe(1000); // (12 - 2) / 12 * 1200
  });

  it('ignores rest_days completely in yevmiye mode (all month days count, weekly=7d, biweekly=15d, daily includes Sunday)', () => {
    const settingsWithRestDays: UserSettings = {
      ...baseYevmiyeSettings,
      daily_yevmiye: 1000,
      rest_days: [5, 6, 0],
      saturday_multiplier: 1.5,
      weekend_multiplier: 2.0,
    };
    const stats = calculateMonthlyYevmiyeStats({}, settingsWithRestDays, 2026, 8, new Date(2026, 8, 15));
    expect(stats.workableDaysInMonth).toBe(30); // Eylül 30 gün
    expect(stats.weeklyEarning).toBe(7000);
    expect(stats.biweeklyEarning).toBe(15000);
    expect(stats.fullMonthProjection).toBe(30000);

    // Günlük ödemede Pazar günü atlanmamalı (2026-09-19 Cumartesi -> 2026-09-20 Pazar)
    const nextDaily = getNextPaymentDate('daily', 0, new Date(2026, 8, 19));
    expect(nextDaily.getDay()).toBe(0);
    expect(nextDaily.getDate()).toBe(20);
  });

  it('calculates next payment date accurately for weekly and biweekly frequencies', () => {
    // 2026-09-16 Çarşamba (day 3) -> sonraki Pazar (0) = 20 Eylül
    const nextSun = getNextPaymentDate('weekly', 0, new Date(2026, 8, 16));
    expect(nextSun.getDay()).toBe(0);
    expect(nextSun.getDate()).toBe(20);
  });

  it('handles monthly_cycle 5th-to-5th and 1st-to-end paid on 5th of next month', () => {
    // 1) 5'inden 5'ine (cutoffDay: 5, payDelayDays: 0)
    const win5to5 = getMonthlyCycleWindow(new Date(2026, 8, 10), {
      monthlyCutoffDay: 5,
      monthlyPayDelayDays: 0,
    });
    expect(win5to5.periodStart.getDate()).toBe(5);
    expect(win5to5.periodStart.getMonth()).toBe(8); // Eylül 5
    expect(win5to5.periodEnd.getDate()).toBe(4);
    expect(win5to5.periodEnd.getMonth()).toBe(9); // Ekim 4
    expect(win5to5.payDate.getDate()).toBe(5);
    expect(win5to5.payDate.getMonth()).toBe(9); // Ekim 5

    // 2) 1-30/31 çalışıp sonraki ayın 5'inde ödeme (cutoffDay: 1, payDelayDays: 5)
    const win1toEnd = getMonthlyCycleWindow(new Date(2026, 8, 20), {
      monthlyCutoffDay: 1,
      monthlyPayDelayDays: 5,
    });
    expect(win1toEnd.periodStart.getDate()).toBe(1);
    expect(win1toEnd.periodEnd.getDate()).toBe(30); // Eylül 30
    expect(win1toEnd.payDate.getMonth()).toBe(9); // Ekim
    expect(win1toEnd.payDate.getDate()).toBe(5); // Ekim 5
  });

  it('handles tri_monthly [2, 12, 22] with 2-day cutoff offset accurately', () => {
    const cfg = { triMonthlyPayDays: [2, 12, 22] as [number, number, number], cutoffOffsetDays: 2 };

    // Ayın 10'u -> 1-10 dönemi -> 12'sinde ödenir
    const win10 = getTriMonthlyWindow(new Date(2026, 8, 10), cfg);
    expect(win10.periodStart.getDate()).toBe(1);
    expect(win10.periodEnd.getDate()).toBe(10);
    expect(win10.payDate.getDate()).toBe(12);

    // Ayın 11'i ve 12'si -> 11-20 dönemi -> 22'sinde ödenir
    const win12 = getTriMonthlyWindow(new Date(2026, 8, 12), cfg);
    expect(win12.periodStart.getDate()).toBe(11);
    expect(win12.periodEnd.getDate()).toBe(20);
    expect(win12.payDate.getDate()).toBe(22);

    // Ayın 21'i -> 21-30 dönemi -> sonraki ayın 2'sinde ödenir
    const win21 = getTriMonthlyWindow(new Date(2026, 8, 21), cfg);
    expect(win21.periodStart.getDate()).toBe(21);
    expect(win21.periodEnd.getDate()).toBe(30);
    expect(win21.payDate.getMonth()).toBe(9); // Ekim
    expect(win21.payDate.getDate()).toBe(2);
  });
});
