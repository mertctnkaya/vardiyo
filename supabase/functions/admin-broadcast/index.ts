// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import webPush from "npm:web-push";
import {
  getCorsHeaders,
  jsonResponse,
  errorResponse,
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

serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse(405, 'Method not allowed', corsHeaders);
  }

  try {
    const { user, error: authError } = await verifyAuthUser(req, supabase);
    if (authError || !user) {
      return errorResponse(401, 'Unauthorized', corsHeaders);
    }

    const admin = await isAdminUser(user, supabase);
    if (!admin) {
      return errorResponse(403, 'Forbidden', corsHeaders);
    }

    if (!checkRateLimit(`admin-broadcast:${user.id}`, 5, 10 * 60 * 1000)) {
      return errorResponse(429, 'Too many broadcast requests. Please wait.', corsHeaders);
    }

    const body = await req.json();
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (!title || title.length > 120 || !message || message.length > 500) {
      return errorResponse(400, 'Invalid title or message length', corsHeaders);
    }

    const { data: users, error } = await supabase
      .from('user_settings')
      .select('user_id, push_subscription, fcm_token, notification_preferences')
      .or('push_subscription.not.is.null,fcm_token.not.is.null');

    if (error) {
      console.error('[admin-broadcast] Fetch users failed:', error);
      return errorResponse(500, 'Broadcast failed', corsHeaders);
    }

    let sentCount = 0;
    const dbNotifications = [];
    const fcmReady = isFcmConfigured();

    for (const target of users || []) {
      const prefs = target.notification_preferences || {};

      if (prefs.app_updates) {
        if (vapidPublicKey && vapidPrivateKey && isValidPushEndpoint(target.push_subscription?.endpoint)) {
          await webPush
            .sendNotification(
              target.push_subscription,
              JSON.stringify({ title, message, url: "/" })
            )
            .catch((e) => console.warn('[admin-broadcast] Push failed for user:', target.user_id, e?.statusCode || e));
        }

        if (fcmReady && target.fcm_token) {
          const fcmRes = await sendFcmNotification({
            token: target.fcm_token,
            title,
            body: message,
            url: '/',
          });
          if (!fcmRes.ok && fcmRes.unregistered) {
            await supabase
              .from('user_settings')
              .update({ fcm_token: null, fcm_platform: null })
              .eq('user_id', target.user_id);
          }
        }

        dbNotifications.push({
          user_id: target.user_id,
          type: 'broadcast',
          title,
          message,
          link: '/',
          is_interactive: true,
        });

        sentCount++;
      }
    }

    if (dbNotifications.length > 0) {
      const { error: dbError } = await supabase.from('notifications').insert(dbNotifications);
      if (dbError) {
        console.error('[admin-broadcast] DB insert error:', dbError);
      }
    }

    return jsonResponse({ success: true, sentCount }, 200, corsHeaders);
  } catch (error) {
    console.error('[admin-broadcast] Error:', error);
    return errorResponse(500, 'Broadcast failed', corsHeaders);
  }
});
