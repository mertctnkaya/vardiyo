-- Paket B: Yevmiye esnek ödeme periyodu yapılandırması (monthly_cycle & tri_monthly)
ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS yevmiye_payment_config jsonb DEFAULT NULL;
