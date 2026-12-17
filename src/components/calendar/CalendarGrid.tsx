import type { CalendarGridProps } from '../../types';
import { getLocalDateString } from '../../utils/dateUtils';
import { getTurkishHoliday } from '../../constants/holidays';
import { DAYS_OF_WEEK } from '../../constants/calendar';

export default function CalendarGrid({
    calendarDays,
    getShiftForDate,
    actualToday,
    employmentStartDate,
    workLogs,
    onDayClick,
    isPaused,
    pausedDates
}: CalendarGridProps) {
    const isDatePaused = (dateObj: Date) => {
        if (!isPaused || !pausedDates?.start) return false;
        const dateStr = getLocalDateString(dateObj);

        if (pausedDates.end) {
            return dateStr >= pausedDates.start && dateStr <= pausedDates.end;
        }
        return dateStr >= pausedDates.start; // Bitiş yoksa başlangıçtan sonrası hep donuktur
    };
    return (
        <div className="w-full max-w-4xl bg-[#16191d] rounded-xl shadow-2xl border border-base-300 overflow-hidden">
            <div className="grid grid-cols-7 bg-[#1e2329] border-b border-base-300">
                {DAYS_OF_WEEK.map(day => (
                    <div key={day} className="py-2 sm:py-3 text-center text-xs sm:text-sm font-bold text-base-content/70">{day}</div>
                ))}
            </div>

            <div className="grid grid-cols-7 auto-rows-fr">
                {calendarDays.map((item, index) => {
                    const shift = getShiftForDate(item.date, workLogs);
                    const isPast = item.date < actualToday;
                    const isToday = item.date.toDateString() === actualToday.toDateString();
                    const isBeforeEmployment = item.date < employmentStartDate;
                    const dayPaused = isDatePaused(item.date); // BUGÜN DURAKLATILMIŞ MI?

                    const dateKeyStr = getLocalDateString(item.date);
                    const holidayName = getTurkishHoliday(dateKeyStr);
                    const logStatus = workLogs[dateKeyStr]?.status;

                    let cellBg = "bg-[#1e2329] hover:bg-[#2a3038] cursor-pointer";
                    let textColor = "text-white";
                    let displayName = shift.name;

                    if (isBeforeEmployment) {
                        cellBg = "bg-[#1e2329] opacity-30 cursor-not-allowed";
                        textColor = "text-white/50";
                    } else if (!item.isCurrentMonth) {
                        cellBg = "bg-[#16191d] cursor-pointer hover:bg-[#1e2329]";
                        textColor = "text-white/50";
                    } else if (logStatus) {
                        if (shift.id === -2) {
                            if (logStatus === 'normal') displayName = 'Çalışıldı';
                            else if (logStatus === 'late') displayName = 'Geç Kaldı';
                            else if (logStatus === 'partial_leave') displayName = 'Eksik Çalışma';
                            else if (logStatus === 'holiday_work') displayName = 'Tatil Mesaisi';
                        }
                        if (logStatus === 'overtime') { cellBg = "bg-green-900/90 cursor-pointer hover:bg-green-900/70"; textColor = "text-green-400"; }
                        else if (logStatus === 'leave') { cellBg = "bg-purple-900/40 cursor-pointer hover:bg-purple-900/60"; textColor = "text-purple-400"; }
                        else if (logStatus === 'annual_leave') { cellBg = "bg-pink-900/30 cursor-pointer hover:bg-pink-900/50"; textColor = "text-pink-400"; }
                        else if (logStatus === 'late') { cellBg = "bg-orange-900/40 cursor-pointer hover:bg-orange-900/60"; textColor = "text-orange-400"; }
                        else if (logStatus === 'absent') { cellBg = "bg-red-900/40 cursor-pointer hover:bg-red-900/60"; textColor = "text-red-400"; }
                        else if (logStatus === 'partial_leave') { cellBg = "bg-sky-900/40 cursor-pointer hover:bg-sky-900/60"; textColor = "text-sky-400"; }
                        else if (logStatus === 'holiday_work') { cellBg = "bg-yellow-900/40 cursor-pointer hover:bg-yellow-900/60"; textColor = "text-yellow-300"; }
                        else if (logStatus === 'normal') {
                            if (shift.isOffDay) { cellBg = "bg-[#331c17] hover:bg-[#43251e] cursor-pointer"; textColor = "text-[#d97757]"; }
                            else if (shift.isNight) { cellBg = "bg-[#163333] hover:bg-[#1f4a4a] cursor-pointer"; textColor = "text-[#5eead4]"; }
                            else { cellBg = "bg-[#192a25] hover:bg-[#213831] cursor-pointer"; textColor = "text-[#4ade80]"; }
                        }
                    } else if (isPast || isToday) {
                        if (shift.id === -2) { cellBg = "bg-[#16191d] cursor-pointer hover:bg-[#1e2329]"; textColor = "text-base-content/40"; }
                        else if (shift.isOffDay) { cellBg = "bg-[#331c17] hover:bg-[#43251e] cursor-pointer"; textColor = "text-[#d97757]"; }
                        else if (shift.isNight) { cellBg = "bg-[#163333] hover:bg-[#1f4a4a] cursor-pointer"; textColor = "text-[#5eead4]"; }
                        else { cellBg = "bg-[#192a25] hover:bg-[#213831] cursor-pointer"; textColor = "text-[#4ade80]"; }
                    } else {
                        if (shift.id === -2) textColor = "text-base-content/40";
                        else if (shift.isOffDay) textColor = "text-[#d97757]";
                    }

                    return (
                        <div
                            key={index}
                            onClick={() => !dayPaused && onDayClick({
                                date: item.date, shiftName: shift.name, isNightShift: shift.isNight,
                                isOffDay: shift.isOffDay, isPast, isCurrentMonth: item.isCurrentMonth, shiftId: shift.id
                            }, isBeforeEmployment)}
                            className={`relative min-h-[3.75rem] sm:min-h-[7rem] p-1.5 sm:p-2 border-r border-b border-base-300 transition-all duration-150 active:scale-[0.97] flex flex-col justify-start ${cellBg} ${index % 7 === 6 ? 'border-r-0' : ''}
                                        ${dayPaused ? 'opacity-40 grayscale bg-base-300 border-base-300/50 pointer-events-none' : ''}`}
                        >
                            {dayPaused && item.isCurrentMonth && (
                                <div className="absolute inset-0 flex items-center justify-center opacity-20">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 sm:h-8 sm:w-8" viewBox="0 0 20 20" fill="currentColor">
                                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8 7a1 1 0 00-1 1v4a1 1 0 001 1h4a1 1 0 001-1V8a1 1 0 00-1-1H8z" clipRule="evenodd" />
                                    </svg>
                                </div>
                            )}
                            {holidayName && (
                                <div className="absolute top-1 right-1 z-20 group">
                                    <span className="text-[10px] sm:text-[11px] font-bold text-yellow-300 bg-yellow-900/60 px-1 sm:px-1.5 py-0.5 rounded shadow-lg border border-yellow-500/40 cursor-help flex items-center justify-center">
                                        <span className="sm:hidden">🇹🇷</span>
                                        <span className="hidden sm:inline">🇹🇷 Tatil</span>
                                    </span>
                                    <div className="hidden sm:block absolute bottom-full right-0 mb-1.5 w-48 p-2 bg-yellow-900/95 border border-yellow-500/50 rounded-lg shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 pointer-events-none z-50">
                                        <p className="text-xs font-bold text-yellow-400">{holidayName}</p>
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-between items-start gap-0.5">
                                <div className="flex flex-wrap items-center gap-1 min-w-0">
                                    <span className={`text-sm sm:text-lg font-bold ${textColor} ${isToday ? 'border-b-2 border-primary' : ''}`}>
                                        {item.date.getDate()}
                                    </span>
                                    {workLogs[dateKeyStr]?.custom_yevmiye != null && !isBeforeEmployment && (
                                        <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1 rounded font-bold border border-emerald-500/30" title={`Özel Yevmiye: ${workLogs[dateKeyStr].custom_yevmiye}₺`}>
                                            ₺
                                        </span>
                                    )}
                                    {workLogs[dateKeyStr]?.frozen_shift_name && (
                                        <span className="text-[10px] bg-warning/20 text-warning px-1 rounded font-bold border border-warning/30" title="Kilitli / Kesinleşmiş">
                                            🔒
                                        </span>
                                    )}
                                </div>

                                {workLogs[dateKeyStr]?.note && !['SYSTEM_AUTO_OFF', 'SYSTEM_AUTO_NORMAL'].includes(workLogs[dateKeyStr].note) && !isBeforeEmployment && (
                                    <span className="text-white/50 shrink-0">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                        </svg>
                                    </span>
                                )}
                            </div>

                            {!isBeforeEmployment && (
                                <>
                                    <div className={`hidden sm:block mt-auto text-xs font-semibold truncate opacity-80 ${textColor}`}>
                                        {displayName}
                                    </div>
                                    {workLogs[dateKeyStr]?.hours > 0 && (
                                        <span className={`sm:hidden mt-auto text-[10px] font-bold leading-none ${textColor}`}>
                                            {logStatus === 'overtime' ? `+${workLogs[dateKeyStr].hours}s` : `-${workLogs[dateKeyStr].hours}s`}
                                        </span>
                                    )}
                                </>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
