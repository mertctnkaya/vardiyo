export type YevmiyePaymentFrequency =
  | 'daily'
  | 'weekly'
  | 'biweekly'
  | 'monthly_cycle'
  | 'tri_monthly';

export interface YevmiyePaymentConfig {
  monthlyCutoffDay?: number; // 1..28 (default: 1)
  monthlyPayDelayDays?: number; // 0..15 (default: 0)
  triMonthlyPayDays?: [number, number, number]; // default: [2, 12, 22]
  cutoffOffsetDays?: number; // 0..5 (default: 2)
}

export interface YevmiyeStats {
  totalEarned: number;       // Takvime giriş yapılan günlerden kazanılan toplam (₺)
  totalDaysWorked: number;   // Takvime giriş yapılan gün sayısı
  weeklyEarning: number;     // Haftalık tahmini kazanç (projeksiyon)
  biweeklyEarning: number;   // 15 günlük tahmini kazanç (projeksiyon)
  deductionsTL: number;      // Eksik saat kesintileri (₺)
  netMonthly: number;        // Takvimden kazanılan toplam net
  avgDailyRate: number;      // Orama günlük yevmiye
  paymentPeriodEarning: number;  // Ödeme dönemi kazancı (sadece girişli günler)
  paymentPeriodStart: string;    // Ödeme dönemi başlangıç tarihi
  paymentPeriodEnd: string;      // Ödeme dönemi bitiş tarihi
  paymentPeriodDaysWorked: number; // Ödeme döneminde giriş yapılan gün
  fullMonthProjection: number;   // Tüm iş günleri çalışılırsa tahmini kazanç
  workableDaysInMonth: number;   // Ayda tatil hariç çalışılabilir iş günü sayısı
  nextPaymentDate?: string;      // Sonraki ödeme tarihi (kısa TR format)
}

export interface YevmiyePaymentSettings {
  payment_frequency: YevmiyePaymentFrequency;
  payment_day_of_week: number;
}

export interface YevmiyePayrollViewProps {
  settings: import('./user').UserSettings;
  fetchedLogs: import('./calendar').WorkLog[];
  payrollDate: Date;
}
