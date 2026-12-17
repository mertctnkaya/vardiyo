-- =========================================================================
-- VARDİYO - WAVE 1 SECURITY HARDENING MIGRATION (IDEMPOTENT)
-- Supabase Dashboard -> SQL Editor alanında çalıştırınız.
-- =========================================================================

-- 1. Tüm public tablolarda RLS'in aktif olduğunu garanti altına al
ALTER TABLE IF EXISTS public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.work_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_cvs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ticket_replies ENABLE ROW LEVEL SECURITY;

-- 2. Mevcut admin kullanıcılarını auth.users.raw_app_meta_data içine senkronize et
UPDATE auth.users u
SET raw_app_meta_data = jsonb_set(
  COALESCE(u.raw_app_meta_data, '{}'::jsonb),
  '{role}',
  '"admin"',
  true
)
FROM public.user_settings us
WHERE us.user_id = u.id
  AND us.role = 'admin';

-- 3. Merkezi Admin Kontrol Fonksiyonu (SECURITY DEFINER + sabit search_path)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.user_settings
    WHERE user_id = auth.uid()
      AND role = 'admin'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- 4. user_settings.role ve premium_until Sütunlarını Client Yazımına Kapat (Privilege Escalation Koruması)
CREATE OR REPLACE FUNCTION public.guard_user_settings_entitlements()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Service role (Edge Functions / RevenueCat Webhook), Postgres admin veya güvenli RPC çağrılarına izin ver
  IF auth.role() = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR current_setting('vardiyo.allow_entitlement_write', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'free';
    NEW.premium_until := NULL;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.premium_until IS DISTINCT FROM OLD.premium_until THEN
      RAISE EXCEPTION 'Unauthorized modification of protected entitlement columns'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_user_settings_entitlements ON public.user_settings;
CREATE TRIGGER trg_guard_user_settings_entitlements
  BEFORE INSERT OR UPDATE ON public.user_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_user_settings_entitlements();

-- 5. Admin Tarafından Güvenli Premium Tanımlama RPC'si
CREATE OR REPLACE FUNCTION public.admin_grant_premium(
  target_user_id uuid,
  new_premium_until timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('vardiyo.allow_entitlement_write', 'on', true);

  UPDATE public.user_settings
  SET
    premium_until = new_premium_until,
    role = CASE
      WHEN role = 'admin' THEN 'admin'
      WHEN new_premium_until IS NOT NULL AND new_premium_until > now() THEN 'premium'
      ELSE 'free'
    END,
    updated_at = now()
  WHERE user_id = target_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_grant_premium(uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_grant_premium(uuid, timestamptz) TO authenticated;

-- 6. Hesap Silme RPC'si Sertleştirme (Kendi hesabını veya admin ise hedef hesabı silme)
CREATE OR REPLACE FUNCTION public.delete_user_account(target_user_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_target uuid;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  v_target := COALESCE(target_user_id, v_caller);

  IF v_target IS DISTINCT FROM v_caller AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.ticket_replies WHERE user_id = v_target OR sender_id = v_target;
  DELETE FROM public.contact_messages WHERE user_id = v_target;
  DELETE FROM public.notifications WHERE user_id = v_target;
  DELETE FROM public.reminders WHERE user_id = v_target;
  DELETE FROM public.work_logs WHERE user_id = v_target;
  DELETE FROM public.user_cvs WHERE user_id = v_target;
  DELETE FROM public.user_settings WHERE user_id = v_target;
  DELETE FROM auth.users WHERE id = v_target;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_user_account(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_user_account(uuid) TO authenticated;

-- 7. ticket_replies IDOR RLS Politikalarını Düzelt
DROP POLICY IF EXISTS "Users can insert their own ticket replies" ON public.ticket_replies;
DROP POLICY IF EXISTS "Users can view their own ticket replies" ON public.ticket_replies;
DROP POLICY IF EXISTS "Users can update their own ticket replies" ON public.ticket_replies;
DROP POLICY IF EXISTS "Users can delete their own ticket replies" ON public.ticket_replies;

CREATE POLICY "Users can view their own ticket replies"
  ON public.ticket_replies
  FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users can insert their own ticket replies"
  ON public.ticket_replies
  FOR INSERT
  WITH CHECK (
    (
      auth.uid() = sender_id
      AND auth.uid() = user_id
      AND EXISTS (
        SELECT 1
        FROM public.contact_messages cm
        WHERE cm.id = ticket_id
          AND cm.user_id = auth.uid()
      )
    )
    OR public.is_admin()
  );

CREATE POLICY "Users can update their own ticket replies"
  ON public.ticket_replies
  FOR UPDATE
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users can delete their own ticket replies"
  ON public.ticket_replies
  FOR DELETE
  USING (auth.uid() = user_id OR public.is_admin());

-- 8. support_attachments Storage Bucket'ını Private Yap ve Boyut/MIME Kısıtla
UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'support_attachments';

DROP POLICY IF EXISTS "Support attachments read access" ON storage.objects;
DROP POLICY IF EXISTS "Support attachments upload access" ON storage.objects;
DROP POLICY IF EXISTS "Support attachments delete access" ON storage.objects;

CREATE POLICY "Support attachments read access"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'support_attachments'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.contact_messages cm
        WHERE cm.id::text = (storage.foldername(name))[1]
          AND cm.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Support attachments upload access"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'support_attachments'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.contact_messages cm
        WHERE cm.id::text = (storage.foldername(name))[1]
          AND cm.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Support attachments delete access"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'support_attachments'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.contact_messages cm
        WHERE cm.id::text = (storage.foldername(name))[1]
          AND cm.user_id = auth.uid()
      )
    )
  );

-- 9. starting_tax_base ve starting_tax_base_month sütunlarını garanti altına al ve kısıtlamaları ekle
ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS starting_tax_base numeric DEFAULT 0;

ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS starting_tax_base_month integer DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'check_starting_tax_base_positive'
  ) THEN
    ALTER TABLE public.user_settings
    ADD CONSTRAINT check_starting_tax_base_positive
    CHECK (starting_tax_base IS NULL OR starting_tax_base >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'check_starting_tax_base_month_range'
  ) THEN
    ALTER TABLE public.user_settings
    ADD CONSTRAINT check_starting_tax_base_month_range
    CHECK (starting_tax_base_month IS NULL OR (starting_tax_base_month BETWEEN 1 AND 12));
  END IF;
END $$;
