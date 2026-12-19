import { useEffect, useRef } from 'react';
import { isNative } from '../../utils/isNative';

export const TURNSTILE_SITE_KEY = (
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || ''
).trim();

export const IS_TURNSTILE_ENABLED = TURNSTILE_SITE_KEY.length > 0;

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const BRIDGE_ORIGIN = 'https://vardiyo.vercel.app';

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: 'dark' | 'light' | 'auto';
  appearance?: 'always' | 'execute' | 'interaction-only';
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement | string, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

interface TurnstileBridgeMessage {
  source?: string;
  type?: 'token' | 'expired' | 'error';
  token?: string | null;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileScriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  turnstileScriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.turnstile) resolve(window.turnstile);
        else reject(new Error('Turnstile API unavailable'));
      });
      existing.addEventListener('error', () => {
        turnstileScriptPromise = null;
        reject(new Error('Turnstile script failed to load'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error('Turnstile API unavailable'));
    };
    script.onerror = () => {
      turnstileScriptPromise = null;
      reject(new Error('Turnstile script failed to load'));
    };
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

interface TurnstileWidgetProps {
  onTokenChange: (token: string | null) => void;
  resetKey?: number;
}

export default function TurnstileWidget({ onTokenChange, resetKey = 0 }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  const isFirstResetRef = useRef(true);

  useEffect(() => {
    onTokenChangeRef.current = onTokenChange;
  }, [onTokenChange]);

  // Web Turnstile widget
  useEffect(() => {
    if (!IS_TURNSTILE_ENABLED || isNative()) return;

    let cancelled = false;

    loadTurnstileScript()
      .then((api) => {
        if (cancelled || !containerRef.current) return;
        widgetIdRef.current = api.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'dark',
          appearance: 'interaction-only',
          callback: (token: string) => onTokenChangeRef.current(token),
          'expired-callback': () => onTokenChangeRef.current(null),
          'error-callback': () => onTokenChangeRef.current(null),
        });
      })
      .catch(() => {
        if (!cancelled) onTokenChangeRef.current(null);
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup failure
        }
        widgetIdRef.current = null;
      }
    };
  }, []);

  // Native bridge message listener
  useEffect(() => {
    if (!IS_TURNSTILE_ENABLED || !isNative()) return;

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== BRIDGE_ORIGIN) return;
      const data = event.data as TurnstileBridgeMessage | null;
      if (!data || data.source !== 'vardiyo-turnstile') return;

      if (data.type === 'token' && typeof data.token === 'string' && data.token.length > 0) {
        onTokenChangeRef.current(data.token);
      } else if (data.type === 'expired' || data.type === 'error') {
        onTokenChangeRef.current(null);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Reset widget when resetKey increments
  useEffect(() => {
    if (!IS_TURNSTILE_ENABLED) return;
    if (isFirstResetRef.current) {
      isFirstResetRef.current = false;
      return;
    }

    onTokenChangeRef.current(null);
    if (isNative()) {
      iframeRef.current?.contentWindow?.postMessage(
        { source: 'vardiyo-turnstile-parent', type: 'reset' },
        BRIDGE_ORIGIN
      );
    } else if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // ignore reset failure
      }
    }
  }, [resetKey]);

  if (!IS_TURNSTILE_ENABLED) return null;

  if (isNative()) {
    const bridgeUrl = `${BRIDGE_ORIGIN}/turnstile-bridge.html?sitekey=${encodeURIComponent(TURNSTILE_SITE_KEY)}`;
    return (
      <div className="flex justify-center w-full min-h-[66px]">
        <iframe
          ref={iframeRef}
          src={bridgeUrl}
          title="Güvenlik Doğrulaması"
          className="w-full h-[66px] border-0 bg-transparent overflow-hidden rounded-xl"
        />
      </div>
    );
  }

  return <div ref={containerRef} className="flex justify-center w-full min-h-[66px]" />;
}
