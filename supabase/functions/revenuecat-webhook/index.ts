// @ts-nocheck
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  getCorsHeaders,
  jsonResponse,
  errorResponse,
  timingSafeEqual,
} from '../_shared/security.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GRANT_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'PRODUCT_CHANGE',
  'NON_RENEWING_PURCHASE',
]);
const REVOKE_EVENTS = new Set(['EXPIRATION', 'REFUND']);

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse(405, 'Method not allowed', corsHeaders);
  }

  const webhookSecret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');
  if (!webhookSecret) {
    console.error('[RevenueCat Webhook] REVENUECAT_WEBHOOK_SECRET is not configured');
    return errorResponse(500, 'Webhook configuration error', corsHeaders);
  }

  const rawAuth = req.headers.get('authorization') || '';
  const providedSecret = rawAuth.replace(/^Bearer\s+/i, '').trim();
  if (!providedSecret || !timingSafeEqual(providedSecret, webhookSecret)) {
    return errorResponse(401, 'Unauthorized', corsHeaders);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json();
    const event = body?.event;
    const userId = event?.app_user_id;
    const eventType = event?.type;
    const expirationAtMs = event?.expiration_at_ms;

    if (typeof userId !== 'string' || !UUID_REGEX.test(userId)) {
      return errorResponse(400, 'Invalid user ID', corsHeaders);
    }

    if (!GRANT_EVENTS.has(eventType) && !REVOKE_EVENTS.has(eventType)) {
      return jsonResponse({ message: 'Ignored' }, 200, corsHeaders);
    }

    const { data: existing, error: fetchError } = await supabase
      .from('user_settings')
      .select('role')
      .eq('user_id', userId)
      .maybeSingle();

    if (fetchError) {
      console.error('[RevenueCat Webhook] Failed to fetch user_settings:', fetchError);
      return errorResponse(500, 'Webhook processing failed', corsHeaders);
    }

    let premiumUntil: string | null = null;
    let nextRole = existing?.role === 'admin' ? 'admin' : 'free';

    if (GRANT_EVENTS.has(eventType)) {
      if (eventType === 'NON_RENEWING_PURCHASE' || !expirationAtMs) {
        premiumUntil = '2099-12-31T23:59:59.000Z';
      } else {
        const parsedMs = Number(expirationAtMs);
        const dateObj = new Date(parsedMs);
        if (!Number.isFinite(parsedMs) || isNaN(dateObj.getTime())) {
          return errorResponse(400, 'Invalid expiration timestamp', corsHeaders);
        }
        premiumUntil = dateObj.toISOString();
      }
      nextRole = existing?.role === 'admin' ? 'admin' : 'premium';
    }

    const { error: updateError } = await supabase
      .from('user_settings')
      .update({
        premium_until: premiumUntil,
        role: nextRole,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);

    if (updateError) {
      console.error('[RevenueCat Webhook] Update failed:', updateError);
      return errorResponse(500, 'Webhook processing failed', corsHeaders);
    }

    console.log(`[RevenueCat Webhook] User ${userId} updated to ${nextRole} via ${eventType}`);
    return jsonResponse({ message: 'Success' }, 200, corsHeaders);
  } catch (error) {
    console.error('[RevenueCat Webhook Error]', error);
    return errorResponse(500, 'Webhook processing failed', corsHeaders);
  }
});
