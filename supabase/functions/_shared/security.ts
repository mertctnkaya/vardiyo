// @ts-nocheck
const ALLOWED_ORIGINS = new Set([
  'https://vardiyo.vercel.app',
  'http://localhost:5173',
  'http://localhost:4173',
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
]);

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.apple.com',
  '.notify.windows.com',
  '.googleapis.com',
];

const ALLOWED_PUSH_HOSTS = new Set([
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'web.push.apple.com',
  'notify.windows.com',
]);

const rateLimitStore = new Map<string, number[]>();

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://vardiyo.vercel.app';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

export function errorResponse(
  status: number,
  publicMessage: string,
  corsHeaders: Record<string, string>
): Response {
  return jsonResponse({ error: publicMessage }, status, corsHeaders);
}

export function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);

  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    const byteA = i < aBytes.length ? aBytes[i] : 0;
    const byteB = i < bBytes.length ? bBytes[i] : 0;
    diff |= byteA ^ byteB;
  }

  return aBytes.length === bBytes.length && diff === 0;
}

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;

  if (rateLimitStore.size > 500) {
    for (const [k, timestamps] of rateLimitStore.entries()) {
      const valid = timestamps.filter((ts) => ts > cutoff);
      if (valid.length === 0) {
        rateLimitStore.delete(k);
      } else {
        rateLimitStore.set(k, valid);
      }
    }
  }

  const hits = (rateLimitStore.get(key) || []).filter((ts) => ts > cutoff);
  if (hits.length >= maxRequests) {
    rateLimitStore.set(key, hits);
    return false;
  }

  hits.push(now);
  rateLimitStore.set(key, hits);
  return true;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export async function verifyAuthUser(
  req: Request,
  supabaseAdmin: any
): Promise<{ user: any | null; error: string | null }> {
  const token = extractBearerToken(req);
  if (!token) {
    return { user: null, error: 'Missing bearer token' };
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    return { user: null, error: 'Invalid or expired token' };
  }

  return { user: data.user, error: null };
}

export async function isAdminUser(user: any, supabaseAdmin: any): Promise<boolean> {
  if (!user?.id) return false;
  if (user?.app_metadata?.role === 'admin') return true;

  const { data, error } = await supabaseAdmin
    .from('user_settings')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) return false;
  return data?.role === 'admin';
}

export function isValidPushEndpoint(endpoint: string): boolean {
  if (typeof endpoint !== 'string' || !endpoint) return false;
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_PUSH_HOSTS.has(host)) return true;
    return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

export function sanitizeRelativeUrl(url: unknown): string {
  if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') && url.length <= 200) {
    return url;
  }
  return '/';
}
