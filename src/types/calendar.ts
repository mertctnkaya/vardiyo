export type DayStatus = 'normal' | 'overtime' | 'leave' | 'annual_leave' | 'holiday_work' | 'absent' | 'late' | 'partial_leave' | 'off_day' | 'unlogged_normal';

export interface WorkLog {
  log_date?: string;
  status: DayStatus;
  hours?: string | number;
  note?: string;
  custom_yevmiye?: number | null;
  worked_hours?: number | null;
  frozen_shift_name?: string;
}

export interface DayDetail {
  date: Date;
  shiftName: string;
  isNightShift: boolean;
  isOffDay: boolean;
  isPast: boolean;
  isCurrentMonth: boolean;
  shiftId: number;
}

export interface SelectedDayInfo {
  date: Date;
  shiftName: string;
  isNightShift: boolean;
  isOffDay: boolean;
  isPast: boolean;
  isCurrentMonth: boolean;
  shiftId: number;
}

export interface CalendarHeaderProps {
  baseDate: Date;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
}

export interface CalendarGridProps {
  calendarDays: any[];
  getShiftForDate: (date: Date, workLogsMap?: Record<string, any>) => any;
  actualToday: Date;
  employmentStartDate: Date;
  workLogs: Record<string, any>;
  onDayClick: (dayData: DayDetail, isBeforeEmployment: boolean) => void;
  isPaused?: boolean;
  pausedDates?: { start: string; end: string | null } | null;
}

export interface CalendarStatsProps {
  monthlyStats: {
    normal: number;
    overtimeHours: number;
    weekdayOvertimeHours?: number;
    firstOffDayOvertimeHours?: number;
    secondOffDayOvertimeHours?: number;
    lateHours: number;
    absent: number;
    leave: number;
    annualLeave: number;
    holidayWork: number;
    weekendPaid: number;
    isDangerAbsent: boolean;
    maxConsecutiveAbsent: number;
    overtimeDetails?: { date: Date; hours: number; isWeekend: boolean; isHoliday: boolean }[];
    lateDetails?: { date: Date; hours: number }[];
  };
  baseDate: Date;
  isYevmiye?: boolean;
}

export interface DayActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDay: DayDetail | null;
  existingLog: any;
  actualToday: Date;
  user: any;
  onUpdateLog: (dateKey: string, data: any) => void;
  onDeleteLog: (dateKey: string) => void;
}

export interface CalendarPauseProps {
  isPaused: boolean;
  pausedDates?: { start: string; end: string | null } | null;
  onPauseRange: (start: string, end: string | null) => void;
  onPauseCurrentMonth: () => void;
  onResume: () => void;
  onSaveAnnualLeave: (start: string, end: string) => void;
  onClearRange: (start: string, end: string) => void;
}
