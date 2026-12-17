// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import webPush from "npm:web-push";
import {
  getCorsHeaders,
  jsonResponse,
  errorResponse,
  timingSafeEqual,
  extractBearerToken,
  verifyAuthUser,
  isAdminUser,
  checkRateLimit,
  isValidPushEndpoint,
} from "../_shared/security.ts";
import { isFcmConfigured, sendFcmNotification } from "../_shared/fcm.ts";

const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY');
const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');
const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:support@vardiyo.app';

if (vapidPublicKey && vapidPrivateKey) {
  webPush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
}

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

const NATIONAL_HOLIDAYS = ["01-01", "04-23", "05-01", "05-19", "07-15", "08-30", "10-29"];
const HEALTH_TIPS = [
  "Gece vardiyasında kafein tüketimini sabah 04:00'ten sonra kesmeye çalışın. Gündüz uykunuzun (REM) kalitesini artırır.",
  "Sabah iş çıkışı eve dönerken güneş gözlüğü takmak, melatonin hormonunun parçalanmasını yavaşlatarak daha hızlı uykuya dalmanızı sağlar.",
  "Gece 02:00 - 04:00 arası vücut ısısı düşer ve uyku bastırır. Bu saatlerde karbonhidrat yerine hafif proteinli atıştırmalıklar enerji verir.",
  "Gündüz uyuduğunuz odanın zifiri karanlık olması (Karartma perde kullanımı), uyku verimini %60 oranında artırır.",
  "Vardiya dönüşümlerinde uyku düzenini sıfırlamak için geçiş günündeki gündüz uykusunu 3-4 saatle (kestirme) sınırlamayı deneyin.",
];

serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse(405, 'Method not allowed', corsHeaders);
  }

  try {
    const cronSecret = Deno.env.get('CRON_SECRET');
    const headerSecret = req.headers.get('x-cron-secret') || extractBearerToken(req) || '';
    const isCronAuthorized = Boolean(cronSecret && headerSecret && timingSafeEqual(headerSecret, cronSecret));

    if (!isCronAuthorized) {
      const { user, error: authError } = await verifyAuthUser(req, supabase);
      if (authError || !user) {
        return errorResponse(401, 'Unauthorized', corsHeaders);
      }
      const admin = await isAdminUser(user, supabase);
      if (!admin) {
        return errorResponse(403, 'Forbidden', corsHeaders);
      }
    }

    if (!checkRateLimit('daily-worker:global', 2, 60 * 1000)) {
      return errorResponse(429, 'Daily worker rate limit exceeded', corsHeaders);
    }

    const now = new Date();
    const trHour = (now.getUTCHours() + 3) % 24;

    const isMorning = trHour >= 5 && trHour <= 12;
    const isEvening = trHour >= 16 && trHour <= 23;

    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayMonthDay = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const tomorrowMonthDay = `${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    const todayDateString = today.toISOString().split('T')[0];
    const tomorrowDateString = tomorrow.toISOString().split('T')[0];
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];

    const { data: users, error } = await supabase
      .from('user_settings')
      .select('user_id, push_subscription, fcm_token, notification_preferences, employment_start_date')
      .or('push_subscription.not.is.null,fcm_token.not.is.null');

    if (error) {
      console.error('[daily-worker] Users fetch error:', error);
      return errorResponse(500, 'Daily worker failed', corsHeaders);
    }

    const { data: allReminders } = await supabase
      .from('reminders')
      .select('user_id, content, time_range, date, end_date')
      .eq('is_completed', false);

    const { data: absentLogs } = await supabase
      .from('work_logs')
      .select('user_id, log_date')
      .eq('status', 'absent')
      .gte('log_date', firstDayOfMonth);

    const absentCounts: Record<string, number> = {};
    if (absentLogs) {
      absentLogs.forEach((log) => {
        absentCounts[log.user_id] = (absentCounts[log.user_id] || 0) + 1;
      });
    }

    let sentCount = 0;
    const dbNotifications = [];
    const fcmReady = isFcmConfigured();

    const sendAndLog = async (user_id, sub, fcmToken, type, title, message, link, isInteractive = true) => {
      if (vapidPublicKey && vapidPrivateKey && isValidPushEndpoint(sub?.endpoint)) {
        await webPush.sendNotification(sub, JSON.stringify({ title, message, url: link })).catch(() => {});
      }
      if (fcmReady && fcmToken) {
        const fcmRes = await sendFcmNotification({ token: fcmToken, title, body: message, url: link });
        if (!fcmRes.ok && fcmRes.unregistered) {
          await supabase.from('user_settings').update({ fcm_token: null, fcm_platform: null }).eq('user_id', user_id);
        }
      }
      dbNotifications.push({ user_id, type, title, message, link, is_interactive: isInteractive });
      sentCount++;
    };

    for (const user of users || []) {
      const prefs = user.notification_preferences || {};
      const sub = user.push_subscription;
      const fcmToken = user.fcm_token;
      const uid = user.user_id;

      if (prefs.reminders && allReminders) {
        const userRems = allReminders.filter((r) => r.user_id === uid);
        const todayRems = userRems.filter((r) =>
          r.end_date ? (todayDateString >= r.date && todayDateString <= r.end_date) : r.date === todayDateString
        );
        const tomorrowRems = userRems.filter((r) =>
          r.end_date ? (tomorrowDateString >= r.date && tomorrowDateString <= r.end_date) : r.date === tomorrowDateString
        );
        const overdueRems = userRems.filter((r) =>
          r.end_date ? (r.end_date < todayDateString) : (r.date < todayDateString)
        );

        if (isMorning && todayRems.length > 0) {
          const msg = todayRems.length === 1
            ? `[Bugün] ${todayRems[0].time_range ? '(' + todayRems[0].time_range + ') ' : ''}${todayRems[0].content}`
            : `Bugün için planlanmış ${todayRems.length} adet göreviniz bulunuyor.`;
          await sendAndLog(uid, sub, fcmToken, 'reminder', "⏰ Bugünün Planı", msg, "/", true);
        }

        if (isEvening && tomorrowRems.length > 0) {
          const msg = tomorrowRems.length === 1
            ? `[Yarın] ${tomorrowRems[0].time_range ? '(' + tomorrowRems[0].time_range + ') ' : ''}${tomorrowRems[0].content}`
            : `Yarın için planlanmış ${tomorrowRems.length} adet göreviniz bulunuyor.`;
          await sendAndLog(uid, sub, fcmToken, 'reminder', "📅 Yarına Dair Notunuz Var", msg, "/", true);
        }

        if (isEvening && today.getDay() === 0 && overdueRems.length > 0) {
          const msg = overdueRems.length === 1
            ? `Süresi geçen görev: ${overdueRems[0].content}`
            : `Tamamlanmamış ve süresi geçmiş ${overdueRems.length} adet göreviniz bulunuyor.`;
          await sendAndLog(uid, sub, fcmToken, 'risk', "⚠️ Geciken Görevleriniz Var!", msg, "/", true);
        }
      }

      if (isEvening) {
        if (prefs.shift_changes && today.getDay() === 0) {
          await sendAndLog(uid, sub, fcmToken, 'shift', "🔄 Yarın Yeni Hafta!", "Vardiyanız değişiyor olabilir. Uyku düzeninizi ayarlamayı unutmayın.", "/", true);
        }
        if (prefs.payroll && tomorrow.getDate() === 1) {
          await sendAndLog(uid, sub, fcmToken, 'payroll', "💰 Aylık Bordronuz Hazır", "Bu ayı tamamladık. Toplam hakedişinizi görmek için dokunun.", "/calculations", true);
        }
        if (prefs.holidays && NATIONAL_HOLIDAYS.includes(tomorrowMonthDay)) {
          await sendAndLog(uid, sub, fcmToken, 'holiday', "🎉 Yarın Resmi Tatil!", "Mesaiye kalırsanız takvime işlemeyi unutmayın, çift yevmiye yazılacak.", "/worktime", true);
        }
        if (prefs.annual_leave && user.employment_start_date) {
          const empDate = user.employment_start_date;
          const empMonthDay = empDate.substring(5, 10);
          const empYear = parseInt(empDate.substring(0, 4), 10);
          if (empMonthDay === todayMonthDay && today.getFullYear() > empYear) {
            const workedYears = today.getFullYear() - empYear;
            await sendAndLog(uid, sub, fcmToken, 'annual_leave', "🌴 Yıllık İzniniz Güncellendi!", `Tebrikler! İşyerinizde ${workedYears}. yılınızı doldurdunuz. Yeni izin haklarınızı kontrol edin.`, "/calculations", true);
          }
        }
        if (prefs.risks && absentCounts[uid] >= 2) {
          await sendAndLog(uid, sub, fcmToken, 'risk', "⚠️ Yasal Devamsızlık Riski!", `Bu ay ${absentCounts[uid]} gün devamsızlık girdiniz. İş Kanunu sınırına yaklaşıyorsunuz.`, "/faq", true);
        }
        if (prefs.daily_log) {
          await sendAndLog(uid, sub, fcmToken, 'shift', "📝 Mesainizi Girdiniz mi?", "Bugün çalıştıysanız veya mesaiye kaldıysanız takvime işlemeyi unutmayın.", "/worktime", true);
        }
        if (prefs.weekly_summary && today.getDay() === 0) {
          await sendAndLog(uid, sub, fcmToken, 'shift', "📊 Haftalık Raporunuz", "Bu haftayı geride bıraktık. Toplam mesai sürenizi ve istatistiklerinizi takvimden inceleyebilirsiniz.", "/worktime", true);
        }
        if (prefs.night_shift_health && (today.getDay() === 2 || today.getDay() === 5)) {
          const randomTip = HEALTH_TIPS[Math.floor(Math.random() * HEALTH_TIPS.length)];
          await sendAndLog(uid, sub, fcmToken, 'shift', "🌙 Gece Vardiyası Asistanı", randomTip, "/faq", true);
        }
      }
    }

    if (dbNotifications.length > 0) {
      await supabase.from('notifications').insert(dbNotifications);
    }

    return jsonResponse(
      { success: true, processedUsers: (users || []).length, notificationsSent: sentCount },
      200,
      corsHeaders
    );
  } catch (error) {
    console.error('[daily-worker] Error:', error);
    return errorResponse(500, 'Daily worker failed', corsHeaders);
  }
});
