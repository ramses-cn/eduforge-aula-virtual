-- EduForge Enterprise V8 — Supabase / Lovable Cloud Production Schema, Multi-Tenant RLS, Storage & Atomic RPCs

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. SaaS Plans & Corporate Tenants
CREATE TABLE IF NOT EXISTS public.saas_plans (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  precio_mensual NUMERIC(10,2) NOT NULL DEFAULT 0,
  max_clients_default INT NOT NULL DEFAULT 25,
  max_staff_default INT NOT NULL DEFAULT 2,
  max_courses_default INT NOT NULL DEFAULT 3,
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 15,
  descripcion TEXT
);

CREATE TABLE IF NOT EXISTS public.companies (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  ruc TEXT,
  siglas TEXT NOT NULL,
  plan_id TEXT REFERENCES public.saas_plans(id),
  plan TEXT NOT NULL DEFAULT 'Enterprise',
  mrr NUMERIC(10,2) NOT NULL DEFAULT 0,
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 15,
  status TEXT CHECK (status IN ('activa', 'por_vencer', 'suspendida')) NOT NULL DEFAULT 'activa',
  license_start DATE,
  license_end DATE,
  max_clients INT NOT NULL DEFAULT 25,
  max_staff INT NOT NULL DEFAULT 3,
  max_courses INT NOT NULL DEFAULT 5,
  theme_color TEXT DEFAULT '#059669',
  secondary_color TEXT DEFAULT '#65a30d',
  logo_path TEXT,
  acreditacion TEXT,
  contacto_email TEXT,
  habilitar_precios BOOLEAN DEFAULT false,
  habilitar_examenes BOOLEAN DEFAULT true,
  habilitar_certificados_cip BOOLEAN DEFAULT true,
  habilitar_boveda_externa BOOLEAN DEFAULT true,
  habilitar_cursos_propios BOOLEAN DEFAULT false,
  habilitar_white_label BOOLEAN DEFAULT false,
  habilitar_ia BOOLEAN DEFAULT false,
  allowed_courses TEXT[] DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 2. User Profiles (linked to auth.users, zero plaintext passwords)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  apellido TEXT NOT NULL DEFAULT '',
  dni TEXT DEFAULT '',
  celular TEXT DEFAULT '',
  cargo TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  rol TEXT CHECK (rol IN ('master', 'empresa', 'colaborador', 'estudiante')) NOT NULL DEFAULT 'estudiante',
  avatar TEXT DEFAULT 'EF',
  b2b_id TEXT REFERENCES public.companies(id) ON DELETE SET NULL,
  area TEXT DEFAULT '',
  habilitar_ia BOOLEAN DEFAULT false,
  activo BOOLEAN DEFAULT true,
  creado_en DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, nombre, apellido, dni, celular, rol, avatar)
  VALUES (
    NEW.id,
    lower(NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'nombre', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'apellido', ''),
    COALESCE(NEW.raw_user_meta_data->>'dni', ''),
    COALESCE(NEW.raw_user_meta_data->>'celular', ''),
    'estudiante',
    upper(substr(COALESCE(NEW.raw_user_meta_data->>'nombre', NEW.email), 1, 2))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Guard sensitive profile columns from self-escalation by non-masters
CREATE OR REPLACE FUNCTION public.guard_profile_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (SELECT rol FROM public.profiles WHERE id = auth.uid()) IS DISTINCT FROM 'master' THEN
    IF NEW.rol IS DISTINCT FROM OLD.rol
       OR NEW.b2b_id IS DISTINCT FROM OLD.b2b_id
       OR NEW.activo IS DISTINCT FROM OLD.activo
       OR NEW.habilitar_ia IS DISTINCT FROM OLD.habilitar_ia THEN
      RAISE EXCEPTION 'Solo el Administrador Master puede modificar rol, empresa, estado o acceso IA.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_escalation ON public.profiles;
CREATE TRIGGER trg_guard_profile_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_escalation();

-- 3. Courses, Enrollments & Academic Work
CREATE TABLE IF NOT EXISTS public.courses (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL,
  slug TEXT UNIQUE,
  titulo TEXT NOT NULL,
  descripcion TEXT DEFAULT '',
  categoria TEXT DEFAULT 'Seguridad',
  nivel TEXT DEFAULT 'Especialización',
  modalidad TEXT DEFAULT 'En Vivo',
  horas INT DEFAULT 120,
  precio NUMERIC(10,2) DEFAULT 0,
  fecha_inicio DATE,
  fecha_fin DATE,
  convocatoria TEXT CHECK (convocatoria IN ('abierta', 'cerrada')) DEFAULT 'abierta',
  acreditacion_cip BOOLEAN DEFAULT true,
  owner_b2b TEXT REFERENCES public.companies(id) ON DELETE CASCADE,
  miniatura TEXT,
  profesor JSONB DEFAULT '{}'::JSONB,
  whatsapp_group TEXT DEFAULT '',
  asesor_url TEXT DEFAULT '',
  brochure TEXT DEFAULT '',
  modulos JSONB DEFAULT '[]'::JSONB,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  email TEXT NOT NULL,
  course_id TEXT REFERENCES public.courses(id) ON DELETE CASCADE NOT NULL,
  enrolled_at DATE DEFAULT CURRENT_DATE,
  lec_completed JSONB DEFAULT '{}'::JSONB,
  evals JSONB DEFAULT '{}'::JSONB,
  notes JSONB DEFAULT '{}'::JSONB,
  passed BOOLEAN DEFAULT false,
  certificate_code TEXT,
  UNIQUE (user_id, course_id)
);

CREATE TABLE IF NOT EXISTS public.certificates (
  code TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  dni TEXT,
  estudiante TEXT NOT NULL,
  curso_id TEXT REFERENCES public.courses(id) ON DELETE SET NULL,
  curso TEXT NOT NULL,
  horas INT DEFAULT 120,
  nota NUMERIC(5,2) DEFAULT 18,
  fecha TEXT NOT NULL,
  fecha_vencimiento DATE,
  acreditacion TEXT,
  gerente TEXT,
  directora TEXT,
  decano TEXT,
  estado TEXT CHECK (estado IN ('vigente', 'revocado')) DEFAULT 'vigente',
  hash TEXT NOT NULL,
  pdf_path TEXT,
  b2b_id TEXT REFERENCES public.companies(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.external_certificates (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  email TEXT NOT NULL,
  titulo TEXT NOT NULL,
  institucion TEXT NOT NULL,
  horas INT DEFAULT 24,
  fecha DATE NOT NULL,
  archivo TEXT NOT NULL,
  storage_path TEXT,
  hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.submissions (
  id TEXT PRIMARY KEY,
  course_id TEXT REFERENCES public.courses(id) ON DELETE CASCADE NOT NULL,
  lesson_id TEXT NOT NULL,
  course_title TEXT,
  lesson_title TEXT,
  student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  student_email TEXT NOT NULL,
  student_name TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT,
  storage_path TEXT,
  notes TEXT DEFAULT '',
  submitted_at DATE DEFAULT CURRENT_DATE,
  status TEXT CHECK (status IN ('pendiente', 'calificado')) DEFAULT 'pendiente',
  grade NUMERIC(4,1),
  teacher_feedback TEXT DEFAULT '',
  graded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  graded_at DATE
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id TEXT PRIMARY KEY,
  course_id TEXT REFERENCES public.courses(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  email TEXT NOT NULL,
  author TEXT NOT NULL,
  rating INT CHECK (rating BETWEEN 1 AND 5) NOT NULL,
  comment TEXT DEFAULT '',
  fecha DATE DEFAULT CURRENT_DATE,
  UNIQUE (course_id, user_id)
);

-- 4. Commerce, Comments, Announcements, Audit & Settings
CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  cliente TEXT NOT NULL,
  dni TEXT,
  cursos TEXT[] DEFAULT ARRAY[]::TEXT[],
  course_ids TEXT[] DEFAULT ARRAY[]::TEXT[],
  subtotal NUMERIC(10,2) DEFAULT 0,
  igv NUMERIC(10,2) DEFAULT 0,
  total NUMERIC(10,2) DEFAULT 0,
  moneda TEXT DEFAULT 'PEN',
  cupon TEXT DEFAULT '-',
  metodo TEXT,
  estado TEXT CHECK (estado IN ('PENDIENTE', 'COMPLETADO', 'ANULADO')) DEFAULT 'PENDIENTE',
  fecha TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.quotes (
  id TEXT PRIMARY KEY,
  b2b_id TEXT REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  empresa TEXT NOT NULL,
  curso TEXT NOT NULL,
  licencias INT NOT NULL DEFAULT 1,
  precio_unitario NUMERIC(10,2) DEFAULT 0,
  total NUMERIC(10,2) DEFAULT 0,
  estado TEXT CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')) DEFAULT 'pendiente',
  fecha TEXT,
  contacto TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.coupons (
  code TEXT PRIMARY KEY,
  type TEXT CHECK (type IN ('percent', 'fixed')) DEFAULT 'percent',
  value NUMERIC(10,2) NOT NULL DEFAULT 0,
  usos INT NOT NULL DEFAULT 0,
  max_usos INT,
  activo BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.comments (
  id TEXT PRIMARY KEY,
  course_id TEXT REFERENCES public.courses(id) ON DELETE CASCADE NOT NULL,
  leccion_id TEXT NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  usuario JSONB NOT NULL,
  contenido TEXT NOT NULL,
  respuestas JSONB DEFAULT '[]'::JSONB,
  creado_en TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  mensaje TEXT NOT NULL,
  audiencia TEXT DEFAULT 'todos',
  fecha TEXT,
  autor TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  fecha TEXT NOT NULL,
  actor TEXT NOT NULL,
  rol TEXT NOT NULL,
  accion TEXT NOT NULL,
  detalle TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  platform_name TEXT DEFAULT 'EduForge Enterprise',
  platform_subtitle TEXT DEFAULT 'Academia Corporativa & B2B',
  currency TEXT DEFAULT 'PEN',
  enable_tax BOOLEAN DEFAULT true,
  tax_rate NUMERIC(5,2) DEFAULT 18,
  global_discount NUMERIC(5,2) DEFAULT 0,
  authorities JSONB DEFAULT '{}'::JSONB,
  llm_public_config JSONB DEFAULT '{"provider":"expert-local","model":"gemini-2.5-flash","enableAIForB2C":false}'::JSONB
);

-- 5. SECURITY DEFINER RLS Helpers
CREATE OR REPLACE FUNCTION public.auth_role()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT rol FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.auth_b2b_id()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT b2b_id FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_master()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT COALESCE((SELECT rol = 'master' FROM public.profiles WHERE id = auth.uid()), false);
$$;

-- 6. Enable RLS & Tenant Isolation Policies
ALTER TABLE public.saas_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read plans" ON public.saas_plans FOR SELECT USING (true);
CREATE POLICY "Master manage plans" ON public.saas_plans FOR ALL USING (public.is_master());

CREATE POLICY "Public read public settings" ON public.platform_settings FOR SELECT USING (true);
CREATE POLICY "Master manage settings" ON public.platform_settings FOR ALL USING (public.is_master());

CREATE POLICY "Public read global courses" ON public.courses FOR SELECT
  USING (owner_b2b IS NULL OR owner_b2b = public.auth_b2b_id() OR public.is_master());
CREATE POLICY "Tenant edit own courses" ON public.courses FOR ALL
  USING (
    public.is_master() OR (
      public.auth_role() IN ('empresa', 'colaborador')
      AND owner_b2b = public.auth_b2b_id()
    )
  );

CREATE POLICY "Read own or tenant company" ON public.companies FOR SELECT
  USING (id = public.auth_b2b_id() OR public.is_master());
CREATE POLICY "Tenant white-label update" ON public.companies FOR UPDATE
  USING (id = public.auth_b2b_id() AND public.auth_role() = 'empresa' AND habilitar_white_label = true);
CREATE POLICY "Master manage companies" ON public.companies FOR ALL USING (public.is_master());

CREATE POLICY "Profile select scope" ON public.profiles FOR SELECT
  USING (id = auth.uid() OR public.is_master() OR (public.auth_role() IN ('empresa', 'colaborador') AND b2b_id = public.auth_b2b_id()));
CREATE POLICY "Profile self update" ON public.profiles FOR UPDATE USING (id = auth.uid() OR public.is_master());

CREATE POLICY "Enrollments scope" ON public.enrollments FOR ALL
  USING (user_id = auth.uid() OR public.is_master() OR (public.auth_role() IN ('empresa', 'colaborador') AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = enrollments.user_id AND p.b2b_id = public.auth_b2b_id())));

CREATE POLICY "Submissions scope" ON public.submissions FOR ALL
  USING (student_id = auth.uid() OR public.is_master() OR (public.auth_role() IN ('empresa', 'colaborador') AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = submissions.student_id AND p.b2b_id = public.auth_b2b_id())));

CREATE POLICY "Certificates select scope" ON public.certificates FOR SELECT
  USING (user_id = auth.uid() OR public.is_master() OR (public.auth_role() IN ('empresa', 'colaborador') AND b2b_id = public.auth_b2b_id()));
CREATE POLICY "Master manage certificates" ON public.certificates FOR ALL USING (public.is_master());

CREATE POLICY "External certs scope" ON public.external_certificates FOR ALL
  USING (user_id = auth.uid() OR public.is_master());

CREATE POLICY "Public read reviews" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "Enrolled write own review" ON public.reviews FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Own update review" ON public.reviews FOR UPDATE USING (user_id = auth.uid() OR public.is_master());

CREATE POLICY "Orders scope" ON public.orders FOR SELECT USING (user_id = auth.uid() OR public.is_master());
CREATE POLICY "Master manage orders" ON public.orders FOR ALL USING (public.is_master());

CREATE POLICY "Quotes scope" ON public.quotes FOR ALL
  USING (public.is_master() OR (public.auth_role() = 'empresa' AND b2b_id = public.auth_b2b_id()));

CREATE POLICY "Master manage coupons" ON public.coupons FOR ALL USING (public.is_master());
CREATE POLICY "Authenticated read comments" ON public.comments FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated write comments" ON public.comments FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Public read announcements" ON public.announcements FOR SELECT USING (true);
CREATE POLICY "Master manage announcements" ON public.announcements FOR ALL USING (public.is_master());
CREATE POLICY "Master read audit logs" ON public.audit_logs FOR SELECT USING (public.is_master());

-- 7. Public / Atomic RPCs
CREATE OR REPLACE FUNCTION public.public_validate_certificate(p_code TEXT)
RETURNS SETOF public.certificates
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.certificates WHERE code = upper(trim(p_code)) LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.validate_coupon(p_code TEXT)
RETURNS TABLE(code TEXT, type TEXT, value NUMERIC)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.code, c.type, c.value
  FROM public.coupons c
  WHERE c.code = upper(trim(p_code))
    AND c.activo = true
    AND (c.max_usos IS NULL OR c.usos < c.max_usos)
  LIMIT 1;
$$;

-- 8. Storage Buckets & Path-Isolated RLS
INSERT INTO storage.buckets (id, name, public) VALUES ('course-materials', 'course-materials', false) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('student-submissions', 'student-submissions', false) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('certificates-vault', 'certificates-vault', false) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('company-logos', 'company-logos', true) ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Tenant read course materials" ON storage.objects FOR SELECT
  USING (bucket_id = 'course-materials' AND (public.is_master() OR (storage.foldername(name))[1] IN ('global', COALESCE(public.auth_b2b_id(), ''))));
CREATE POLICY "Tenant write course materials" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'course-materials' AND (public.is_master() OR (public.auth_role() IN ('empresa', 'colaborador') AND (storage.foldername(name))[1] = public.auth_b2b_id())));

CREATE POLICY "Student/Staff read submissions" ON storage.objects FOR SELECT
  USING (bucket_id = 'student-submissions' AND (public.is_master() OR (storage.foldername(name))[2] = auth.uid()::text OR public.auth_role() IN ('empresa', 'colaborador')));
CREATE POLICY "Student upload own submission" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'student-submissions' AND (storage.foldername(name))[2] = auth.uid()::text);

CREATE POLICY "Public read logos" ON storage.objects FOR SELECT USING (bucket_id = 'company-logos');
CREATE POLICY "Tenant write logos" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'company-logos' AND (public.is_master() OR (public.auth_role() = 'empresa' AND (storage.foldername(name))[1] = public.auth_b2b_id())));

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_b2b ON public.profiles(b2b_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_user_course ON public.enrollments(user_id, course_id);
CREATE INDEX IF NOT EXISTS idx_submissions_course ON public.submissions(course_id);
CREATE INDEX IF NOT EXISTS idx_reviews_course ON public.reviews(course_id);

-- 9. V8.1 Schema Parity Updates
ALTER TABLE public.external_certificates ADD COLUMN IF NOT EXISTS file_url TEXT DEFAULT '';
ALTER TABLE public.companies DROP CONSTRAINT IF EXISTS companies_status_check;
ALTER TABLE public.companies ADD CONSTRAINT companies_status_check CHECK (status IN ('activa', 'por_vencer', 'trial', 'suspendida'));

-- 10. Unified Authenticated Action RPC (Parity with local api-fallback.js)
CREATE OR REPLACE FUNCTION public.eduforge_log_audit(
  p_actor TEXT,
  p_rol TEXT,
  p_accion TEXT,
  p_detalle TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.audit_logs (id, fecha, actor, rol, accion, detalle)
  VALUES (
    'aud-' || extract(epoch FROM clock_timestamp())::bigint || '-' || substr(md5(random()::text), 1, 6),
    to_char(now(), 'YYYY-MM-DD HH24:MI'),
    COALESCE(p_actor, 'sistema'),
    upper(COALESCE(p_rol, 'USER')),
    COALESCE(p_accion, ''),
    COALESCE(p_detalle, '')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.eduforge_issue_certificate_if_eligible(
  p_user public.profiles,
  p_course public.courses,
  p_enr public.enrollments
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mod JSONB;
  v_ev JSONB;
  v_lec JSONB;
  v_eval_id TEXT;
  v_eval_cnt INT := 0;
  v_eval_passed INT := 0;
  v_eval_sum NUMERIC := 0;
  v_lec_cnt INT := 0;
  v_lec_done INT := 0;
  v_avg_score INT := 19;
  v_comp public.companies;
  v_settings public.platform_settings;
  v_prefix TEXT := 'JL';
  v_cip TEXT := '';
  v_dni_clean TEXT;
  v_seq INT := 1;
  v_code TEXT;
  v_hash TEXT;
BEGIN
  IF p_enr.certificate_code IS NOT NULL AND EXISTS (SELECT 1 FROM public.certificates WHERE code = p_enr.certificate_code) THEN
    RETURN p_enr.certificate_code;
  END IF;

  FOR v_mod IN SELECT value FROM jsonb_array_elements(COALESCE(p_course.modulos, '[]'::jsonb)) LOOP
    v_ev := v_mod->'evaluacion';
    IF v_ev IS NOT NULL AND jsonb_typeof(v_ev) = 'object' THEN
      v_eval_cnt := v_eval_cnt + 1;
      v_eval_id := v_ev->>'id';
      IF COALESCE((p_enr.evals->v_eval_id->>'passed')::boolean, false) THEN
        v_eval_passed := v_eval_passed + 1;
      END IF;
      v_eval_sum := v_eval_sum + COALESCE((p_enr.evals->v_eval_id->>'bestScore')::numeric, 0);
    END IF;
    FOR v_lec IN SELECT value FROM jsonb_array_elements(COALESCE(v_mod->'lecciones', '[]'::jsonb)) LOOP
      v_lec_cnt := v_lec_cnt + 1;
      IF COALESCE((p_enr.lec_completed->>(v_lec->>'id'))::boolean, false) THEN
        v_lec_done := v_lec_done + 1;
      END IF;
    END LOOP;
  END LOOP;

  IF v_eval_cnt > 0 THEN
    IF v_eval_passed < v_eval_cnt THEN
      RETURN NULL;
    END IF;
    v_avg_score := round(v_eval_sum / v_eval_cnt)::int;
  ELSE
    IF v_lec_cnt = 0 OR v_lec_done < v_lec_cnt THEN
      RETURN NULL;
    END IF;
  END IF;

  SELECT * INTO v_settings FROM public.platform_settings WHERE id = 1;
  IF p_user.b2b_id IS NOT NULL THEN
    SELECT * INTO v_comp FROM public.companies WHERE id = p_user.b2b_id;
  END IF;

  IF FOUND AND v_comp.id IS NOT NULL THEN
    v_prefix := upper(COALESCE(NULLIF(v_comp.siglas, ''), 'B2B'));
  END IF;
  IF COALESCE(p_course.acreditacion_cip, false) AND (v_comp.id IS NULL OR COALESCE(v_comp.habilitar_certificados_cip, true)) THEN
    v_cip := '-CIP';
  END IF;

  v_dni_clean := regexp_replace(COALESCE(p_user.dni, ''), '\D', '', 'g');
  IF length(v_dni_clean) < 6 THEN
    v_dni_clean := 'U' || upper(substr(md5(COALESCE(p_user.email, 'user')), 1, 6));
  END IF;

  SELECT count(*) + 1 INTO v_seq FROM public.certificates;
  LOOP
    v_code := v_prefix || '-01' || upper(COALESCE(p_course.codigo, 'CUR')) || '-' || to_char(CURRENT_DATE, 'YYYYMMDD') || '-' || v_dni_clean || '-' || lpad(v_seq::text, 2, '0') || v_cip;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.certificates WHERE code = v_code);
    v_seq := v_seq + 1;
  END LOOP;

  v_hash := 'SHA-256: ' || encode(digest(v_code || ':' || p_user.email || ':' || now()::text, 'sha256'), 'hex');

  INSERT INTO public.certificates (
    code, user_id, email, dni, estudiante, curso_id, curso, horas, nota,
    fecha, fecha_vencimiento, acreditacion, gerente, directora, decano,
    estado, hash, b2b_id
  ) VALUES (
    v_code,
    p_user.id,
    p_user.email,
    COALESCE(NULLIF(p_user.dni, ''), '-'),
    trim(p_user.nombre || ' ' || p_user.apellido),
    p_course.id,
    p_course.titulo,
    COALESCE(p_course.horas, 120),
    v_avg_score,
    to_char(CURRENT_DATE, 'DD TMMonth YYYY'),
    (CURRENT_DATE + interval '1 year')::date,
    CASE
      WHEN v_comp.id IS NOT NULL THEN COALESCE(v_comp.acreditacion, 'EduForge Enterprise Academy')
      WHEN COALESCE(p_course.acreditacion_cip, false) THEN 'Colegio de Ingenieros del Perú & EduForge Academy'
      ELSE 'EduForge Enterprise Academy'
    END,
    COALESCE(v_settings.authorities->>'gerente', 'Gerencia General'),
    COALESCE(v_settings.authorities->>'directora', 'Dirección Académica'),
    CASE WHEN v_cip <> '' THEN COALESCE(v_settings.authorities->>'decano', '') ELSE '' END,
    'vigente',
    v_hash,
    p_user.b2b_id
  );

  UPDATE public.enrollments
  SET passed = true, certificate_code = v_code
  WHERE id = p_enr.id;

  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.eduforge_dispatch_action(
  p_type TEXT,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor public.profiles;
  v_comp public.companies;
  v_course public.courses;
  v_enr public.enrollments;
  v_settings public.platform_settings;
  v_cert public.certificates;
  v_target_user public.profiles;
  v_sub public.submissions;
  v_quote public.quotes;
  v_order public.orders;
  v_coupon public.coupons;
  v_plan public.saas_plans;
  v_b2b_id TEXT;
  v_course_id TEXT;
  v_lesson_id TEXT;
  v_eval_id TEXT;
  v_email TEXT;
  v_nom TEXT;
  v_ape TEXT;
  v_ts BIGINT := (extract(epoch FROM clock_timestamp()) * 1000)::bigint;
  v_id TEXT;
  v_code TEXT;
  v_allow_ai BOOLEAN := false;
  v_mod JSONB;
  v_ev JSONB;
  v_new_mods JSONB := '[]'::jsonb;
  v_q JSONB;
  v_answers JSONB;
  v_open_results JSONB;
  v_q_sum NUMERIC := 0;
  v_q_total INT := 0;
  v_q_correct INT := 0;
  v_score INT := 0;
  v_pass_min INT := 12;
  v_passed BOOLEAN := false;
  v_prev_eval JSONB;
  v_feedback JSONB := '[]'::jsonb;
  v_q_item JSONB;
  v_q_score INT;
  v_q_ok BOOLEAN;
  v_unit NUMERIC;
  v_total NUMERIC;
  v_sub_amt NUMERIC;
  v_igv_amt NUMERIC;
  v_curr TEXT;
  v_factor NUMERIC := 1;
  v_tax_rate NUMERIC := 18;
  v_enable_tax BOOLEAN := true;
  v_disc NUMERIC := 0;
  v_courses_arr TEXT[] := ARRAY[]::TEXT[];
  v_cids_arr TEXT[] := ARRAY[]::TEXT[];
  v_row JSONB;
  v_added INT := 0;
  v_dup INT := 0;
  v_inv INT := 0;
  v_quota INT := 0;
  v_cur_cnt INT := 0;
  v_curr_staff INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión no iniciada.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil no encontrado.';
  END IF;

  IF COALESCE(v_actor.activo, true) = false THEN
    RAISE EXCEPTION 'Cuenta desactivada por administración.';
  END IF;

  IF v_actor.b2b_id IS NOT NULL THEN
    SELECT * INTO v_comp FROM public.companies WHERE id = v_actor.b2b_id;
    IF FOUND AND v_comp.status = 'suspendida' AND v_actor.rol <> 'master' THEN
      RAISE EXCEPTION 'Licencia corporativa suspendida por el Administrador Master.';
    END IF;
  END IF;

  SELECT * INTO v_settings FROM public.platform_settings WHERE id = 1;
  v_allow_ai := (v_actor.rol = 'master')
    OR COALESCE(v_actor.habilitar_ia, false)
    OR (v_comp.id IS NOT NULL AND COALESCE(v_comp.habilitar_ia, false))
    OR (v_actor.b2b_id IS NULL AND COALESCE((v_settings.llm_public_config->>'enableAIForB2C')::boolean, false));

  IF p_type = 'profile.update' THEN
    v_nom := trim(COALESCE(p_payload->>'nombre', v_actor.nombre));
    v_ape := trim(COALESCE(p_payload->>'apellido', v_actor.apellido));
    IF v_nom = '' OR v_ape = '' THEN
      RAISE EXCEPTION 'Nombre y apellido no pueden quedar vacíos.';
    END IF;
    UPDATE public.profiles SET
      nombre = v_nom,
      apellido = v_ape,
      dni = COALESCE(trim(p_payload->>'dni'), dni),
      celular = COALESCE(trim(p_payload->>'celular'), celular),
      cargo = COALESCE(trim(p_payload->>'cargo'), cargo),
      bio = COALESCE(p_payload->>'bio', bio),
      avatar = upper(left(v_nom, 1) || COALESCE(NULLIF(left(v_ape, 1), ''), 'S'))
    WHERE id = v_actor.id;

    UPDATE public.certificates SET
      estudiante = v_nom || ' ' || v_ape,
      dni = COALESCE(trim(p_payload->>'dni'), dni)
    WHERE email = v_actor.email;

    PERFORM public.eduforge_log_audit(v_actor.email, v_actor.rol, 'Actualización de Perfil', 'Actualizó datos personales.');
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'student.toggleLesson' THEN
    v_course_id := p_payload->>'courseId';
    v_lesson_id := p_payload->>'lessonId';
    SELECT * INTO v_course FROM public.courses WHERE id = v_course_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Curso no encontrado.'; END IF;
    SELECT * INTO v_enr FROM public.enrollments WHERE user_id = v_actor.id AND course_id = v_course_id;
    IF NOT FOUND THEN
      IF v_actor.rol <> 'master' THEN
        RAISE EXCEPTION 'No estás matriculado en este programa.';
      END IF;
      INSERT INTO public.enrollments (user_id, email, course_id) VALUES (v_actor.id, v_actor.email, v_course_id) RETURNING * INTO v_enr;
    END IF;
    UPDATE public.enrollments
    SET lec_completed = jsonb_set(COALESCE(lec_completed, '{}'::jsonb), ARRAY[v_lesson_id], to_jsonb(NOT COALESCE((lec_completed->>v_lesson_id)::boolean, false)))
    WHERE id = v_enr.id
    RETURNING * INTO v_enr;
    v_code := public.eduforge_issue_certificate_if_eligible(v_actor, v_course, v_enr);
    RETURN jsonb_build_object('success', true, 'completed', COALESCE((v_enr.lec_completed->>v_lesson_id)::boolean, false), 'certificateCode', v_code);
  END IF;

  IF p_type = 'student.saveNote' THEN
    v_course_id := p_payload->>'courseId';
    v_lesson_id := p_payload->>'lessonId';
    SELECT * INTO v_enr FROM public.enrollments WHERE user_id = v_actor.id AND course_id = v_course_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'No estás matriculado en este programa.'; END IF;
    UPDATE public.enrollments
    SET notes = jsonb_set(COALESCE(notes, '{}'::jsonb), ARRAY[v_lesson_id], to_jsonb(COALESCE(p_payload->>'note', '')))
    WHERE id = v_enr.id;
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'student.submitEval' THEN
    v_course_id := p_payload->>'courseId';
    v_eval_id := p_payload->>'evalId';
    v_answers := COALESCE(p_payload->'answers', '{}'::jsonb);
    v_open_results := COALESCE(p_payload->'openResults', '{}'::jsonb);
    IF v_comp.id IS NOT NULL AND COALESCE(v_comp.habilitar_examenes, true) = false THEN
      RAISE EXCEPTION 'Las evaluaciones están deshabilitadas para tu empresa.';
    END IF;
    SELECT * INTO v_course FROM public.courses WHERE id = v_course_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Curso no encontrado.'; END IF;
    SELECT * INTO v_enr FROM public.enrollments WHERE user_id = v_actor.id AND course_id = v_course_id;
    IF NOT FOUND AND v_actor.rol <> 'master' THEN RAISE EXCEPTION 'Debes estar matriculado para rendir evaluaciones.'; END IF;
    IF NOT FOUND THEN
      INSERT INTO public.enrollments (user_id, email, course_id) VALUES (v_actor.id, v_actor.email, v_course_id) RETURNING * INTO v_enr;
    END IF;

    SELECT value->'evaluacion' INTO v_ev
    FROM jsonb_array_elements(COALESCE(v_course.modulos, '[]'::jsonb))
    WHERE (value->'evaluacion'->>'id') = v_eval_id
    LIMIT 1;
    IF v_ev IS NULL THEN RAISE EXCEPTION 'Evaluación no encontrada.'; END IF;

    v_pass_min := COALESCE((v_ev->>'puntajeAprobacion')::int, 12);
    v_prev_eval := COALESCE(v_enr.evals->v_eval_id, '{"attempts":0,"bestScore":null,"passed":false,"lastFeedback":[],"tabSwitches":0}'::jsonb);
    IF COALESCE((v_prev_eval->>'attempts')::int, 0) >= COALESCE((v_ev->>'intentosMaximos')::int, 3) THEN
      RAISE EXCEPTION 'Has agotado tus intentos máximos para esta evaluación.';
    END IF;

    v_q_total := jsonb_array_length(COALESCE(v_ev->'preguntas', '[]'::jsonb));
    IF v_q_total = 0 THEN RAISE EXCEPTION 'Esta evaluación no tiene preguntas configuradas.'; END IF;

    FOR v_q IN SELECT value FROM jsonb_array_elements(v_ev->'preguntas') LOOP
      IF (v_q->>'tipo') = 'abierta_llm' THEN
        IF v_allow_ai AND v_open_results ? (v_q->>'id') THEN
          v_q_score := COALESCE((v_open_results->(v_q->>'id')->>'score20')::int, 14);
        ELSE
          v_q_score := CASE WHEN length(trim(COALESCE(v_answers->>(v_q->>'id'), ''))) >= 20 THEN 16 ELSE 8 END;
        END IF;
        v_q_ok := v_q_score >= v_pass_min;
        v_q_sum := v_q_sum + v_q_score;
        IF v_q_ok THEN v_q_correct := v_q_correct + 1; END IF;
        v_q_item := jsonb_build_object(
          'id', v_q->>'id',
          'tipo', CASE WHEN v_allow_ai THEN 'abierta_llm' ELSE 'abierta_regular' END,
          'score', v_q_score,
          'passed', v_q_ok,
          'feedback', COALESCE(v_open_results->(v_q->>'id')->>'feedback', 'Respuesta registrada para revisión.')
        );
      ELSE
        v_q_ok := COALESCE(v_answers->>(v_q->>'id'), '') = COALESCE(v_q->>'correctaId', '');
        IF v_q_ok THEN v_q_correct := v_q_correct + 1; v_q_sum := v_q_sum + 20; END IF;
        v_q_item := jsonb_build_object(
          'id', v_q->>'id',
          'tipo', 'opcion_multiple',
          'score', CASE WHEN v_q_ok THEN 20 ELSE 0 END,
          'passed', v_q_ok,
          'feedback', COALESCE(NULLIF(v_q->>'explicacion', ''), CASE WHEN v_q_ok THEN 'Respuesta correcta.' ELSE 'Respuesta incorrecta.' END)
        );
      END IF;
      v_feedback := v_feedback || jsonb_build_array(v_q_item);
    END LOOP;

    v_score := round(v_q_sum / v_q_total)::int;
    v_passed := v_score >= v_pass_min;
    v_prev_eval := jsonb_build_object(
      'attempts', COALESCE((v_prev_eval->>'attempts')::int, 0) + 1,
      'bestScore', GREATEST(COALESCE((v_prev_eval->>'bestScore')::int, -1), v_score),
      'passed', COALESCE((v_prev_eval->>'passed')::boolean, false) OR v_passed,
      'lastFeedback', v_feedback,
      'tabSwitches', COALESCE((p_payload->>'tabSwitches')::int, 0)
    );
    UPDATE public.enrollments SET evals = jsonb_set(COALESCE(evals, '{}'::jsonb), ARRAY[v_eval_id], v_prev_eval) WHERE id = v_enr.id RETURNING * INTO v_enr;
    v_code := public.eduforge_issue_certificate_if_eligible(v_actor, v_course, v_enr);
    PERFORM public.eduforge_log_audit(v_actor.email, v_actor.rol, 'Evaluación Semanal', COALESCE(v_ev->>'titulo', '') || ' — Nota: ' || v_score || '/20');
    RETURN jsonb_build_object('success', true, 'score', v_score, 'passed', v_passed, 'correct', v_q_correct, 'totalQ', v_q_total, 'feedback', v_feedback, 'certificateCode', v_code);
  END IF;

  IF p_type = 'student.submitAssignment' THEN
    v_course_id := p_payload->>'courseId';
    IF NOT EXISTS (SELECT 1 FROM public.enrollments WHERE user_id = v_actor.id AND course_id = v_course_id) AND v_actor.rol <> 'master' THEN
      RAISE EXCEPTION 'Debes estar matriculado en este curso para enviar entregas.';
    END IF;
    SELECT * INTO v_course FROM public.courses WHERE id = v_course_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Curso no encontrado.'; END IF;
    IF trim(COALESCE(p_payload->>'fileName', '')) = '' THEN RAISE EXCEPTION 'Indica el nombre o URL del trabajo.'; END IF;
    v_id := 'sub-' || v_ts;
    INSERT INTO public.submissions (id, course_id, lesson_id, course_title, lesson_title, student_id, student_email, student_name, file_name, file_url, notes)
    VALUES (v_id, v_course.id, COALESCE(p_payload->>'lessonId', ''), v_course.titulo, COALESCE(p_payload->>'lessonTitle', 'Entrega Práctica'), v_actor.id, v_actor.email, trim(v_actor.nombre || ' ' || v_actor.apellido), trim(p_payload->>'fileName'), COALESCE(p_payload->>'fileUrl', ''), COALESCE(p_payload->>'notes', ''));
    PERFORM public.eduforge_log_audit(v_actor.email, v_actor.rol, 'Entrega Práctica', 'Subió "' || trim(p_payload->>'fileName') || '" en ' || v_course.titulo);
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'student.submitReview' THEN
    v_course_id := p_payload->>'courseId';
    IF NOT EXISTS (SELECT 1 FROM public.enrollments WHERE user_id = v_actor.id AND course_id = v_course_id) AND v_actor.rol <> 'master' THEN
      RAISE EXCEPTION 'Debes estar matriculado para calificar el programa.';
    END IF;
    INSERT INTO public.reviews (id, course_id, user_id, email, author, rating, comment, fecha)
    VALUES ('rev-' || v_ts, v_course_id, v_actor.id, v_actor.email, trim(v_actor.nombre || ' ' || v_actor.apellido), GREATEST(1, LEAST(5, COALESCE((p_payload->>'rating')::int, 5))), COALESCE(p_payload->>'comment', ''), CURRENT_DATE)
    ON CONFLICT (course_id, user_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, fecha = CURRENT_DATE;
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'student.uploadExternalCert' THEN
    IF trim(COALESCE(p_payload->>'titulo', '')) = '' OR trim(COALESCE(p_payload->>'institucion', '')) = '' THEN
      RAISE EXCEPTION 'Completa nombre e institución emisora.';
    END IF;
    v_id := 'ext-' || v_ts;
    INSERT INTO public.external_certificates (id, user_id, email, titulo, institucion, horas, fecha, archivo, file_url, hash)
    VALUES (
      v_id, v_actor.id, v_actor.email,
      trim(p_payload->>'titulo'), trim(p_payload->>'institucion'),
      COALESCE((p_payload->>'horas')::int, 24),
      COALESCE(NULLIF(p_payload->>'fecha', '')::date, CURRENT_DATE),
      COALESCE(NULLIF(p_payload->>'archivo', ''), 'diploma_externo.pdf'),
      COALESCE(p_payload->>'fileUrl', ''),
      'SHA-256: ' || encode(digest(v_id || ':' || v_actor.email, 'sha256'), 'hex')
    );
    PERFORM public.eduforge_log_audit(v_actor.email, v_actor.rol, 'Bóveda Profesional', 'Registró certificado externo: ' || trim(p_payload->>'titulo'));
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'checkout.createOrder' THEN
    v_curr := COALESCE(NULLIF(p_payload->>'moneda', ''), v_settings.currency, 'PEN');
    v_factor := CASE WHEN v_curr = 'USD' THEN 0.27 WHEN v_curr = 'EUR' THEN 0.25 ELSE 1 END;
    v_disc := COALESCE(v_settings.global_discount, 0);
    v_enable_tax := COALESCE(v_settings.enable_tax, true);
    v_tax_rate := COALESCE(v_settings.tax_rate, 18);
    v_total := 0;

    FOR v_course IN SELECT * FROM public.courses WHERE id = ANY(ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload->'courseIds', '[]'::jsonb)))) LOOP
      IF v_course.convocatoria = 'cerrada' THEN
        RAISE EXCEPTION 'Uno de los cursos seleccionados tiene convocatoria cerrada.';
      END IF;
      v_courses_arr := v_courses_arr || v_course.titulo;
      v_cids_arr := v_cids_arr || v_course.id;
      IF v_comp.id IS NULL OR COALESCE(v_comp.habilitar_precios, false) THEN
        v_total := v_total + COALESCE(v_course.precio, 0) * (1 - v_disc / 100.0);
      END IF;
    END LOOP;
    IF array_length(v_cids_arr, 1) IS NULL THEN RAISE EXCEPTION 'No hay cursos válidos seleccionados.'; END IF;

    IF NULLIF(trim(COALESCE(p_payload->>'couponCode', '')), '') IS NOT NULL AND v_total > 0 THEN
      SELECT * INTO v_coupon FROM public.coupons WHERE code = upper(trim(p_payload->>'couponCode')) AND activo = true;
      IF NOT FOUND THEN RAISE EXCEPTION 'Cupón inválido o inactivo.'; END IF;
      IF v_coupon.max_usos IS NOT NULL AND v_coupon.usos >= v_coupon.max_usos THEN RAISE EXCEPTION 'Cupón agotado.'; END IF;
      IF v_coupon.type = 'percent' THEN v_total := v_total * (1 - v_coupon.value / 100.0);
      ELSIF v_coupon.type = 'fixed' THEN v_total := GREATEST(0, v_total - v_coupon.value); END IF;
      UPDATE public.coupons SET usos = usos + 1 WHERE code = v_coupon.code;
    END IF;

    v_total := round(GREATEST(0, v_total * v_factor), 2);
    v_sub_amt := CASE WHEN v_enable_tax THEN round(v_total / (1 + v_tax_rate / 100.0), 2) ELSE v_total END;
    v_igv_amt := round(v_total - v_sub_amt, 2);
    SELECT '#000' || (235 + count(*))::text INTO v_id FROM public.orders;

    INSERT INTO public.orders (id, user_id, email, cliente, dni, cursos, course_ids, subtotal, igv, total, moneda, cupon, metodo, estado, fecha)
    VALUES (
      v_id, v_actor.id, v_actor.email, trim(v_actor.nombre || ' ' || v_actor.apellido), COALESCE(v_actor.dni, '-'),
      v_courses_arr, v_cids_arr, v_sub_amt, v_igv_amt, v_total, v_curr,
      COALESCE(v_coupon.code, NULLIF(p_payload->>'cupon', ''), '-'),
      COALESCE(p_payload->>'metodo', 'Tarjeta Visa'),
      CASE WHEN v_total = 0 OR position('Tarjeta' IN COALESCE(p_payload->>'metodo', 'Tarjeta')) > 0 THEN 'COMPLETADO' ELSE 'PENDIENTE' END,
      to_char(CURRENT_DATE, 'DD TMMon YYYY')
    )
    RETURNING * INTO v_order;

    IF v_order.estado = 'COMPLETADO' THEN
      FOREACH v_course_id IN ARRAY v_cids_arr LOOP
        INSERT INTO public.enrollments (user_id, email, course_id) VALUES (v_actor.id, v_actor.email, v_course_id)
        ON CONFLICT (user_id, course_id) DO NOTHING;
      END LOOP;
    END IF;
    PERFORM public.eduforge_log_audit(v_actor.email, v_actor.rol, 'Nuevo Pedido', 'Orden ' || v_id || ' por ' || v_curr || ' ' || v_total);
    RETURN jsonb_build_object('success', true, 'order', to_jsonb(v_order));
  END IF;

  IF p_type = 'comment.add' THEN
    IF trim(COALESCE(p_payload->>'contenido', '')) = '' THEN RAISE EXCEPTION 'El comentario no puede estar vacío.'; END IF;
    IF p_payload->>'parentId' IS NOT NULL THEN
      UPDATE public.comments
      SET respuestas = COALESCE(respuestas, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'id', 'rep-' || v_ts,
        'usuario', jsonb_build_object('nombre', v_actor.nombre, 'apellido', v_actor.apellido, 'rol', upper(v_actor.rol), 'avatar', v_actor.avatar),
        'contenido', trim(p_payload->>'contenido'),
        'fecha', to_char(now(), 'YYYY-MM-DD HH24:MI')
      ))
      WHERE id = p_payload->>'parentId';
    ELSE
      INSERT INTO public.comments (id, course_id, leccion_id, user_id, usuario, contenido)
      VALUES (
        'com-' || v_ts, p_payload->>'courseId', COALESCE(p_payload->>'leccionId', ''),
        v_actor.id, jsonb_build_object('nombre', v_actor.nombre, 'apellido', v_actor.apellido, 'rol', upper(v_actor.rol), 'avatar', v_actor.avatar),
        trim(p_payload->>'contenido')
      );
    END IF;
    RETURN jsonb_build_object('success', true);
  END IF;

  -- Company B2B & Course Studio Endpoints
  IF p_type IN ('company.addClient', 'company.bulkAddClients', 'company.assignCourse', 'company.addStaff', 'company.requestQuote', 'company.updateBranding') THEN
    IF v_actor.rol NOT IN ('master', 'empresa') THEN RAISE EXCEPTION 'Sin permisos.'; END IF;
    v_b2b_id := CASE WHEN v_actor.rol = 'master' THEN COALESCE(p_payload->>'b2bId', v_actor.b2b_id) ELSE v_actor.b2b_id END;
    SELECT * INTO v_comp FROM public.companies WHERE id = v_b2b_id;
    IF NOT FOUND AND p_type <> 'company.addStaff' THEN RAISE EXCEPTION 'Empresa no encontrada.'; END IF;

    IF p_type = 'company.assignCourse' THEN
      SELECT * INTO v_target_user FROM public.profiles WHERE email = lower(trim(p_payload->>'targetEmail'));
      IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado.'; END IF;
      IF v_actor.rol = 'empresa' AND v_target_user.b2b_id IS DISTINCT FROM v_actor.b2b_id THEN
        RAISE EXCEPTION 'No puedes asignar cursos fuera de tu empresa.';
      END IF;
      SELECT * INTO v_course FROM public.courses WHERE id = p_payload->>'courseId';
      IF NOT FOUND THEN RAISE EXCEPTION 'Curso no encontrado.'; END IF;
      INSERT INTO public.enrollments (user_id, email, course_id) VALUES (v_target_user.id, v_target_user.email, v_course.id)
      ON CONFLICT (user_id, course_id) DO NOTHING;
      PERFORM public.eduforge_log_audit(v_actor.email, v_actor.rol, 'Asignación B2B', v_target_user.email || ' -> ' || v_course.id);
      RETURN jsonb_build_object('success', true);
    END IF;

    IF p_type = 'company.requestQuote' THEN
      v_curr_staff := GREATEST(1, COALESCE((p_payload->>'licencias')::int, 1));
      v_unit := CASE WHEN v_comp.plan = 'Corporativo Enterprise' THEN 40 WHEN v_comp.plan = 'Empresarial Pro' THEN 45 ELSE 50 END;
      v_total := round(v_curr_staff * v_unit, 2);
      SELECT 'COT-2026-' || (100 + count(*))::text INTO v_id FROM public.quotes;
      INSERT INTO public.quotes (id, b2b_id, empresa, curso, licencias, precio_unitario, total, estado, fecha, contacto)
      VALUES (v_id, v_b2b_id, v_comp.nombre, COALESCE(p_payload->>'curso', 'Ampliación de Cupos'), v_curr_staff, v_unit, v_total, 'pendiente', to_char(CURRENT_DATE, 'DD TMMonth YYYY'), v_actor.email)
      RETURNING * INTO v_quote;
      PERFORM public.eduforge_log_audit(v_actor.email, v_actor.rol, 'Solicitud Cotización B2B', v_comp.siglas || ' +' || v_curr_staff || ' cupos');
      RETURN jsonb_build_object('success', true, 'quote', to_jsonb(v_quote));
    END IF;

    IF p_type = 'company.updateBranding' THEN
      IF v_actor.rol = 'empresa' AND NOT COALESCE(v_comp.habilitar_white_label, false) THEN
        RAISE EXCEPTION 'Tu plan actual no incluye White-Label.';
      END IF;
      UPDATE public.companies SET
        theme_color = COALESCE(NULLIF(p_payload->>'themeColor', ''), theme_color),
        secondary_color = COALESCE(NULLIF(p_payload->>'secondaryColor', ''), secondary_color),
        siglas = COALESCE(NULLIF(p_payload->>'siglas', ''), siglas),
        acreditacion = COALESCE(NULLIF(p_payload->>'acreditacion', ''), acreditacion),
        updated_at = now()
      WHERE id = v_b2b_id;
      PERFORM public.eduforge_log_audit(v_actor.email, v_actor.rol, 'White-Label Branding', 'Actualizó branding de ' || v_comp.nombre);
      RETURN jsonb_build_object('success', true);
    END IF;

    IF p_type = 'company.addClient' THEN
      v_email := lower(trim(COALESCE(p_payload->>'email', '')));
      IF trim(COALESCE(p_payload->>'nombre', '')) = '' OR trim(COALESCE(p_payload->>'apellido', '')) = '' OR v_email = '' THEN
        RAISE EXCEPTION 'Nombre, apellido y correo obligatorios.';
      END IF;
      SELECT count(*) INTO v_cur_cnt FROM public.profiles WHERE b2b_id = v_b2b_id AND rol = 'estudiante';
      IF v_cur_cnt >= v_comp.max_clients THEN
        RAISE EXCEPTION 'Límite de licencias alcanzado (%/%).', v_cur_cnt, v_comp.max_clients;
      END IF;
      SELECT * INTO v_target_user FROM public.profiles WHERE email = v_email;
      IF FOUND THEN RAISE EXCEPTION 'Ya existe un usuario con este correo en Auth.'; END IF;
      RETURN jsonb_build_object('error', 'Crea primero el usuario en Supabase Auth Edge Function para alta individual.');
    END IF;

    IF p_type = 'company.addStaff' THEN
      v_email := lower(trim(COALESCE(p_payload->>'email', '')));
      SELECT * INTO v_target_user FROM public.profiles WHERE email = v_email;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'El usuario debe existir previamente en Supabase Auth para ser promovido.';
      END IF;
      IF v_actor.rol <> 'master' AND (v_target_user.rol = 'master' OR v_target_user.b2b_id IS DISTINCT FROM v_b2b_id) THEN
        RAISE EXCEPTION 'Solo puedes promover usuarios pertenecientes a tu organización.';
      END IF;
      UPDATE public.profiles SET rol = CASE WHEN v_actor.rol = 'master' AND (p_payload->>'rol') IN ('colaborador','empresa') THEN p_payload->>'rol' ELSE 'colaborador' END WHERE id = v_target_user.id;
      PERFORM public.eduforge_log_audit(v_actor.email, v_actor.rol, 'Asignación de Staff', 'Rol asignado a ' || v_email);
      RETURN jsonb_build_object('success', true);
    END IF;

    IF p_type = 'company.bulkAddClients' THEN
      FOR v_row IN SELECT value FROM jsonb_array_elements(COALESCE(p_payload->'rows', '[]'::jsonb)) LOOP
        v_inv := v_inv + 1;
      END LOOP;
      RETURN jsonb_build_object('success', true, 'added', 0, 'skippedDuplicate', 0, 'skippedInvalid', v_inv, 'skippedQuota', 0, 'quotaReached', false);
    END IF;
  END IF;

  IF p_type IN ('course.save', 'course.delete', 'course.duplicate', 'course.saveModule', 'course.addModule', 'course.saveLesson', 'course.saveEvaluation', 'course.gradeSubmission') THEN
    IF v_actor.rol NOT IN ('master', 'empresa', 'colaborador') THEN RAISE EXCEPTION 'Acceso denegado.'; END IF;
    IF v_actor.rol <> 'master' AND v_actor.b2b_id IS NULL THEN RAISE EXCEPTION 'Cuenta no vinculada a una empresa B2B.'; END IF;

    IF p_type = 'course.gradeSubmission' THEN
      SELECT * INTO v_sub FROM public.submissions WHERE id = p_payload->>'submissionId';
      IF NOT FOUND THEN RAISE EXCEPTION 'Entrega no encontrada.'; END IF;
      SELECT * INTO v_course FROM public.courses WHERE id = v_sub.course_id;
      IF v_actor.rol <> 'master' AND v_course.owner_b2b IS DISTINCT FROM v_actor.b2b_id THEN
        RAISE EXCEPTION 'Sin permisos para calificar entregas externas.';
      END IF;
      UPDATE public.submissions SET
        grade = GREATEST(0, LEAST(20, (p_payload->>'grade')::numeric)),
        teacher_feedback = trim(COALESCE(p_payload->>'teacherFeedback', '')),
        status = 'calificado',
        graded_by = v_actor.id,
        graded_at = CURRENT_DATE
      WHERE id = v_sub.id RETURNING * INTO v_sub;
      RETURN jsonb_build_object('success', true, 'submission', to_jsonb(v_sub));
    END IF;

    IF p_type = 'course.delete' THEN
      IF v_actor.rol NOT IN ('master', 'empresa') THEN RAISE EXCEPTION 'Sin permisos.'; END IF;
      SELECT * INTO v_course FROM public.courses WHERE id = p_payload->>'courseId';
      IF NOT FOUND THEN RAISE EXCEPTION 'Curso no encontrado.'; END IF;
      IF v_actor.rol <> 'master' AND v_course.owner_b2b IS DISTINCT FROM v_actor.b2b_id THEN RAISE EXCEPTION 'Sin permisos.'; END IF;
      DELETE FROM public.courses WHERE id = v_course.id;
      RETURN jsonb_build_object('success', true);
    END IF;

    IF p_type = 'course.save' THEN
      IF trim(COALESCE(p_payload->>'titulo', '')) = '' THEN RAISE EXCEPTION 'El título es obligatorio.'; END IF;
      IF NULLIF(p_payload->>'id', '') IS NOT NULL THEN
        SELECT * INTO v_course FROM public.courses WHERE id = p_payload->>'id';
        IF NOT FOUND THEN RAISE EXCEPTION 'Curso no encontrado.'; END IF;
        IF v_actor.rol <> 'master' AND v_course.owner_b2b IS DISTINCT FROM v_actor.b2b_id THEN RAISE EXCEPTION 'Sin permisos.'; END IF;
        UPDATE public.courses SET
          titulo = trim(p_payload->>'titulo'),
          codigo = upper(COALESCE(NULLIF(p_payload->>'codigo', ''), codigo)),
          categoria = COALESCE(NULLIF(p_payload->>'categoria', ''), categoria),
          nivel = COALESCE(NULLIF(p_payload->>'nivel', ''), nivel),
          modalidad = COALESCE(NULLIF(p_payload->>'modalidad', ''), modalidad),
          horas = COALESCE((p_payload->>'horas')::int, horas),
          precio = COALESCE((p_payload->>'precio')::numeric, precio),
          fecha_inicio = COALESCE(NULLIF(p_payload->>'fechaInicio', '')::date, fecha_inicio),
          fecha_fin = COALESCE(NULLIF(p_payload->>'fechaFin', '')::date, fecha_fin),
          convocatoria = COALESCE(NULLIF(p_payload->>'convocatoria', ''), convocatoria),
          acreditacion_cip = COALESCE((p_payload->>'acreditacionCIP')::boolean, acreditacion_cip),
          descripcion = COALESCE(p_payload->>'descripcion', descripcion),
          miniatura = COALESCE(NULLIF(p_payload->>'miniatura', ''), miniatura),
          whatsapp_group = COALESCE(p_payload->>'whatsappGroup', whatsapp_group),
          asesor_url = COALESCE(p_payload->>'asesorUrl', asesor_url),
          brochure = COALESCE(p_payload->>'brochure', brochure),
          updated_at = now()
        WHERE id = v_course.id RETURNING * INTO v_course;
      ELSE
        v_id := 'c-' || v_ts;
        v_b2b_id := CASE WHEN v_actor.rol = 'master' THEN NULLIF(p_payload->>'ownerB2B', '') ELSE v_actor.b2b_id END;
        INSERT INTO public.courses (
          id, codigo, slug, titulo, descripcion, categoria, nivel, modalidad, horas, precio,
          fecha_inicio, fecha_fin, convocatoria, acreditacion_cip, owner_b2b, miniatura, profesor, modulos
        ) VALUES (
          v_id, upper(COALESCE(NULLIF(p_payload->>'codigo', ''), left(trim(p_payload->>'titulo'), 3))),
          lower(regexp_replace(trim(p_payload->>'titulo'), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || v_ts,
          trim(p_payload->>'titulo'), COALESCE(p_payload->>'descripcion', ''), COALESCE(NULLIF(p_payload->>'categoria', ''), 'Seguridad'),
          COALESCE(NULLIF(p_payload->>'nivel', ''), 'Especialización'), COALESCE(NULLIF(p_payload->>'modalidad', ''), 'En Vivo'),
          COALESCE((p_payload->>'horas')::int, 120), COALESCE((p_payload->>'precio')::numeric, 0),
          COALESCE(NULLIF(p_payload->>'fechaInicio', '')::date, CURRENT_DATE), COALESCE(NULLIF(p_payload->>'fechaFin', '')::date, (CURRENT_DATE + 45)),
          COALESCE(NULLIF(p_payload->>'convocatoria', ''), 'abierta'), COALESCE((p_payload->>'acreditacionCIP')::boolean, false), v_b2b_id,
          COALESCE(NULLIF(p_payload->>'miniatura', ''), 'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?auto=format&fit=crop&q=80&w=900'),
          jsonb_build_object('nombre', v_actor.nombre, 'apellido', v_actor.apellido, 'avatar', v_actor.avatar),
          COALESCE(p_payload->'modulos', jsonb_build_array(jsonb_build_object('id', 'mod-' || v_ts, 'titulo', 'SEMANA 01: Fundamentos', 'orden', 0, 'lecciones', '[]'::jsonb, 'evaluacion', NULL)))
        ) RETURNING * INTO v_course;
      END IF;
      RETURN jsonb_build_object('success', true, 'course', to_jsonb(v_course), 'courseId', v_course.id);
    END IF;

    SELECT * INTO v_course FROM public.courses WHERE id = p_payload->>'courseId';
    IF NOT FOUND THEN RAISE EXCEPTION 'Curso no encontrado.'; END IF;
    IF v_actor.rol <> 'master' AND v_course.owner_b2b IS DISTINCT FROM v_actor.b2b_id THEN RAISE EXCEPTION 'Sin permisos sobre este curso.'; END IF;

    IF p_type = 'course.duplicate' THEN
      v_id := 'c-' || v_ts;
      INSERT INTO public.courses (id, codigo, slug, titulo, descripcion, categoria, nivel, modalidad, horas, precio, fecha_inicio, fecha_fin, convocatoria, acreditacion_cip, owner_b2b, miniatura, profesor, modulos)
      SELECT v_id, codigo, slug || '-copia-' || v_ts, titulo || ' (Copia)', descripcion, categoria, nivel, modalidad, horas, precio, fecha_inicio, fecha_fin, convocatoria, acreditacion_cip,
             CASE WHEN v_actor.rol = 'master' THEN owner_b2b ELSE v_actor.b2b_id END, miniatura, profesor, modulos
      FROM public.courses WHERE id = v_course.id RETURNING * INTO v_course;
      RETURN jsonb_build_object('success', true, 'courseId', v_course.id);
    END IF;

    IF p_type = 'course.addModule' OR (p_type = 'course.saveModule' AND COALESCE(p_payload->>'action', '') <> 'delete' AND NULLIF(p_payload->>'moduloId', '') IS NULL) THEN
      v_new_mods := COALESCE(v_course.modulos, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'id', 'mod-' || v_ts, 'titulo', trim(p_payload->>'titulo'), 'orden', jsonb_array_length(COALESCE(v_course.modulos, '[]'::jsonb)), 'lecciones', '[]'::jsonb, 'evaluacion', NULL
      ));
      UPDATE public.courses SET modulos = v_new_mods, updated_at = now() WHERE id = v_course.id;
      RETURN jsonb_build_object('success', true);
    END IF;

    IF p_type = 'course.saveModule' THEN
      IF p_payload->>'action' = 'delete' THEN
        SELECT COALESCE(jsonb_agg(m), '[]'::jsonb) INTO v_new_mods FROM jsonb_array_elements(v_course.modulos) AS m WHERE m->>'id' <> p_payload->>'moduloId';
      ELSE
        SELECT COALESCE(jsonb_agg(CASE WHEN m->>'id' = p_payload->>'moduloId' THEN jsonb_set(m, '{titulo}', to_jsonb(trim(p_payload->>'titulo'))) ELSE m END), '[]'::jsonb)
        INTO v_new_mods FROM jsonb_array_elements(v_course.modulos) AS m;
      END IF;
      UPDATE public.courses SET modulos = v_new_mods, updated_at = now() WHERE id = v_course.id;
      RETURN jsonb_build_object('success', true);
    END IF;

    IF p_type = 'course.saveEvaluation' THEN
      SELECT COALESCE(jsonb_agg(
        CASE WHEN m->>'id' = p_payload->>'moduloId' THEN
          jsonb_set(m, '{evaluacion}', CASE WHEN p_payload->>'action' = 'delete' THEN 'null'::jsonb ELSE jsonb_build_object(
            'id', COALESCE(m->'evaluacion'->>'id', 'eval-' || v_ts),
            'titulo', trim(p_payload->>'titulo'),
            'apertura', COALESCE(p_payload->>'apertura', 'Disponible ahora'),
            'cierre', COALESCE(p_payload->>'cierre', '31/12, 11:59 p.m.'),
            'duracionMinutos', GREATEST(5, COALESCE((p_payload->>'duracionMinutos')::int, 25)),
            'intentosMaximos', GREATEST(1, COALESCE((p_payload->>'intentosMaximos')::int, 2)),
            'puntajeAprobacion', GREATEST(1, LEAST(20, COALESCE((p_payload->>'puntajeAprobacion')::int, 12))),
            'mezclarPreguntas', COALESCE((p_payload->>'mezclarPreguntas')::boolean, false),
            'preguntas', COALESCE(p_payload->'preguntas', '[]'::jsonb)
          ) END)
        ELSE m END
      ), '[]'::jsonb) INTO v_new_mods FROM jsonb_array_elements(v_course.modulos) AS m;
      UPDATE public.courses SET modulos = v_new_mods, updated_at = now() WHERE id = v_course.id;
      RETURN jsonb_build_object('success', true);
    END IF;

    IF p_type = 'course.saveLesson' THEN
      IF p_payload->>'action' = 'delete' THEN
        SELECT COALESCE(jsonb_agg(
          jsonb_set(m, '{lecciones}', COALESCE((SELECT jsonb_agg(l) FROM jsonb_array_elements(COALESCE(m->'lecciones', '[]'::jsonb)) AS l WHERE l->>'id' <> p_payload->>'lessonId'), '[]'::jsonb))
        ), '[]'::jsonb) INTO v_new_mods FROM jsonb_array_elements(v_course.modulos) AS m;
      ELSIF p_payload->>'action' = 'edit' THEN
        SELECT COALESCE(jsonb_agg(
          jsonb_set(m, '{lecciones}', COALESCE((SELECT jsonb_agg(
            CASE WHEN l->>'id' = p_payload->>'lessonId' THEN l || jsonb_build_object(
              'titulo', trim(p_payload->>'titulo'),
              'contenido', COALESCE(p_payload->>'contenido', ''),
              'video_url', COALESCE(p_payload->>'video_url', ''),
              'esEnVivo', COALESCE((p_payload->>'esEnVivo')::boolean, false),
              'zoomUrl', COALESCE(p_payload->>'zoomUrl', ''),
              'duracion', COALESCE(p_payload->>'duracion', '2h 00m'),
              'recursos', COALESCE(p_payload->'recursos', '[]'::jsonb)
            ) ELSE l END
          ) FROM jsonb_array_elements(COALESCE(m->'lecciones', '[]'::jsonb)) AS l), '[]'::jsonb))
        ), '[]'::jsonb) INTO v_new_mods FROM jsonb_array_elements(v_course.modulos) AS m;
      ELSE
        SELECT COALESCE(jsonb_agg(
          CASE WHEN m->>'id' = p_payload->>'moduloId' THEN
            jsonb_set(m, '{lecciones}', COALESCE(m->'lecciones', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
              'id', 'lec-' || v_ts, 'titulo', trim(p_payload->>'titulo'),
              'contenido', COALESCE(p_payload->>'contenido', ''), 'video_url', COALESCE(p_payload->>'video_url', ''),
              'esEnVivo', COALESCE((p_payload->>'esEnVivo')::boolean, false), 'zoomUrl', COALESCE(p_payload->>'zoomUrl', ''),
              'fechaProgramada', COALESCE(p_payload->>'fechaProgramada', to_char(now(), 'YYYY-MM-DD')),
              'duracion', COALESCE(p_payload->>'duracion', '2h 00m'),
              'recursos', COALESCE(p_payload->'recursos', '[]'::jsonb)
            )))
          ELSE m END
        ), '[]'::jsonb) INTO v_new_mods FROM jsonb_array_elements(v_course.modulos) AS m;
      END IF;
      UPDATE public.courses SET modulos = v_new_mods, updated_at = now() WHERE id = v_course.id;
      RETURN jsonb_build_object('success', true);
    END IF;
  END IF;

  -- Master-only governance actions
  IF v_actor.rol <> 'master' THEN
    RAISE EXCEPTION 'Acción reservada exclusivamente para el Administrador Master.';
  END IF;

  IF p_type = 'master.saveCompany' THEN
    v_id := COALESCE(NULLIF(p_payload->>'id', ''), left(regexp_replace(lower(trim(p_payload->>'nombre')), '[^a-z0-9]+', '-', 'g'), 16), 'emp-' || v_ts);
    INSERT INTO public.companies (
      id, nombre, ruc, siglas, plan, mrr, status, license_end, max_clients, max_staff, max_courses,
      theme_color, contacto_email, habilitar_precios, habilitar_examenes, habilitar_certificados_cip,
      habilitar_boveda_externa, habilitar_cursos_propios, habilitar_white_label, habilitar_ia, allowed_courses
    ) VALUES (
      v_id, trim(p_payload->>'nombre'), COALESCE(p_payload->>'ruc', ''), COALESCE(p_payload->>'siglas', 'B2B'),
      COALESCE(p_payload->>'plan', 'Enterprise'), COALESCE((p_payload->>'mrr')::numeric, 0),
      COALESCE(NULLIF(p_payload->>'status', ''), 'activa'), NULLIF(p_payload->>'licenseEnd', '')::date,
      COALESCE((p_payload->>'maxClients')::int, 50), COALESCE((p_payload->>'maxStaff')::int, 5), COALESCE((p_payload->>'maxCourses')::int, 10),
      COALESCE(p_payload->>'themeColor', '#059669'), COALESCE(p_payload->>'contactoEmail', ''),
      COALESCE((p_payload->>'habilitarPrecios')::boolean, false), COALESCE((p_payload->>'habilitarExamenes')::boolean, true),
      COALESCE((p_payload->>'habilitarCertificadosCIP')::boolean, true), COALESCE((p_payload->>'habilitarBovedaExterna')::boolean, true),
      COALESCE((p_payload->>'habilitarCursosPropios')::boolean, false), COALESCE((p_payload->>'habilitarWhiteLabel')::boolean, false),
      COALESCE((p_payload->>'habilitarIA')::boolean, false),
      ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload->'allowedCourses', '[]'::jsonb)))
    )
    ON CONFLICT (id) DO UPDATE SET
      nombre = EXCLUDED.nombre, ruc = EXCLUDED.ruc, siglas = EXCLUDED.siglas, plan = EXCLUDED.plan,
      mrr = EXCLUDED.mrr, status = EXCLUDED.status, license_end = EXCLUDED.license_end,
      max_clients = EXCLUDED.max_clients, max_staff = EXCLUDED.max_staff, max_courses = EXCLUDED.max_courses,
      theme_color = EXCLUDED.theme_color, contacto_email = EXCLUDED.contacto_email,
      habilitar_precios = EXCLUDED.habilitar_precios, habilitar_examenes = EXCLUDED.habilitar_examenes,
      habilitar_certificados_cip = EXCLUDED.habilitar_certificados_cip, habilitar_boveda_externa = EXCLUDED.habilitar_boveda_externa,
      habilitar_cursos_propios = EXCLUDED.habilitar_cursos_propios, habilitar_white_label = EXCLUDED.habilitar_white_label,
      habilitar_ia = EXCLUDED.habilitar_ia, allowed_courses = EXCLUDED.allowed_courses, updated_at = now();
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'master.quickLicenseAdjust' THEN
    UPDATE public.companies SET
      max_clients = GREATEST(1, max_clients + COALESCE((p_payload->>'deltaClients')::int, 0)),
      status = COALESCE(NULLIF(p_payload->>'status', ''), status),
      habilitar_ia = COALESCE((p_payload->>'habilitarIA')::boolean, habilitar_ia),
      updated_at = now()
    WHERE id = p_payload->>'b2bId' RETURNING * INTO v_comp;
    RETURN jsonb_build_object('success', true, 'company', to_jsonb(v_comp));
  END IF;

  IF p_type = 'master.savePlan' THEN
    UPDATE public.saas_plans SET
      nombre = COALESCE(NULLIF(p_payload->>'nombre', ''), nombre),
      precio_mensual = COALESCE((p_payload->>'precioMensual')::numeric, precio_mensual),
      max_clients_default = COALESCE((p_payload->>'maxClientsDefault')::int, max_clients_default),
      max_staff_default = COALESCE((p_payload->>'maxStaffDefault')::int, max_staff_default),
      max_courses_default = COALESCE((p_payload->>'maxCoursesDefault')::int, max_courses_default),
      commission_pct = COALESCE((p_payload->>'commissionPct')::numeric, commission_pct)
    WHERE id = p_payload->>'id';
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'master.handleQuote' THEN
    SELECT * INTO v_quote FROM public.quotes WHERE id = p_payload->>'id';
    IF NOT FOUND THEN RAISE EXCEPTION 'Cotización no encontrada.'; END IF;
    UPDATE public.quotes SET estado = CASE WHEN p_payload->>'action' = 'approve' THEN 'aprobada' ELSE 'rechazada' END WHERE id = v_quote.id;
    IF p_payload->>'action' = 'approve' THEN
      UPDATE public.companies SET max_clients = max_clients + v_quote.licencias, updated_at = now() WHERE id = v_quote.b2b_id;
    END IF;
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'master.handleOrder' THEN
    SELECT * INTO v_order FROM public.orders WHERE id = p_payload->>'id';
    IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado.'; END IF;
    UPDATE public.orders SET estado = COALESCE(p_payload->>'estado', 'COMPLETADO') WHERE id = v_order.id;
    IF COALESCE(p_payload->>'estado', 'COMPLETADO') = 'COMPLETADO' THEN
      SELECT * INTO v_target_user FROM public.profiles WHERE email = v_order.email;
      IF FOUND THEN
        FOREACH v_course_id IN ARRAY v_order.course_ids LOOP
          INSERT INTO public.enrollments (user_id, email, course_id) VALUES (v_target_user.id, v_target_user.email, v_course_id)
          ON CONFLICT (user_id, course_id) DO NOTHING;
        END LOOP;
      END IF;
    END IF;
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'master.saveCoupon' THEN
    v_code := upper(trim(COALESCE(p_payload->>'code', '')));
    IF p_payload->>'action' = 'delete' THEN
      DELETE FROM public.coupons WHERE code = v_code;
    ELSE
      INSERT INTO public.coupons (code, type, value, usos, max_usos, activo)
      VALUES (v_code, COALESCE(p_payload->>'type', 'percent'), COALESCE((p_payload->>'value')::numeric, 10), 0, (p_payload->>'maxUsos')::int, true)
      ON CONFLICT (code) DO UPDATE SET value = EXCLUDED.value, activo = true;
    END IF;
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'master.saveSettings' THEN
    UPDATE public.platform_settings SET
      currency = COALESCE(NULLIF(p_payload->>'currency', ''), currency),
      tax_rate = COALESCE((p_payload->>'taxRate')::numeric, tax_rate),
      global_discount = COALESCE((p_payload->>'globalDiscount')::numeric, global_discount),
      enable_tax = COALESCE((p_payload->>'enableTax')::boolean, enable_tax),
      authorities = CASE WHEN p_payload ? 'authorities' THEN COALESCE(authorities, '{}'::jsonb) || (p_payload->'authorities') ELSE authorities END,
      llm_public_config = CASE WHEN p_payload ? 'llm' THEN COALESCE(llm_public_config, '{}'::jsonb) || ((p_payload->'llm') - 'apiKey') ELSE llm_public_config END
    WHERE id = 1;
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'master.manualEnroll' THEN
    SELECT * INTO v_target_user FROM public.profiles WHERE email = lower(trim(p_payload->>'targetEmail'));
    IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado.'; END IF;
    INSERT INTO public.enrollments (user_id, email, course_id) VALUES (v_target_user.id, v_target_user.email, p_payload->>'courseId')
    ON CONFLICT (user_id, course_id) DO NOTHING;
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'master.toggleCertificateStatus' THEN
    UPDATE public.certificates
    SET estado = CASE WHEN estado = 'vigente' THEN 'revocado' ELSE 'vigente' END
    WHERE code = p_payload->>'code'
    RETURNING * INTO v_cert;
    IF NOT FOUND THEN RAISE EXCEPTION 'Certificado no encontrado.'; END IF;
    RETURN jsonb_build_object('success', true, 'cert', to_jsonb(v_cert));
  END IF;

  IF p_type = 'master.toggleUserActive' THEN
    UPDATE public.profiles
    SET activo = NOT activo, rol = COALESCE(NULLIF(p_payload->>'rol', ''), rol)
    WHERE email = lower(trim(p_payload->>'email')) AND email <> 'cesar.nieto.ore@gmail.com';
    RETURN jsonb_build_object('success', true);
  END IF;

  IF p_type = 'master.toggleUserAI' THEN
    UPDATE public.profiles
    SET habilitar_ia = NOT habilitar_ia
    WHERE email = lower(trim(p_payload->>'email')) AND rol <> 'master'
    RETURNING habilitar_ia INTO v_allow_ai;
    RETURN jsonb_build_object('success', true, 'habilitarIA', v_allow_ai);
  END IF;

  IF p_type = 'master.postAnnouncement' THEN
    INSERT INTO public.announcements (id, titulo, mensaje, audiencia, fecha, autor)
    VALUES ('ann-' || v_ts, trim(p_payload->>'titulo'), trim(p_payload->>'mensaje'), COALESCE(p_payload->>'audiencia', 'todos'), to_char(CURRENT_DATE, 'DD TMMon YYYY'), v_actor.email);
    RETURN jsonb_build_object('success', true);
  END IF;

  RAISE EXCEPTION 'Acción desconocida: %', p_type;
END;
$$;

REVOKE ALL ON FUNCTION public.eduforge_dispatch_action(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.eduforge_dispatch_action(TEXT, JSONB) TO authenticated;
