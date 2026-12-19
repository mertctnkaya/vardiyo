-- =========================================================================
-- VARDİYO - ANTI-SPAM, QUOTAS & PAYLOAD SIZE GUARDS (IDEMPOTENT)
-- Supabase Dashboard -> SQL Editor alanında çalıştırınız.
-- =========================================================================

-- 1. CHECK (...) NOT VALID kısıtlamaları (mevcut satırları kırmadan yeni INSERT/UPDATE'leri doğrular)
DO $$
BEGIN
  -- work_logs
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_work_logs_note_len') THEN
    ALTER TABLE public.work_logs
      ADD CONSTRAINT chk_work_logs_note_len
      CHECK (note IS NULL OR char_length(note) <= 1000) NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_work_logs_frozen_len') THEN
    ALTER TABLE public.work_logs
      ADD CONSTRAINT chk_work_logs_frozen_len
      CHECK (frozen_shift_name IS NULL OR char_length(frozen_shift_name) <= 120) NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_work_logs_hours_range') THEN
    ALTER TABLE public.work_logs
      ADD CONSTRAINT chk_work_logs_hours_range
      CHECK (hours IS NULL OR (hours >= -24 AND hours <= 48)) NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_work_logs_yevmiye_range') THEN
    ALTER TABLE public.work_logs
      ADD CONSTRAINT chk_work_logs_yevmiye_range
      CHECK (custom_yevmiye IS NULL OR (custom_yevmiye >= 0 AND custom_yevmiye <= 200000)) NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_work_logs_date_range') THEN
    ALTER TABLE public.work_logs
      ADD CONSTRAINT chk_work_logs_date_range
      CHECK (log_date >= DATE '2000-01-01' AND log_date <= DATE '2100-12-31') NOT VALID;
  END IF;

  -- contact_messages
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_contact_messages_len') THEN
    ALTER TABLE public.contact_messages
      ADD CONSTRAINT chk_contact_messages_len
      CHECK (
        (name IS NULL OR char_length(name) <= 120)
        AND (contact_info IS NULL OR char_length(contact_info) <= 200)
        AND (topic IS NULL OR char_length(topic) <= 120)
        AND (message IS NULL OR char_length(message) <= 4000)
      ) NOT VALID;
  END IF;

  -- ticket_replies
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_ticket_replies_len') THEN
    ALTER TABLE public.ticket_replies
      ADD CONSTRAINT chk_ticket_replies_len
      CHECK (
        (message IS NULL OR char_length(message) <= 4000)
        AND (attachment_url IS NULL OR char_length(attachment_url) <= 500)
      ) NOT VALID;
  END IF;

  -- reminders
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_reminders_title_len') THEN
    ALTER TABLE public.reminders
      ADD CONSTRAINT chk_reminders_title_len
      CHECK (title IS NULL OR char_length(title) <= 300) NOT VALID;
  END IF;

  -- user_cvs
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_cvs_payload_len') THEN
    ALTER TABLE public.user_cvs
      ADD CONSTRAINT chk_user_cvs_payload_len
      CHECK (
        (job_title IS NULL OR char_length(job_title) <= 160)
        AND (form_data IS NULL OR octet_length(form_data::text) <= 102400)
      ) NOT VALID;
  END IF;
END $$;

-- 2. Kullanıcı Bazlı Kota & Hız Limiti Trigger Fonksiyonları
CREATE OR REPLACE FUNCTION public.enforce_contact_messages_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_open_count integer;
  v_recent_count integer;
  v_daily_count integer;
BEGIN
  IF auth.role() = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.user_id IS NULL THEN
    RAISE EXCEPTION 'Destek talebi oluşturmak için giriş yapmalısınız.'
      USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_open_count
  FROM public.contact_messages
  WHERE user_id = NEW.user_id
    AND status IS DISTINCT FROM 'closed';

  IF v_open_count >= 5 THEN
    RAISE EXCEPTION 'Açık destek talebi sınırına (5) ulaştınız. Lütfen mevcut taleplerinizin sonuçlanmasını bekleyin.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT COUNT(*) INTO v_recent_count
  FROM public.contact_messages
  WHERE user_id = NEW.user_id
    AND created_at >= now() - interval '60 seconds';

  IF v_recent_count >= 1 THEN
    RAISE EXCEPTION 'Yeni bir destek talebi açmadan önce lütfen 1 dakika bekleyin.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT COUNT(*) INTO v_daily_count
  FROM public.contact_messages
  WHERE user_id = NEW.user_id
    AND created_at >= now() - interval '24 hours';

  IF v_daily_count >= 10 THEN
    RAISE EXCEPTION 'Günlük destek talebi sınırına ulaştınız.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_contact_messages_quota ON public.contact_messages;
CREATE TRIGGER trg_enforce_contact_messages_quota
  BEFORE INSERT ON public.contact_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_contact_messages_quota();

CREATE OR REPLACE FUNCTION public.enforce_ticket_replies_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recent_count integer;
  v_ticket_count integer;
BEGIN
  IF auth.role() = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_recent_count
  FROM public.ticket_replies
  WHERE sender_id = NEW.sender_id
    AND created_at >= now() - interval '60 seconds';

  IF v_recent_count >= 15 THEN
    RAISE EXCEPTION 'Çok hızlı mesaj gönderiyorsunuz. Lütfen birkaç saniye bekleyin.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT COUNT(*) INTO v_ticket_count
  FROM public.ticket_replies
  WHERE ticket_id = NEW.ticket_id;

  IF v_ticket_count >= 200 THEN
    RAISE EXCEPTION 'Bu destek talebi mesaj sınırına ulaştı. Lütfen yeni bir talep oluşturun.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_ticket_replies_quota ON public.ticket_replies;
CREATE TRIGGER trg_enforce_ticket_replies_quota
  BEFORE INSERT ON public.ticket_replies
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_ticket_replies_quota();

CREATE OR REPLACE FUNCTION public.enforce_user_cvs_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cv_count integer;
BEGIN
  IF auth.role() = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_cv_count
  FROM public.user_cvs
  WHERE user_id = NEW.user_id;

  IF v_cv_count >= 15 THEN
    RAISE EXCEPTION 'En fazla 15 adet kayıtlı CV bulundurabilirsiniz. Lütfen eski bir CV silip tekrar deneyin.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_user_cvs_quota ON public.user_cvs;
CREATE TRIGGER trg_enforce_user_cvs_quota
  BEFORE INSERT ON public.user_cvs
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_user_cvs_quota();

CREATE OR REPLACE FUNCTION public.enforce_reminders_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reminder_count integer;
BEGIN
  IF auth.role() = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_reminder_count
  FROM public.reminders
  WHERE user_id = NEW.user_id;

  IF v_reminder_count >= 200 THEN
    RAISE EXCEPTION 'Hatırlatıcı sınırına (200) ulaştınız.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_reminders_quota ON public.reminders;
CREATE TRIGGER trg_enforce_reminders_quota
  BEFORE INSERT ON public.reminders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_reminders_quota();
