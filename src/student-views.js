// EduForge V5 — Nivel 3: Portal Clientes / Estudiantes (Dashboard, Mis Cursos, Aula Virtual Pro 3 Zonas, Mis Pedidos, Mis Certificados + Bóveda, Mi Perfil)
import {
  appState, apiAction, navigateTo, formatMoney, getCourseProgress, openModal, closeModal, showToast
} from './state.js';
import { generateCertificatePDF, generateOrderInvoicePDF } from './pdf-generators.js';

export function renderStudentDashboardView(root) {
  const user = appState.user;
  const userEnrMap = appState.db?.enrollments?.[user.email] || {};
  const enrolledCourses = (appState.db?.courses || []).filter(c => userEnrMap[c.id]);
  const completedCourses = enrolledCourses.filter(c => getCourseProgress(user.email, c).passed);
  const inProgressCourses = enrolledCourses.filter(c => !getCourseProgress(user.email, c).passed);
  const myCerts = Object.values(appState.db?.certificates || {}).filter(c => c.email === user.email && c.estado === 'vigente');
  const announcements = appState.db?.announcements || [];

  root.innerHTML = `
    ${announcements.length > 0 ? `
      <div class="card" style="margin-bottom:1.25rem;border-left:4px solid var(--primary);background:var(--primary-soft)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
          <div>
            <span class="badge-pill badge-ok" style="margin-bottom:0.25rem">Comunicado Oficial</span>
            <div style="font-weight:800;font-size:0.95rem">${announcements[0].titulo}</div>
            <div style="font-size:0.82rem;color:var(--text-secondary)">${announcements[0].mensaje}</div>
          </div>
          <span style="font-size:0.75rem;color:var(--text-muted)">${announcements[0].fecha}</span>
        </div>
      </div>
    ` : ''}

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-icon green"><i class="tabler-books"></i></div>
        <div><div class="kpi-val">${enrolledCourses.length}</div><div class="kpi-lbl">Cursos Inscritos</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon blue"><i class="tabler-progress"></i></div>
        <div><div class="kpi-val">${inProgressCourses.length}</div><div class="kpi-lbl">Cursos en Progreso</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon amber"><i class="tabler-circle-check"></i></div>
        <div><div class="kpi-val">${completedCourses.length}</div><div class="kpi-lbl">Cursos Aprobados</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon green"><i class="tabler-certificate"></i></div>
        <div><div class="kpi-val">${myCerts.length}</div><div class="kpi-lbl">Certificados Oficiales</div></div>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <h3 style="font-size:1.15rem;font-weight:800">Continuar Aprendiendo</h3>
      <button class="btn btn-sm btn-secondary" id="btn-dash-explore"><i class="tabler-compass"></i> Explorar Más Cursos</button>
    </div>

    ${enrolledCourses.length === 0 ? `
      <div class="card" style="text-align:center;padding:2.5rem">
        <i class="tabler-school" style="font-size:3rem;color:var(--primary)"></i>
        <h4 style="font-size:1.1rem;font-weight:800;margin:0.5rem 0">Aún no tienes cursos matriculados</h4>
        <p style="color:var(--text-muted);margin-bottom:1rem">Explora el catálogo e inscríbete en programas gratuitos o de especialización.</p>
        <button class="btn btn-primary" id="btn-dash-empty-cat">Ir al Catálogo de Cursos</button>
      </div>
    ` : `
      <div class="courses-grid">
        ${enrolledCourses.map(c => renderEnrolledCourseCard(user.email, c)).join('')}
      </div>
    `}
  `;

  document.getElementById('btn-dash-explore').onclick = () => navigateTo('public-catalog');
  const btnEmpty = document.getElementById('btn-dash-empty-cat');
  if (btnEmpty) btnEmpty.onclick = () => navigateTo('public-catalog');
  bindEnrolledCardButtons(root);
}

function renderEnrolledCourseCard(email, c) {
  const prog = getCourseProgress(email, c);
  return `
    <article class="course-card">
      <div class="course-thumb" style="background-image:url('${c.miniatura}')">
        <div style="position:absolute;top:0.75rem;left:0.75rem">
          <span class="badge-pill" style="background:#fff;color:#0f172a">${c.categoria}</span>
        </div>
        ${prog.passed ? `<div style="position:absolute;top:0.75rem;right:0.75rem"><span class="badge-pill badge-ok">✓ Certificado</span></div>` : ''}
      </div>
      <div class="course-card-body">
        <h3 class="course-card-title" data-go-classroom="${c.id}">${c.titulo}</h3>
        <div class="course-card-meta">
          <span class="avatar-circle" style="width:22px;height:22px;font-size:0.62rem">${c.profesor.avatar}</span>
          <span>Por ${c.profesor.nombre} ${c.profesor.apellido}</span>
        </div>
        <div style="margin-top:0.45rem">
          <div style="display:flex;justify-content:space-between;font-size:0.72rem;font-weight:800;margin-bottom:0.3rem;color:var(--text-secondary)">
            <span>TU PROGRESO</span>
            <span style="color:var(--primary)">${prog.pct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${prog.pct}%"></div></div>
        </div>
        <button class="btn btn-primary" data-go-classroom="${c.id}" style="width:100%;margin-top:0.65rem">
          Continuar aprendiendo
        </button>
      </div>
    </article>
  `;
}

function bindEnrolledCardButtons(root) {
  root.querySelectorAll('[data-go-classroom]').forEach(el => {
    el.onclick = () => {
      const cid = el.getAttribute('data-go-classroom');
      const course = appState.db.courses.find(x => x.id === cid);
      const prog = getCourseProgress(appState.user.email, course);
      const allLessons = (course.modulos || []).flatMap(m => m.lecciones || []);
      const nextLec = allLessons.find(l => !(prog.enr?.lecCompleted?.[l.id])) || allLessons[0];
      navigateTo('classroom', { selectedCourseId: cid, activeLessonId: nextLec?.id || null, classroomTab: 'about', activeEvalId: null });
    };
  });
}

/* ==========================================================================
   MIS CURSOS (Matches Capture 5)
   ========================================================================== */
export function renderMyCoursesView(root) {
  const user = appState.user;
  const userEnrMap = appState.db?.enrollments?.[user.email] || {};
  const enrolledCourses = (appState.db?.courses || []).filter(c => userEnrMap[c.id]);

  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1.25rem">
      <div>
        <h2 style="font-size:1.45rem;font-weight:900">Mis <span style="color:var(--primary)">Cursos</span></h2>
        <p style="font-size:0.84rem;color:var(--text-muted)">Gestiona tu aprendizaje y sigue tu progreso en cada programa.</p>
      </div>
      <button class="btn btn-primary" id="btn-mc-explore"><i class="tabler-search"></i> Explorar Cursos</button>
    </div>

    <div style="max-width:340px;margin-bottom:1.25rem" class="search-input-wrap">
      <i class="tabler-search"></i>
      <input type="text" class="form-control" id="mc-search" placeholder="Buscar curso por nombre...">
    </div>

    <div class="courses-grid" id="mc-grid">
      ${enrolledCourses.map(c => renderEnrolledCourseCard(user.email, c)).join('')}
    </div>
  `;

  document.getElementById('btn-mc-explore').onclick = () => navigateTo('public-catalog');
  document.getElementById('mc-search').addEventListener('input', e => {
    const q = e.target.value.toLowerCase();
    const grid = document.getElementById('mc-grid');
    const list = enrolledCourses.filter(c => c.titulo.toLowerCase().includes(q));
    grid.innerHTML = list.map(c => renderEnrolledCourseCard(user.email, c)).join('');
    bindEnrolledCardButtons(grid);
  });
  bindEnrolledCardButtons(root);
}

/* ==========================================================================
   AULA VIRTUAL PRO — 3 ZONAS & 6 PESTAÑAS (Matches & Exceeds Captures 2 & 3)
   ========================================================================== */
export function renderClassroomProView(root) {
  const user = appState.user;
  const course = (appState.db?.courses || []).find(c => c.id === appState.selectedCourseId) || appState.db.courses[0];
  if (!course) return;
  const prog = getCourseProgress(user.email, course);
  const enr = prog.enr || { lecCompleted: {}, evals: {}, notes: {} };
  const allLessons = (course.modulos || []).flatMap(m => m.lecciones || []);
  const activeLecIdx = Math.max(0, allLessons.findIndex(l => l.id === appState.activeLessonId));
  const activeLec = allLessons[activeLecIdx] || allLessons[0];
  if (activeLec) appState.activeLessonId = activeLec.id;
  const isCompleted = activeLec ? Boolean(enr.lecCompleted?.[activeLec.id]) : false;

  const certObj = prog.certificateCode ? appState.db.certificates?.[prog.certificateCode] : null;
  const allowExams = !(user.b2b && user.b2b.habilitarExamenes === false);

  root.innerHTML = `
    <!-- Top Course Header Bar -->
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1.15rem">
      <div>
        <button class="btn btn-sm btn-ghost" id="btn-cls-back" style="padding-left:0"><i class="tabler-arrow-left"></i> Mis Cursos</button>
        <h2 style="font-size:1.25rem;font-weight:900">${course.titulo}</h2>
      </div>
      <div style="display:flex;gap:0.55rem;flex-wrap:wrap">
        <a href="${course.whatsappGroup || '#'}" target="_blank" class="btn btn-sm btn-whatsapp" style="border-radius:999px">
          <i class="tabler-brand-whatsapp"></i> Grupo de WhatsApp
        </a>
        <a href="${course.asesorUrl || '#'}" target="_blank" class="btn btn-sm btn-primary" style="border-radius:999px;background:#065f46">
          <i class="tabler-headset"></i> Contactar al asesor académico
        </a>
      </div>
    </div>

    <div class="classroom-pro-grid">
      <!-- LEFT / CENTER STAGE -->
      <div>
        ${activeLec ? `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.65rem">
            <div>
              <span class="badge-pill badge-ok">Lección ${activeLecIdx + 1} de ${allLessons.length}</span>
              <h3 style="font-size:1.08rem;font-weight:800;margin-top:0.25rem">${activeLec.titulo}</h3>
            </div>
            <button class="btn btn-sm btn-primary" id="btn-jump-materials" style="background:#065f46">
              <i class="tabler-folder-down"></i> Material de Clase (${(activeLec.recursos || []).length})
            </button>
          </div>

          <div class="video-stage">
            ${activeLec.esEnVivo
              ? `
                <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;padding:2rem;text-align:center">
                  <i class="tabler-brand-zoom" style="font-size:3.5rem;color:#38bdf8;margin-bottom:0.5rem"></i>
                  <h4 style="font-size:1.25rem;font-weight:800">Sesión Sincrónica en Vivo vía Zoom</h4>
                  <p style="color:#94a3b8;font-size:0.86rem;margin:0.35rem 0 1rem">Duración estimada: ${activeLec.duracion || '2h 00m'}</p>
                  <a href="${activeLec.zoomUrl || 'https://zoom.us'}" target="_blank" class="btn btn-lime"><i class="tabler-external-link"></i> Ingresar a Sala Zoom</a>
                </div>
              `
              : `<iframe src="${activeLec.video_url}" allowfullscreen></iframe>`
            }
          </div>

          <!-- Lesson Controls -->
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.65rem;flex-wrap:wrap;margin-top:0.85rem">
            <div style="display:flex;gap:0.45rem">
              <button class="btn btn-sm btn-secondary" id="btn-lec-prev" ${activeLecIdx === 0 ? 'disabled' : ''}><i class="tabler-chevron-left"></i> Anterior</button>
              <button class="btn btn-sm btn-secondary" id="btn-lec-next" ${activeLecIdx >= allLessons.length - 1 ? 'disabled' : ''}>Siguiente <i class="tabler-chevron-right"></i></button>
            </div>
            <button class="btn btn-sm ${isCompleted ? 'btn-secondary' : 'btn-primary'}" id="btn-lec-complete">
              <i class="${isCompleted ? 'tabler-circle-check-filled' : 'tabler-check'}"></i>
              ${isCompleted ? 'Clase Completada ✓' : 'Marcar clase como vista'}
            </button>
          </div>
        ` : ''}

        <!-- 6 Sub-Tabs (Matches Capture 2 + Mis Apuntes) -->
        <div class="subtabs-bar">
          ${[
            { id: 'about', label: 'Sobre el curso' },
            ...(allowExams ? [{ id: 'evals', label: 'Evaluaciones' }] : []),
            { id: 'materials', label: 'Materiales' },
            { id: 'cert', label: 'Certificación' },
            { id: 'comments', label: 'Comentarios' },
            { id: 'notes', label: 'Mis Apuntes' }
          ].map(t => `<button class="subtab-btn ${appState.classroomTab === t.id ? 'active' : ''}" data-cls-tab="${t.id}">${t.label}</button>`).join('')}
        </div>

        <div class="card" id="cls-tab-panel"></div>
      </div>

      <!-- RIGHT STICKY SYLLABUS PANEL (Matches Capture 2) -->
      <aside class="syllabus-panel">
        <div style="font-weight:800;font-size:0.92rem;margin-bottom:0.45rem">Contenido del curso</div>
        <div style="display:flex;justify-content:space-between;font-size:0.76rem;font-weight:700;margin-bottom:0.35rem">
          <span style="color:var(--text-muted)">Tu progreso</span>
          <span style="color:var(--primary)">${prog.pct}%</span>
        </div>
        <div class="progress-track" style="margin-bottom:1rem"><div class="progress-fill" style="width:${prog.pct}%"></div></div>

        ${(course.modulos || []).map(mod => {
          const ev = mod.evaluacion;
          const evScore = ev ? enr.evals?.[ev.id] : null;
          return `
            <div class="week-box">
              <div class="week-header">
                <span>${mod.titulo.split(':')[0]}</span>
                <i class="tabler-chevron-down"></i>
              </div>
              ${(mod.lecciones || []).map(l => {
                const done = Boolean(enr.lecCompleted?.[l.id]);
                const act = activeLec && activeLec.id === l.id && appState.classroomTab !== 'evals';
                return `
                  <div class="week-item ${act ? 'active' : ''}" data-pick-lec="${l.id}">
                    <i class="${done ? 'tabler-circle-check-filled' : 'tabler-player-play'}" style="color:${done ? 'var(--primary)' : 'var(--text-muted)'};margin-top:2px"></i>
                    <span style="line-height:1.3">${l.titulo}</span>
                  </div>
                `;
              }).join('')}
              ${ev && allowExams ? `
                <div class="week-item ${appState.activeEvalId === ev.id && appState.classroomTab === 'evals' ? 'active' : ''}" data-pick-eval="${ev.id}" style="background:var(--bg-page)">
                  <i class="${evScore?.passed ? 'tabler-circle-check-filled' : 'tabler-clipboard-text'}" style="color:${evScore?.passed ? 'var(--primary)' : 'var(--warning)'};margin-top:2px"></i>
                  <div style="flex:1">
                    <div style="font-weight:700">${ev.titulo.split('—')[0]}</div>
                    <div style="font-size:0.7rem;color:var(--text-muted);display:flex;justify-content:space-between">
                      <span>☆ Nota: ${evScore?.bestScore !== undefined && evScore?.bestScore !== null ? `${evScore.bestScore}/20` : 'Pendiente'}</span>
                      <span>Cierre: ${ev.cierre.split(',')[0]}</span>
                    </div>
                  </div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}

        <button class="btn ${certObj ? 'btn-primary' : 'btn-secondary'}" id="btn-sidebar-cert" style="width:100%;margin-top:0.5rem">
          <i class="tabler-certificate"></i> Mi Certificado
        </button>
      </aside>
    </div>
  `;

  document.getElementById('btn-cls-back').onclick = () => navigateTo('my-courses');
  const btnJumpMat = document.getElementById('btn-jump-materials');
  if (btnJumpMat) btnJumpMat.onclick = () => { appState.classroomTab = 'materials'; renderClassroomProView(root); };

  const btnPrev = document.getElementById('btn-lec-prev');
  if (btnPrev) btnPrev.onclick = () => { if (activeLecIdx > 0) { appState.activeLessonId = allLessons[activeLecIdx - 1].id; renderClassroomProView(root); } };
  const btnNext = document.getElementById('btn-lec-next');
  if (btnNext) btnNext.onclick = () => { if (activeLecIdx < allLessons.length - 1) { appState.activeLessonId = allLessons[activeLecIdx + 1].id; renderClassroomProView(root); } };

  const btnComp = document.getElementById('btn-lec-complete');
  if (btnComp && activeLec) {
    btnComp.onclick = async () => {
      const r = await apiAction('student.toggleLesson', { courseId: course.id, lessonId: activeLec.id });
      if (r.certificateCode) showToast(`¡Felicitaciones! Se emitió tu certificado ${r.certificateCode}`);
      renderClassroomProView(root);
    };
  }

  root.querySelectorAll('[data-cls-tab]').forEach(b => {
    b.onclick = () => { appState.classroomTab = b.getAttribute('data-cls-tab'); renderClassroomProView(root); };
  });
  root.querySelectorAll('[data-pick-lec]').forEach(el => {
    el.onclick = () => {
      appState.activeLessonId = el.getAttribute('data-pick-lec');
      if (appState.classroomTab === 'evals') appState.classroomTab = 'about';
      renderClassroomProView(root);
    };
  });
  root.querySelectorAll('[data-pick-eval]').forEach(el => {
    el.onclick = () => {
      appState.activeEvalId = el.getAttribute('data-pick-eval');
      appState.classroomTab = 'evals';
      renderClassroomProView(root);
    };
  });
  document.getElementById('btn-sidebar-cert').onclick = () => {
    appState.classroomTab = 'cert';
    renderClassroomProView(root);
  };

  renderClassroomTabPanel(document.getElementById('cls-tab-panel'), course, activeLec, enr, certObj, root);
}

function renderClassroomTabPanel(panel, course, activeLec, enr, certObj, root) {
  const tab = appState.classroomTab;

  if (tab === 'about') {
    panel.innerHTML = `
      <h4 style="font-weight:800;margin-bottom:0.4rem">Descripción del curso</h4>
      <p style="color:var(--text-secondary);margin-bottom:1.2rem">${course.descripcion}</p>
      ${activeLec ? `
        <div style="border-left:3px solid var(--primary);padding-left:0.9rem">
          <h4 style="font-weight:800;margin-bottom:0.3rem">Contenido de esta lección</h4>
          <p style="color:var(--text-secondary)">${activeLec.contenido}</p>
        </div>
      ` : ''}
    `;
    return;
  }

  if (tab === 'materials') {
    const allRecs = (course.modulos || []).flatMap(m => (m.lecciones || []).flatMap(l => (l.recursos || []).map(r => ({ ...r, leccion: l.titulo }))));
    panel.innerHTML = `
      <h4 style="font-weight:800;margin-bottom:0.85rem"><i class="tabler-files"></i> Materiales Descargables del Programa</h4>
      ${allRecs.length === 0 ? `<p style="color:var(--text-muted)">Los materiales de esta sesión se publicarán próximamente.</p>` : `
        <div style="display:flex;flex-direction:column;gap:0.6rem">
          ${allRecs.map(r => `
            <a href="${r.url}" target="_blank" style="display:flex;align-items:center;justify-content:space-between;padding:0.8rem 1rem;border:1px solid var(--border);border-radius:10px;text-decoration:none;color:var(--text-main);background:var(--bg-page)">
              <div>
                <div style="font-weight:800;font-size:0.86rem">${r.nombre}</div>
                <div style="font-size:0.74rem;color:var(--text-muted)">${r.leccion} • Formato ${r.tipo.toUpperCase()}</div>
              </div>
              <span class="btn btn-sm btn-secondary"><i class="tabler-download"></i> Abrir</span>
            </a>
          `).join('')}
        </div>
      `}
    `;
    return;
  }

  if (tab === 'cert') {
    // Matches Capture 3!
    if (certObj && certObj.estado === 'vigente') {
      panel.innerHTML = `
        <div style="border:2px solid #10b981;border-radius:14px;padding:1.35rem;background:var(--primary-soft)">
          <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:0.85rem;margin-bottom:1rem;border-bottom:1px solid rgba(5,150,105,0.2)">
            <div>
              <div style="font-weight:800;font-size:0.92rem">Tu Certificado Oficial</div>
              <div style="font-size:0.76rem;color:var(--text-secondary)">Certificado de finalización acreditado obtenido</div>
            </div>
            <span class="badge-pill badge-ok">✓ Obtenido</span>
          </div>
          <div style="display:flex;align-items:center;gap:1.15rem;flex-wrap:wrap">
            <div style="width:58px;height:58px;border-radius:14px;background:#dc2626;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.85rem;flex-shrink:0">
              <i class="tabler-award"></i>
            </div>
            <div style="flex:1">
              <div style="font-weight:900;color:#dc2626;font-size:0.98rem">¡Felicidades! — ${certObj.acreditacion}</div>
              <div style="font-size:0.83rem;color:var(--text-secondary)">${certObj.estudiante} (DNI: ${certObj.dni}) — Emitido el ${certObj.fecha} (${certObj.horas} horas)</div>
              <div style="font-family:monospace;font-size:0.78rem;font-weight:800;color:var(--primary);margin-top:0.25rem">${certObj.code}</div>
              <button class="btn btn-sm btn-danger" id="btn-cls-dl-cert" style="margin-top:0.65rem"><i class="tabler-download"></i> Descargar PDF</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('btn-cls-dl-cert').onclick = () => generateCertificatePDF(certObj);
    } else {
      const evals = (course.modulos || []).map(m => m.evaluacion).filter(Boolean);
      panel.innerHTML = `
        <h4 style="font-weight:800;margin-bottom:0.5rem"><i class="tabler-certificate"></i> Requisitos para emitir tu Certificado (${course.horas} horas)</h4>
        <p style="font-size:0.84rem;color:var(--text-secondary);margin-bottom:1rem">Aprueba las evaluaciones del curso con nota mínima de 12/20 para desbloquear automáticamente tu certificado oficial con tu DNI.</p>
        <div style="display:flex;flex-direction:column;gap:0.5rem">
          ${evals.length > 0 ? evals.map(ev => {
            const st = enr.evals?.[ev.id];
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:0.7rem 0.9rem;background:var(--bg-page);border:1px solid var(--border);border-radius:9px">
                <span style="font-weight:700;font-size:0.84rem">${ev.titulo}</span>
                <span class="badge-pill ${st?.passed ? 'badge-ok' : 'badge-warn'}">${st?.passed ? `Aprobada (${st.bestScore}/20)` : 'Pendiente'}</span>
              </div>
            `;
          }).join('') : `<div style="font-size:0.84rem;color:var(--text-muted)">Completa el 100% de las lecciones del curso para generar tu certificado.</div>`}
        </div>
      `;
    }
    return;
  }

  if (tab === 'evals') {
    const evals = (course.modulos || []).map(m => m.evaluacion).filter(Boolean);
    const selectedEval = evals.find(e => e.id === appState.activeEvalId) || evals[0];
    if (!selectedEval) {
      panel.innerHTML = `<p style="color:var(--text-muted)">Este curso se evalúa por asistencia y completitud de clases.</p>`;
      return;
    }
    appState.activeEvalId = selectedEval.id;
    const evState = enr.evals?.[selectedEval.id] || { attempts: 0, bestScore: null, passed: false };

    panel.innerHTML = `
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-bottom:1rem">
        ${evals.map(e => `<button class="btn btn-sm ${e.id === selectedEval.id ? 'btn-primary' : 'btn-secondary'}" data-switch-ev="${e.id}">${e.titulo.split('—')[0]}</button>`).join('')}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;padding:0.85rem;background:var(--bg-subtle);border-radius:10px;margin-bottom:1rem">
        <div>
          <div style="font-weight:800;font-size:0.95rem">${selectedEval.titulo}</div>
          <div style="font-size:0.76rem;color:var(--text-muted)">Nota mínima: ${selectedEval.puntajeAprobacion}/20 • Intentos realizados: ${evState.attempts}/${selectedEval.intentosMaximos}</div>
        </div>
        <span class="badge-pill ${evState.passed ? 'badge-ok' : 'badge-warn'}">
          ${evState.bestScore !== null ? `Mejor Nota: ${evState.bestScore}/20` : 'Sin rendir'}
        </span>
      </div>

      <form id="eval-quiz-form" style="display:flex;flex-direction:column;gap:1rem">
        ${selectedEval.preguntas.map((q, idx) => `
          <div style="padding:1rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page)">
            <div style="font-weight:800;margin-bottom:0.65rem">${idx + 1}. ${q.texto}</div>
            <div style="display:flex;flex-direction:column;gap:0.45rem">
              ${q.opciones.map(op => `
                <label style="display:flex;align-items:center;gap:0.6rem;padding:0.55rem 0.75rem;border:1px solid var(--border);border-radius:8px;background:var(--bg-surface);cursor:pointer">
                  <input type="radio" name="q_${q.id}" value="${op.id}" required>
                  <span>${op.texto}</span>
                </label>
              `).join('')}
            </div>
          </div>
        `).join('')}
        <button type="submit" class="btn btn-primary" ${evState.attempts >= selectedEval.intentosMaximos && !evState.passed ? 'disabled' : ''}>
          <i class="tabler-send"></i> Enviar Evaluación y Calificar
        </button>
      </form>
    `;

    panel.querySelectorAll('[data-switch-ev]').forEach(b => {
      b.onclick = () => { appState.activeEvalId = b.getAttribute('data-switch-ev'); renderClassroomProView(root); };
    });
    document.getElementById('eval-quiz-form').onsubmit = async (e) => {
      e.preventDefault();
      const answers = {};
      selectedEval.preguntas.forEach(q => {
        const checked = panel.querySelector(`input[name="q_${q.id}"]:checked`);
        if (checked) answers[q.id] = checked.value;
      });
      const res = await apiAction('student.submitEval', { courseId: course.id, evalId: selectedEval.id, answers });
      showToast(`Obtuviste ${res.score}/20 (${res.passed ? 'APROBADO' : 'NO APROBADO'})`, res.passed ? 'success' : 'error');
      if (res.certificateCode) {
        showToast(`¡Certificado Oficial ${res.certificateCode} emitido!`);
        appState.classroomTab = 'cert';
      }
      renderClassroomProView(root);
    };
    return;
  }

  if (tab === 'comments') {
    const list = (appState.db?.comments || []).filter(c => c.leccionId === activeLec?.id);
    panel.innerHTML = `
      <div style="display:flex;gap:0.6rem;margin-bottom:1.1rem">
        <input type="text" class="form-control" id="cls-comment-input" placeholder="Escribe tu consulta académica sobre esta lección...">
        <button class="btn btn-primary" id="btn-cls-comment-send">Publicar</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:0.75rem">
        ${list.length === 0 ? `<p style="color:var(--text-muted);font-size:0.84rem">Sé el primero en realizar una consulta en esta clase.</p>` : list.map(cm => `
          <div style="padding:0.9rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page)">
            <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.3rem">
              <strong>${cm.usuario.nombre} ${cm.usuario.apellido}</strong>
              <span class="badge-pill badge-info">${cm.usuario.rol}</span>
            </div>
            <p style="font-size:0.85rem;color:var(--text-secondary)">${cm.contenido}</p>
            ${(cm.respuestas || []).map(r => `
              <div style="margin-top:0.6rem;margin-left:1rem;padding:0.6rem 0.8rem;border-left:3px solid var(--primary);background:var(--bg-surface);border-radius:6px;font-size:0.82rem">
                <strong>${r.usuario.nombre} ${r.usuario.apellido} (${r.usuario.rol}):</strong> ${r.contenido}
              </div>
            `).join('')}
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('btn-cls-comment-send').onclick = async () => {
      const val = document.getElementById('cls-comment-input').value.trim();
      if (!val || !activeLec) return;
      await apiAction('comment.add', { courseId: course.id, leccionId: activeLec.id, contenido: val });
      renderClassroomProView(root);
    };
    return;
  }

  if (tab === 'notes') {
    const savedNote = (activeLec && enr.notes?.[activeLec.id]) || '';
    panel.innerHTML = `
      <h4 style="font-weight:800;margin-bottom:0.4rem"><i class="tabler-notebook"></i> Mis Apuntes Privados (${activeLec?.titulo || ''})</h4>
      <textarea class="form-control" id="cls-note-text" rows="5" placeholder="Anota artículos legales, fórmulas o puntos clave de esta clase...">${savedNote}</textarea>
      <button class="btn btn-primary btn-sm" id="btn-save-note" style="margin-top:0.65rem"><i class="tabler-device-floppy"></i> Guardar Apunte</button>
    `;
    document.getElementById('btn-save-note').onclick = async () => {
      await apiAction('student.saveNote', { courseId: course.id, lessonId: activeLec.id, note: document.getElementById('cls-note-text').value });
      showToast('Apunte guardado en tu cuaderno digital.');
    };
  }
}

/* ==========================================================================
   MIS PEDIDOS (Matches Capture 4)
   ========================================================================== */
export function renderMyOrdersView(root) {
  const myOrders = (appState.db?.orders || []).filter(o => o.email === appState.user.email);
  const filtered = myOrders.filter(o => appState.orderFilter === 'ALL' || o.estado === appState.orderFilter);

  root.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Historial de Pedidos y Comprobantes</h3>
        <div style="display:flex;align-items:center;gap:0.6rem">
          <span style="font-size:0.78rem;color:var(--text-muted);font-weight:700">Filtrar por Estado:</span>
          <select class="form-control" id="ord-filter-sel" style="width:auto">
            <option value="ALL" ${appState.orderFilter === 'ALL' ? 'selected' : ''}>Todos</option>
            <option value="COMPLETADO" ${appState.orderFilter === 'COMPLETADO' ? 'selected' : ''}>Completado</option>
            <option value="PENDIENTE" ${appState.orderFilter === 'PENDIENTE' ? 'selected' : ''}>Pendiente</option>
          </select>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th># PEDIDO</th>
              <th>CURSO(S)</th>
              <th>TOTAL</th>
              <th>CUPÓN APLICADO</th>
              <th>MÉTODO</th>
              <th>ESTADO</th>
              <th>FECHA DE COMPRA</th>
              <th>ACCIÓN</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length === 0 ? `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:2rem">No tienes pedidos en este estado.</td></tr>` : filtered.map(o => `
              <tr>
                <td><strong>${o.id}</strong></td>
                <td>${(o.cursos || []).join(', ')}</td>
                <td><strong>${o.moneda} ${Number(o.total).toFixed(2)}</strong></td>
                <td>${o.cupon || '-'}</td>
                <td>${o.metodo}</td>
                <td><span class="badge-pill ${o.estado === 'COMPLETADO' ? 'badge-ok' : 'badge-warn'}">${o.estado}</span></td>
                <td>${o.fecha}</td>
                <td><button class="btn-icon" data-dl-inv="${o.id}" title="Descargar Comprobante PDF"><i class="tabler-file-download"></i></button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('ord-filter-sel').onchange = e => {
    appState.orderFilter = e.target.value;
    renderMyOrdersView(root);
  };
  root.querySelectorAll('[data-dl-inv]').forEach(b => {
    b.onclick = () => {
      const ord = myOrders.find(x => x.id === b.getAttribute('data-dl-inv'));
      if (ord) generateOrderInvoicePDF(ord);
    };
  });
}

/* ==========================================================================
   MIS CERTIFICADOS + BÓVEDA PROFESIONAL EXTERNA (Matches & Exceeds Capture 6)
   ========================================================================== */
export function renderMyCertificatesView(root) {
  const email = appState.user.email;
  const officialCerts = Object.values(appState.db?.certificates || {}).filter(c => c.email === email);
  const externalCerts = appState.db?.externalCertificates?.[email] || [];
  const allowVault = !(appState.user.b2b && appState.user.b2b.habilitarBovedaExterna === false);
  const q = appState.certQuery.toLowerCase();

  const filteredOfficial = officialCerts.filter(c => `${c.curso} ${c.code}`.toLowerCase().includes(q));

  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1.25rem">
      <div>
        <h2 style="font-size:1.45rem;font-weight:900">Mis <span style="color:var(--primary)">Certificados & Bóveda Profesional</span></h2>
        <p style="font-size:0.84rem;color:var(--text-muted)">Descarga tus certificados oficiales acreditados y centraliza tus diplomas externos en un solo repositorio verificable.</p>
      </div>
      <div style="display:flex;gap:0.6rem;align-items:center">
        <span class="badge-pill badge-ok" style="padding:0.45rem 0.85rem;font-size:0.78rem"><i class="tabler-certificate"></i> ${officialCerts.length + externalCerts.length} certificado(s)</span>
        ${allowVault ? `<button class="btn btn-primary" id="btn-upload-ext"><i class="tabler-upload"></i> Subir Certificado Externo</button>` : ''}
      </div>
    </div>

    <div style="max-width:360px;margin-bottom:1.25rem" class="search-input-wrap">
      <i class="tabler-search"></i>
      <input type="text" class="form-control" id="cert-q-input" placeholder="Buscar por curso o código..." value="${appState.certQuery}">
    </div>

    <div class="courses-grid" style="margin-bottom:2rem">
      ${filteredOfficial.map(cert => {
        const course = appState.db.courses.find(c => c.id === cert.cursoId);
        return `
          <div class="course-card">
            <div class="course-thumb" style="height:130px;background-image:url('${course?.miniatura || 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&q=80&w=700'}')">
              <div style="position:absolute;top:0.7rem;right:0.7rem">
                <span class="badge-pill ${cert.estado === 'vigente' ? 'badge-ok' : 'badge-err'}">${cert.estado.toUpperCase()}</span>
              </div>
            </div>
            <div class="course-card-body">
              <h3 style="font-size:0.96rem;font-weight:800">${cert.curso}</h3>
              <div class="course-card-meta"><span><i class="tabler-calendar"></i> Emitido el ${cert.fecha}</span></div>
              <div class="course-card-meta"><span><i class="tabler-clock"></i> ${cert.horas || 150} horas académicas • Nota: ${cert.nota}/20</span></div>
              <div style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-subtle);padding:0.45rem 0.65rem;border-radius:7px;margin-top:0.35rem">
                <code style="font-size:0.72rem;font-weight:800;color:var(--primary)">${cert.code}</code>
                <button class="btn-icon" style="width:26px;height:26px" data-copy-code="${cert.code}" title="Copiar código"><i class="tabler-copy"></i></button>
              </div>
              <div style="display:flex;gap:0.45rem;margin-top:0.65rem">
                <button class="btn btn-primary" style="flex:1" data-dl-cert="${cert.code}" ${cert.estado === 'revocado' ? 'disabled' : ''}><i class="tabler-download"></i> Descargar PDF</button>
                <button class="btn-icon" data-verify-jump="${cert.code}" title="Verificar en Validador"><i class="tabler-external-link"></i></button>
              </div>
            </div>
          </div>
        `;
      }).join('')}

      ${allowVault ? externalCerts.map(ext => `
        <div class="course-card">
          <div class="course-card-body">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="badge-pill badge-warn">Diploma Externo (Bóveda)</span>
              <span style="font-size:0.75rem;color:var(--text-muted)">${ext.horas || 24} h</span>
            </div>
            <h3 style="font-size:0.98rem;font-weight:800;margin-top:0.3rem">${ext.titulo}</h3>
            <div class="course-card-meta"><span><i class="tabler-building"></i> ${ext.institucion} • ${ext.fecha}</span></div>
            <div style="font-family:monospace;font-size:0.66rem;background:var(--bg-page);padding:0.45rem;border-radius:6px;border:1px solid var(--border);word-break:break-all">${ext.hash}</div>
            <div style="margin-top:auto;padding-top:0.6rem;font-size:0.78rem;color:var(--primary);font-weight:700"><i class="tabler-paperclip"></i> ${ext.archivo}</div>
          </div>
        </div>
      `).join('') : ''}
    </div>
  `;

  document.getElementById('cert-q-input').oninput = e => {
    appState.certQuery = e.target.value;
    renderMyCertificatesView(root);
    const inp = document.getElementById('cert-q-input');
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  };

  root.querySelectorAll('[data-copy-code]').forEach(b => {
    b.onclick = () => {
      navigator.clipboard?.writeText(b.getAttribute('data-copy-code'));
      showToast('Código copiado al portapapeles.');
    };
  });
  root.querySelectorAll('[data-dl-cert]').forEach(b => {
    b.onclick = () => {
      const cert = appState.db.certificates[b.getAttribute('data-dl-cert')];
      if (cert) generateCertificatePDF(cert);
    };
  });
  root.querySelectorAll('[data-verify-jump]').forEach(b => {
    b.onclick = () => navigateTo('validator');
  });

  const btnExt = document.getElementById('btn-upload-ext');
  if (btnExt) {
    btnExt.onclick = () => {
      openModal(`
        <h3 style="font-size:1.2rem;font-weight:900;margin-bottom:1rem"><i class="tabler-upload"></i> Registrar Certificado Externo en tu Bóveda</h3>
        <div class="form-group"><label>Nombre del Curso / Diplomado *</label><input type="text" class="form-control" id="ext-title" placeholder="Ej: Especialista en Seguridad Minera DS 024"></div>
        <div class="form-grid-2">
          <div class="form-group"><label>Institución Emisora *</label><input type="text" class="form-control" id="ext-inst" placeholder="Ej: CIP, SGS, TECSUP"></div>
          <div class="form-group"><label>Horas Lectivas</label><input type="number" class="form-control" id="ext-hours" value="48"></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label>Fecha de Emisión *</label><input type="date" class="form-control" id="ext-date" value="2026-10-15"></div>
          <div class="form-group"><label>Archivo PDF / Imagen</label><input type="file" class="form-control" id="ext-file"></div>
        </div>
        <button class="btn btn-primary" id="btn-save-ext" style="width:100%"><i class="tabler-shield-lock"></i> Sellar con SHA-256 y Guardar</button>
      `);
      document.getElementById('btn-save-ext').onclick = async () => {
        const f = document.getElementById('ext-file');
        await apiAction('student.uploadExternalCert', {
          titulo: document.getElementById('ext-title').value,
          institucion: document.getElementById('ext-inst').value,
          horas: document.getElementById('ext-hours').value,
          fecha: document.getElementById('ext-date').value,
          archivo: f.files?.[0]?.name || 'certificado_externo.pdf'
        });
        closeModal();
        showToast('Certificado externo sellado y añadido a tu bóveda.');
        renderMyCertificatesView(root);
      };
    };
  }
}

/* ==========================================================================
   MI PERFIL (Matches Capture 11 — DNI, Celular, Cargo, Contraseña)
   ========================================================================== */
export function renderMyProfileView(root) {
  const u = appState.user;
  root.innerHTML = `
    <div style="max-width:960px;margin:0 auto">
      <h2 style="font-size:1.45rem;font-weight:900;margin-bottom:0.25rem">Mi Perfil</h2>
      <p style="font-size:0.84rem;color:var(--text-muted);margin-bottom:1.25rem">Gestiona tu información personal y documento de identidad oficial para tus certificados.</p>

      <div style="display:grid;grid-template-columns:300px 1fr;gap:1.4rem;align-items:start">
        <div class="card" style="text-align:center">
          <div class="avatar-circle" style="width:84px;height:84px;font-size:1.85rem;margin:0 auto 0.85rem">${u.avatar}</div>
          <h3 style="font-size:1.08rem;font-weight:800">${u.nombre} ${u.apellido}</h3>
          <span class="badge-pill badge-ok" style="margin-top:0.3rem">${u.rol.toUpperCase()}</span>
          ${u.b2b ? `<div style="font-size:0.78rem;color:var(--primary);font-weight:700;margin-top:0.45rem">${u.b2b.nombre}</div>` : ''}

          <div style="text-align:left;border-top:1px solid var(--border);margin-top:1rem;padding-top:0.9rem;font-size:0.8rem;display:flex;flex-direction:column;gap:0.5rem">
            <div><span style="color:var(--text-muted);font-weight:700;display:block;font-size:0.68rem">CORREO</span>${u.email}</div>
            <div><span style="color:var(--text-muted);font-weight:700;display:block;font-size:0.68rem">DOCUMENTO (DNI)</span>${u.dni || 'Sin registrar'}</div>
            <div><span style="color:var(--text-muted);font-weight:700;display:block;font-size:0.68rem">CELULAR</span>${u.celular || '-'}</div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:1rem">Editar Perfil</h3>
          <div class="form-grid-2">
            <div class="form-group"><label>Nombre *</label><input type="text" class="form-control" id="pf-nombre" value="${u.nombre}"></div>
            <div class="form-group"><label>Apellido *</label><input type="text" class="form-control" id="pf-apellido" value="${u.apellido}"></div>
          </div>
          <div class="form-grid-2">
            <div class="form-group"><label>Documento de Identidad (DNI) *</label><input type="text" class="form-control" id="pf-dni" value="${u.dni || ''}"></div>
            <div class="form-group"><label>Celular (+51)</label><input type="text" class="form-control" id="pf-cel" value="${u.celular || '+51 '}"></div>
          </div>
          <div class="form-group"><label>Cargo / Especialidad</label><input type="text" class="form-control" id="pf-cargo" value="${u.cargo || ''}"></div>
          <div class="form-group"><label>Acerca de mí</label><textarea class="form-control" id="pf-bio" rows="3">${u.bio || ''}</textarea></div>

          <h4 style="font-size:0.9rem;font-weight:800;margin:1rem 0 0.35rem">Cambio de Contraseña</h4>
          <p style="font-size:0.75rem;color:var(--text-muted);margin-bottom:0.75rem">Si no deseas cambiar tu contraseña actual, deja estos campos en blanco.</p>
          <div class="form-grid-2">
            <div class="form-group"><input type="password" class="form-control" id="pf-pass1" placeholder="Nueva Contraseña"></div>
            <div class="form-group"><input type="password" class="form-control" id="pf-pass2" placeholder="Confirmar Nueva Contraseña"></div>
          </div>

          <button class="btn btn-primary" id="btn-pf-save"><i class="tabler-device-floppy"></i> Guardar Cambios</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-pf-save').onclick = async () => {
    const p1 = document.getElementById('pf-pass1').value;
    const p2 = document.getElementById('pf-pass2').value;
    if (p1 && p1 !== p2) {
      showToast('Las contraseñas nuevas no coinciden.', 'error');
      return;
    }
    await apiAction('profile.update', {
      nombre: document.getElementById('pf-nombre').value.trim(),
      apellido: document.getElementById('pf-apellido').value.trim(),
      dni: document.getElementById('pf-dni').value.trim(),
      celular: document.getElementById('pf-cel').value.trim(),
      cargo: document.getElementById('pf-cargo').value.trim(),
      bio: document.getElementById('pf-bio').value.trim(),
      newPassword: p1 || undefined
    });
    showToast('Perfil y DNI actualizados en tus certificados.');
    renderMyProfileView(root);
  };
}
