// EduForge Cloud & Static API Interceptor (Lovable / Vite / GitHub Pages Compatibility)
// Transparently handles /api/* endpoints using database.json + localStorage when running without server.ps1

(function () {
  const originalFetch = window.fetch.bind(window);
  const STORAGE_KEY = 'eduforge_cloud_db_v4';
  let dbCache = null;
  let useLocalFallback = null; // null = auto-detect on first /api call

  async function loadDB() {
    if (dbCache) return dbCache;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        dbCache = JSON.parse(saved);
        return dbCache;
      } catch (e) {
        console.warn('Resetting corrupted local DB cache', e);
      }
    }
    const res = await originalFetch('./database.json');
    dbCache = await res.json();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dbCache));
    return dbCache;
  }

  function saveDB(db) {
    dbCache = db;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function getCookieEmail() {
    const cookies = document.cookie.split(';');
    for (const c of cookies) {
      const [k, v] = c.trim().split('=');
      if (k === 'user_email' && v) return decodeURIComponent(v);
    }
    return localStorage.getItem('eduforge_user_email') || null;
  }

  function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  async function handleFallbackAPI(urlObj, options = {}) {
    const db = await loadDB();
    const path = urlObj.pathname;
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : {};
    const email = getCookieEmail();

    // POST /api/auth/login
    if (path === '/api/auth/login' && method === 'POST') {
      const user = db.users.find(u => u.email === body.email);
      if (!user) return jsonResponse({ error: 'Email no registrado' }, 401);
      document.cookie = `user_email=${encodeURIComponent(user.email)}; Path=/; Max-Age=3600; SameSite=Lax`;
      localStorage.setItem('eduforge_user_email', user.email);
      const b2bInfo = (user.b2bId && db.b2b && db.b2b[user.b2bId]) ? db.b2b[user.b2bId] : null;
      return jsonResponse({ success: true, user: { ...user, b2b: b2bInfo } });
    }

    // GET /api/catalog
    if (path === '/api/catalog' && method === 'GET') {
      let catalog = db.catalog.map(c => ({ ...c }));
      if (email) {
        const user = db.users.find(u => u.email === email);
        if (user && user.b2bId && db.b2b[user.b2bId] && db.b2b[user.b2bId].habilitarPrecios === false) {
          catalog = catalog.map(item => ({
            ...item,
            precio: item.estado !== 'adquirido' ? 'Empresa (SaaS)' : item.precio
          }));
        }
      }
      return jsonResponse(catalog);
    }

    // GET /api/course
    if (path === '/api/course' && method === 'GET') {
      const course = { ...db.course };
      if (email && db.students[email]) {
        course.progress = db.students[email];
      }
      return jsonResponse(course);
    }

    // POST /api/course/lessons/toggle
    if (path === '/api/course/lessons/toggle' && method === 'POST') {
      if (!email) return jsonResponse({ error: 'No autenticado' }, 401);
      if (!db.students[email]) {
        db.students[email] = { lecCompleted: {}, examAttempts: 0, bestScore: null, passed: false, certificateCode: null };
      }
      const student = db.students[email];
      if (!student.lecCompleted) student.lecCompleted = {};
      student.lecCompleted[body.lessonId] = !student.lecCompleted[body.lessonId];
      saveDB(db);
      return jsonResponse({ success: true, completed: student.lecCompleted[body.lessonId] });
    }

    // GET & POST /api/comments
    if (path === '/api/comments') {
      if (method === 'GET') {
        const lecId = urlObj.searchParams.get('leccionId');
        return jsonResponse((db.comments || []).filter(c => c.leccionId === lecId));
      }
      if (method === 'POST') {
        if (!email) return jsonResponse({ error: 'No autenticado' }, 401);
        const user = db.users.find(u => u.email === email);
        const userObj = {
          nombre: user.nombre,
          apellido: user.apellido,
          rol: user.rol === 'administrador' ? 'PROFESOR' : (user.rol === 'colaborador' ? 'COLABORADOR' : 'ESTUDIANTE'),
          avatar: user.avatar
        };
        if (body.parentId) {
          const parent = db.comments.find(c => c.id === body.parentId);
          if (parent) {
            parent.respuestas = parent.respuestas || [];
            parent.respuestas.push({
              id: `reply-${Date.now()}`,
              usuario: userObj,
              contenido: body.contenido,
              creado_en: new Date().toISOString()
            });
          }
        } else {
          db.comments.push({
            id: `com-${Date.now()}`,
            leccionId: body.leccionId,
            usuario: userObj,
            contenido: body.contenido,
            creado_en: new Date().toISOString(),
            respuestas: []
          });
        }
        saveDB(db);
        return jsonResponse({ success: true });
      }
    }

    // POST /api/exam/submit
    if (path === '/api/exam/submit' && method === 'POST') {
      if (!email) return jsonResponse({ error: 'No autenticado' }, 401);
      const user = db.users.find(u => u.email === email);
      if (user && user.b2bId && db.b2b[user.b2bId] && db.b2b[user.b2bId].habilitarExamenes === false) {
        return jsonResponse({ error: 'Las evaluaciones han sido inhabilitadas para tu organización.' }, 403);
      }
      if (!db.students[email]) {
        db.students[email] = { lecCompleted: {}, examAttempts: 0, bestScore: null, passed: false, certificateCode: null };
      }
      const student = db.students[email];
      const course = db.course;
      if (student.examAttempts >= course.examen.intentosMaximos) {
        return jsonResponse({ error: 'Has superado el máximo de intentos' }, 400);
      }
      let correctCount = 0;
      const totalQuestions = course.examen.preguntas.length;
      course.examen.preguntas.forEach(q => {
        if (body.answers && body.answers[q.id] === q.correctaId) correctCount++;
      });
      const score = Math.round((correctCount / totalQuestions) * 20);
      const passed = score >= course.examen.puntajeAprobacion;
      student.examAttempts++;
      if (student.bestScore === null || score > student.bestScore) student.bestScore = score;
      if (passed) {
        student.passed = true;
        if (!student.certificateCode) {
          student.certificateCode = `CER-2026-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(10 + Math.random() * 90)}`;
          db.certificates = db.certificates || {};
          db.certificates[student.certificateCode] = {
            estudiante: `${user.nombre} ${user.apellido}`,
            curso: course.titulo,
            nota: score,
            fecha: new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' }),
            gerente: 'Leonardo R. Arias Limaylla',
            directora: 'Maleny M. Uscamayta Crisostomo'
          };
        }
      }
      saveDB(db);
      return jsonResponse({
        success: true,
        score,
        passed,
        correctCount,
        totalQuestions,
        attemptsLeft: course.examen.intentosMaximos - student.examAttempts,
        certificateCode: student.certificateCode
      });
    }

    // GET /api/certificates/validate
    if (path === '/api/certificates/validate' && method === 'GET') {
      const code = (urlObj.searchParams.get('code') || '').trim().toUpperCase();
      if (db.certificates && db.certificates[code]) return jsonResponse(db.certificates[code]);
      return jsonResponse({ error: 'Certificado no encontrado' }, 404);
    }

    // GET /api/coupons/validate
    if (path === '/api/coupons/validate' && method === 'GET') {
      const code = (urlObj.searchParams.get('code') || '').trim().toUpperCase();
      const coupon = (db.coupons || []).find(c => c.code === code);
      if (coupon) return jsonResponse(coupon);
      return jsonResponse({ error: 'Cupón no válido' }, 404);
    }

    // GET & POST /api/student/external-certificates
    if (path === '/api/student/external-certificates') {
      if (!email) return jsonResponse({ error: 'No autorizado' }, 401);
      db.externalCertificates = db.externalCertificates || {};
      if (method === 'GET') {
        return jsonResponse(db.externalCertificates[email] || []);
      }
      if (method === 'POST') {
        db.externalCertificates[email] = db.externalCertificates[email] || [];
        const hash = 'SHA-256: ' + Array.from({ length: 32 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
        db.externalCertificates[email].push({
          id: `ext-cert-${Date.now()}`,
          titulo: body.titulo,
          institucion: body.institucion,
          fecha: body.fecha,
          archivo: body.archivo,
          hash
        });
        saveDB(db);
        return jsonResponse({ success: true });
      }
    }

    // POST /api/admin/courses
    if (path === '/api/admin/courses' && method === 'POST') {
      if (body.action === 'add') {
        db.catalog.push({
          id: `course-${Date.now()}`,
          titulo: body.titulo,
          categoria: body.categoria,
          precio: body.precio,
          estado: 'disponible'
        });
      } else if (body.action === 'edit') {
        const item = db.catalog.find(c => c.id === body.id);
        if (item) {
          item.titulo = body.titulo;
          item.categoria = body.categoria;
          item.precio = body.precio;
        }
        if (db.course.id === body.id) {
          db.course.titulo = body.titulo;
          db.course.categoria = body.categoria;
          db.course.profesor.nombre = body.profesorNombre;
          db.course.profesor.apellido = body.profesorApellido;
          db.course.whatsappGroup = body.whatsappGroup;
          db.course.brochure = body.brochure;
          db.course.descripcion = body.descripcion;
        }
      }
      saveDB(db);
      return jsonResponse({ success: true });
    }

    // GET & POST /api/admin/coupons
    if (path === '/api/admin/coupons') {
      if (method === 'GET') return jsonResponse(db.coupons || []);
      if (method === 'POST') {
        if (body.action === 'add') {
          db.coupons.push({ code: body.code.toUpperCase(), type: 'percent', value: Number(body.value) });
        } else if (body.action === 'delete') {
          db.coupons = db.coupons.filter(c => c.code !== body.code.toUpperCase());
        }
        saveDB(db);
        return jsonResponse({ success: true });
      }
    }

    // GET & POST /api/admin/settings
    if (path === '/api/admin/settings') {
      if (method === 'GET') return jsonResponse(db.settings);
      if (method === 'POST') {
        db.settings = {
          currency: body.currency,
          enableTax: Boolean(body.enableTax),
          taxRate: Number(body.taxRate),
          globalDiscount: Number(body.globalDiscount)
        };
        saveDB(db);
        return jsonResponse({ success: true });
      }
    }

    // GET & POST /api/admin/quotes
    if (path === '/api/admin/quotes') {
      const user = db.users.find(u => u.email === email);
      if (method === 'GET') {
        if (user && user.rol === 'administrador') return jsonResponse(db.quotes || []);
        if (user && user.b2bId && db.b2b[user.b2bId]) {
          const compName = db.b2b[user.b2bId].nombre;
          return jsonResponse((db.quotes || []).filter(q => q.empresa === compName));
        }
        return jsonResponse([]);
      }
      if (method === 'POST') {
        db.quotes = db.quotes || [];
        if (body.action === 'add') {
          db.quotes.push({
            id: `quote-${Date.now()}`,
            empresa: body.empresa,
            curso: body.curso,
            licencias: Number(body.licencias),
            precioUnitario: Number(body.precioUnitario),
            total: Number(body.total),
            estado: 'pendiente',
            fecha: new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' }),
            contacto: email
          });
        } else if (body.action === 'approve') {
          const q = db.quotes.find(item => item.id === body.id);
          if (q) q.estado = 'aprobada';
        } else if (body.action === 'delete') {
          db.quotes = db.quotes.filter(item => item.id !== body.id);
        }
        saveDB(db);
        return jsonResponse({ success: true });
      }
    }

    // GET /api/admin/b2b & POST /api/admin/b2b/config
    if (path === '/api/admin/b2b' && method === 'GET') {
      return jsonResponse(db.b2b || {});
    }
    if (path === '/api/admin/b2b/config' && method === 'POST') {
      if (db.b2b && db.b2b[body.companyId]) {
        db.b2b[body.companyId].plan = body.plan;
        db.b2b[body.companyId].themeColor = body.themeColor;
        db.b2b[body.companyId].habilitarPrecios = Boolean(body.habilitarPrecios);
        db.b2b[body.companyId].habilitarExamenes = Boolean(body.habilitarExamenes);
        saveDB(db);
        return jsonResponse({ success: true });
      }
      return jsonResponse({ error: 'Compañía no encontrada' }, 404);
    }

    // GET & POST /api/admin/collaborators
    if (path === '/api/admin/collaborators') {
      if (method === 'GET') {
        return jsonResponse(db.users.filter(u => u.rol === 'colaborador' || u.rol === 'administrador'));
      }
      if (method === 'POST') {
        const match = db.users.find(u => u.email === body.email);
        if (match) {
          match.rol = body.rol;
        } else {
          db.users.push({
            email: body.email,
            nombre: body.nombre,
            apellido: body.apellido,
            rol: body.rol,
            avatar: (body.nombre[0] + body.apellido[0]).toUpperCase(),
            b2bId: null
          });
        }
        saveDB(db);
        return jsonResponse({ success: true });
      }
    }

    // GET /api/admin/kpis
    if (path === '/api/admin/kpis' && method === 'GET') {
      const allLessons = db.course.modulos.flatMap(m => m.lecciones);
      const totalLessons = allLessons.length;
      const studentEmails = Object.keys(db.students || {});
      let totalProgress = 0;
      let issuedCount = 0;
      let sumAttempts = 0;
      studentEmails.forEach(em => {
        const st = db.students[em];
        const completedCount = Object.values(st.lecCompleted || {}).filter(Boolean).length;
        totalProgress += totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
        if (st.passed) issuedCount++;
        sumAttempts += st.examAttempts || 0;
      });
      const avgProgress = studentEmails.length > 0 ? Math.round(totalProgress / studentEmails.length) : 0;
      const cesar = db.students['psico.csar@gmail.com'] || {};
      return jsonResponse({
        totalStudents: studentEmails.length,
        averageProgress: avgProgress,
        examsTaken: sumAttempts,
        certificatesIssued: issuedCount,
        studentList: [
          {
            nombre: 'César Nieto Oré',
            email: 'psico.csar@gmail.com',
            progreso: avgProgress,
            nota: cesar.bestScore ?? null,
            certificado: cesar.certificateCode ?? null
          }
        ]
      });
    }

    // POST /api/admin/lessons
    if (path === '/api/admin/lessons' && method === 'POST') {
      if (body.action === 'agregar' || body.action === 'add') {
        const mod = db.course.modulos.find(m => m.id === body.moduloId);
        if (mod) {
          mod.lecciones = mod.lecciones || [];
          mod.lecciones.push({
            id: `lec-${Date.now()}`,
            titulo: body.titulo,
            contenido: body.contenido,
            orden: 100,
            video_url: body.video_url,
            esEnVivo: Boolean(body.esEnVivo),
            fechaProgramada: body.fechaProgramada,
            recursos: []
          });
        }
      } else if (body.action === 'editar' || body.action === 'edit') {
        for (const m of db.course.modulos) {
          const idx = (m.lecciones || []).findIndex(l => l.id === body.lessonId);
          if (idx !== -1) {
            const match = m.lecciones[idx];
            match.titulo = body.titulo;
            match.contenido = body.contenido;
            match.video_url = body.video_url;
            match.esEnVivo = Boolean(body.esEnVivo);
            match.fechaProgramada = body.fechaProgramada;
            if (m.id !== body.moduloId) {
              m.lecciones.splice(idx, 1);
              const targetMod = db.course.modulos.find(tm => tm.id === body.moduloId);
              if (targetMod) targetMod.lecciones.push(match);
            }
            break;
          }
        }
      } else if (body.action === 'delete') {
        db.course.modulos.forEach(m => {
          m.lecciones = (m.lecciones || []).filter(l => l.id !== body.lessonId);
        });
      }
      saveDB(db);
      return jsonResponse({ success: true });
    }

    // POST /api/course/buy
    if (path === '/api/course/buy' && method === 'POST') {
      const item = db.catalog.find(c => c.id === body.courseId);
      if (!item) return jsonResponse({ error: 'Curso no encontrado' }, 404);
      item.estado = 'adquirido';
      saveDB(db);
      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: 'Ruta API no encontrada' }, 404);
  }

  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : input.url;
    const urlObj = new URL(urlStr, window.location.origin);

    if (urlObj.pathname.startsWith('/api/')) {
      if (useLocalFallback === true) {
        return handleFallbackAPI(urlObj, init);
      }
      try {
        const res = await originalFetch(input, init);
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 && !contentType.includes('application/json')) {
          useLocalFallback = true;
          return handleFallbackAPI(urlObj, init);
        }
        useLocalFallback = false;
        return res;
      } catch (err) {
        useLocalFallback = true;
        return handleFallbackAPI(urlObj, init);
      }
    }

    return originalFetch(input, init);
  };
})();
