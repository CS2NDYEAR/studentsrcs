-- ===========================================================
-- STUDENT SERVICES SYSTEM — SUPABASE SQL SCHEMA
-- Run this in your Supabase project's SQL Editor.
-- Execute the full script once against a fresh database.
-- ===========================================================

-- ---- Extensions --------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ===========================================================
-- 1. USER PROFILES
--    Mirrors auth.users with extra student/admin fields.
-- ===========================================================
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id   TEXT,
  full_name    TEXT,
  email        TEXT,
  year_level   TEXT,
  role         TEXT NOT NULL DEFAULT 'student'
                    CHECK (role IN ('student', 'admin')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Automatically create a profile row whenever a new auth user signs up.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, student_id, year_level, role)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'student_id',
    NEW.raw_user_meta_data->>'year_level',
    COALESCE(NEW.raw_user_meta_data->>'role', 'student')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ===========================================================
-- 2. CATEGORIES
-- ===========================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name       TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed defaults
INSERT INTO public.categories (name) VALUES
  ('Academic'),
  ('Financial'),
  ('Scholarship'),
  ('Enrollment'),
  ('Graduation'),
  ('Discipline'),
  ('Health & Wellness'),
  ('Other')
ON CONFLICT (name) DO NOTHING;

-- ===========================================================
-- 3. RESPONSE TEMPLATES
-- ===========================================================
CREATE TABLE IF NOT EXISTS public.response_templates (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed one starter template
INSERT INTO public.response_templates (title, content) VALUES
  ('General Acknowledgement',
   'Thank you for reaching out to the Student Services Office. We have received your request and will process it within 3-5 business days. Please expect a follow-up from our team.')
ON CONFLICT DO NOTHING;

-- ===========================================================
-- 4. APPOINTMENT SLOTS
-- ===========================================================
CREATE TABLE IF NOT EXISTS public.appointment_slots (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  date         DATE NOT NULL,
  time_window  TEXT NOT NULL DEFAULT 'Morning (8AM - 12PM)',
  max_capacity INTEGER NOT NULL DEFAULT 10,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (date, time_window)
);

-- ===========================================================
-- 5. REQUESTS
-- ===========================================================
CREATE TABLE IF NOT EXISTS public.requests (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type             TEXT NOT NULL CHECK (type IN ('Concern', 'Appointment', 'Inquiry')),
  subject          TEXT NOT NULL,
  description      TEXT NOT NULL,
  category         TEXT,
  status           TEXT NOT NULL DEFAULT 'Pending'
                        CHECK (status IN ('Draft', 'Pending', 'In Progress', 'Resolved', 'Rejected')),
  attachment_urls  TEXT[]   DEFAULT '{}',
  -- Appointment-specific
  preferred_date   DATE,
  time_window      TEXT,
  mode             TEXT CHECK (mode IN ('In-Person', 'Online', NULL)),
  -- Admin fields
  admin_note       TEXT,
  -- Soft delete
  deleted_at       TIMESTAMPTZ,
  deletion_reason  TEXT,
  -- Timestamps
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-update updated_at on every row change
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS requests_set_updated_at ON public.requests;
CREATE TRIGGER requests_set_updated_at
  BEFORE UPDATE ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ===========================================================
-- 6. AUDIT LOGS
-- ===========================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_id  UUID NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  admin_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  old_status  TEXT,
  new_status  TEXT,
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-insert audit log when request status changes
CREATE OR REPLACE FUNCTION public.log_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.audit_logs (request_id, action, old_status, new_status)
    VALUES (NEW.id, 'Status changed', OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS requests_log_status ON public.requests;
CREATE TRIGGER requests_log_status
  AFTER UPDATE ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.log_status_change();

-- ===========================================================
-- 7. ROW LEVEL SECURITY (RLS)
-- ===========================================================

-- Enable RLS
ALTER TABLE public.user_profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.response_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_slots  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs         ENABLE ROW LEVEL SECURITY;

-- ---- Helper: is the current user an admin? ------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- ---- user_profiles -----------------------------------------
-- Users can read/update their own profile; admins can read all.
CREATE POLICY "Own profile read"   ON public.user_profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Own profile update" ON public.user_profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Admin read all"     ON public.user_profiles FOR UPDATE USING (public.is_admin());
CREATE POLICY "Service insert"     ON public.user_profiles FOR INSERT WITH CHECK (auth.uid() = id OR public.is_admin());

-- ---- categories --------------------------------------------
-- Anyone authenticated can read; only admins can write.
CREATE POLICY "Auth read categories"   ON public.categories FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Admin insert category"  ON public.categories FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Admin delete category"  ON public.categories FOR DELETE USING (public.is_admin());
CREATE POLICY "Admin update category"  ON public.categories FOR UPDATE USING (public.is_admin());

-- ---- response_templates ------------------------------------
CREATE POLICY "Auth read templates"   ON public.response_templates FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Admin write templates" ON public.response_templates FOR ALL   USING (public.is_admin());

-- ---- appointment_slots -------------------------------------
CREATE POLICY "Auth read slots"   ON public.appointment_slots FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Admin write slots" ON public.appointment_slots FOR ALL   USING (public.is_admin());

-- ---- requests ----------------------------------------------
-- Students: CRUD on their own non-deleted requests.
-- Admins:   full access.
CREATE POLICY "Student read own"   ON public.requests FOR SELECT USING (
  auth.uid() = user_id AND deleted_at IS NULL
  OR public.is_admin()
);
CREATE POLICY "Student insert own" ON public.requests FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Student update own" ON public.requests FOR UPDATE USING (
  (auth.uid() = user_id AND status = 'Pending') OR public.is_admin()
);
CREATE POLICY "Admin full access"  ON public.requests FOR DELETE USING (public.is_admin());

-- ---- audit_logs --------------------------------------------
-- Only admins can read or insert audit logs.
CREATE POLICY "Admin audit logs"   ON public.audit_logs FOR ALL USING (public.is_admin());
CREATE POLICY "Trigger insert log" ON public.audit_logs FOR INSERT WITH CHECK (TRUE); -- allow trigger inserts

-- ===========================================================
-- 8. STORAGE BUCKET
-- ===========================================================
-- Run in the Supabase Storage UI or via the API:
--   Bucket name:  request-attachments
--   Public:       false  (use signed URLs)
--   File size limit: 10 MB
--   Allowed MIME types: image/jpeg, image/png, application/pdf,
--     application/msword,
--     application/vnd.openxmlformats-officedocument.wordprocessingml.document

-- Storage RLS (apply in the Supabase Storage Policies UI):
-- 
--   Policy: "Authenticated users upload to own folder"
--   Operation: INSERT
--   Target roles: authenticated
--   USING: bucket_id = 'request-attachments' AND (storage.foldername(name))[1] = auth.uid()::text
--
--   Policy: "Authenticated users read own files"
--   Operation: SELECT
--   Target roles: authenticated
--   USING: bucket_id = 'request-attachments'
--     AND (storage.foldername(name))[1] = auth.uid()::text
--     OR public.is_admin()

-- ===========================================================
-- END OF SCHEMA
-- ===========================================================
