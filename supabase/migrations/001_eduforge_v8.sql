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
