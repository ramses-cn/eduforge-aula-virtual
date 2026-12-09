// EduForge Enterprise V8 — Unified Business Logic & Persistence Engine
// Works identically against local disk (/api/db on server.ps1), Cloud/Vite/Lovable (database.json + localStorage) and Supabase

(function () {
  const originalFetch = window.fetch.bind(window);
  const STORAGE_KEY = 'eduforge_v8_cloud_db';
  const LEGACY_STORAGE_KEYS = ['eduforge_v7_cloud_db'];
  const SESSION_EMAIL_KEY = 'eduforge_v5_email';
  const IMPERSONATE_EMAIL_KEY = 'eduforge_v5_impersonate';

  let dbCache = null;
  let storageMode = null;

  function safeLocalGet(k) {
    try { return localStorage.getItem(k); } catch { return null; }
  }
  function safeLocalSet(k, v) {
    try { localStorage.setItem(k, v); return true; } catch { return false; }
  }
  function safeLocalRemove(k) {
    try { localStorage.removeItem(k); } catch {}
  }

  function sanitizeCleanUrl(raw, { allowData = false, embedOnly = false } = {}) {
    const s = String(raw || '').trim();
    if (!s || s === '#') return '';
    const lower = s.toLowerCase();
    if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html') || lower.startsWith('data:image/svg+xml')) {
      return '';
    }
    if (embedOnly) {
      let n = s;
      const ytW = s.match(/^https?:\/\/(?:www\.)?youtube\.com\/watch\?(?:.*&)?v=([A-Za-z0-9_-]{6,})/i);
      const ytS = s.match(/^https?:\/\/youtu\.be\/([A-Za-z0-9_-]{6,})/i);
      const vim = s.match(/^https?:\/\/(?:www\.)?vimeo\.com\/(\d+)/i);
      if (ytW) n = `https://www.youtube.com/embed/${ytW[1]}`;
      else if (ytS) n = `https://www.youtube.com/embed/${ytS[1]}`;
      else if (vim) n = `https://player.vimeo.com/video/${vim[1]}`;
      const allowedEmbed = ['https://www.youtube.com/embed/', 'https://www.youtube-nocookie.com/embed/', 'https://player.vimeo.com/video/', 'https://www.loom.com/embed/'];
      return allowedEmbed.some(p => n.startsWith(p)) ? n : '';
    }
    if (lower.startsWith('data:')) {
      if (!allowData) return '';
      const allowedData = ['data:application/pdf;', 'data:image/png;', 'data:image/jpeg;', 'data:image/webp;', 'data:text/csv;', 'data:text/plain;', 'data:application/vnd.openxmlformats-officedocument.', 'data:application/vnd.ms-excel;', 'data:application/msword;'];
      return allowedData.some(p => lower.startsWith(p)) ? s : '';
    }
    return (lower.startsWith('https://') || lower.startsWith('http://')) ? s : '';
  }

  async function detectModeAndLoad() {
    const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    if (storageMode !== 'cloud' && isLocalHost) {
      try {
        const res = await originalFetch('/api/db', { cache: 'no-store' });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          const parsed = await res.json();
          if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.courses)) {
            storageMode = 'disk';
            dbCache = parsed;
            return dbCache;
          }
        }
      } catch (_) {}
      if (storageMode === 'disk' && dbCache) return dbCache;
    }

    storageMode = 'cloud';
    const saved = safeLocalGet(STORAGE_KEY) || LEGACY_STORAGE_KEYS.map(safeLocalGet).find(Boolean);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.courses)) {
          dbCache = parsed;
          return dbCache;
        }
      } catch (_) {}
    }

    if (dbCache) return dbCache;
    const seedUrl = new URL('database.json', document.baseURI || window.location.origin).href;
    const seedRes = await originalFetch(seedUrl, { cache: 'no-store' });
    dbCache = await seedRes.json();
    safeLocalSet(STORAGE_KEY, JSON.stringify(dbCache));
    return dbCache;
  }

  async function persistDB(db) {
    const prevSerialized = dbCache ? JSON.stringify(dbCache) : null;
    if (storageMode === 'disk') {
      try {
        const postRes = await originalFetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify(db, null, 2)
        });
        if (!postRes.ok) {
          throw new Error(`HTTP ${postRes.status}`);
        }
        dbCache = db;
        return { ok: true };
      } catch (e) {
        console.warn('Fallback to localStorage persistence:', e);
        if (!safeLocalSet(STORAGE_KEY, JSON.stringify(db))) {
          if (prevSerialized) dbCache = JSON.parse(prevSerialized);
          return { ok: false, error: 'Capacidad de almacenamiento local llena. Usa un enlace Drive o conecta Supabase Storage.' };
        }
        dbCache = db;
        return { ok: true };
      }
    } else {
      if (!safeLocalSet(STORAGE_KEY, JSON.stringify(db))) {
        if (prevSerialized) dbCache = JSON.parse(prevSerialized);
        return { ok: false, error: 'Capacidad de almacenamiento local llena. Usa un enlace Drive o conecta Supabase Storage.' };
      }
      dbCache = db;
      return { ok: true };
    }
  }

  function addAudit(db, actorEmail, rol, accion, detalle) {
    db.auditLogs = db.auditLogs || [];
    const now = new Date();
    const fecha = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    db.auditLogs.unshift({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      fecha,
      actor: actorEmail || 'sistema',
      rol: (rol || 'SISTEMA').toUpperCase(),
      accion,
      detalle
    });
    if (db.auditLogs.length > 100) db.auditLogs.length = 100;
  }

  function getSessionEmails() {
    let realEmail = safeLocalGet(SESSION_EMAIL_KEY) || null;
    if (!realEmail) {
      const cookies = document.cookie.split(';');
      for (const c of cookies) {
        const [k, v] = c.trim().split('=');
        if (k === 'user_email' && v) realEmail = decodeURIComponent(v);
      }
    }
    const impersonateEmail = safeLocalGet(IMPERSONATE_EMAIL_KEY) || null;
    return { realEmail, impersonateEmail };
  }

  function setSessionEmail(email) {
    const secFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    if (email) {
      safeLocalSet(SESSION_EMAIL_KEY, email);
      document.cookie = `user_email=${encodeURIComponent(email)}; Path=/; Max-Age=86400; SameSite=Lax${secFlag}`;
    } else {
      safeLocalRemove(SESSION_EMAIL_KEY);
      safeLocalRemove(IMPERSONATE_EMAIL_KEY);
      document.cookie = `user_email=; Path=/; Max-Age=0${secFlag}`;
    }
  }

  function jsonRes(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  async function saveOrQuotaErr(db) {
    const res = await persistDB(db);
    if (!res.ok) return jsonRes({ error: res.error }, 413);
    return null;
  }

  function isAIEnabledForUser(db, user) {
    if (!user) return false;
    if (user.rol === 'master') return true;
    if (user.habilitarIA === true) return true;
    if (user.b2bId) return Boolean(db.b2b?.[user.b2bId]?.habilitarIA === true);
    return Boolean(db.settings?.llm?.enableAIForB2C === true);
  }

  function enrichUser(db, user) {
    if (!user) return null;
    const { password: _pw, ...safeUser } = user;
    const b2b = safeUser.b2bId && db.b2b[safeUser.b2bId] ? db.b2b[safeUser.b2bId] : null;
    return { ...safeUser, b2b, aiEnabled: isAIEnabledForUser(db, safeUser) };
  }

  function isUserSuspended(db, user) {
    if (!user) return false;
    if (user.activo === false) return true;
    if (user.rol !== 'master' && user.b2bId && db.b2b?.[user.b2bId]?.status === 'suspendida') return true;
    return false;
  }

  function sanitizeDbForClient(db, viewerUser) {
    const clone = JSON.parse(JSON.stringify(db));
    const role = viewerUser?.rol || 'public';
    const isMaster = role === 'master';
    clone.users = (clone.users || []).map(u => {
      const { password: _pw, ...safeU } = u;
      return safeU;
    });

    if (isMaster) return clone;

    if (clone.settings?.llm) clone.settings.llm.apiKey = '';
    clone.coupons = [];
    clone.auditLogs = [];

    if (!viewerUser) {
      clone.users = [];
      clone.orders = [];
      clone.enrollments = {};
      clone.submissions = [];
      clone.externalCertificates = {};
      clone.certificates = {};
      clone.quotes = [];
      clone.b2b = {};
      clone.courses = (clone.courses || []).filter(c => !c.ownerB2B);
      return clone;
    }

    if (role === 'estudiante') {
      const myEmail = viewerUser.email;
      const myB2B = viewerUser.b2bId;
      clone.users = clone.users.filter(u => u.email === myEmail);
      clone.b2b = myB2B && clone.b2b?.[myB2B] ? { [myB2B]: clone.b2b[myB2B] } : {};
      clone.courses = (clone.courses || []).filter(c => !c.ownerB2B || (myB2B && c.ownerB2B === myB2B));
      clone.enrollments = { [myEmail]: clone.enrollments?.[myEmail] || {} };
      clone.orders = (clone.orders || []).filter(o => o.email === myEmail);
      clone.submissions = (clone.submissions || []).filter(s => s.studentEmail === myEmail);
      clone.externalCertificates = { [myEmail]: clone.externalCertificates?.[myEmail] || [] };
      const ownCerts = {};
      Object.entries(clone.certificates || {}).forEach(([k, v]) => {
        if (v && v.email === myEmail) ownCerts[k] = v;
      });
      clone.certificates = ownCerts;
      clone.quotes = [];
      return clone;
    }

    // empresa / colaborador tenant scoping
    const tenantId = viewerUser.b2bId;
    if (!tenantId) {
      clone.users = clone.users.filter(u => u.email === viewerUser.email);
      clone.b2b = {};
      clone.courses = [];
      clone.enrollments = {};
      clone.orders = [];
      clone.submissions = [];
      clone.externalCertificates = {};
      clone.certificates = {};
      clone.quotes = [];
      return clone;
    }

    const tenantUsers = clone.users.filter(u => u.b2bId === tenantId);
    const tenantEmails = new Set(tenantUsers.map(u => u.email));
    tenantEmails.add(viewerUser.email);
    const tenantCourseIds = new Set(
      (clone.courses || []).filter(c => c.ownerB2B === tenantId).map(c => c.id)
    );

    clone.users = tenantUsers;
    clone.b2b = clone.b2b?.[tenantId] ? { [tenantId]: clone.b2b[tenantId] } : {};
    clone.courses = (clone.courses || []).filter(c => !c.ownerB2B || c.ownerB2B === tenantId);

    const scopedEnr = {};
    tenantEmails.forEach(em => {
      if (clone.enrollments?.[em]) scopedEnr[em] = clone.enrollments[em];
    });
    clone.enrollments = scopedEnr;
    clone.orders = (clone.orders || []).filter(o => tenantEmails.has(o.email));
    clone.submissions = (clone.submissions || []).filter(s => tenantEmails.has(s.studentEmail) || tenantCourseIds.has(s.courseId));
    clone.externalCertificates = {};
    const scopedCerts = {};
    Object.entries(clone.certificates || {}).forEach(([k, v]) => {
      if (v && (tenantEmails.has(v.email) || tenantCourseIds.has(v.cursoId))) scopedCerts[k] = v;
    });
    clone.certificates = scopedCerts;
    clone.quotes = (clone.quotes || []).filter(q => q.b2bId === tenantId);
    return clone;
  }

  function randomSHA256() {
    const buf = new Uint8Array(32);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(buf);
    } else {
      for (let i = 0; i < 32; i++) buf[i] = Math.floor(Math.random() * 256);
    }
    return 'SHA-256: ' + Array.from(buf, b => b.toString(16).padStart(2, '0')).join('');
  }

  function issueCertificateIfEligible(db, user, course, enrollment) {
    if (enrollment.certificateCode && db.certificates[enrollment.certificateCode]) {
      return enrollment.certificateCode;
    }
    const evalsInCourse = (course.modulos || []).map(m => m.evaluacion).filter(Boolean);
    const allLessons = (course.modulos || []).flatMap(m => m.lecciones || []);

    let avgScore = 19;
    if (evalsInCourse.length > 0) {
      const allPassed = evalsInCourse.every(ev => enrollment.evals && enrollment.evals[ev.id] && enrollment.evals[ev.id].passed);
      if (!allPassed) return null;
      const sum = evalsInCourse.reduce((acc, ev) => acc + (enrollment.evals[ev.id].bestScore || 0), 0);
      avgScore = Math.round(sum / evalsInCourse.length);
    } else {
      const completedCount = allLessons.filter(l => enrollment.lecCompleted && enrollment.lecCompleted[l.id]).length;
      if (allLessons.length === 0 || completedCount < allLessons.length) return null;
    }

    enrollment.passed = true;
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rawDni = String(user.dni || '').replace(/\D/g, '');
    let hashAcc = 7;
    for (const ch of String(user.email || '')) hashAcc = ((hashAcc * 31) + ch.charCodeAt(0)) | 0;
    const dniClean = rawDni.length >= 6 ? rawDni : `U${Math.abs(hashAcc).toString(36).toUpperCase().slice(0, 6)}`;
    const b2b = user.b2bId && db.b2b[user.b2bId] ? db.b2b[user.b2bId] : null;
    const prefix = b2b ? (b2b.siglas || 'B2B').toUpperCase() : 'JL';
    const cipSuffix = (course.acreditacionCIP && (!b2b || b2b.habilitarCertificadosCIP !== false)) ? '-CIP' : '';
    db.certificates = db.certificates || {};
    let seq = Object.keys(db.certificates).length + 1;
    let code = `${prefix}-01${course.codigo || 'CUR'}-${dateStamp}-${dniClean}-${String(seq).padStart(2, '0')}${cipSuffix}`;
    while (db.certificates[code]) {
      seq++;
      code = `${prefix}-01${course.codigo || 'CUR'}-${dateStamp}-${dniClean}-${String(seq).padStart(2, '0')}${cipSuffix}`;
    }

    enrollment.certificateCode = code;
    const expDate = new Date();
    expDate.setFullYear(expDate.getFullYear() + 1);
    const fechaVencimiento = expDate.toISOString().slice(0, 10);
    db.certificates = db.certificates || {};
    db.certificates[code] = {
      code,
      email: user.email,
      dni: user.dni || '-',
      estudiante: `${user.nombre} ${user.apellido}`,
      cursoId: course.id,
      curso: course.titulo,
      horas: course.horas || 120,
      nota: avgScore,
      fecha: new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' }),
      fechaVencimiento,
      acreditacion: b2b ? b2b.acreditacion : (course.acreditacionCIP ? 'Colegio de Ingenieros del Perú & EduForge Academy' : 'EduForge Enterprise Academy'),
      gerente: db.settings.authorities.gerente,
      directora: db.settings.authorities.directora,
      decano: cipSuffix ? db.settings.authorities.decano : '',
      estado: 'vigente',
      hash: randomSHA256()
    };
    return code;
  }

  async function handleAction(db, body) {
    const { type, payload = {} } = body;
    const { realEmail, impersonateEmail } = getSessionEmails();
    const realUser = db.users.find(u => u.email === realEmail) || null;
    const activeEmail = (realUser && realUser.rol === 'master' && impersonateEmail) ? impersonateEmail : realEmail;
    const activeUser = db.users.find(u => u.email === activeEmail) || null;

    if (type === 'auth.login') {
      const emailNorm = (payload.email || '').trim().toLowerCase();
      if (!emailNorm) return jsonRes({ error: 'Ingresa tu correo electrónico.' }, 400);
      const user = db.users.find(u => u.email.toLowerCase() === emailNorm);
      if (!user) return jsonRes({ error: 'Correo no registrado. Puedes registrarte gratis como nuevo cliente.' }, 401);
      if (user.activo === false) return jsonRes({ error: 'Esta cuenta ha sido desactivada por administración.' }, 403);
      const isDemoEnv = ['localhost', '127.0.0.1'].includes(window.location.hostname) || window.location.search.includes('demo=1') || Boolean(window.__EDUFORGE_CONFIG__?.enableDemoLogin);
      if (!(payload.quickLogin && isDemoEnv) && user.password && payload.password !== user.password) {
        return jsonRes({ error: 'Contraseña incorrecta.' }, 401);
      }
      if (user.b2bId && db.b2b[user.b2bId] && db.b2b[user.b2bId].status === 'suspendida' && user.rol !== 'master') {
        return jsonRes({ error: `Acceso bloqueado: La licencia corporativa de ${db.b2b[user.b2bId].nombre} se encuentra SUSPENDIDA por el Administrador Master.` }, 403);
      }
      localStorage.removeItem(IMPERSONATE_EMAIL_KEY);
      setSessionEmail(user.email);
      addAudit(db, user.email, user.rol, 'Inicio de Sesión', `Acceso exitoso al portal (${user.rol}).`);
      await persistDB(db);
      return jsonRes({ success: true, user: enrichUser(db, user) });
    }

    if (type === 'auth.logout') {
      setSessionEmail(null);
      return jsonRes({ success: true });
    }

    if (type === 'auth.register') {
      const emailNorm = (payload.email || '').trim().toLowerCase();
      const nombre = (payload.nombre || '').trim();
      const apellido = (payload.apellido || '').trim();
      const dni = (payload.dni || '').trim();
      const password = String(payload.password || '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm) || !nombre || !apellido || !dni || password.length < 4) {
        return jsonRes({ error: 'Completa nombre, apellido, DNI, un correo válido y contraseña (mínimo 4 caracteres).' }, 400);
      }
      if (db.users.some(u => u.email.toLowerCase() === emailNorm)) {
        return jsonRes({ error: 'Este correo electrónico ya se encuentra registrado.' }, 400);
      }
      const newUser = {
        id: `u-${Date.now()}`,
        email: emailNorm,
        password,
        nombre,
        apellido,
        dni,
        celular: (payload.celular || '+51 ').trim(),
        cargo: payload.cargo || 'Estudiante / Profesional',
        bio: '',
        rol: 'estudiante',
        avatar: ((nombre[0] || 'U') + (apellido[0] || 'E')).toUpperCase(),
        b2bId: null,
        area: 'Cliente Independiente',
        activo: true,
        creadoEn: new Date().toISOString().slice(0, 10)
      };
      db.users.push(newUser);
      db.enrollments[emailNorm] = {};
      setSessionEmail(newUser.email);
      addAudit(db, newUser.email, 'ESTUDIANTE', 'Registro B2C', `Nuevo cliente registrado (${newUser.nombre} ${newUser.apellido}).`);
      await persistDB(db);
      return jsonRes({ success: true, user: enrichUser(db, newUser) });
    }

    if (type === 'auth.impersonate') {
      if (!realUser || realUser.rol !== 'master') return jsonRes({ error: 'Exclusivo del Administrador Master.' }, 403);
      if (!payload.targetEmail) {
        localStorage.removeItem(IMPERSONATE_EMAIL_KEY);
        return jsonRes({ success: true, user: enrichUser(db, realUser), impersonating: false });
      }
      const target = db.users.find(u => u.email === payload.targetEmail);
      if (!target) return jsonRes({ error: 'Usuario objetivo no encontrado.' }, 404);
      localStorage.setItem(IMPERSONATE_EMAIL_KEY, target.email);
      addAudit(db, realUser.email, 'MASTER', 'Modo Supervisión', `Inició supervisión en vivo de la cuenta ${target.email} (${target.rol}).`);
      await persistDB(db);
      return jsonRes({ success: true, user: enrichUser(db, target), impersonating: true });
    }

    if (!activeUser) return jsonRes({ error: 'Sesión no iniciada.' }, 401);
    if (realUser && isUserSuspended(db, realUser)) {
      setSessionEmail(null);
      return jsonRes({ error: 'Tu sesión expiró porque la cuenta o licencia corporativa fue suspendida.' }, 403);
    }

    if (type === 'profile.update') {
      const nextNombre = payload.nombre !== undefined ? String(payload.nombre).trim() : activeUser.nombre;
      const nextApellido = payload.apellido !== undefined ? String(payload.apellido).trim() : activeUser.apellido;
      if (!nextNombre || !nextApellido) return jsonRes({ error: 'Nombre y apellido no pueden quedar vacíos.' }, 400);
      if (payload.newPassword !== undefined && payload.newPassword !== '' && String(payload.newPassword).length < 6) {
        return jsonRes({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' }, 400);
      }
      activeUser.nombre = nextNombre;
      activeUser.apellido = nextApellido;
      activeUser.dni = payload.dni !== undefined ? String(payload.dni).trim() : activeUser.dni;
      activeUser.celular = payload.celular !== undefined ? String(payload.celular).trim() : activeUser.celular;
      activeUser.cargo = payload.cargo !== undefined ? String(payload.cargo).trim() : activeUser.cargo;
      activeUser.bio = payload.bio !== undefined ? String(payload.bio) : activeUser.bio;
      activeUser.avatar = ((activeUser.nombre[0] || 'U') + (activeUser.apellido[0] || 'S')).toUpperCase();
      if (payload.newPassword) activeUser.password = String(payload.newPassword);

      Object.values(db.certificates || {}).forEach(cert => {
        if (cert.email === activeUser.email) {
          cert.estudiante = `${activeUser.nombre} ${activeUser.apellido}`;
          cert.dni = activeUser.dni;
        }
      });
      addAudit(db, activeUser.email, activeUser.rol, 'Actualización de Perfil', `Actualizó datos personales / DNI (${activeUser.dni}).`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true, user: enrichUser(db, activeUser) });
    }

    if (type === 'student.toggleLesson') {
      if (!activeUser) return jsonRes({ error: 'Inicia sesión.' }, 401);
      const { courseId, lessonId } = payload;
      const enr = db.enrollments?.[activeUser.email]?.[courseId];
      if (!enr && activeUser.rol !== 'master') {
        return jsonRes({ error: 'No estás matriculado en este programa.' }, 403);
      }
      db.enrollments[activeUser.email] = db.enrollments[activeUser.email] || {};
      const activeEnr = enr || { enrolledAt: new Date().toISOString().slice(0, 10), lecCompleted: {}, evals: {}, notes: {}, passed: false, certificateCode: null };
      activeEnr.lecCompleted = activeEnr.lecCompleted || {};
      activeEnr.lecCompleted[lessonId] = !activeEnr.lecCompleted[lessonId];
      db.enrollments[activeUser.email][courseId] = activeEnr;

      const course = db.courses.find(c => c.id === courseId);
      let issuedCode = null;
      if (course) issuedCode = issueCertificateIfEligible(db, activeUser, course, activeEnr);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true, completed: activeEnr.lecCompleted[lessonId], certificateCode: issuedCode });
    }

    if (type === 'student.saveNote') {
      if (!activeUser) return jsonRes({ error: 'Inicia sesión.' }, 401);
      const { courseId, lessonId, note } = payload;
      if (!courseId || !lessonId) return jsonRes({ error: 'Lección no seleccionada.' }, 400);
      const enr = db.enrollments?.[activeUser.email]?.[courseId];
      if (!enr && activeUser.rol !== 'master') {
        return jsonRes({ error: 'No estás matriculado en este programa.' }, 403);
      }
      db.enrollments[activeUser.email] = db.enrollments[activeUser.email] || {};
      const activeEnr = enr || { enrolledAt: new Date().toISOString().slice(0, 10), lecCompleted: {}, evals: {}, notes: {}, passed: false, certificateCode: null };
      activeEnr.notes = activeEnr.notes || {};
      activeEnr.notes[lessonId] = note;
      db.enrollments[activeUser.email][courseId] = activeEnr;
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true });
    }

    if (type === 'student.submitEval') {
      if (!activeUser) return jsonRes({ error: 'Inicia sesión.' }, 401);
      const { courseId, evalId, answers = {}, openResults = {}, tabSwitches = 0 } = payload;
      if (activeUser.b2bId && db.b2b[activeUser.b2bId] && db.b2b[activeUser.b2bId].habilitarExamenes === false) {
        return jsonRes({ error: 'Las evaluaciones están deshabilitadas para tu empresa.' }, 403);
      }
      const existingEnr = db.enrollments?.[activeUser.email]?.[courseId];
      if (!existingEnr && activeUser.rol !== 'master') {
        return jsonRes({ error: 'Debes estar matriculado en el programa para rendir evaluaciones.' }, 403);
      }
      const course = db.courses.find(c => c.id === courseId);
      if (!course) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      const mod = course.modulos.find(m => m.evaluacion && m.evaluacion.id === evalId);
      if (!mod || !mod.evaluacion) return jsonRes({ error: 'Evaluación no encontrada.' }, 404);
      const ev = mod.evaluacion;

      db.enrollments[activeUser.email] = db.enrollments[activeUser.email] || {};
      const enr = existingEnr || { enrolledAt: new Date().toISOString().slice(0, 10), lecCompleted: {}, evals: {}, notes: {}, passed: false, certificateCode: null };
      enr.evals = enr.evals || {};
      const prev = enr.evals[evalId] || { attempts: 0, bestScore: null, passed: false };

      if (prev.attempts >= ev.intentosMaximos) {
        return jsonRes({ error: 'Has alcanzado el número máximo de intentos para esta evaluación.' }, 400);
      }

      const allowAI = isAIEnabledForUser(db, activeUser);
      const rawPreguntas = ev.preguntas || [];
      const filteredPreguntas = allowAI ? rawPreguntas : rawPreguntas.filter(q => q.tipo !== 'abierta_llm');
      const activeQuestions = filteredPreguntas.length > 0 ? filteredPreguntas : rawPreguntas;
      const totalQ = activeQuestions.length || 1;
      let sumScore = 0;
      let correct = 0;
      const questionFeedback = [];

      activeQuestions.forEach(q => {
        if (q.tipo === 'abierta_llm') {
          if (allowAI) {
            const llmRes = openResults[q.id] || { score: 0, feedback: 'Sin respuesta evaluada.', criteriaBreakdown: [], source: 'expert-engine' };
            const qScore = Math.max(0, Math.min(20, Number(llmRes.score || 0)));
            sumScore += qScore;
            if (qScore >= (ev.puntajeAprobacion || 12)) correct++;
            questionFeedback.push({
              id: q.id,
              tipo: 'abierta_llm',
              score: qScore,
              passed: qScore >= (ev.puntajeAprobacion || 12),
              feedback: llmRes.feedback,
              criteriaBreakdown: llmRes.criteriaBreakdown || [],
              source: llmRes.source || 'expert-engine'
            });
          } else {
            const rawText = String(answers?.[q.id] || '').trim();
            const qScore = rawText.length >= 20 ? 16 : 8;
            sumScore += qScore;
            if (qScore >= (ev.puntajeAprobacion || 12)) correct++;
            questionFeedback.push({
              id: q.id,
              tipo: 'abierta_regular',
              score: qScore,
              passed: qScore >= (ev.puntajeAprobacion || 12),
              feedback: rawText.length >= 20 ? 'Respuesta registrada para revisión docente.' : 'Respuesta breve; desarrolla mayor detalle técnico.',
              source: 'eval'
            });
          }
        } else {
          const isOk = answers && answers[q.id] === q.correctaId;
          if (isOk) {
            correct++;
            sumScore += 20;
          }
          const rightOpt = (q.opciones || []).find(o => o.id === q.correctaId);
          questionFeedback.push({
            id: q.id,
            tipo: 'opcion_multiple',
            score: isOk ? 20 : 0,
            passed: isOk,
            feedback: isOk
              ? (q.explicacion || 'Respuesta correcta.')
              : `${q.explicacion ? q.explicacion + ' ' : ''}Respuesta esperada: "${rightOpt?.texto || ''}".`
          });
        }
      });

      const score = Math.round(sumScore / totalQ);
      const passed = score >= (ev.puntajeAprobacion || 12);

      prev.attempts += 1;
      if (prev.bestScore === null || score > prev.bestScore) prev.bestScore = score;
      if (passed) prev.passed = true;
      prev.lastFeedback = questionFeedback;
      prev.tabSwitches = Number(tabSwitches) || 0;
      enr.evals[evalId] = prev;
      db.enrollments[activeUser.email][courseId] = enr;

      const certCode = issueCertificateIfEligible(db, activeUser, course, enr);
      addAudit(db, activeUser.email, activeUser.rol, allowAI ? 'Evaluación Mixta / LLM' : 'Evaluación Semanal', `${ev.titulo} (${course.titulo}) — Nota: ${score}/20 (Cambios pestaña: ${prev.tabSwitches}).`);
      await persistDB(db);
      return jsonRes({
        success: true,
        score,
        passed,
        correct,
        totalQ,
        questionFeedback,
        attemptsLeft: Math.max(0, ev.intentosMaximos - prev.attempts),
        certificateCode: certCode
      });
    }

    if (type === 'student.submitAssignment') {
      if (!activeUser) return jsonRes({ error: 'Inicia sesión para enviar trabajos.' }, 401);
      const { courseId, lessonId, fileName = '', fileUrl = '', notes = '' } = payload;
      if (!db.enrollments?.[activeUser.email]?.[courseId] && activeUser.rol !== 'master') {
        return jsonRes({ error: 'Debes estar matriculado en el programa.' }, 403);
      }
      const cleanName = String(fileName).trim();
      const cleanUrl = sanitizeCleanUrl(fileUrl, { allowData: true });
      if (!cleanName || !cleanUrl) {
        return jsonRes({ error: 'Ingresa un nombre y un archivo o enlace https:// válido.' }, 400);
      }
      const course = db.courses.find(c => c.id === courseId);
      const lesson = (course?.modulos || []).flatMap(m => m.lecciones || []).find(l => l.id === lessonId);
      db.submissions = db.submissions || [];
      const existing = db.submissions.find(s => s.courseId === courseId && s.lessonId === lessonId && s.studentEmail === activeUser.email);
      const subObj = {
        id: existing?.id || `sub-${Date.now()}`,
        courseId,
        lessonId,
        courseTitle: course?.titulo || courseId,
        lessonTitle: lesson?.titulo || lessonId,
        studentEmail: activeUser.email,
        studentName: `${activeUser.nombre} ${activeUser.apellido}`,
        fileName: cleanName,
        fileUrl: cleanUrl,
        notes: String(notes).trim(),
        submittedAt: new Date().toISOString().slice(0, 10),
        status: 'pendiente',
        grade: null,
        teacherFeedback: '',
        gradedBy: '',
        gradedAt: ''
      };
      if (existing) {
        Object.assign(existing, subObj);
      } else {
        db.submissions.unshift(subObj);
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Entrega Práctica', `Envió "${cleanName}" en ${course?.titulo || courseId}.`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true, submission: subObj });
    }

    if (type === 'student.submitReview') {
      if (!activeUser) return jsonRes({ error: 'Inicia sesión para valorar el curso.' }, 401);
      const { courseId, rating, comment = '' } = payload;
      if (!db.enrollments?.[activeUser.email]?.[courseId] && activeUser.rol !== 'master') {
        return jsonRes({ error: 'Solo alumnos matriculados pueden valorar el programa.' }, 403);
      }
      const cleanRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 0)));
      const cleanComment = String(comment).trim();
      if (!courseId || !cleanRating) return jsonRes({ error: 'Selecciona una puntuación de 1 a 5 estrellas.' }, 400);
      db.reviews = db.reviews || [];
      const idx = db.reviews.findIndex(r => r.courseId === courseId && r.email === activeUser.email);
      const rev = {
        id: idx !== -1 ? db.reviews[idx].id : `rev-${Date.now()}`,
        courseId,
        email: activeUser.email,
        author: `${activeUser.nombre} ${activeUser.apellido}`,
        rating: cleanRating,
        comment: cleanComment || 'Programa recomendado.',
        fecha: new Date().toISOString().slice(0, 10)
      };
      if (idx !== -1) db.reviews[idx] = rev;
      else db.reviews.unshift(rev);
      addAudit(db, activeUser.email, activeUser.rol, 'Encuesta NPS', `Valoró curso ${courseId} con ${cleanRating}/5 estrellas.`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true, review: rev });
    }

    if (type === 'student.uploadExternalCert') {
      if (!activeUser) return jsonRes({ error: 'Inicia sesión.' }, 401);
      const titulo = (payload.titulo || '').trim();
      const institucion = (payload.institucion || '').trim();
      const fecha = (payload.fecha || '').trim();
      if (!titulo || !institucion || !fecha) {
        return jsonRes({ error: 'Completa el nombre del certificado, institución y fecha de emisión.' }, 400);
      }
      db.externalCertificates[activeUser.email] = db.externalCertificates[activeUser.email] || [];
      const cleanFileUrl = payload.fileUrl ? sanitizeCleanUrl(payload.fileUrl, { allowData: true }) : '';
      db.externalCertificates[activeUser.email].unshift({
        id: `ext-${Date.now()}`,
        titulo,
        institucion,
        horas: Number(payload.horas) || 24,
        fecha,
        archivo: payload.archivo || 'diploma_externo.pdf',
        fileUrl: cleanFileUrl,
        hash: randomSHA256()
      });
      addAudit(db, activeUser.email, activeUser.rol, 'Bóveda Profesional', `Registró certificado externo: ${titulo}.`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true });
    }

    if (type === 'checkout.createOrder') {
      if (!activeUser) return jsonRes({ error: 'Inicia sesión para completar la compra.' }, 401);
      const { courseIds = [], metodo = 'Tarjeta Visa', cupon = '-', couponCode = null, moneda = 'PEN' } = payload;
      const nextNum = 235 + (db.orders || []).length;
      const orderId = `#000${nextNum}`;
      const selectedCourses = db.courses.filter(c => courseIds.includes(c.id));
      if (selectedCourses.length === 0) return jsonRes({ error: 'No hay cursos válidos seleccionados.' }, 400);
      if (selectedCourses.some(c => c.convocatoria === 'cerrada')) {
        return jsonRes({ error: 'Uno o más cursos seleccionados tienen la convocatoria cerrada.' }, 400);
      }

      const globalDisc = Number(db.settings?.globalDiscount || 0);
      const isB2BFree = Boolean(activeUser.b2bId && db.b2b?.[activeUser.b2bId]?.habilitarPrecios === false);
      const currFactor = moneda === 'USD' ? 0.27 : (moneda === 'EUR' ? 0.25 : 1);
      let serverRawTotal = isB2BFree
        ? 0
        : selectedCourses.reduce((acc, c) => acc + (Number(c.precio) || 0) * (1 - globalDisc / 100), 0);

      let appliedCouponLabel = cupon || '-';
      if (couponCode && !isB2BFree) {
        const coup = (db.coupons || []).find(c => c.code === String(couponCode).trim().toUpperCase());
        if (!coup || coup.activo === false) {
          return jsonRes({ error: 'El cupón ingresado no es válido o fue desactivado.' }, 400);
        }
        if (coup.maxUsos && coup.usos >= coup.maxUsos) {
          return jsonRes({ error: 'Este cupón ha alcanzado su límite máximo de usos.' }, 400);
        }
        if (coup.type === 'percent') serverRawTotal = serverRawTotal * (1 - (Number(coup.value) || 0) / 100);
        else if (coup.type === 'fixed') serverRawTotal = Math.max(0, serverRawTotal - (Number(coup.value) || 0));
        coup.usos = (coup.usos || 0) + 1;
        appliedCouponLabel = `${coup.code}`;
      }

      const cleanTotal = Number(Math.max(0, serverRawTotal * currFactor).toFixed(2));
      const enableTax = db.settings?.enableTax !== false;
      const taxRate = Number(db.settings?.taxRate ?? 18);
      const cleanSubtotal = enableTax ? Number((cleanTotal / (1 + taxRate / 100)).toFixed(2)) : cleanTotal;
      const cleanIgv = Number((cleanTotal - cleanSubtotal).toFixed(2));
      const estado = (cleanTotal === 0 || String(metodo).includes('Tarjeta')) ? 'COMPLETADO' : 'PENDIENTE';

      const newOrder = {
        id: orderId,
        email: activeUser.email,
        cliente: `${activeUser.nombre} ${activeUser.apellido}`,
        dni: activeUser.dni || '-',
        cursos: selectedCourses.map(c => c.titulo),
        courseIds: selectedCourses.map(c => c.id),
        subtotal: cleanSubtotal,
        igv: cleanIgv,
        total: cleanTotal,
        moneda,
        cupon: appliedCouponLabel,
        metodo,
        estado,
        fecha: new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })
      };
      db.orders.unshift(newOrder);

      if (estado === 'COMPLETADO') {
        db.enrollments[activeUser.email] = db.enrollments[activeUser.email] || {};
        selectedCourses.forEach(c => {
          if (!db.enrollments[activeUser.email][c.id]) {
            db.enrollments[activeUser.email][c.id] = {
              enrolledAt: new Date().toISOString().slice(0, 10),
              lecCompleted: {},
              evals: {},
              notes: {},
              passed: false,
              certificateCode: null
            };
          }
        });
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Nuevo Pedido', `Orden ${orderId} por ${moneda} ${cleanTotal.toFixed(2)} (${estado}).`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true, order: newOrder });
    }

    if (type === 'comment.add') {
      const contenido = (payload.contenido || '').trim();
      if (!contenido) return jsonRes({ error: 'Escribe un mensaje antes de publicar.' }, 400);
      const roleLabel = activeUser.rol === 'master' ? 'MASTER' : (activeUser.rol === 'empresa' ? 'COORDINADOR' : (activeUser.rol === 'colaborador' ? 'DOCENTE' : 'ESTUDIANTE'));
      const userSummary = { nombre: activeUser.nombre, apellido: activeUser.apellido, rol: roleLabel, avatar: activeUser.avatar };
      if (payload.parentId) {
        const parent = db.comments.find(c => c.id === payload.parentId);
        if (parent) {
          parent.respuestas = parent.respuestas || [];
          parent.respuestas.push({ id: `rep-${Date.now()}`, usuario: userSummary, contenido, creado_en: new Date().toISOString() });
        }
      } else {
        db.comments.unshift({
          id: `com-${Date.now()}`,
          courseId: payload.courseId,
          leccionId: payload.leccionId,
          usuario: userSummary,
          contenido,
          creado_en: new Date().toISOString(),
          respuestas: []
        });
      }
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'company.addClient') {
      if (activeUser.rol !== 'master' && activeUser.rol !== 'empresa') return jsonRes({ error: 'Sin permisos.' }, 403);
      const targetB2B = activeUser.rol === 'master' ? payload.b2bId : activeUser.b2bId;
      const company = db.b2b[targetB2B];
      if (!company) return jsonRes({ error: 'Empresa no encontrada.' }, 404);

      const nombre = (payload.nombre || '').trim();
      const apellido = (payload.apellido || '').trim();
      const emailNorm = (payload.email || '').trim().toLowerCase();
      if (!nombre || !apellido || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
        return jsonRes({ error: 'Nombre, apellido y correo electrónico válido son obligatorios.' }, 400);
      }

      const currentClients = db.users.filter(u => u.b2bId === targetB2B && u.rol === 'estudiante');
      if (currentClients.length >= company.maxClients) {
        return jsonRes({
          error: `Límite de licencias alcanzado (${currentClients.length}/${company.maxClients} clientes habilitados por el Administrador Master). Solicita una ampliación de cupos en Ampliar Licencias B2B.`
        }, 403);
      }

      if (db.users.some(u => u.email.toLowerCase() === emailNorm)) {
        return jsonRes({ error: 'Ya existe un usuario con ese correo electrónico.' }, 400);
      }

      if (payload.courseId) {
        const courseObj = db.courses.find(c => c.id === payload.courseId);
        if (!courseObj) return jsonRes({ error: 'Curso seleccionado no existe.' }, 404);
        const allowedForTenant = activeUser.rol === 'master' || !courseObj.ownerB2B || courseObj.ownerB2B === targetB2B || (company.allowedCourses || []).includes(courseObj.id);
        if (!allowedForTenant) {
          return jsonRes({ error: 'Tu organización no tiene permisos sobre este curso.' }, 403);
        }
      }

      const newClient = {
        id: `u-${Date.now()}`,
        email: emailNorm,
        password: payload.password || 'demo123',
        nombre,
        apellido,
        dni: (payload.dni || '').trim(),
        celular: payload.celular || '+51 ',
        cargo: payload.cargo || 'Colaborador Operativo',
        bio: '',
        rol: 'estudiante',
        avatar: ((nombre[0] || 'C') + (apellido[0] || 'L')).toUpperCase(),
        b2bId: targetB2B,
        area: payload.area || 'Operaciones',
        activo: true,
        creadoEn: new Date().toISOString().slice(0, 10)
      };
      db.users.push(newClient);
      db.enrollments[emailNorm] = {};
      if (payload.courseId) {
        db.enrollments[emailNorm][payload.courseId] = {
          enrolledAt: new Date().toISOString().slice(0, 10),
          lecCompleted: {},
          evals: {},
          notes: {},
          passed: false,
          certificateCode: null
        };
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Alta Cliente Corporativo', `${company.siglas}: Registró a ${newClient.nombre} ${newClient.apellido} (Cupo ${currentClients.length + 1}/${company.maxClients}).`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      const { password: _pw, ...safeClient } = newClient;
      return jsonRes({ success: true, client: safeClient });
    }

    if (type === 'company.bulkAddClients') {
      if (activeUser.rol !== 'master' && activeUser.rol !== 'empresa') return jsonRes({ error: 'Sin permisos.' }, 403);
      const targetB2B = activeUser.rol === 'master' ? (payload.b2bId || activeUser.b2bId) : activeUser.b2bId;
      const company = db.b2b[targetB2B];
      if (!company) return jsonRes({ error: 'Empresa no encontrada.' }, 404);
      const rows = Array.isArray(payload.rows) ? payload.rows : [];
      if (rows.length === 0) return jsonRes({ error: 'No se detectaron filas válidas en el CSV.' }, 400);

      let currentCount = db.users.filter(u => u.b2bId === targetB2B && u.rol === 'estudiante').length;
      let added = 0;
      let skippedDuplicate = 0;
      let skippedInvalid = 0;
      let skippedQuota = 0;
      let quotaReached = false;
      const validCourses = new Set(
        db.courses
          .filter(c => activeUser.rol === 'master' || !c.ownerB2B || c.ownerB2B === targetB2B || (company.allowedCourses || []).includes(c.id))
          .map(c => c.id)
      );

      for (const r of rows) {
        const nombre = String(r.nombre || '').trim();
        const apellido = String(r.apellido || '').trim();
        const emailNorm = String(r.email || '').trim().toLowerCase();
        if (!nombre || !apellido || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
          skippedInvalid++;
          continue;
        }
        if (db.users.some(u => u.email.toLowerCase() === emailNorm)) {
          skippedDuplicate++;
          continue;
        }
        if (currentCount >= company.maxClients) {
          quotaReached = true;
          skippedQuota++;
          continue;
        }
        const newClient = {
          id: `u-${Date.now()}-${added}`,
          email: emailNorm,
          password: 'demo123',
          nombre,
          apellido,
          dni: String(r.dni || '').trim(),
          celular: '+51 ',
          cargo: String(r.cargo || 'Colaborador Corporativo').trim(),
          bio: '',
          rol: 'estudiante',
          avatar: ((nombre[0] || 'C') + (apellido[0] || 'L')).toUpperCase(),
          b2bId: targetB2B,
          area: String(r.area || 'Operaciones').trim(),
          habilitarIA: false,
          activo: true,
          creadoEn: new Date().toISOString().slice(0, 10)
        };
        db.users.push(newClient);
        db.enrollments[emailNorm] = db.enrollments[emailNorm] || {};
        currentCount++;
        added++;
        const cid = validCourses.has(r.courseId) ? r.courseId : (validCourses.has(payload.defaultCourseId) ? payload.defaultCourseId : null);
        if (cid) {
          db.enrollments[emailNorm][cid] = {
            enrolledAt: new Date().toISOString().slice(0, 10),
            lecCompleted: {},
            evals: {},
            notes: {},
            passed: false,
            certificateCode: null
          };
        }
      }

      addAudit(db, activeUser.email, activeUser.rol, 'Carga Masiva CSV B2B', `${company.siglas}: Importó ${added} trabajador(es) (${skippedDuplicate} dup, ${skippedQuota} sin cupo).`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({
        success: true,
        added,
        skippedDuplicate,
        skippedInvalid,
        skippedQuota,
        quotaReached,
        remainingSeats: Math.max(0, company.maxClients - currentCount)
      });
    }

    if (type === 'company.assignCourse') {
      if (activeUser.rol !== 'master' && activeUser.rol !== 'empresa') return jsonRes({ error: 'Sin permisos.' }, 403);
      const { targetEmail, courseId } = payload;
      const targetUser = db.users.find(u => u.email === targetEmail);
      if (!targetUser) return jsonRes({ error: 'Usuario no encontrado.' }, 404);
      const courseObj = db.courses.find(c => c.id === courseId);
      if (!courseObj) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      if (activeUser.rol === 'empresa') {
        if (!activeUser.b2bId || targetUser.b2bId !== activeUser.b2bId) {
          return jsonRes({ error: 'No puedes asignar cursos a usuarios externos a tu organización.' }, 403);
        }
        const comp = db.b2b[activeUser.b2bId];
        const allowedForTenant = !courseObj.ownerB2B || courseObj.ownerB2B === activeUser.b2bId || (comp?.allowedCourses || []).includes(courseObj.id);
        if (!allowedForTenant) {
          return jsonRes({ error: 'Tu organización no tiene permisos sobre este curso.' }, 403);
        }
      }
      db.enrollments[targetEmail] = db.enrollments[targetEmail] || {};
      if (!db.enrollments[targetEmail][courseId]) {
        db.enrollments[targetEmail][courseId] = {
          enrolledAt: new Date().toISOString().slice(0, 10),
          lecCompleted: {},
          evals: {},
          notes: {},
          passed: false,
          certificateCode: null
        };
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Asignación de Curso B2B', `Matriculó a ${targetEmail} en curso ${courseId}.`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true });
    }

    if (type === 'company.addStaff') {
      if (activeUser.rol !== 'master' && activeUser.rol !== 'empresa') return jsonRes({ error: 'Sin permisos.' }, 403);
      const targetB2B = activeUser.rol === 'master' ? payload.b2bId : activeUser.b2bId;
      if (activeUser.rol !== 'master' && !targetB2B) return jsonRes({ error: 'Empresa no vinculada.' }, 403);
      const company = db.b2b[targetB2B];
      const nombre = (payload.nombre || '').trim();
      const apellido = (payload.apellido || '').trim();
      const emailNorm = (payload.email || '').trim().toLowerCase();
      if (!nombre || !apellido || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
        return jsonRes({ error: 'Nombre, apellido y correo institucional válido son obligatorios.' }, 400);
      }

      const assignedRol = activeUser.rol === 'master' && ['colaborador', 'empresa'].includes(payload.rol)
        ? payload.rol
        : 'colaborador';

      const currentStaff = db.users.filter(u => u.b2bId === targetB2B && u.rol === 'colaborador');
      if (company && currentStaff.length >= company.maxStaff && activeUser.rol !== 'master') {
        return jsonRes({ error: `Has alcanzado el máximo de instructores/colaboradores permitidos (${currentStaff.length}/${company.maxStaff}).` }, 403);
      }
      const existing = db.users.find(u => u.email.toLowerCase() === emailNorm);
      if (existing) {
        if (activeUser.rol !== 'master' && (existing.rol === 'master' || !existing.b2bId || existing.b2bId !== targetB2B)) {
          return jsonRes({ error: 'Solo puedes asignar roles de instructor a cuentas pertenecientes a tu organización.' }, 403);
        }
        existing.rol = assignedRol;
        if (targetB2B) existing.b2bId = targetB2B;
      } else {
        db.users.push({
          id: `u-${Date.now()}`,
          email: emailNorm,
          password: 'demo123',
          nombre,
          apellido,
          dni: payload.dni || '',
          celular: payload.celular || '+51 ',
          cargo: payload.cargo || 'Instructor / Content Loader',
          bio: '',
          rol: assignedRol,
          avatar: ((nombre[0] || 'I') + (apellido[0] || 'N')).toUpperCase(),
          b2bId: targetB2B || null,
          area: 'Docencia',
          activo: true,
          creadoEn: new Date().toISOString().slice(0, 10)
        });
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Asignación de Rol Staff', `Registró colaborador ${emailNorm} (${assignedRol}).`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true });
    }

    if (type === 'company.requestQuote') {
      if (!['master', 'empresa'].includes(activeUser.rol)) return jsonRes({ error: 'Sin permisos.' }, 403);
      const b2bId = activeUser.rol === 'master' ? (payload.b2bId || activeUser.b2bId) : activeUser.b2bId;
      const comp = db.b2b[b2bId];
      if (activeUser.rol !== 'master' && !comp) return jsonRes({ error: 'Organización B2B no encontrada.' }, 404);
      const licencias = Math.floor(Number(payload.licencias));
      if (!licencias || licencias < 1) return jsonRes({ error: 'La cantidad de licencias debe ser mayor a 0.' }, 400);
      const unitPrice = comp?.plan === 'Corporativo Enterprise' ? 40 : (comp?.plan === 'Empresarial Pro' ? 45 : 50);
      const serverQuoteTotal = Number((licencias * unitPrice).toFixed(2));
      const quote = {
        id: `COT-2026-${100 + (db.quotes || []).length}`,
        b2bId,
        empresa: comp ? comp.nombre : (payload.empresa || 'Empresa B2B'),
        curso: payload.curso || 'Ampliación de Cupos / Licencias Corporativas',
        licencias,
        precioUnitario: unitPrice,
        total: serverQuoteTotal,
        estado: 'pendiente',
        fecha: new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' }),
        contacto: activeUser.email
      };
      db.quotes.unshift(quote);
      addAudit(db, activeUser.email, activeUser.rol, 'Solicitud Cotización B2B', `${quote.empresa} solicitó +${quote.licencias} cupos (${quote.id}).`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true, quote });
    }

    if (type === 'company.updateBranding') {
      if (!['master', 'empresa'].includes(activeUser.rol)) return jsonRes({ error: 'Sin permisos.' }, 403);
      const b2bId = activeUser.rol === 'master' ? payload.b2bId : activeUser.b2bId;
      const comp = db.b2b[b2bId];
      if (!comp) return jsonRes({ error: 'Empresa no encontrada.' }, 404);
      if (activeUser.rol === 'empresa' && !comp.habilitarWhiteLabel) {
        return jsonRes({ error: 'Tu plan actual no tiene habilitado White-Label.' }, 403);
      }
      comp.themeColor = payload.themeColor || comp.themeColor;
      comp.secondaryColor = payload.secondaryColor || comp.secondaryColor;
      comp.siglas = payload.siglas || comp.siglas;
      comp.acreditacion = payload.acreditacion || comp.acreditacion;
      addAudit(db, activeUser.email, activeUser.rol, 'White-Label Branding', `Actualizó identidad visual de ${comp.nombre}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'course.save') {
      if (!['master', 'empresa', 'colaborador'].includes(activeUser.rol)) return jsonRes({ error: 'Acceso denegado.' }, 403);
      const titulo = (payload.titulo || '').trim();
      if (!titulo) return jsonRes({ error: 'El título del curso es obligatorio.' }, 400);

      const cleanImg = payload.miniatura ? sanitizeCleanUrl(payload.miniatura) : '';
      const cleanWa = payload.whatsappGroup ? sanitizeCleanUrl(payload.whatsappGroup) : '';
      const cleanAsesor = payload.asesorUrl ? sanitizeCleanUrl(payload.asesorUrl) : '';
      const cleanBrochure = payload.brochure ? sanitizeCleanUrl(payload.brochure) : '';

      let savedCourse = null;
      if (payload.id) {
        const idx = db.courses.findIndex(c => c.id === payload.id);
        if (idx === -1) return jsonRes({ error: 'Curso no encontrado.' }, 404);
        const targetCourse = db.courses[idx];
        if (activeUser.rol !== 'master' && (!activeUser.b2bId || targetCourse.ownerB2B !== activeUser.b2bId)) {
          return jsonRes({ error: 'Solo el Administrador Master puede editar el catálogo maestro global.' }, 403);
        }
        const nextOwner = activeUser.rol === 'master' ? (payload.ownerB2B || null) : targetCourse.ownerB2B;
        db.courses[idx] = {
          ...targetCourse,
          titulo,
          codigo: (payload.codigo || targetCourse.codigo).toUpperCase(),
          categoria: payload.categoria || targetCourse.categoria,
          nivel: payload.nivel || targetCourse.nivel,
          modalidad: payload.modalidad || targetCourse.modalidad,
          horas: Number(payload.horas) || 120,
          precio: Number(payload.precio) || 0,
          fechaInicio: payload.fechaInicio || targetCourse.fechaInicio,
          fechaFin: payload.fechaFin || targetCourse.fechaFin,
          convocatoria: payload.convocatoria || targetCourse.convocatoria || 'abierta',
          acreditacionCIP: Boolean(payload.acreditacionCIP),
          ownerB2B: nextOwner,
          descripcion: payload.descripcion || targetCourse.descripcion,
          miniatura: cleanImg || targetCourse.miniatura,
          whatsappGroup: payload.whatsappGroup !== undefined ? cleanWa : targetCourse.whatsappGroup,
          asesorUrl: payload.asesorUrl !== undefined ? cleanAsesor : (targetCourse.asesorUrl || ''),
          brochure: payload.brochure !== undefined ? cleanBrochure : targetCourse.brochure,
          profesor: {
            ...targetCourse.profesor,
            nombre: payload.profesorNombre || targetCourse.profesor.nombre,
            apellido: payload.profesorApellido || targetCourse.profesor.apellido
          }
        };
        savedCourse = db.courses[idx];
      } else {
        if (activeUser.rol === 'empresa' || activeUser.rol === 'colaborador') {
          const comp = db.b2b[activeUser.b2bId];
          if (!comp || !comp.habilitarCursosPropios) return jsonRes({ error: 'Tu plan actual no incluye creación de cursos propios In-House.' }, 403);
        }
        const ownerB2B = activeUser.rol === 'master' ? (payload.ownerB2B || null) : activeUser.b2bId;
        if (ownerB2B && db.b2b[ownerB2B]) {
          const ownCount = db.courses.filter(c => c.ownerB2B === ownerB2B).length;
          if (ownCount >= db.b2b[ownerB2B].maxCourses && activeUser.rol !== 'master') {
            return jsonRes({ error: `Has alcanzado el límite de ${db.b2b[ownerB2B].maxCourses} cursos propios de tu licencia.` }, 403);
          }
        }
        const newId = `c-${Date.now()}`;
        const initialModules = Array.isArray(payload.modulos) && payload.modulos.length > 0
          ? payload.modulos.map((m, mi) => ({
              id: `mod-${Date.now()}-${mi}`,
              titulo: m.titulo,
              orden: mi,
              lecciones: (m.lecciones || []).map((l, li) => ({
                id: `lec-${Date.now()}-${mi}-${li}`,
                titulo: l.titulo,
                contenido: l.contenido || '',
                video_url: l.esEnVivo ? '' : (sanitizeCleanUrl(l.video_url, { embedOnly: true }) || ''),
                esEnVivo: Boolean(l.esEnVivo),
                zoomUrl: sanitizeCleanUrl(l.zoomUrl) || '',
                duracion: l.duracion || '2h 00m',
                recursos: Array.isArray(l.recursos) ? l.recursos : []
              })),
              evaluacion: m.evaluacion || null
            }))
          : [{ id: `mod-${Date.now()}`, titulo: 'SEMANA 01: Fundamentos del Programa', orden: 0, lecciones: [], evaluacion: null }];

        const todayStr = new Date().toISOString().slice(0, 10);
        const endObj = new Date();
        endObj.setDate(endObj.getDate() + 45);
        const defaultEnd = endObj.toISOString().slice(0, 10);

        const newCourse = {
          id: newId,
          codigo: (payload.codigo || titulo.slice(0, 3)).toUpperCase(),
          slug: titulo.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          titulo,
          descripcion: payload.descripcion || 'Programa especializado.',
          categoria: payload.categoria || 'Seguridad',
          nivel: payload.nivel || 'Especialización',
          modalidad: payload.modalidad || 'En Vivo',
          horas: Number(payload.horas) || 120,
          precio: Number(payload.precio) || 0,
          fechaInicio: payload.fechaInicio || todayStr,
          fechaFin: payload.fechaFin || defaultEnd,
          convocatoria: payload.convocatoria || 'abierta',
          acreditacionCIP: Boolean(payload.acreditacionCIP),
          ownerB2B,
          miniatura: cleanImg || 'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?auto=format&fit=crop&q=80&w=900',
          profesor: {
            nombre: payload.profesorNombre || activeUser.nombre,
            apellido: payload.profesorApellido || activeUser.apellido,
            avatar: activeUser.avatar,
            telefono: activeUser.celular || '',
            especialidad: 'Especialista Senior'
          },
          whatsappGroup: cleanWa,
          asesorUrl: cleanAsesor,
          brochure: cleanBrochure,
          modulos: initialModules
        };
        db.courses.unshift(newCourse);
        savedCourse = newCourse;
        if (ownerB2B && db.b2b[ownerB2B]) {
          db.b2b[ownerB2B].allowedCourses = db.b2b[ownerB2B].allowedCourses || [];
          db.b2b[ownerB2B].allowedCourses.push(newId);
        }
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Gestión de Catálogo', `Guardó curso: ${titulo}.`);
      await persistDB(db);
      return jsonRes({ success: true, course: savedCourse, courseId: savedCourse?.id });
    }

    if (type === 'course.delete') {
      if (!['master', 'empresa'].includes(activeUser.rol)) return jsonRes({ error: 'Sin permisos.' }, 403);
      const idx = db.courses.findIndex(c => c.id === payload.courseId);
      if (idx === -1) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      if (activeUser.rol !== 'master' && (!activeUser.b2bId || db.courses[idx].ownerB2B !== activeUser.b2bId)) {
        return jsonRes({ error: 'Solo el Administrador Master puede eliminar cursos globales.' }, 403);
      }
      const removed = db.courses.splice(idx, 1)[0];
      Object.values(db.b2b || {}).forEach(b => {
        if (Array.isArray(b.allowedCourses)) b.allowedCourses = b.allowedCourses.filter(id => id !== removed.id);
      });
      addAudit(db, activeUser.email, activeUser.rol, 'Eliminación de Curso', `Eliminó curso ${removed.titulo}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'course.duplicate') {
      if (!['master', 'empresa'].includes(activeUser.rol)) return jsonRes({ error: 'Sin permisos.' }, 403);
      const orig = db.courses.find(c => c.id === payload.courseId);
      if (!orig) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      if (activeUser.rol === 'empresa') {
        const comp = db.b2b[activeUser.b2bId];
        if (!comp || !comp.habilitarCursosPropios) {
          return jsonRes({ error: 'Tu plan actual no incluye creación de cursos propios In-House.' }, 403);
        }
        const ownCount = db.courses.filter(c => c.ownerB2B === activeUser.b2bId).length;
        if (ownCount >= comp.maxCourses) {
          return jsonRes({ error: `Has alcanzado el límite de ${comp.maxCourses} cursos propios de tu licencia.` }, 403);
        }
      }
      const clone = JSON.parse(JSON.stringify(orig));
      const ts = Date.now();
      clone.id = `c-${ts}`;
      clone.titulo = `${orig.titulo} (Copia)`;
      clone.ownerB2B = activeUser.rol === 'master' ? orig.ownerB2B : activeUser.b2bId;
      clone.modulos = (clone.modulos || []).map((m, mi) => ({
        ...m,
        id: `mod-${ts}-${mi}`,
        lecciones: (m.lecciones || []).map((l, li) => ({ ...l, id: `lec-${ts}-${mi}-${li}` })),
        evaluacion: m.evaluacion ? { ...m.evaluacion, id: `ev-${ts}-${mi}` } : null
      }));
      db.courses.unshift(clone);
      if (clone.ownerB2B && db.b2b[clone.ownerB2B]) {
        db.b2b[clone.ownerB2B].allowedCourses = db.b2b[clone.ownerB2B].allowedCourses || [];
        if (!db.b2b[clone.ownerB2B].allowedCourses.includes(clone.id)) {
          db.b2b[clone.ownerB2B].allowedCourses.push(clone.id);
        }
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Duplicación de Curso', `Duplicó ${orig.titulo}.`);
      await persistDB(db);
      return jsonRes({ success: true, course: clone, courseId: clone.id });
    }

    if (type === 'course.saveModule') {
      if (!['master', 'empresa', 'colaborador'].includes(activeUser.rol)) return jsonRes({ error: 'Acceso denegado.' }, 403);
      const course = db.courses.find(c => c.id === payload.courseId);
      if (!course) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      if (activeUser.rol !== 'master' && (!activeUser.b2bId || course.ownerB2B !== activeUser.b2bId)) {
        return jsonRes({ error: 'Sin permisos sobre este curso.' }, 403);
      }
      if (payload.action === 'delete') {
        course.modulos = (course.modulos || []).filter(m => m.id !== payload.moduloId);
      } else {
        const modTitle = (payload.titulo || '').trim();
        if (!modTitle) return jsonRes({ error: 'El título de la semana es obligatorio.' }, 400);
        if (payload.moduloId) {
          const mod = (course.modulos || []).find(m => m.id === payload.moduloId);
          if (mod) mod.titulo = modTitle;
        } else {
          course.modulos.push({
            id: `mod-${Date.now()}`,
            titulo: modTitle,
            orden: course.modulos.length,
            lecciones: [],
            evaluacion: null
          });
        }
      }
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'course.addModule') {
      if (!['master', 'empresa', 'colaborador'].includes(activeUser.rol)) return jsonRes({ error: 'Acceso denegado.' }, 403);
      const course = db.courses.find(c => c.id === payload.courseId);
      if (!course) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      if (activeUser.rol !== 'master' && (!activeUser.b2bId || course.ownerB2B !== activeUser.b2bId)) {
        return jsonRes({ error: 'Sin permisos sobre este curso.' }, 403);
      }
      const modTitle = (payload.titulo || '').trim();
      if (!modTitle) return jsonRes({ error: 'El título de la semana es obligatorio.' }, 400);
      course.modulos.push({
        id: `mod-${Date.now()}`,
        titulo: modTitle,
        orden: course.modulos.length,
        lecciones: [],
        evaluacion: null
      });
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'course.saveLesson') {
      if (!['master', 'empresa', 'colaborador'].includes(activeUser.rol)) return jsonRes({ error: 'Acceso denegado.' }, 403);
      const course = db.courses.find(c => c.id === payload.courseId);
      if (!course) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      if (activeUser.rol !== 'master' && (!activeUser.b2bId || course.ownerB2B !== activeUser.b2bId)) {
        return jsonRes({ error: 'Sin permisos sobre este programa.' }, 403);
      }
      const action = payload.action || 'add';
      const normalizedRecursos = Array.isArray(payload.recursos)
        ? payload.recursos.filter(r => r && r.nombre).map((r, i) => ({
            id: r.id || `rec-${Date.now()}-${i}`,
            nombre: r.nombre,
            url: sanitizeCleanUrl(r.url, { allowData: true }) || '',
            tipo: r.tipo || 'pdf'
          }))
        : (payload.recursoNombre ? [{ id: `rec-${Date.now()}`, nombre: payload.recursoNombre, url: sanitizeCleanUrl(payload.recursoUrl, { allowData: true }) || '', tipo: payload.recursoTipo || 'pdf' }] : []);
      const safeVideoUrl = payload.video_url ? sanitizeCleanUrl(payload.video_url, { embedOnly: true }) : '';
      const safeZoomUrl = payload.zoomUrl ? sanitizeCleanUrl(payload.zoomUrl) : '';

      if (action === 'delete') {
        course.modulos.forEach(m => { m.lecciones = (m.lecciones || []).filter(l => l.id !== payload.lessonId); });
      } else {
        const lecTitulo = (payload.titulo || '').trim();
        if (!lecTitulo) return jsonRes({ error: 'El título de la clase es obligatorio.' }, 400);
        if (action === 'edit') {
          let movedLec = null;
          for (const m of course.modulos) {
            const idx = (m.lecciones || []).findIndex(l => l.id === payload.lessonId);
            if (idx !== -1) {
              const lec = m.lecciones[idx];
              lec.titulo = lecTitulo;
              lec.contenido = payload.contenido || '';
              lec.video_url = safeVideoUrl;
              lec.esEnVivo = Boolean(payload.esEnVivo);
              lec.zoomUrl = safeZoomUrl;
              lec.fechaProgramada = payload.fechaProgramada || lec.fechaProgramada || '';
              lec.duracion = payload.duracion || '2h 00m';
              lec.recursos = normalizedRecursos;
              if (payload.studyNotes !== undefined) lec.studyNotes = payload.studyNotes;
              if (Array.isArray(payload.flashcards)) lec.flashcards = payload.flashcards;
              if (payload.moduloId && m.id !== payload.moduloId) {
                m.lecciones.splice(idx, 1);
                movedLec = lec;
              }
              break;
            }
          }
          if (movedLec) {
            const destMod = course.modulos.find(m => m.id === payload.moduloId);
            if (destMod) {
              destMod.lecciones = destMod.lecciones || [];
              destMod.lecciones.push(movedLec);
            }
          }
        } else {
          const mod = course.modulos.find(m => m.id === payload.moduloId) || course.modulos[0];
          if (!mod) return jsonRes({ error: 'Crea primero una semana/módulo antes de agregar clases.' }, 400);
          mod.lecciones = mod.lecciones || [];
          mod.lecciones.push({
            id: `lec-${Date.now()}`,
            titulo: lecTitulo,
            contenido: payload.contenido || '',
            video_url: safeVideoUrl,
            esEnVivo: Boolean(payload.esEnVivo),
            zoomUrl: safeZoomUrl,
            fechaProgramada: payload.fechaProgramada || new Date().toISOString(),
            duracion: payload.duracion || '2h 00m',
            recursos: normalizedRecursos,
            studyNotes: payload.studyNotes || '',
            flashcards: Array.isArray(payload.flashcards) ? payload.flashcards : []
          });
        }
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Edición de Lecciones y Materiales', `${action.toUpperCase()} en ${course.titulo}.`);
      const qErr = await saveOrQuotaErr(db);
      if (qErr) return qErr;
      return jsonRes({ success: true });
    }

    if (type === 'course.saveEvaluation') {
      if (!['master', 'empresa', 'colaborador'].includes(activeUser.rol)) return jsonRes({ error: 'Acceso denegado.' }, 403);
      const course = db.courses.find(c => c.id === payload.courseId);
      if (!course) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      if (activeUser.rol !== 'master' && (!activeUser.b2bId || course.ownerB2B !== activeUser.b2bId)) {
        return jsonRes({ error: 'Sin permisos sobre este programa.' }, 403);
      }
      const mod = (course.modulos || []).find(m => m.id === payload.moduloId);
      if (!mod) return jsonRes({ error: 'Semana/Módulo no encontrado.' }, 404);
      if (payload.action === 'delete') {
        mod.evaluacion = null;
      } else {
        const titulo = (payload.titulo || '').trim();
        if (!titulo) return jsonRes({ error: 'El título de la evaluación es obligatorio.' }, 400);
        mod.evaluacion = {
          id: mod.evaluacion?.id || `eval-${Date.now()}`,
          titulo,
          apertura: payload.apertura || 'Disponible ahora',
          cierre: payload.cierre || '31/12, 11:59 p.m.',
          duracionMinutos: Math.max(5, Number(payload.duracionMinutos) || 25),
          intentosMaximos: Math.max(1, Number(payload.intentosMaximos) || 2),
          puntajeAprobacion: Math.max(1, Math.min(20, Number(payload.puntajeAprobacion) || 12)),
          mezclarPreguntas: Boolean(payload.mezclarPreguntas),
          preguntas: Array.isArray(payload.preguntas) ? payload.preguntas : []
        };
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Configuración Evaluación / LLM', `Actualizó evaluación en ${course.titulo} (${mod.titulo}).`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'course.gradeSubmission') {
      if (!['master', 'empresa', 'colaborador'].includes(activeUser.rol)) return jsonRes({ error: 'Acceso denegado.' }, 403);
      db.submissions = db.submissions || [];
      const sub = db.submissions.find(s => s.id === payload.submissionId);
      if (!sub) return jsonRes({ error: 'Entrega no encontrada.' }, 404);
      const course = db.courses.find(c => c.id === sub.courseId);
      const stu = db.users.find(u => u.email === sub.studentEmail);
      if (activeUser.rol !== 'master' && (!activeUser.b2bId || (course?.ownerB2B !== activeUser.b2bId && stu?.b2bId !== activeUser.b2bId))) {
        return jsonRes({ error: 'Sin permisos para calificar entregas externas a tu organización.' }, 403);
      }
      const grade = Math.max(0, Math.min(20, Number(payload.grade)));
      if (Number.isNaN(grade)) return jsonRes({ error: 'Ingresa una nota válida entre 0 y 20.' }, 400);
      sub.grade = grade;
      sub.teacherFeedback = String(payload.teacherFeedback || '').trim();
      sub.status = 'calificado';
      sub.gradedBy = activeUser.email;
      sub.gradedAt = new Date().toISOString().slice(0, 10);
      addAudit(db, activeUser.email, activeUser.rol, 'Calificación de Entrega', `Calificó "${sub.fileName}" de ${sub.studentEmail} con ${grade}/20.`);
      await persistDB(db);
      return jsonRes({ success: true, submission: sub });
    }

    // =========================================================================
    // MASTER-ONLY GOVERNANCE ENDPOINTS
    // =========================================================================
    if (!realUser || realUser.rol !== 'master') {
      return jsonRes({ error: 'Acción reservada exclusivamente para el Administrador Master (cesar.nieto.ore@gmail.com).' }, 403);
    }

    if (type === 'master.saveCompany') {
      const nombre = (payload.nombre || '').trim();
      if (!nombre) return jsonRes({ error: 'La razón social de la empresa es obligatoria.' }, 400);
      const id = payload.id || nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 16) || `emp-${Date.now()}`;
      const existing = db.b2b[id] || {};
      db.b2b[id] = {
        ...existing,
        id,
        nombre,
        ruc: (payload.ruc || existing.ruc || '20000000001').trim(),
        siglas: (payload.siglas || existing.siglas || id.toUpperCase().slice(0, 6)).trim(),
        plan: payload.plan || 'Enterprise White-Label',
        mrr: Number(payload.mrr ?? existing.mrr ?? 1290),
        commissionPct: Number(payload.commissionPct ?? existing.commissionPct ?? 0),
        status: payload.status || 'activa',
        licenseStart: payload.licenseStart || existing.licenseStart || new Date().toISOString().slice(0, 10),
        licenseEnd: payload.licenseEnd || existing.licenseEnd || '2027-12-31',
        maxClients: Math.max(1, Number(payload.maxClients ?? 50)),
        maxStaff: Math.max(1, Number(payload.maxStaff ?? 5)),
        maxCourses: Math.max(1, Number(payload.maxCourses ?? 10)),
        themeColor: payload.themeColor || existing.themeColor || '#059669',
        secondaryColor: payload.secondaryColor || existing.secondaryColor || '#10b981',
        acreditacion: payload.acreditacion || existing.acreditacion || 'Certificación Corporativa EduForge',
        contactoEmail: (payload.contactoEmail || existing.contactoEmail || `empresa@${id}.pe`).trim().toLowerCase(),
        habilitarPrecios: Boolean(payload.habilitarPrecios),
        habilitarExamenes: Boolean(payload.habilitarExamenes),
        habilitarCertificadosCIP: Boolean(payload.habilitarCertificadosCIP),
        habilitarBovedaExterna: Boolean(payload.habilitarBovedaExterna),
        habilitarCursosPropios: Boolean(payload.habilitarCursosPropios),
        habilitarWhiteLabel: Boolean(payload.habilitarWhiteLabel),
        habilitarIA: Boolean(payload.habilitarIA),
        allowedCourses: payload.allowedCourses || existing.allowedCourses || db.courses.filter(c => !c.ownerB2B).map(c => c.id)
      };

      if (db.b2b[id].contactoEmail && !db.users.some(u => u.email.toLowerCase() === db.b2b[id].contactoEmail)) {
        db.users.push({
          id: `u-emp-${Date.now()}`,
          email: db.b2b[id].contactoEmail,
          password: 'demo123',
          nombre: `Admin ${db.b2b[id].siglas}`,
          apellido: 'Corporativo',
          dni: '',
          celular: '+51 ',
          cargo: 'Administrador de Cuenta Empresa',
          bio: '',
          rol: 'empresa',
          avatar: (db.b2b[id].siglas.slice(0, 2) || 'EM').toUpperCase(),
          b2bId: id,
          area: 'Gestión Talento',
          activo: true,
          creadoEn: new Date().toISOString().slice(0, 10)
        });
      }

      addAudit(db, realUser.email, 'MASTER', 'Gobierno de Empresa B2B', `Actualizó ${db.b2b[id].nombre}: Cupo máx ${db.b2b[id].maxClients} clientes, Estado: ${db.b2b[id].status.toUpperCase()}.`);
      await persistDB(db);
      return jsonRes({ success: true, company: db.b2b[id] });
    }

    if (type === 'master.quickLicenseAdjust') {
      const comp = db.b2b[payload.b2bId];
      if (!comp) return jsonRes({ error: 'Empresa no encontrada.' }, 404);
      if (payload.deltaClients !== undefined) {
        comp.maxClients = Math.max(1, comp.maxClients + Number(payload.deltaClients));
      }
      if (payload.status) {
        comp.status = payload.status;
      }
      if (payload.habilitarIA !== undefined) {
        comp.habilitarIA = Boolean(payload.habilitarIA);
      }
      addAudit(db, realUser.email, 'MASTER', 'Control Rápido de Licencia / IA', `${comp.nombre} -> Cupos: ${comp.maxClients}, Estado: ${comp.status.toUpperCase()}, IA: ${comp.habilitarIA ? 'ACTIVA' : 'INACTIVA'}.`);
      await persistDB(db);
      return jsonRes({ success: true, company: comp });
    }

    if (type === 'master.savePlan') {
      const p = db.plans.find(item => item.id === payload.id);
      if (p) {
        p.nombre = payload.nombre;
        p.precioMensual = Number(payload.precioMensual);
        p.maxClientsDefault = Number(payload.maxClientsDefault);
        p.maxStaffDefault = Number(payload.maxStaffDefault);
        p.maxCoursesDefault = Number(payload.maxCoursesDefault);
        p.commissionPct = Number(payload.commissionPct);
      }
      addAudit(db, realUser.email, 'MASTER', 'Actualización Plan SaaS', `Modificó parámetros del plan ${payload.nombre}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'master.handleQuote') {
      const q = db.quotes.find(item => item.id === payload.id);
      if (!q) return jsonRes({ error: 'Cotización no encontrada.' }, 404);
      if (payload.action === 'approve') {
        if (q.estado !== 'aprobada' && q.b2bId && db.b2b[q.b2bId]) {
          db.b2b[q.b2bId].maxClients += Number(q.licencias);
          if (db.b2b[q.b2bId].status === 'por_vencer') db.b2b[q.b2bId].status = 'activa';
        }
        q.estado = 'aprobada';
        addAudit(db, realUser.email, 'MASTER', 'Aprobación Lote Licencias B2B', `Aprobó ${q.id} y sumó +${q.licencias} cupos de clientes a ${q.empresa}.`);
      } else if (payload.action === 'delete') {
        db.quotes = db.quotes.filter(item => item.id !== payload.id);
      }
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'master.handleOrder') {
      const ord = db.orders.find(o => o.id === payload.id);
      if (!ord) return jsonRes({ error: 'Pedido no encontrado.' }, 404);
      ord.estado = payload.estado;
      if (ord.estado === 'COMPLETADO') {
        db.enrollments[ord.email] = db.enrollments[ord.email] || {};
        (ord.courseIds || []).forEach(cid => {
          if (!db.enrollments[ord.email][cid]) {
            db.enrollments[ord.email][cid] = {
              enrolledAt: new Date().toISOString().slice(0, 10),
              lecCompleted: {},
              evals: {},
              notes: {},
              passed: false,
              certificateCode: null
            };
          }
        });
      }
      addAudit(db, realUser.email, 'MASTER', 'Conciliación de Pedido', `Actualizó pedido ${ord.id} a ${ord.estado}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'master.saveCoupon') {
      if (payload.action === 'add') {
        const code = (payload.code || '').trim().toUpperCase();
        const value = Number(payload.value);
        if (!code || isNaN(value) || value < 1 || value > 100) {
          return jsonRes({ error: 'Ingresa un código válido y un descuento entre 1% y 100%.' }, 400);
        }
        db.coupons = db.coupons.filter(c => c.code !== code);
        db.coupons.push({ code, type: 'percent', value, usos: 0, maxUsos: Number(payload.maxUsos) || 100 });
        addAudit(db, realUser.email, 'MASTER', 'Nuevo Cupón', `Creó cupón ${code} (${value}%).`);
      } else if (payload.action === 'delete') {
        db.coupons = db.coupons.filter(c => c.code !== payload.code);
      }
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'master.saveSettings') {
      const nextLLM = { ...(db.settings.llm || {}), ...(payload.llm || {}) };
      if (payload.llm?.enableAIForB2C !== undefined) {
        nextLLM.enableAIForB2C = Boolean(payload.llm.enableAIForB2C);
      }
      db.settings = {
        ...db.settings,
        ...payload,
        authorities: { ...db.settings.authorities, ...(payload.authorities || {}) },
        paymentMethods: { ...db.settings.paymentMethods, ...(payload.paymentMethods || {}) },
        llm: nextLLM
      };
      addAudit(db, realUser.email, 'MASTER', 'Ajustes Globales SaaS', `Actualizó configuración financiera / motor IA / firmas.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'master.manualEnroll') {
      const { targetEmail, courseId } = payload;
      const targetUser = db.users.find(u => u.email === targetEmail);
      const course = db.courses.find(c => c.id === courseId);
      if (!targetUser || !course) return jsonRes({ error: 'Usuario o curso no encontrado.' }, 404);
      db.enrollments[targetEmail] = db.enrollments[targetEmail] || {};
      if (!db.enrollments[targetEmail][courseId]) {
        db.enrollments[targetEmail][courseId] = {
          enrolledAt: new Date().toISOString().slice(0, 10),
          lecCompleted: {},
          evals: {},
          notes: {},
          passed: false,
          certificateCode: null
        };
      }
      addAudit(db, realUser.email, 'MASTER', 'Matrícula Manual Directa', `Matriculó a ${targetEmail} en ${course.titulo}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'master.toggleCertificateStatus') {
      const cert = db.certificates[payload.code];
      if (!cert) return jsonRes({ error: 'Certificado no encontrado.' }, 404);
      cert.estado = cert.estado === 'vigente' ? 'revocado' : 'vigente';
      addAudit(db, realUser.email, 'MASTER', 'Gobierno de Certificados', `Cambió estado de ${cert.code} a ${cert.estado.toUpperCase()}.`);
      await persistDB(db);
      return jsonRes({ success: true, cert });
    }

    if (type === 'master.toggleUserActive') {
      const u = db.users.find(item => item.email === payload.email);
      if (!u || u.email === 'cesar.nieto.ore@gmail.com') return jsonRes({ error: 'No se puede desactivar al Master principal.' }, 400);
      u.activo = !u.activo;
      if (payload.rol) u.rol = payload.rol;
      addAudit(db, realUser.email, 'MASTER', 'Control de Usuario', `${u.email} -> Activo: ${u.activo}, Rol: ${u.rol}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'master.toggleUserAI') {
      const u = db.users.find(item => item.email === payload.email);
      if (!u || u.rol === 'master') return jsonRes({ error: 'Cuenta no elegible para conmutación individual.' }, 400);
      u.habilitarIA = !u.habilitarIA;
      addAudit(db, realUser.email, 'MASTER', 'Control IA por Cliente', `${u.email} -> IA individual: ${u.habilitarIA ? 'ACTIVADA' : 'DESACTIVADA'}.`);
      await persistDB(db);
      return jsonRes({ success: true, habilitarIA: u.habilitarIA });
    }

    if (type === 'master.postAnnouncement') {
      const titulo = (payload.titulo || '').trim();
      const mensaje = (payload.mensaje || '').trim();
      if (!titulo || !mensaje) return jsonRes({ error: 'Título y mensaje son obligatorios.' }, 400);
      db.announcements.unshift({
        id: `ann-${Date.now()}`,
        titulo,
        mensaje,
        audiencia: payload.audiencia || 'todos',
        fecha: new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }),
        autor: realUser.email
      });
      addAudit(db, realUser.email, 'MASTER', 'Comunicado Global', `Publicó aviso: ${titulo}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    return jsonRes({ error: `Acción desconocida: ${type}` }, 400);
  }

  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : (input instanceof URL ? input.href : input.url);
    const urlObj = new URL(urlStr, window.location.origin);
    const path = urlObj.pathname;

    if (path.startsWith('/api/') && typeof window.__eduforgeSupabaseFetch === 'function') {
      return window.__eduforgeSupabaseFetch(urlObj, init);
    }

    if (path === '/api/bootstrap' && (!init || !init.method || init.method === 'GET')) {
      const db = await detectModeAndLoad();
      const { realEmail, impersonateEmail } = getSessionEmails();
      let realUser = db.users.find(u => u.email === realEmail) || null;
      if (realUser && isUserSuspended(db, realUser)) {
        setSessionEmail(null);
        realUser = null;
      }
      const isImpersonating = Boolean(realUser && realUser.rol === 'master' && impersonateEmail);
      const activeUser = isImpersonating ? (db.users.find(u => u.email === impersonateEmail) || realUser) : realUser;

      return jsonRes({
        mode: storageMode,
        realUser: enrichUser(db, realUser),
        user: enrichUser(db, activeUser),
        impersonating: isImpersonating,
        db: sanitizeDbForClient(db, activeUser)
      });
    }

    if (path === '/api/action' && init && init.method === 'POST') {
      const db = await detectModeAndLoad();
      const body = init.body ? JSON.parse(init.body) : {};
      return handleAction(db, body);
    }

    if (path === '/api/certificates/validate') {
      const db = await detectModeAndLoad();
      const code = (urlObj.searchParams.get('code') || '').trim().toUpperCase();
      const cert = db.certificates && db.certificates[code];
      if (cert) return jsonRes(cert, 200);
      return jsonRes({ error: 'Certificado no encontrado' }, 404);
    }

    if (path === '/api/coupons/validate') {
      const db = await detectModeAndLoad();
      const code = (urlObj.searchParams.get('code') || '').trim().toUpperCase();
      const coup = (db.coupons || []).find(c => c.code === code);
      if (coup) {
        if (coup.maxUsos && coup.usos >= coup.maxUsos) {
          return jsonRes({ error: 'Cupón agotado' }, 400);
        }
        return jsonRes(coup, 200);
      }
      return jsonRes({ error: 'Cupón inválido o expirado' }, 404);
    }

    return originalFetch(input, init);
  };
})();
