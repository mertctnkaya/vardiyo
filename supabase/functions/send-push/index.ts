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
  sanitizeRelativeUrl,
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

    if (!checkRateLimit(`send-push:${user.id}`, 10, 60 * 1000)) {
      return errorResponse(429, 'Too many push requests', corsHeaders);
    }

    const fcmReady = isFcmConfigured();
    const webPushReady = Boolean(vapidPublicKey && vapidPrivateKey);

    if (!webPushReady && !fcmReady) {
      console.error('[send-push] Neither VAPID nor FCM is configured');
      return errorResponse(500, 'Push service unavailable', corsHeaders);
    }

    const body = await req.json();
    const resolvedTargetId = typeof body?.targetUserId === 'string' && body.targetUserId.trim()
      ? body.targetUserId.trim()
      : user.id;

    if (resolvedTargetId !== user.id) {
      const admin = await isAdminUser(user, supabase);
      if (!admin) {
        return errorResponse(403, 'Forbidden', corsHeaders);
      }
    }

    const rawPayload = body?.payload || {};
    const title = typeof rawPayload.title === 'string' ? rawPayload.title.trim() : '';
    const message = typeof rawPayload.message === 'string' ? rawPayload.message.trim() : '';

    if (!title || title.length > 120 || !message || message.length > 500) {
      return errorResponse(400, 'Invalid notification payload', corsHeaders);
    }

    const { data: targetSettings, error: fetchError } = await supabase
      .from('user_settings')
      .select('push_subscription, fcm_token')
      .eq('user_id', resolvedTargetId)
      .maybeSingle();

    if (fetchError) {
      console.error('[send-push] DB fetch error:', fetchError);
      return errorResponse(500, 'Failed to send notification', corsHeaders);
    }

    const subscription = targetSettings?.push_subscription;
    const fcmToken = targetSettings?.fcm_token;
    const hasValidWebPush = Boolean(webPushReady && subscription && isValidPushEndpoint(subscription?.endpoint));
    const hasValidFcm = Boolean(fcmReady && fcmToken);

    if (!hasValidWebPush && !hasValidFcm) {
      return errorResponse(404, 'No push subscription or FCM token found', corsHeaders);
    }

    const safeUrl = sanitizeRelativeUrl(rawPayload.url);
    const safePayload = { title, message, url: safeUrl };
    let delivered = false;

    if (hasValidWebPush) {
      await webPush
        .sendNotification(subscription, JSON.stringify(safePayload))
        .then(() => { delivered = true; })
        .catch((e) => console.warn('[send-push] WebPush error:', e));
    }

    if (hasValidFcm) {
      const fcmRes = await sendFcmNotification({
        token: fcmToken,
        title,
        body: message,
        url: safeUrl,
      });
      if (fcmRes.ok) {
        delivered = true;
      } else if (fcmRes.unregistered) {
        await supabase
          .from('user_settings')
          .update({ fcm_token: null, fcm_platform: null })
          .eq('user_id', resolvedTargetId);
      } else {
        console.warn('[send-push] FCM error:', fcmRes.error);
      }
    }

    if (!delivered) {
      return errorResponse(500, 'Failed to deliver notification', corsHeaders);
    }

    return jsonResponse({ success: true, message: 'Notification sent' }, 200, corsHeaders);
  } catch (error) {
    console.error('[send-push] Error:', error);
    return errorResponse(500, 'Failed to send notification', corsHeaders);
  }
});
