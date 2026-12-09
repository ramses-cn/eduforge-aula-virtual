// EduForge Enterprise V8 — Non-Breaking Dual-Mode Supabase / Lovable Cloud Adapter
// Activates ONLY when VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY (or window.__EDUFORGE_CONFIG__) are configured.
// Local disk mode (server.ps1) and static localStorage fallback continue operating cleanly without any bundler dependency.

let supabaseClient = null;
let supabaseActive = false;

function readCloudConfig() {
  let env = {};
  try {
    env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};
  } catch {
    env = {};
  }
  const winCfg = (typeof window !== 'undefined' && window.__EDUFORGE_CONFIG__) || {};
  const url = String(env.VITE_SUPABASE_URL || winCfg.supabaseUrl || '').trim();
  const anonKey = String(env.VITE_SUPABASE_ANON_KEY || winCfg.supabaseAnonKey || '').trim();
  const edgeFn = String(env.VITE_LLM_EDGE_FUNCTION || winCfg.llmEdgeFunction || 'eduforge-llm').trim();
  return { url, anonKey, edgeFn };
}

export function isSupabaseEnabled() {
  const { url, anonKey } = readCloudConfig();
  return Boolean(url && anonKey);
}

export function getSupabaseClient() {
  return supabaseClient;
}

export async function initSupabaseAdapter() {
  const { url, anonKey } = readCloudConfig();
  if (!url || !anonKey) {
    supabaseActive = false;
    return false;
  }
  try {
    let createClientFn = null;
    try {
      const mod = await import('@supabase/supabase-js');
      createClientFn = mod.createClient;
    } catch {
      const cdnMod = await import('https://esm.sh/@supabase/supabase-js@2');
      createClientFn = cdnMod.createClient;
    }
    if (!createClientFn) return false;

    supabaseClient = createClientFn(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    supabaseActive = true;
    window.__eduforgeSupabaseFetch = handleSupabaseFetch;
    return true;
  } catch (err) {
    console.warn('[EduForge Supabase] Fallback to local mode:', err?.message || err);
    supabaseActive = false;
    return false;
  }
}

export async function uploadFileToStorageOrLocal(bucket, objectPath, file) {
  if (supabaseActive && supabaseClient) {
    const { data, error } = await supabaseClient.storage.from(bucket).upload(objectPath, file, { upsert: true });
    if (error) throw new Error(error.message || 'Error subiendo archivo a Storage');
    const { data: signed } = await supabaseClient.storage.from(bucket).createSignedUrl(data.path, 3600);
    return { storagePath: data.path, url: signed?.signedUrl || '' };
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ storagePath: '', url: String(reader.result || '') });
    reader.onerror = () => reject(new Error('No se pudo leer el archivo local'));
    reader.readAsDataURL(file);
  });
}

export async function invokeEdgeLLM(payload) {
  if (!supabaseActive || !supabaseClient) return null;
  try {
    const { edgeFn } = readCloudConfig();
    const { data, error } = await supabaseClient.functions.invoke(edgeFn, { body: payload });
    if (error) return null;
    return data || null;
  } catch {
    return null;
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

const SB_IMPERSONATE_KEY = 'eduforge_v8_sb_impersonate';

function mapProfileRow(p, b2bObj = {}) {
  if (!p) return null;
  const b2b = p.b2b_id ? (b2bObj[p.b2b_id] || null) : null;
  return {
    ...p,
    b2bId: p.b2b_id || null,
    habilitarIA: Boolean(p.habilitar_ia),
    creadoEn: p.creado_en || '',
    b2b,
    aiEnabled: p.rol === 'master' || Boolean(p.habilitar_ia) || Boolean(b2b?.habilitarIA)
  };
}

function mapCompanyRow(c) {
  return {
    ...c,
    planId: c.plan_id,
    commissionPct: c.commission_pct,
    maxClients: c.max_clients,
    maxStaff: c.max_staff,
    maxCourses: c.max_courses,
    licenseStart: c.license_start,
    licenseEnd: c.license_end,
    themeColor: c.theme_color,
    secondaryColor: c.secondary_color,
    contactoEmail: c.contacto_email,
    habilitarPrecios: c.habilitar_precios,
    habilitarExamenes: c.habilitar_examenes,
    habilitarCertificadosCIP: c.habilitar_certificados_cip,
    habilitarBovedaExterna: c.habilitar_boveda_externa,
    habilitarCursosPropios: c.habilitar_cursos_propios,
    habilitarWhiteLabel: c.habilitar_white_label,
    habilitarIA: c.habilitar_ia,
    allowedCourses: c.allowed_courses || []
  };
}

async function loadSupabaseBootstrap() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const [plansRes, compRes, coursesRes, revRes, annRes, setRes] = await Promise.all([
    supabaseClient.from('saas_plans').select('*'),
    supabaseClient.from('companies').select('*'),
    supabaseClient.from('courses').select('*'),
    supabaseClient.from('reviews').select('*'),
    supabaseClient.from('announcements').select('*').order('created_at', { ascending: false }),
    supabaseClient.from('platform_settings').select('*').eq('id', 1).maybeSingle()
  ]);

  const b2bObj = {};
  (compRes.data || []).forEach(c => {
    b2bObj[c.id] = mapCompanyRow(c);
  });

  let realUser = null;
  let activeUser = null;
  let isImpersonating = false;
  let profiles = [];
  let enrollmentsMap = {};
  let certsMap = {};
  let extCertsMap = {};
  let orders = [];
  let quotes = [];
  let coupons = [];
  let submissions = [];
  let comments = [];
  let auditLogs = [];

  if (session?.user) {
    const [profRes, enrRes, certRes, extRes, ordRes, qtRes, subRes, comRes, logRes] = await Promise.all([
      supabaseClient.from('profiles').select('*'),
      supabaseClient.from('enrollments').select('*'),
      supabaseClient.from('certificates').select('*'),
      supabaseClient.from('external_certificates').select('*'),
      supabaseClient.from('orders').select('*').order('created_at', { ascending: false }),
      supabaseClient.from('quotes').select('*').order('created_at', { ascending: false }),
      supabaseClient.from('submissions').select('*'),
      supabaseClient.from('comments').select('*').order('creado_en', { ascending: false }),
      supabaseClient.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100)
    ]);

    profiles = (profRes.data || []).map(p => mapProfileRow(p, b2bObj));
    const me = profiles.find(p => p.id === session.user.id) || profiles.find(p => p.email === session.user.email);
    realUser = me || null;

    if (realUser?.rol === 'master') {
      const { data: coupData } = await supabaseClient.from('coupons').select('*');
      coupons = (coupData || []).map(cp => ({ ...cp, maxUsos: cp.max_usos }));
      try {
        const impEmail = sessionStorage.getItem(SB_IMPERSONATE_KEY);
        const impTarget = impEmail ? profiles.find(p => p.email === impEmail) : null;
        if (impTarget && impTarget.email !== realUser.email) {
          activeUser = impTarget;
          isImpersonating = true;
        }
      } catch {}
    } else {
      try { sessionStorage.removeItem(SB_IMPERSONATE_KEY); } catch {}
    }
    if (!activeUser) activeUser = realUser;

    (enrRes.data || []).forEach(e => {
      enrollmentsMap[e.email] = enrollmentsMap[e.email] || {};
      enrollmentsMap[e.email][e.course_id] = {
        enrolledAt: e.enrolled_at,
        lecCompleted: e.lec_completed || {},
        evals: e.evals || {},
        notes: e.notes || {},
        passed: Boolean(e.passed),
        certificateCode: e.certificate_code || null
      };
    });
    (certRes.data || []).forEach(c => { certsMap[c.code] = { ...c, cursoId: c.curso_id, fechaVencimiento: c.fecha_vencimiento }; });
    (extRes.data || []).forEach(ec => {
      extCertsMap[ec.email] = extCertsMap[ec.email] || [];
      extCertsMap[ec.email].push({ ...ec, fileUrl: ec.file_url || ec.storage_path || '' });
    });
    orders = (ordRes.data || []).map(o => ({ ...o, courseIds: o.course_ids || [] }));
    quotes = (qtRes.data || []).map(q => ({ ...q, b2bId: q.b2b_id, precioUnitario: q.precio_unitario }));
    submissions = (subRes.data || []).map(s => ({
      id: s.id, courseId: s.course_id, lessonId: s.lesson_id, courseTitle: s.course_title,
      lessonTitle: s.lesson_title, studentEmail: s.student_email, studentName: s.student_name,
      fileName: s.file_name, fileUrl: s.file_url, notes: s.notes, submittedAt: s.submitted_at,
      status: s.status, grade: s.grade, teacherFeedback: s.teacher_feedback
    }));
    comments = (comRes.data || []).map(cm => ({ ...cm, courseId: cm.course_id, leccionId: cm.leccion_id }));
    auditLogs = logRes.data || [];
  }

  const sRow = setRes.data || {};
  return jsonResponse({
    mode: 'supabase',
    realUser,
    user: activeUser,
    impersonating: isImpersonating,
    db: {
      plans: (plansRes.data || []).map(p => ({
        ...p,
        precioMensual: p.precio_mensual,
        maxClientsDefault: p.max_clients_default,
        maxStaffDefault: p.max_staff_default,
        maxCoursesDefault: p.max_courses_default,
        commissionPct: p.commission_pct
      })),
      b2b: b2bObj,
      users: profiles,
      courses: (coursesRes.data || []).map(c => ({
        ...c,
        fechaInicio: c.fecha_inicio,
        fechaFin: c.fecha_fin,
        acreditacionCIP: c.acreditacion_cip,
        ownerB2B: c.owner_b2b,
        whatsappGroup: c.whatsapp_group,
        asesorUrl: c.asesor_url
      })),
      enrollments: enrollmentsMap,
      certificates: certsMap,
      externalCertificates: extCertsMap,
      submissions,
      reviews: (revRes.data || []).map(r => ({ ...r, courseId: r.course_id })),
      orders,
      quotes,
      coupons,
      comments,
      announcements: annRes.data || [],
      auditLogs,
      settings: {
        platformName: sRow.platform_name || 'EduForge Enterprise',
        platformSubtitle: sRow.platform_subtitle || 'Academia Corporativa & B2B',
        currency: sRow.currency || 'PEN',
        enableTax: sRow.enable_tax !== false,
        taxRate: Number(sRow.tax_rate ?? 18),
        globalDiscount: Number(sRow.global_discount ?? 0),
        authorities: sRow.authorities || {},
        llm: sRow.llm_public_config || { provider: 'expert-local', model: 'gemini-2.5-flash', enableAIForB2C: false }
      }
    }
  });
}

async function handleSupabaseFetch(urlObj, init) {
  const path = urlObj.pathname;
  if (path === '/api/bootstrap') return loadSupabaseBootstrap();

  if (path === '/api/certificates/validate') {
    const code = (urlObj.searchParams.get('code') || '').trim().toUpperCase();
    const { data, error } = await supabaseClient.rpc('public_validate_certificate', { p_code: code });
    if (error || !data || data.length === 0) return jsonResponse({ error: 'Certificado no encontrado' }, 404);
    const cert = data[0];
    return jsonResponse({ ...cert, cursoId: cert.curso_id, fechaVencimiento: cert.fecha_vencimiento }, 200);
  }

  if (path === '/api/coupons/validate') {
    const code = (urlObj.searchParams.get('code') || '').trim().toUpperCase();
    const { data, error } = await supabaseClient.rpc('validate_coupon', { p_code: code });
    if (error || !data || data.length === 0) return jsonResponse({ error: 'Cupón inválido o expirado' }, 404);
    return jsonResponse(data[0], 200);
  }

  if (path === '/api/action' && init?.method === 'POST') {
    const { type, payload = {} } = init.body ? JSON.parse(init.body) : {};
    if (type === 'auth.login') {
      try { sessionStorage.removeItem(SB_IMPERSONATE_KEY); } catch {}
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email: String(payload.email || '').trim().toLowerCase(),
        password: String(payload.password || '')
      });
      if (error) return jsonResponse({ error: error.message || 'Credenciales inválidas' }, 401);
      return jsonResponse({ success: true, user: { email: data.user.email, nombre: data.user.user_metadata?.nombre || data.user.email } });
    }
    if (type === 'auth.register') {
      const { data, error } = await supabaseClient.auth.signUp({
        email: String(payload.email || '').trim().toLowerCase(),
        password: String(payload.password || ''),
        options: { data: { nombre: payload.nombre, apellido: payload.apellido, dni: payload.dni, celular: payload.celular } }
      });
      if (error) return jsonResponse({ error: error.message }, 400);
      return jsonResponse({ success: true, user: { email: data.user?.email, nombre: payload.nombre } });
    }
    if (type === 'auth.logout') {
      try { sessionStorage.removeItem(SB_IMPERSONATE_KEY); } catch {}
      await supabaseClient.auth.signOut();
      return jsonResponse({ success: true });
    }
    if (type === 'auth.impersonate') {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session?.user) return jsonResponse({ error: 'Sesión no iniciada.' }, 401);
      const { data: meRow } = await supabaseClient.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
      if (!meRow || meRow.rol !== 'master') return jsonResponse({ error: 'Exclusivo del Administrador Master.' }, 403);
      if (!payload.targetEmail) {
        try { sessionStorage.removeItem(SB_IMPERSONATE_KEY); } catch {}
        return jsonResponse({ success: true, user: mapProfileRow(meRow), impersonating: false });
      }
      const { data: targetRow } = await supabaseClient.from('profiles').select('*').eq('email', String(payload.targetEmail).trim().toLowerCase()).maybeSingle();
      if (!targetRow) return jsonResponse({ error: 'Usuario objetivo no encontrado.' }, 404);
      try { sessionStorage.setItem(SB_IMPERSONATE_KEY, targetRow.email); } catch {}
      const { data: b2bRow } = targetRow.b2b_id ? await supabaseClient.from('companies').select('*').eq('id', targetRow.b2b_id).maybeSingle() : { data: null };
      const b2bMap = b2bRow ? { [b2bRow.id]: mapCompanyRow(b2bRow) } : {};
      return jsonResponse({ success: true, user: mapProfileRow(targetRow, b2bMap), impersonating: true });
    }

    const { data: rpcData, error: rpcErr } = await supabaseClient.rpc('eduforge_dispatch_action', { p_type: type, p_payload: payload });
    if (rpcErr) return jsonResponse({ error: rpcErr.message || 'Error ejecutando acción en Supabase' }, 400);
    return jsonResponse(rpcData || { success: true });
  }

  return jsonResponse({ error: 'Ruta Supabase no soportada' }, 404);
}
