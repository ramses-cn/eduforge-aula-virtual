// EduForge Enterprise V5 — Unified Business Logic & Persistence Engine
// Works identically against local disk (/api/db on server.ps1) and Cloud/Vite/Lovable (database.json + localStorage)

(function () {
  const originalFetch = window.fetch.bind(window);
  const STORAGE_KEY = 'eduforge_v5_cloud_db';
  const SESSION_EMAIL_KEY = 'eduforge_v5_email';
  const IMPERSONATE_EMAIL_KEY = 'eduforge_v5_impersonate';

  let dbCache = null;
  let storageMode = null; // 'disk' | 'cloud'

  async function detectModeAndLoad() {
    if (dbCache) return dbCache;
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
    } catch (_) {
      // Cloud / static mode
    }

    storageMode = 'cloud';
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.courses)) {
          dbCache = parsed;
          return dbCache;
        }
      } catch (_) {}
    }

    const seedRes = await originalFetch('./database.json', { cache: 'no-store' });
    dbCache = await seedRes.json();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dbCache));
    return dbCache;
  }

  async function persistDB(db) {
    dbCache = db;
    if (storageMode === 'disk') {
      try {
        await originalFetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify(db, null, 2)
        });
      } catch (e) {
        console.warn('Fallback to localStorage persistence:', e);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      }
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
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
    let realEmail = localStorage.getItem(SESSION_EMAIL_KEY) || null;
    if (!realEmail) {
      const cookies = document.cookie.split(';');
      for (const c of cookies) {
        const [k, v] = c.trim().split('=');
        if (k === 'user_email' && v) realEmail = decodeURIComponent(v);
      }
    }
    const impersonateEmail = localStorage.getItem(IMPERSONATE_EMAIL_KEY) || null;
    return { realEmail, impersonateEmail };
  }

  function setSessionEmail(email) {
    if (email) {
      localStorage.setItem(SESSION_EMAIL_KEY, email);
      document.cookie = `user_email=${encodeURIComponent(email)}; Path=/; Max-Age=86400; SameSite=Lax`;
    } else {
      localStorage.removeItem(SESSION_EMAIL_KEY);
      localStorage.removeItem(IMPERSONATE_EMAIL_KEY);
      document.cookie = 'user_email=; Path=/; Max-Age=0';
    }
  }

  function jsonRes(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function enrichUser(db, user) {
    if (!user) return null;
    const b2b = user.b2bId && db.b2b[user.b2bId] ? db.b2b[user.b2bId] : null;
    return { ...user, b2b };
  }

  function randomSHA256() {
    return 'SHA-256: ' + Array.from({ length: 32 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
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
    const dniClean = (user.dni || '00000000').replace(/\D/g, '');
    const b2b = user.b2bId && db.b2b[user.b2bId] ? db.b2b[user.b2bId] : null;
    const prefix = b2b ? b2b.siglas.toUpperCase() : 'JL';
    const cipSuffix = (course.acreditacionCIP && (!b2b || b2b.habilitarCertificadosCIP !== false)) ? '-CIP' : '';
    const code = `${prefix}-01${course.codigo || 'CUR'}-${dateStamp}-${dniClean}-01${cipSuffix}`;

    enrollment.certificateCode = code;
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

    // 1. AUTH LOGIN
    if (type === 'auth.login') {
      const emailNorm = (payload.email || '').trim().toLowerCase();
      const user = db.users.find(u => u.email.toLowerCase() === emailNorm);
      if (!user) return jsonRes({ error: 'Correo no registrado. Puedes registrarte gratis como nuevo cliente.' }, 401);
      if (user.activo === false) return jsonRes({ error: 'Esta cuenta ha sido desactivada por administración.' }, 403);
      if (payload.password && user.password && payload.strictPassword && payload.password !== user.password) {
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

    // 2. AUTH LOGOUT
    if (type === 'auth.logout') {
      setSessionEmail(null);
      return jsonRes({ success: true });
    }

    // 3. AUTH REGISTER (B2C Client/Student)
    if (type === 'auth.register') {
      const emailNorm = (payload.email || '').trim().toLowerCase();
      if (!emailNorm || !payload.nombre || !payload.apellido) {
        return jsonRes({ error: 'Completa nombre, apellido y correo electrónico.' }, 400);
      }
      if (db.users.some(u => u.email.toLowerCase() === emailNorm)) {
        return jsonRes({ error: 'Este correo electrónico ya se encuentra registrado.' }, 400);
      }
      const newUser = {
        id: `u-${Date.now()}`,
        email: emailNorm,
        password: payload.password || 'demo123',
        nombre: payload.nombre.trim(),
        apellido: payload.apellido.trim(),
        dni: (payload.dni || '').trim(),
        celular: (payload.celular || '+51 ').trim(),
        cargo: payload.cargo || 'Estudiante / Profesional',
        bio: '',
        rol: 'estudiante',
        avatar: (payload.nombre[0] + payload.apellido[0]).toUpperCase(),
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

    // 4. MASTER IMPERSONATION ("Ver como Empresa / Cliente")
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

    // 5. PROFILE UPDATE
    if (type === 'profile.update') {
      activeUser.nombre = payload.nombre || activeUser.nombre;
      activeUser.apellido = payload.apellido || activeUser.apellido;
      activeUser.dni = payload.dni !== undefined ? payload.dni : activeUser.dni;
      activeUser.celular = payload.celular !== undefined ? payload.celular : activeUser.celular;
      activeUser.cargo = payload.cargo !== undefined ? payload.cargo : activeUser.cargo;
      activeUser.bio = payload.bio !== undefined ? payload.bio : activeUser.bio;
      activeUser.avatar = ((activeUser.nombre[0] || 'U') + (activeUser.apellido[0] || 'S')).toUpperCase();
      if (payload.newPassword) activeUser.password = payload.newPassword;

      // Sync student name & DNI on existing certificates
      Object.values(db.certificates || {}).forEach(cert => {
        if (cert.email === activeUser.email) {
          cert.estudiante = `${activeUser.nombre} ${activeUser.apellido}`;
          cert.dni = activeUser.dni;
        }
      });
      addAudit(db, activeUser.email, activeUser.rol, 'Actualización de Perfil', `Actualizó datos personales / DNI (${activeUser.dni}).`);
      await persistDB(db);
      return jsonRes({ success: true, user: enrichUser(db, activeUser) });
    }

    // 6. STUDENT TOGGLE LESSON & SAVE NOTE
    if (type === 'student.toggleLesson') {
      const { courseId, lessonId } = payload;
      db.enrollments[activeUser.email] = db.enrollments[activeUser.email] || {};
      const enr = db.enrollments[activeUser.email][courseId] || { enrolledAt: new Date().toISOString().slice(0, 10), lecCompleted: {}, evals: {}, notes: {}, passed: false, certificateCode: null };
      enr.lecCompleted = enr.lecCompleted || {};
      enr.lecCompleted[lessonId] = !enr.lecCompleted[lessonId];
      db.enrollments[activeUser.email][courseId] = enr;

      const course = db.courses.find(c => c.id === courseId);
      let issuedCode = null;
      if (course) issuedCode = issueCertificateIfEligible(db, activeUser, course, enr);
      await persistDB(db);
      return jsonRes({ success: true, completed: enr.lecCompleted[lessonId], certificateCode: issuedCode });
    }

    if (type === 'student.saveNote') {
      const { courseId, lessonId, note } = payload;
      db.enrollments[activeUser.email] = db.enrollments[activeUser.email] || {};
      const enr = db.enrollments[activeUser.email][courseId] || { enrolledAt: new Date().toISOString().slice(0, 10), lecCompleted: {}, evals: {}, notes: {}, passed: false, certificateCode: null };
      enr.notes = enr.notes || {};
      enr.notes[lessonId] = note;
      db.enrollments[activeUser.email][courseId] = enr;
      await persistDB(db);
      return jsonRes({ success: true });
    }

    // 7. STUDENT SUBMIT WEEKLY EVALUATION
    if (type === 'student.submitEval') {
      const { courseId, evalId, answers } = payload;
      if (activeUser.b2bId && db.b2b[activeUser.b2bId] && db.b2b[activeUser.b2bId].habilitarExamenes === false) {
        return jsonRes({ error: 'Las evaluaciones están deshabilitadas para tu empresa.' }, 403);
      }
      const course = db.courses.find(c => c.id === courseId);
      if (!course) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      const mod = course.modulos.find(m => m.evaluacion && m.evaluacion.id === evalId);
      if (!mod || !mod.evaluacion) return jsonRes({ error: 'Evaluación no encontrada.' }, 404);
      const ev = mod.evaluacion;

      db.enrollments[activeUser.email] = db.enrollments[activeUser.email] || {};
      const enr = db.enrollments[activeUser.email][courseId] || { enrolledAt: new Date().toISOString().slice(0, 10), lecCompleted: {}, evals: {}, notes: {}, passed: false, certificateCode: null };
      enr.evals = enr.evals || {};
      const prev = enr.evals[evalId] || { attempts: 0, bestScore: null, passed: false };

      if (prev.attempts >= ev.intentosMaximos && !prev.passed) {
        return jsonRes({ error: 'Has agotado el número máximo de intentos para esta evaluación.' }, 400);
      }

      let correct = 0;
      const totalQ = ev.preguntas.length;
      ev.preguntas.forEach(q => {
        if (answers && answers[q.id] === q.correctaId) correct++;
      });
      const score = totalQ > 0 ? Math.round((correct / totalQ) * 20) : 20;
      const passed = score >= (ev.puntajeAprobacion || 12);

      prev.attempts += 1;
      if (prev.bestScore === null || score > prev.bestScore) prev.bestScore = score;
      if (passed) prev.passed = true;
      enr.evals[evalId] = prev;
      db.enrollments[activeUser.email][courseId] = enr;

      const certCode = issueCertificateIfEligible(db, activeUser, course, enr);
      addAudit(db, activeUser.email, activeUser.rol, 'Evaluación Rendida', `${ev.titulo} (${course.titulo}) — Nota: ${score}/20.`);
      await persistDB(db);
      return jsonRes({
        success: true,
        score,
        passed,
        correct,
        totalQ,
        attemptsLeft: Math.max(0, ev.intentosMaximos - prev.attempts),
        certificateCode: certCode
      });
    }

    // 8. EXTERNAL CERTIFICATE VAULT
    if (type === 'student.uploadExternalCert') {
      db.externalCertificates[activeUser.email] = db.externalCertificates[activeUser.email] || [];
      db.externalCertificates[activeUser.email].unshift({
        id: `ext-${Date.now()}`,
        titulo: payload.titulo,
        institucion: payload.institucion,
        horas: Number(payload.horas) || 24,
        fecha: payload.fecha,
        archivo: payload.archivo || 'diploma_externo.pdf',
        hash: randomSHA256()
      });
      addAudit(db, activeUser.email, activeUser.rol, 'Bóveda Profesional', `Registró certificado externo: ${payload.titulo}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    // 9. CHECKOUT & ORDER CREATION
    if (type === 'checkout.createOrder') {
      const { courseIds = [], metodo = 'Tarjeta Visa', cupon = '-', subtotal = 0, igv = 0, total = 0, moneda = 'PEN', autoApprove = true } = payload;
      const nextNum = 235 + (db.orders || []).length;
      const orderId = `#000${nextNum}`;
      const selectedCourses = db.courses.filter(c => courseIds.includes(c.id));
      const estado = (total === 0 || metodo.includes('Tarjeta') || autoApprove) ? 'COMPLETADO' : 'PENDIENTE';

      const newOrder = {
        id: orderId,
        email: activeUser.email,
        cliente: `${activeUser.nombre} ${activeUser.apellido}`,
        dni: activeUser.dni || '-',
        cursos: selectedCourses.map(c => c.titulo),
        courseIds,
        subtotal: Number(subtotal.toFixed(2)),
        igv: Number(igv.toFixed(2)),
        total: Number(total.toFixed(2)),
        moneda,
        cupon,
        metodo,
        estado,
        fecha: new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })
      };
      db.orders.unshift(newOrder);

      if (estado === 'COMPLETADO') {
        db.enrollments[activeUser.email] = db.enrollments[activeUser.email] || {};
        courseIds.forEach(cid => {
          if (!db.enrollments[activeUser.email][cid]) {
            db.enrollments[activeUser.email][cid] = {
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
      addAudit(db, activeUser.email, activeUser.rol, 'Nuevo Pedido', `Orden ${orderId} por ${moneda} ${total.toFixed(2)} (${estado}).`);
      await persistDB(db);
      return jsonRes({ success: true, order: newOrder });
    }

    // 10. FORUM COMMENTS
    if (type === 'comment.add') {
      const roleLabel = activeUser.rol === 'master' ? 'MASTER' : (activeUser.rol === 'empresa' ? 'COORDINADOR' : (activeUser.rol === 'colaborador' ? 'DOCENTE' : 'ESTUDIANTE'));
      const userSummary = { nombre: activeUser.nombre, apellido: activeUser.apellido, rol: roleLabel, avatar: activeUser.avatar };
      if (payload.parentId) {
        const parent = db.comments.find(c => c.id === payload.parentId);
        if (parent) {
          parent.respuestas = parent.respuestas || [];
          parent.respuestas.push({ id: `rep-${Date.now()}`, usuario: userSummary, contenido: payload.contenido, creado_en: new Date().toISOString() });
        }
      } else {
        db.comments.unshift({
          id: `com-${Date.now()}`,
          courseId: payload.courseId,
          leccionId: payload.leccionId,
          usuario: userSummary,
          contenido: payload.contenido,
          creado_en: new Date().toISOString(),
          respuestas: []
        });
      }
      await persistDB(db);
      return jsonRes({ success: true });
    }

    // 11. COMPANY PORTAL: ADD CLIENT/STUDENT WITH MASTER QUOTA ENFORCEMENT!
    if (type === 'company.addClient') {
      const targetB2B = activeUser.rol === 'master' ? payload.b2bId : activeUser.b2bId;
      const company = db.b2b[targetB2B];
      if (!company) return jsonRes({ error: 'Empresa no encontrada.' }, 404);
      if (activeUser.rol !== 'master' && activeUser.rol !== 'empresa') return jsonRes({ error: 'Sin permisos.' }, 403);

      const currentClients = db.users.filter(u => u.b2bId === targetB2B && u.rol === 'estudiante');
      if (currentClients.length >= company.maxClients) {
        return jsonRes({
          error: `Límite de licencias alcanzado (${currentClients.length}/${company.maxClients} clientes habilitados por el Administrador Master). Solicita una ampliación de cupos en la pestaña Licencias & Cotizaciones.`
        }, 403);
      }

      const emailNorm = (payload.email || '').trim().toLowerCase();
      if (db.users.some(u => u.email.toLowerCase() === emailNorm)) {
        return jsonRes({ error: 'Ya existe un usuario con ese correo electrónico.' }, 400);
      }

      const newClient = {
        id: `u-${Date.now()}`,
        email: emailNorm,
        password: payload.password || 'demo123',
        nombre: payload.nombre.trim(),
        apellido: payload.apellido.trim(),
        dni: (payload.dni || '').trim(),
        celular: payload.celular || '+51 ',
        cargo: payload.cargo || 'Colaborador Operativo',
        bio: '',
        rol: 'estudiante',
        avatar: ((payload.nombre[0] || 'C') + (payload.apellido[0] || 'L')).toUpperCase(),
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
      await persistDB(db);
      return jsonRes({ success: true, client: newClient });
    }

    // 12. COMPANY PORTAL: ASSIGN COURSE TO CLIENT
    if (type === 'company.assignCourse') {
      const { targetEmail, courseId } = payload;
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
      await persistDB(db);
      return jsonRes({ success: true });
    }

    // 13. COMPANY PORTAL: ADD STAFF / COLLABORATOR WITH MASTER STAFF QUOTA
    if (type === 'company.addStaff') {
      const targetB2B = activeUser.rol === 'master' ? payload.b2bId : activeUser.b2bId;
      const company = db.b2b[targetB2B];
      const currentStaff = db.users.filter(u => u.b2bId === targetB2B && u.rol === 'colaborador');
      if (company && currentStaff.length >= company.maxStaff && activeUser.rol !== 'master') {
        return jsonRes({ error: `Has alcanzado el máximo de instructores/colaboradores permitidos (${currentStaff.length}/${company.maxStaff}).` }, 403);
      }
      const emailNorm = (payload.email || '').trim().toLowerCase();
      const existing = db.users.find(u => u.email.toLowerCase() === emailNorm);
      if (existing) {
        existing.rol = payload.rol || 'colaborador';
        if (targetB2B) existing.b2bId = targetB2B;
      } else {
        db.users.push({
          id: `u-${Date.now()}`,
          email: emailNorm,
          password: 'demo123',
          nombre: payload.nombre,
          apellido: payload.apellido,
          dni: payload.dni || '',
          celular: payload.celular || '+51 ',
          cargo: payload.cargo || 'Instructor / Content Loader',
          bio: '',
          rol: payload.rol || 'colaborador',
          avatar: ((payload.nombre[0] || 'I') + (payload.apellido[0] || 'N')).toUpperCase(),
          b2bId: targetB2B || null,
          area: 'Docencia',
          activo: true,
          creadoEn: new Date().toISOString().slice(0, 10)
        });
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Asignación de Rol Staff', `Registró colaborador ${emailNorm} (${payload.rol || 'colaborador'}).`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    // 14. COMPANY PORTAL: REQUEST B2B QUOTE & UPDATE BRANDING
    if (type === 'company.requestQuote') {
      const b2bId = activeUser.b2bId || payload.b2bId;
      const comp = db.b2b[b2bId];
      const quote = {
        id: `COT-2026-${100 + (db.quotes || []).length}`,
        b2bId,
        empresa: comp ? comp.nombre : payload.empresa,
        curso: payload.curso,
        licencias: Number(payload.licencias),
        precioUnitario: Number(payload.precioUnitario),
        total: Number(payload.total),
        estado: 'pendiente',
        fecha: new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' }),
        contacto: activeUser.email
      };
      db.quotes.unshift(quote);
      addAudit(db, activeUser.email, activeUser.rol, 'Solicitud Cotización B2B', `${quote.empresa} solicitó +${quote.licencias} cupos (${quote.id}).`);
      await persistDB(db);
      return jsonRes({ success: true, quote });
    }

    if (type === 'company.updateBranding') {
      const b2bId = activeUser.rol === 'master' ? payload.b2bId : activeUser.b2bId;
      const comp = db.b2b[b2bId];
      if (!comp) return jsonRes({ error: 'Empresa no encontrada.' }, 404);
      comp.themeColor = payload.themeColor || comp.themeColor;
      comp.secondaryColor = payload.secondaryColor || comp.secondaryColor;
      comp.siglas = payload.siglas || comp.siglas;
      comp.acreditacion = payload.acreditacion || comp.acreditacion;
      addAudit(db, activeUser.email, activeUser.rol, 'White-Label Branding', `Actualizó identidad visual de ${comp.nombre}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    // 15. COURSE & LESSON & EVAL MANAGEMENT (Master, Empresa w/ In-House flag, Colaborador)
    if (type === 'course.save') {
      if (!['master', 'empresa', 'colaborador'].includes(activeUser.rol)) return jsonRes({ error: 'Acceso denegado.' }, 403);
      if (activeUser.rol === 'empresa') {
        const comp = db.b2b[activeUser.b2bId];
        if (!comp || !comp.habilitarCursosPropios) return jsonRes({ error: 'Tu plan actual no incluye creación de cursos propios In-House.' }, 403);
      }
      if (payload.id) {
        const idx = db.courses.findIndex(c => c.id === payload.id);
        if (idx !== -1) {
          db.courses[idx] = {
            ...db.courses[idx],
            titulo: payload.titulo,
            codigo: payload.codigo || db.courses[idx].codigo,
            categoria: payload.categoria,
            nivel: payload.nivel,
            modalidad: payload.modalidad,
            horas: Number(payload.horas) || 120,
            precio: Number(payload.precio) || 0,
            fechaInicio: payload.fechaInicio || db.courses[idx].fechaInicio,
            fechaFin: payload.fechaFin || db.courses[idx].fechaFin,
            acreditacionCIP: Boolean(payload.acreditacionCIP),
            descripcion: payload.descripcion,
            miniatura: payload.miniatura || db.courses[idx].miniatura,
            whatsappGroup: payload.whatsappGroup || db.courses[idx].whatsappGroup,
            brochure: payload.brochure || db.courses[idx].brochure,
            profesor: {
              ...db.courses[idx].profesor,
              nombre: payload.profesorNombre || db.courses[idx].profesor.nombre,
              apellido: payload.profesorApellido || db.courses[idx].profesor.apellido
            }
          };
        }
      } else {
        const ownerB2B = activeUser.rol === 'master' ? (payload.ownerB2B || null) : activeUser.b2bId;
        if (ownerB2B && db.b2b[ownerB2B]) {
          const ownCount = db.courses.filter(c => c.ownerB2B === ownerB2B).length;
          if (ownCount >= db.b2b[ownerB2B].maxCourses && activeUser.rol !== 'master') {
            return jsonRes({ error: `Has alcanzado el límite de ${db.b2b[ownerB2B].maxCourses} cursos propios de tu licencia.` }, 403);
          }
        }
        const newId = `c-${Date.now()}`;
        db.courses.unshift({
          id: newId,
          codigo: (payload.codigo || payload.titulo.slice(0, 3)).toUpperCase(),
          slug: payload.titulo.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          titulo: payload.titulo,
          descripcion: payload.descripcion || 'Programa especializado.',
          categoria: payload.categoria || 'Seguridad',
          nivel: payload.nivel || 'Especialización',
          modalidad: payload.modalidad || 'En Vivo',
          horas: Number(payload.horas) || 120,
          precio: Number(payload.precio) || 0,
          fechaInicio: payload.fechaInicio || '2026-12-01',
          fechaFin: payload.fechaFin || '2027-01-15',
          convocatoria: 'abierta',
          acreditacionCIP: Boolean(payload.acreditacionCIP),
          ownerB2B,
          miniatura: payload.miniatura || 'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?auto=format&fit=crop&q=80&w=900',
          profesor: {
            nombre: payload.profesorNombre || activeUser.nombre,
            apellido: payload.profesorApellido || activeUser.apellido,
            avatar: activeUser.avatar,
            telefono: activeUser.celular || '+51 901 931 739',
            especialidad: 'Especialista Senior'
          },
          whatsappGroup: payload.whatsappGroup || 'https://rebrand.ly/ssomacipg',
          asesorUrl: 'https://wa.me/51901931739',
          brochure: payload.brochure || '#',
          modulos: [
            {
              id: `mod-${Date.now()}`,
              titulo: 'SEMANA 01: Fundamentos del Programa',
              orden: 0,
              lecciones: [],
              evaluacion: null
            }
          ]
        });
        if (ownerB2B && db.b2b[ownerB2B]) {
          db.b2b[ownerB2B].allowedCourses = db.b2b[ownerB2B].allowedCourses || [];
          db.b2b[ownerB2B].allowedCourses.push(newId);
        }
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Gestión de Catálogo', `Guardó curso: ${payload.titulo}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'course.addModule') {
      const course = db.courses.find(c => c.id === payload.courseId);
      if (!course) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      course.modulos.push({
        id: `mod-${Date.now()}`,
        titulo: payload.titulo,
        orden: course.modulos.length,
        lecciones: [],
        evaluacion: null
      });
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'course.saveLesson') {
      const course = db.courses.find(c => c.id === payload.courseId);
      if (!course) return jsonRes({ error: 'Curso no encontrado.' }, 404);
      if (payload.action === 'delete') {
        course.modulos.forEach(m => { m.lecciones = (m.lecciones || []).filter(l => l.id !== payload.lessonId); });
      } else if (payload.action === 'edit') {
        for (const m of course.modulos) {
          const lec = (m.lecciones || []).find(l => l.id === payload.lessonId);
          if (lec) {
            lec.titulo = payload.titulo;
            lec.contenido = payload.contenido;
            lec.video_url = payload.video_url;
            lec.esEnVivo = Boolean(payload.esEnVivo);
            lec.zoomUrl = payload.zoomUrl || '';
            lec.duracion = payload.duracion || '2h 00m';
            if (payload.recursoNombre && payload.recursoUrl) {
              lec.recursos = [{ id: `rec-${Date.now()}`, nombre: payload.recursoNombre, url: payload.recursoUrl, tipo: payload.recursoTipo || 'pdf' }];
            }
            break;
          }
        }
      } else {
        const mod = course.modulos.find(m => m.id === payload.moduloId) || course.modulos[0];
        if (mod) {
          mod.lecciones = mod.lecciones || [];
          mod.lecciones.push({
            id: `lec-${Date.now()}`,
            titulo: payload.titulo,
            contenido: payload.contenido,
            video_url: payload.video_url || '',
            esEnVivo: Boolean(payload.esEnVivo),
            zoomUrl: payload.zoomUrl || 'https://zoom.us',
            fechaProgramada: payload.fechaProgramada || new Date().toISOString(),
            duracion: payload.duracion || '2h 00m',
            recursos: payload.recursoNombre ? [{ id: `rec-${Date.now()}`, nombre: payload.recursoNombre, url: payload.recursoUrl || '#', tipo: payload.recursoTipo || 'pdf' }] : []
          });
        }
      }
      addAudit(db, activeUser.email, activeUser.rol, 'Edición de Lecciones', `${payload.action.toUpperCase()} en ${course.titulo}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    // =========================================================================
    // MASTER-ONLY GOVERNANCE ENDPOINTS
    // =========================================================================
    if (!realUser || realUser.rol !== 'master') {
      return jsonRes({ error: 'Acción reservada exclusivamente para el Administrador Master (cesar.nieto.ore@gmail.com).' }, 403);
    }

    if (type === 'master.saveCompany') {
      const id = payload.id || payload.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 16);
      const existing = db.b2b[id] || {};
      db.b2b[id] = {
        ...existing,
        id,
        nombre: payload.nombre,
        ruc: payload.ruc || existing.ruc || '20000000001',
        siglas: payload.siglas || existing.siglas || id.toUpperCase().slice(0, 6),
        plan: payload.plan || 'Enterprise White-Label',
        mrr: Number(payload.mrr ?? existing.mrr ?? 1290),
        commissionPct: Number(payload.commissionPct ?? existing.commissionPct ?? 0),
        status: payload.status || 'activa',
        licenseStart: payload.licenseStart || existing.licenseStart || new Date().toISOString().slice(0, 10),
        licenseEnd: payload.licenseEnd || existing.licenseEnd || '2027-12-31',
        maxClients: Number(payload.maxClients ?? 50),
        maxStaff: Number(payload.maxStaff ?? 5),
        maxCourses: Number(payload.maxCourses ?? 10),
        themeColor: payload.themeColor || existing.themeColor || '#059669',
        secondaryColor: payload.secondaryColor || existing.secondaryColor || '#10b981',
        acreditacion: payload.acreditacion || existing.acreditacion || 'Certificación Corporativa EduForge',
        contactoEmail: payload.contactoEmail || existing.contactoEmail || `empresa@${id}.pe`,
        habilitarPrecios: Boolean(payload.habilitarPrecios),
        habilitarExamenes: Boolean(payload.habilitarExamenes),
        habilitarCertificadosCIP: Boolean(payload.habilitarCertificadosCIP),
        habilitarBovedaExterna: Boolean(payload.habilitarBovedaExterna),
        habilitarCursosPropios: Boolean(payload.habilitarCursosPropios),
        habilitarWhiteLabel: Boolean(payload.habilitarWhiteLabel),
        allowedCourses: payload.allowedCourses || existing.allowedCourses || db.courses.filter(c => !c.ownerB2B).map(c => c.id)
      };

      // Ensure company admin user exists if creating new company
      if (payload.contactoEmail && !db.users.some(u => u.email.toLowerCase() === payload.contactoEmail.toLowerCase())) {
        db.users.push({
          id: `u-emp-${Date.now()}`,
          email: payload.contactoEmail.toLowerCase(),
          password: 'demo123',
          nombre: `Admin ${db.b2b[id].siglas}`,
          apellido: 'Corporativo',
          dni: '',
          celular: '+51 ',
          cargo: 'Administrador de Cuenta Empresa',
          bio: '',
          rol: 'empresa',
          avatar: db.b2b[id].siglas.slice(0, 2).toUpperCase(),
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
      addAudit(db, realUser.email, 'MASTER', 'Control Rápido de Licencia', `${comp.nombre} -> Cupos clientes: ${comp.maxClients}, Estado: ${comp.status.toUpperCase()}.`);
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
        const code = payload.code.trim().toUpperCase();
        db.coupons = db.coupons.filter(c => c.code !== code);
        db.coupons.push({ code, type: 'percent', value: Number(payload.value), usos: 0, maxUsos: Number(payload.maxUsos) || 100 });
        addAudit(db, realUser.email, 'MASTER', 'Nuevo Cupón', `Creó cupón ${code} (${payload.value}%).`);
      } else if (payload.action === 'delete') {
        db.coupons = db.coupons.filter(c => c.code !== payload.code);
      }
      await persistDB(db);
      return jsonRes({ success: true });
    }

    if (type === 'master.saveSettings') {
      db.settings = {
        ...db.settings,
        ...payload,
        authorities: { ...db.settings.authorities, ...(payload.authorities || {}) },
        paymentMethods: { ...db.settings.paymentMethods, ...(payload.paymentMethods || {}) }
      };
      addAudit(db, realUser.email, 'MASTER', 'Ajustes Globales SaaS', `Actualizó configuración financiera / autoridades firmantes.`);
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

    if (type === 'master.postAnnouncement') {
      db.announcements.unshift({
        id: `ann-${Date.now()}`,
        titulo: payload.titulo,
        mensaje: payload.mensaje,
        audiencia: payload.audiencia || 'todos',
        fecha: new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }),
        autor: realUser.email
      });
      addAudit(db, realUser.email, 'MASTER', 'Comunicado Global', `Publicó aviso: ${payload.titulo}.`);
      await persistDB(db);
      return jsonRes({ success: true });
    }

    return jsonRes({ error: `Acción desconocida: ${type}` }, 400);
  }

  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : input.url;
    const urlObj = new URL(urlStr, window.location.origin);
    const path = urlObj.pathname;

    if (path === '/api/bootstrap' && (!init || !init.method || init.method === 'GET')) {
      const db = await detectModeAndLoad();
      const { realEmail, impersonateEmail } = getSessionEmails();
      const realUser = db.users.find(u => u.email === realEmail) || null;
      const isImpersonating = Boolean(realUser && realUser.rol === 'master' && impersonateEmail);
      const activeUser = isImpersonating ? (db.users.find(u => u.email === impersonateEmail) || realUser) : realUser;

      return jsonRes({
        mode: storageMode,
        realUser: enrichUser(db, realUser),
        user: enrichUser(db, activeUser),
        impersonating: isImpersonating,
        db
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
      if (coup) return jsonRes(coup, 200);
      return jsonRes({ error: 'Cupón inválido o expirado' }, 404);
    }

    return originalFetch(input, init);
  };
})();
