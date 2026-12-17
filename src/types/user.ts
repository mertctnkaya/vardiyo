import type { YevmiyePaymentConfig, YevmiyePaymentFrequency } from './yevmiye';

export interface NotificationPreferences {
  shift_changes: boolean;
  holidays: boolean;
  reminders: boolean;
  payroll: boolean;
  risks: boolean;
  annual_leave: boolean;
  daily_log: boolean;
  weekly_summary: boolean;
  night_shift_health: boolean;
  app_updates: boolean;
}

export interface UserSettings {
  id?: string;
  user_id?: string;
  employment_start_date: string;
  daily_wage: number;
  hourly_overtime: number;
  base_work_hours: number;
  past_used_leave: number;
  updated_at?: string;
  role?: 'free' | 'premium' | 'admin';
  premium_until?: string | null;
  shift_epoch_date: string;
  work_type: string;
  shift_pattern?: number[];
  rest_days?: number[];
  is_saturday_workday: boolean;
  shift_start_time: string;
  shift_end_time: string;
  shift_duration: number;
  notification_preferences?: NotificationPreferences;
  
  // Pause fields
  is_paused?: boolean;
  pause_start_date?: string | null;
  pause_end_date?: string | null;

  // Multipliers
  night_bonus_percent?: number | string;
  saturday_multiplier?: number | string;
  weekend_multiplier?: number | string;
  holiday_multiplier?: number | string;

  // Yevmiye özel alanlar
  daily_yevmiye?: number;
  yevmiye_base_hours?: number;
  payment_frequency?: YevmiyePaymentFrequency;
  payment_day_of_week?: number;
  yevmiye_payment_config?: YevmiyePaymentConfig | null;
  frozen_months?: string[];

  // Bildirim token'ları
  fcm_token?: string | null;
  fcm_platform?: string | null;

  // Kümülatif Vergi Matrahı Devri
  starting_tax_base?: number;
  starting_tax_base_month?: number; // 1: Ocak, ..., 12: Aralık
}

export interface Reminder {
  id: number;
  user_id: string;
  title: string;
  description?: string;
  content?: string;
  reminder_date?: string;
  date: string;
  end_date?: string;
  time_range?: string;
  status?: 'pending' | 'completed' | 'cancelled';
  is_completed: boolean;
  created_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name?: string;
  role: 'user' | 'admin';
  premium_until: string | null;
  created_at?: string;
  has_settings?: boolean;
  logs_count?: number;
  cvs_count?: number;
}
