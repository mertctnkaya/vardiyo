-- Paket C: Firebase Cloud Messaging (FCM) cihaz token'ları
ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS fcm_token text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS fcm_platform text DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_user_settings_fcm_token
  ON public.user_settings (fcm_token)
  WHERE fcm_token IS NOT NULL;
