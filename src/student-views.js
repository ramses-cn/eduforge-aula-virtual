// EduForge Enterprise V8 — Nivel 3: Portal Clientes / Estudiantes (Dashboard, Mis Cursos, Aula Virtual Pro, Pedidos, Certificados + Bóveda, Perfil)
import {
  appState, apiAction, navigateTo, getCourseProgress, hasAIAccess, getCertValidity, getCourseRatingStats,
  formatHumanDate, openModal, closeModal, showToast, escapeHTML, sanitizeUrl, copyShareLink, syncHashFromState
} from './state.js';
import { generateCertificatePDF, generateOrderInvoicePDF } from './pdf-generators.js';
import {
  gradeOpenAnswerWithLLM, generateLessonStudyKitAI, askClassroomTutorAI
} from './llm-engine.js';
import { uploadFileToStorageOrLocal } from './supabase-client.js';

let activeExamTimer = null;
let activeProctorHandler = null;
let startedEvalKey = null;
const classroomChatHistory = {};
const generatedStudyKits = {};

function clearExamWatchers() {
  if (activeExamTimer) { clearInterval(activeExamTimer); activeExamTimer = null; }
  if (activeProctorHandler) { document.removeEventListener('visibilitychange', activeProctorHandler); activeProctorHandler = null; }
}

export function cleanupClassroomTimers() {
  clearExamWatchers();
  startedEvalKey = null;
}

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
            <div style="font-weight:800;font-size:0.95rem">${escapeHTML(announcements[0].titulo)}</div>
            <div style="font-size:0.82rem;color:var(--text-secondary)">${escapeHTML(announcements[0].mensaje)}</div>
          </div>
          <span style="font-size:0.75rem;color:var(--text-muted)">${escapeHTML(announcements[0].fecha)}</span>
        </div>
      </div>
    ` : ''}

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-icon green"><i class="ti ti-books"></i></div>
        <div><div class="kpi-val">${enrolledCourses.length}</div><div class="kpi-lbl">Cursos Inscritos</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon blue"><i class="ti ti-progress"></i></div>
        <div><div class="kpi-val">${inProgressCourses.length}</div><div class="kpi-lbl">Cursos en Progreso</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon amber"><i class="ti ti-circle-check"></i></div>
        <div><div class="kpi-val">${completedCourses.length}</div><div class="kpi-lbl">Cursos Aprobados</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon green"><i class="ti ti-certificate"></i></div>
        <div><div class="kpi-val">${myCerts.length}</div><div class="kpi-lbl">Certificados Oficiales</div></div>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <h3 style="font-size:1.15rem;font-weight:800">Continuar Aprendiendo</h3>
      <button class="btn btn-sm btn-secondary" id="btn-dash-explore"><i class="ti ti-compass"></i> Explorar Más Cursos</button>
    </div>

    ${enrolledCourses.length === 0 ? `
      <div class="card" style="text-align:center;padding:2.5rem">
        <i class="ti ti-school" style="font-size:3rem;color:var(--primary)"></i>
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
  const safeThumb = sanitizeUrl(c.miniatura);
  return `
    <article class="course-card">
      <div class="course-thumb" style="${safeThumb ? `background-image:url('${escapeHTML(safeThumb)}');` : ''}cursor:pointer" data-go-classroom="${escapeHTML(c.id)}">
        <div style="position:absolute;top:0.75rem;left:0.75rem">
          <span class="badge-pill" style="background:rgba(15,23,42,0.84);color:#fff;backdrop-filter:blur(4px)">${escapeHTML(c.categoria)}</span>
        </div>
        ${prog.passed ? `<div style="position:absolute;top:0.75rem;right:0.75rem"><span class="badge-pill badge-ok">✓ Certificado</span></div>` : ''}
      </div>
      <div class="course-card-body">
        <h3 class="course-card-title" data-go-classroom="${escapeHTML(c.id)}">${escapeHTML(c.titulo)}</h3>
        <div class="course-card-meta">
          <span class="avatar-circle" style="width:22px;height:22px;font-size:0.62rem">${escapeHTML(c.profesor?.avatar || 'DC')}</span>
          <span>Por ${escapeHTML(c.profesor?.nombre || '')} ${escapeHTML(c.profesor?.apellido || '')}</span>
        </div>
        <div style="margin-top:0.45rem">
          <div style="display:flex;justify-content:space-between;font-size:0.72rem;font-weight:800;margin-bottom:0.3rem;color:var(--text-secondary)">
            <span>TU PROGRESO</span>
            <span style="color:var(--primary)">${prog.pct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${prog.pct}%"></div></div>
        </div>
        <button class="btn btn-primary" data-go-classroom="${escapeHTML(c.id)}" style="width:100%;margin-top:0.65rem">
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
      const allLessons = (course?.modulos || []).flatMap(m => m.lecciones || []);
      const nextLec = allLessons.find(l => !(prog.enr?.lecCompleted?.[l.id])) || allLessons[0];
      navigateTo('classroom', { selectedCourseId: cid, activeLessonId: nextLec?.id || null, classroomTab: 'about', activeEvalId: null });
    };
  });
}

export function renderMyCoursesView(root) {
  const user = appState.user;
  const userEnrMap = appState.db?.enrollments?.[user.email] || {};
  const enrolledCourses = (appState.db?.courses || []).filter(c => userEnrMap[c.id]);

  const emptyCoursesHtml = (qText = '') => `
    <div class="empty-state" style="grid-column:1/-1">
      <i class="ti ti-book-off" style="font-size:2.4rem;color:var(--text-muted)"></i>
      <h3 style="font-size:1.05rem;font-weight:800;color:var(--text-main);margin:0.5rem 0 0.25rem">${qText ? 'Sin coincidencias en tus cursos' : 'Aún no tienes cursos inscritos'}</h3>
      <p style="font-size:0.84rem;margin-bottom:1rem">${qText ? 'Prueba con otro término de búsqueda.' : 'Explora el catálogo e inscríbete en programas especializados.'}</p>
      <button class="btn btn-primary btn-sm" id="btn-mc-empty-cta"><i class="ti ti-compass"></i> ${qText ? 'Ver todos mis cursos' : 'Explorar Catálogo'}</button>
    </div>
  `;

  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1.25rem">
      <div>
        <h2 style="font-size:1.45rem;font-weight:900">Mis <span style="color:var(--primary)">Cursos</span></h2>
        <p style="font-size:0.84rem;color:var(--text-muted)">Gestiona tu aprendizaje y sigue tu progreso en cada programa.</p>
      </div>
      <button class="btn btn-primary" id="btn-mc-explore"><i class="ti ti-search"></i> Explorar Cursos</button>
    </div>

    <div style="max-width:340px;margin-bottom:1.25rem" class="search-input-wrap">
      <i class="ti ti-search"></i>
      <input type="text" class="form-control" id="mc-search" placeholder="Buscar curso por nombre...">
    </div>

    <div class="courses-grid" id="mc-grid">
      ${enrolledCourses.length === 0 ? emptyCoursesHtml('') : enrolledCourses.map(c => renderEnrolledCourseCard(user.email, c)).join('')}
    </div>
  `;

  document.getElementById('btn-mc-explore').onclick = () => navigateTo('public-catalog');
  const bindEmptyCta = (isSearch) => {
    const emptyBtn = document.getElementById('btn-mc-empty-cta');
    if (emptyBtn) {
      emptyBtn.onclick = () => {
        if (isSearch) {
          document.getElementById('mc-search').value = '';
          document.getElementById('mc-search').dispatchEvent(new Event('input'));
        } else {
          navigateTo('public-catalog');
        }
      };
    }
  };
  bindEmptyCta(false);

  document.getElementById('mc-search').addEventListener('input', e => {
    const q = e.target.value.toLowerCase();
    const grid = document.getElementById('mc-grid');
    const list = enrolledCourses.filter(c => c.titulo.toLowerCase().includes(q));
    grid.innerHTML = list.length === 0 ? emptyCoursesHtml(q) : list.map(c => renderEnrolledCourseCard(user.email, c)).join('');
    bindEnrolledCardButtons(grid);
    bindEmptyCta(Boolean(q));
  });
  bindEnrolledCardButtons(root);
}

export function renderClassroomProView(root) {
  clearExamWatchers();
  const user = appState.user;
  const course = (appState.db?.courses || []).find(c => c.id === appState.selectedCourseId) || appState.db.courses[0];
  if (!course) return;
  const prog = getCourseProgress(user.email, course);
  if (!prog.enrolled && user.rol !== 'master') {
    showToast('Debes estar matriculado en este programa para ingresar al Aula Virtual.', 'error');
    navigateTo('course-detail', { selectedCourseId: course.id });
    return;
  }
  const enr = prog.enr || { lecCompleted: {}, evals: {}, notes: {} };
  const allLessons = (course.modulos || []).flatMap(m => m.lecciones || []);
  const activeLecIdx = Math.max(0, allLessons.findIndex(l => l.id === appState.activeLessonId));
  const activeLec = allLessons[activeLecIdx] || allLessons[0] || null;
  if (activeLec) appState.activeLessonId = activeLec.id;
  const isCompleted = activeLec ? Boolean(enr.lecCompleted?.[activeLec.id]) : false;

  const certObj = prog.certificateCode ? appState.db.certificates?.[prog.certificateCode] : null;
  const allowExams = !(user.b2b && user.b2b.habilitarExamenes === false);
  const allowAI = hasAIAccess();
  if (!allowExams && appState.classroomTab === 'evals') appState.classroomTab = 'about';
  if (!allowAI && appState.classroomTab === 'tutor') appState.classroomTab = 'about';

  const safeWaUrl = sanitizeUrl(course.whatsappGroup);
  const safeAsesorUrl = sanitizeUrl(course.asesorUrl);
  const safeZoomUrl = sanitizeUrl(activeLec?.zoomUrl) || 'https://zoom.us';
  const safeVideoUrl = activeLec?.video_url ? sanitizeUrl(activeLec.video_url, { embedOnly: true }) : '';

  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1.15rem">
      <div>
        <button class="btn btn-sm btn-ghost" id="btn-cls-back" style="padding-left:0"><i class="ti ti-arrow-left"></i> Mis Cursos</button>
        <h2 style="font-size:1.25rem;font-weight:900">${escapeHTML(course.titulo)}</h2>
      </div>
      ${(safeWaUrl || safeAsesorUrl) ? `
        <div style="display:flex;gap:0.55rem;flex-wrap:wrap">
          ${safeWaUrl ? `<a href="${escapeHTML(safeWaUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-whatsapp" style="border-radius:999px"><i class="ti ti-brand-whatsapp"></i> Grupo de WhatsApp</a>` : ''}
          ${safeAsesorUrl ? `<a href="${escapeHTML(safeAsesorUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-primary" style="border-radius:999px;background:#065f46"><i class="ti ti-headset"></i> Contactar al asesor</a>` : ''}
        </div>
      ` : ''}
    </div>

    <div class="classroom-pro-grid">
      <div>
        ${activeLec ? `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.65rem">
            <div>
              <span class="badge-pill badge-ok">Lección ${activeLecIdx + 1} de ${allLessons.length}</span>
              <h3 style="font-size:1.08rem;font-weight:800;margin-top:0.25rem">${escapeHTML(activeLec.titulo)}</h3>
            </div>
            <button class="btn btn-sm btn-primary" id="btn-jump-materials" style="background:#065f46">
              <i class="ti ti-folder-down"></i> Material de Clase (${(activeLec.recursos || []).length})
            </button>
          </div>

          <div class="video-stage">
            ${activeLec.esEnVivo
              ? `
                <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;padding:2rem;text-align:center">
                  <i class="ti ti-brand-zoom" style="font-size:3.5rem;color:#38bdf8;margin-bottom:0.5rem"></i>
                  <h4 style="font-size:1.25rem;font-weight:800">Sesión Sincrónica en Vivo vía Zoom</h4>
                  <p style="color:#94a3b8;font-size:0.86rem;margin:0.35rem 0 1rem">Duración estimada: ${escapeHTML(activeLec.duracion || '2h 00m')}${activeLec.fechaProgramada ? ` • Programada: ${formatHumanDate(activeLec.fechaProgramada)}` : ''}</p>
                  <a href="${escapeHTML(safeZoomUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-lime"><i class="ti ti-external-link"></i> Ingresar a Sala Zoom</a>
                </div>
              `
              : safeVideoUrl
                ? `<iframe src="${escapeHTML(safeVideoUrl)}" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`
                : `
                  <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#94a3b8;padding:2rem;text-align:center">
                    <i class="ti ti-video-off" style="font-size:3rem;margin-bottom:0.5rem"></i>
                    <h4 style="font-size:1.05rem;font-weight:800;color:#e2e8f0">Grabación en procesamiento</h4>
                    <p style="font-size:0.82rem">El material de lectura y las evaluaciones están disponibles en las pestañas inferiores.</p>
                  </div>
                `
            }
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.65rem;flex-wrap:wrap;margin-top:0.85rem">
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
              <button class="btn btn-sm btn-secondary" id="btn-lec-prev" ${activeLecIdx === 0 ? 'disabled' : ''}><i class="ti ti-chevron-left"></i> Anterior</button>
              <button class="btn btn-sm btn-secondary" id="btn-lec-next" ${activeLecIdx >= allLessons.length - 1 ? 'disabled' : ''}>Siguiente <i class="ti ti-chevron-right"></i></button>
            </div>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
              <button class="btn btn-sm ${isCompleted ? 'btn-secondary' : 'btn-primary'}" id="btn-lec-complete">
                <i class="ti ${isCompleted ? 'ti-circle-check-filled' : 'ti-check'}"></i>
                ${isCompleted ? 'Clase Completada ✓' : 'Marcar como vista'}
              </button>
              ${activeLecIdx < allLessons.length - 1 && !isCompleted ? `
                <button class="btn btn-sm btn-lime" id="btn-lec-complete-next"><i class="ti ti-player-track-next"></i> Completar y Siguiente</button>
              ` : ''}
            </div>
          </div>
          <button type="button" id="btn-mobile-syllabus-jump" class="btn btn-sm btn-secondary mobile-syllabus-jump"><i class="ti ti-list"></i> Ver Temario (${prog.pct}%)</button>
        ` : `<div class="card" style="margin-bottom:1rem;color:var(--text-muted)">Este programa aún no tiene clases publicadas.</div>`}

        <div class="subtabs-bar" id="cls-subtabs">
          ${[
            { id: 'about', label: 'Sobre el curso' },
            ...(allowExams ? [{ id: 'evals', label: 'Evaluaciones' }] : []),
            { id: 'materials', label: 'Materiales' },
            { id: 'submissions', label: 'Entregas' },
            ...(allowAI ? [{ id: 'tutor', label: 'Tutor IA & Flashcards' }] : []),
            { id: 'cert', label: 'Certificación' },
            { id: 'comments', label: 'Comentarios' },
            { id: 'notes', label: 'Mis Apuntes' }
          ].map(t => `<button class="subtab-btn ${appState.classroomTab === t.id ? 'active' : ''}" data-cls-tab="${t.id}">${t.label}</button>`).join('')}
        </div>

        <div class="card" id="cls-tab-panel"></div>
      </div>

      <aside class="syllabus-panel" id="cls-syllabus">
        <div style="font-weight:800;font-size:0.92rem;margin-bottom:0.45rem">Contenido del curso</div>
        <div style="display:flex;justify-content:space-between;font-size:0.76rem;font-weight:700;margin-bottom:0.35rem">
          <span style="color:var(--text-muted)">Tu progreso</span>
          <span style="color:var(--primary)">${prog.pct}%</span>
        </div>
        <div class="progress-track" style="margin-bottom:1rem"><div class="progress-fill" style="width:${prog.pct}%"></div></div>

        ${(course.modulos || []).map(mod => {
          const ev = mod.evaluacion;
          const evScore = ev ? enr.evals?.[ev.id] : null;
          const isCollapsed = Boolean(appState.collapsedModules?.[mod.id]);
          return `
            <div class="week-box">
              <button type="button" class="week-header" data-toggle-week="${escapeHTML(mod.id)}">
                <span>${escapeHTML((mod.titulo || '').split(':')[0])}</span>
                <i class="ti ti-chevron-down" style="transition:transform 0.18s;${isCollapsed ? 'transform:rotate(-90deg);' : ''}"></i>
              </button>
              <div class="week-body" id="week-body-${escapeHTML(mod.id)}" style="${isCollapsed ? 'display:none' : 'display:block'}">
                ${(mod.lecciones || []).map(l => {
                  const done = Boolean(enr.lecCompleted?.[l.id]);
                  const act = activeLec && activeLec.id === l.id && appState.classroomTab !== 'evals';
                  return `
                    <div class="week-item ${act ? 'active' : ''}" data-pick-lec="${escapeHTML(l.id)}">
                      <i class="ti ${done ? 'ti-circle-check-filled' : 'ti-player-play'}" style="color:${done ? 'var(--primary)' : 'var(--text-muted)'};margin-top:2px"></i>
                      <span style="line-height:1.3">${escapeHTML(l.titulo)}</span>
                    </div>
                  `;
                }).join('')}
                ${ev && allowExams ? `
                  <div class="week-item ${appState.activeEvalId === ev.id && appState.classroomTab === 'evals' ? 'active' : ''}" data-pick-eval="${escapeHTML(ev.id)}" style="background:var(--bg-page)">
                    <i class="ti ${evScore?.passed ? 'ti-circle-check-filled' : 'ti-clipboard-text'}" style="color:${evScore?.passed ? 'var(--primary)' : 'var(--warning)'};margin-top:2px"></i>
                    <div style="flex:1">
                      <div style="font-weight:700">${escapeHTML((ev.titulo || '').split('—')[0])}</div>
                      <div style="font-size:0.7rem;color:var(--text-muted);display:flex;justify-content:space-between">
                        <span>☆ Nota: ${evScore?.bestScore !== undefined && evScore?.bestScore !== null ? `${evScore.bestScore}/20` : 'Pendiente'}</span>
                        <span>Cierre: ${escapeHTML((ev.cierre || '').split(',')[0])}</span>
                      </div>
                    </div>
                  </div>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}

        <button class="btn ${certObj ? 'btn-primary' : 'btn-secondary'}" id="btn-sidebar-cert" style="width:100%;margin-top:0.5rem">
          <i class="ti ti-certificate"></i> Mi Certificado
        </button>
      </aside>
    </div>
  `;

  const switchTabPartial = (nextTab) => {
    clearExamWatchers();
    appState.classroomTab = nextTab;
    root.querySelectorAll('[data-cls-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-cls-tab') === nextTab);
    });
    const freshCourse = (appState.db?.courses || []).find(c => c.id === course.id) || course;
    const freshEnr = appState.db?.enrollments?.[user.email]?.[course.id] || enr;
    const freshCert = freshEnr.certificateCode ? appState.db.certificates?.[freshEnr.certificateCode] : certObj;
    const panel = document.getElementById('cls-tab-panel');
    if (panel) {
      renderClassroomTabPanel(panel, freshCourse, activeLec, freshEnr, freshCert, root, allowExams, allowAI);
    }
  };

  document.getElementById('btn-cls-back').onclick = () => navigateTo('my-courses');
  document.getElementById('btn-mobile-syllabus-jump')?.addEventListener('click', () => {
    document.getElementById('cls-syllabus')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  const btnJumpMat = document.getElementById('btn-jump-materials');
  if (btnJumpMat) btnJumpMat.onclick = () => {
    switchTabPartial('materials');
    document.getElementById('cls-subtabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const btnPrev = document.getElementById('btn-lec-prev');
  if (btnPrev) btnPrev.onclick = () => {
    if (activeLecIdx > 0) {
      appState.activeLessonId = allLessons[activeLecIdx - 1].id;
      if (appState.classroomTab === 'evals') appState.classroomTab = 'about';
      syncHashFromState();
      renderClassroomProView(root);
    }
  };
  const btnNext = document.getElementById('btn-lec-next');
  if (btnNext) btnNext.onclick = () => {
    if (activeLecIdx < allLessons.length - 1) {
      appState.activeLessonId = allLessons[activeLecIdx + 1].id;
      if (appState.classroomTab === 'evals') appState.classroomTab = 'about';
      syncHashFromState();
      renderClassroomProView(root);
    }
  };

  const btnComp = document.getElementById('btn-lec-complete');
  if (btnComp && activeLec) {
    btnComp.onclick = async () => {
      try {
        const r = await apiAction('student.toggleLesson', { courseId: course.id, lessonId: activeLec.id });
        if (r.certificateCode) showToast(`¡Felicitaciones! Se emitió tu certificado ${r.certificateCode}`);
        renderClassroomProView(root);
      } catch (_) {}
    };
  }
  const btnCompNext = document.getElementById('btn-lec-complete-next');
  if (btnCompNext && activeLec && activeLecIdx < allLessons.length - 1) {
    btnCompNext.onclick = async () => {
      try {
        const r = await apiAction('student.toggleLesson', { courseId: course.id, lessonId: activeLec.id });
        if (r.certificateCode) showToast(`¡Felicitaciones! Se emitió tu certificado ${r.certificateCode}`);
        appState.activeLessonId = allLessons[activeLecIdx + 1].id;
        syncHashFromState();
        renderClassroomProView(root);
      } catch (_) {}
    };
  }

  root.querySelectorAll('[data-toggle-week]').forEach(btn => {
    btn.onclick = () => {
      const mId = btn.getAttribute('data-toggle-week');
      const wb = document.getElementById(`week-body-${mId}`);
      const icon = btn.querySelector('.ti-chevron-down');
      const nextHidden = wb && wb.style.display !== 'none';
      if (wb) wb.style.display = nextHidden ? 'none' : 'block';
      appState.collapsedModules = appState.collapsedModules || {};
      appState.collapsedModules[mId] = nextHidden;
      if (icon) icon.style.transform = nextHidden ? 'rotate(-90deg)' : '';
    };
  });
  root.querySelectorAll('[data-cls-tab]').forEach(b => {
    b.onclick = () => switchTabPartial(b.getAttribute('data-cls-tab'));
  });
  root.querySelectorAll('[data-pick-lec]').forEach(el => {
    el.onclick = () => {
      appState.activeLessonId = el.getAttribute('data-pick-lec');
      if (appState.classroomTab === 'evals') appState.classroomTab = 'about';
      syncHashFromState();
      renderClassroomProView(root);
    };
  });
  root.querySelectorAll('[data-pick-eval]').forEach(el => {
    el.onclick = () => {
      appState.activeEvalId = el.getAttribute('data-pick-eval');
      switchTabPartial('evals');
    };
  });
  document.getElementById('btn-sidebar-cert').onclick = () => switchTabPartial('cert');

  renderClassroomTabPanel(document.getElementById('cls-tab-panel'), course, activeLec, enr, certObj, root, allowExams, allowAI);
}

function renderClassroomTabPanel(panel, course, activeLec, enr, certObj, root, allowExams, allowAI = false) {
  const tab = appState.classroomTab;

  if (tab === 'about') {
    panel.innerHTML = `
      <h4 style="font-weight:800;margin-bottom:0.4rem">Descripción del curso</h4>
      <p style="color:var(--text-secondary);margin-bottom:1.2rem">${escapeHTML(course.descripcion)}</p>
      ${activeLec ? `
        <div style="border-left:3px solid var(--primary);padding-left:0.9rem">
          <h4 style="font-weight:800;margin-bottom:0.3rem">Contenido de esta lección</h4>
          <p style="color:var(--text-secondary)">${escapeHTML(activeLec.contenido)}</p>
        </div>
      ` : ''}
    `;
    return;
  }

  if (tab === 'materials') {
    const activeRecs = (activeLec?.recursos || []).map(r => ({ ...r, leccion: activeLec.titulo }));
    const allRecs = (course.modulos || []).flatMap(m => (m.lecciones || []).flatMap(l => (l.recursos || []).map(r => ({ ...r, leccion: l.titulo }))));
    const renderMatRow = (r) => {
      const safeHref = sanitizeUrl(r.url, { allowData: true });
      const isData = safeHref.startsWith('data:');
      if (!safeHref) {
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:0.8rem 1rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page);opacity:0.75">
            <div>
              <div style="font-weight:800;font-size:0.86rem">${escapeHTML(r.nombre)}</div>
              <div style="font-size:0.74rem;color:var(--text-muted)">${escapeHTML(r.leccion)} • Enlace pendiente</div>
            </div>
            <span class="badge-pill badge-info">Próximamente</span>
          </div>
        `;
      }
      return `
        <a href="${escapeHTML(safeHref)}" ${isData ? `download="${escapeHTML(r.nombre)}"` : 'target="_blank" rel="noopener noreferrer"'} style="display:flex;align-items:center;justify-content:space-between;padding:0.8rem 1rem;border:1px solid var(--border);border-radius:10px;text-decoration:none;color:var(--text-main);background:var(--bg-page)">
          <div>
            <div style="font-weight:800;font-size:0.86rem">${escapeHTML(r.nombre)}</div>
            <div style="font-size:0.74rem;color:var(--text-muted)">${escapeHTML(r.leccion)} • Formato ${escapeHTML((r.tipo || 'PDF').toUpperCase())}</div>
          </div>
          <span class="btn btn-sm btn-secondary"><i class="ti ti-download"></i> ${isData ? 'Descargar' : 'Abrir'}</span>
        </a>
      `;
    };
    panel.innerHTML = `
      ${activeRecs.length > 0 ? `
        <h4 style="font-weight:800;margin-bottom:0.65rem"><i class="ti ti-folder-check"></i> Materiales de esta Sesión (${activeRecs.length})</h4>
        <div style="display:flex;flex-direction:column;gap:0.55rem;margin-bottom:1.25rem">
          ${activeRecs.map(renderMatRow).join('')}
        </div>
      ` : ''}
      <h4 style="font-weight:800;margin-bottom:0.75rem"><i class="ti ti-files"></i> Todos los Materiales del Programa (${allRecs.length})</h4>
      ${allRecs.length === 0 ? `<p style="color:var(--text-muted)">Los materiales de esta sesión se publicarán próximamente.</p>` : `
        <div style="display:flex;flex-direction:column;gap:0.6rem">
          ${allRecs.map(renderMatRow).join('')}
        </div>
      `}
    `;
    return;
  }

  if (tab === 'submissions') {
    const email = appState.user?.email || '';
    const mySubs = (appState.db?.submissions || []).filter(s => s.courseId === course.id && s.studentEmail === email);
    const lessons = (course.modulos || []).flatMap(m => m.lecciones || []);
    let attachedFile = null;

    panel.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:1.15rem">
        <div>
          <h4 style="font-weight:900;margin-bottom:0.35rem"><i class="ti ti-file-upload"></i> Enviar Trabajo Práctico / Taller</h4>
          <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.75rem">Sube un archivo local (máx. 1.5 MB) o pega un enlace Drive/URL para revisión y calificación docente.</p>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Lección / Actividad</label>
              <select class="form-control" id="sub-lesson">
                ${lessons.map(l => `<option value="${escapeHTML(l.id)}" ${activeLec?.id === l.id ? 'selected' : ''}>${escapeHTML(l.titulo)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Adjuntar Archivo Local (Opcional, máx. 1.5 MB)</label>
              <label class="btn btn-sm btn-secondary" style="cursor:pointer;width:100%"><i class="ti ti-upload"></i> Seleccionar Archivo Local<input type="file" id="sub-file-input" style="display:none"></label>
              <div id="sub-file-chip-wrap" style="margin-top:0.4rem"></div>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Nombre del Entregable *</label>
              <input type="text" class="form-control" id="sub-name" placeholder="Ej: Informe_IPERC_Equipo.xlsx">
            </div>
            <div class="form-group">
              <label>URL de Drive / OneDrive (si no adjuntaste archivo)</label>
              <input type="url" class="form-control" id="sub-url" placeholder="https://drive.google.com/...">
            </div>
          </div>
          <div class="form-group">
            <label>Notas / Comentario para el Docente</label>
            <textarea class="form-control" id="sub-notes" rows="2" placeholder="Describe brevemente tu trabajo o área evaluada..."></textarea>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-sub-send"><i class="ti ti-send"></i> Enviar Entrega a Revisión</button>
        </div>

        <div style="border-top:1px solid var(--border);padding-top:1rem">
          <h4 style="font-weight:800;margin-bottom:0.65rem">Historial de Entregas en este Curso (${mySubs.length})</h4>
          ${mySubs.length === 0 ? `<p style="font-size:0.82rem;color:var(--text-muted)">Aún no has enviado trabajos prácticos en este curso.</p>` : `
            <div style="display:flex;flex-direction:column;gap:0.55rem">
              ${mySubs.map(s => {
                const safeSubUrl = sanitizeUrl(s.fileUrl, { allowData: true });
                const isData = safeSubUrl.startsWith('data:');
                const graded = s.status === 'calificado' || s.status === 'graded';
                return `
                  <div style="padding:0.85rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page)">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.3rem">
                      <strong style="font-size:0.86rem">${escapeHTML(s.fileName)}</strong>
                      <span class="badge-pill ${graded ? 'badge-ok' : 'badge-warn'}">${graded ? `Calificado: ${s.grade}/20` : 'Pendiente de revisión'}</span>
                    </div>
                    <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:0.35rem">${escapeHTML(s.lessonTitle || '')} • Enviado: ${escapeHTML(s.submittedAt)}</div>
                    ${s.notes ? `<div style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:0.35rem">${escapeHTML(s.notes)}</div>` : ''}
                    ${graded && s.teacherFeedback ? `<div style="padding:0.55rem 0.75rem;border-left:3px solid var(--primary);background:var(--bg-surface);border-radius:6px;font-size:0.79rem;margin-bottom:0.35rem"><strong>Feedback Docente:</strong> ${escapeHTML(s.teacherFeedback)}</div>` : ''}
                    ${safeSubUrl ? `<a href="${escapeHTML(safeSubUrl)}" ${isData ? `download="${escapeHTML(s.fileName)}"` : 'target="_blank" rel="noopener noreferrer"'} class="btn btn-sm btn-secondary"><i class="ti ti-external-link"></i> Ver / Descargar Archivo</a>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </div>
    `;

    const renderFileChip = () => {
      const wrap = document.getElementById('sub-file-chip-wrap');
      if (!wrap) return;
      wrap.innerHTML = attachedFile
        ? `<div class="file-chip"><i class="ti ti-paperclip"></i><span>${escapeHTML(attachedFile.name)} (${attachedFile.sizeLabel})</span><button type="button" id="btn-rm-sub-chip" title="Quitar archivo">×</button></div>`
        : '';
      document.getElementById('btn-rm-sub-chip')?.addEventListener('click', () => {
        attachedFile = null;
        document.getElementById('sub-file-input').value = '';
        renderFileChip();
      });
    };

    document.getElementById('sub-file-input').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      if (f.size > 1.5 * 1024 * 1024) {
        showToast('El archivo excede 1.5 MB; usa enlace Drive/URL.', 'error');
        return;
      }
      try {
        const up = await uploadFileToStorageOrLocal('submissions', `${course.id}/${Date.now()}_${f.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`, f);
        attachedFile = {
          name: f.name,
          dataUrl: up.url || '',
          sizeLabel: `${Math.max(1, Math.round(f.size / 1024))} KB`
        };
        if (!document.getElementById('sub-name').value.trim()) {
          document.getElementById('sub-name').value = f.name;
        }
        renderFileChip();
        showToast(`Archivo "${f.name}" adjuntado.`);
      } catch (err) {
        showToast(err?.message || 'No se pudo adjuntar el archivo.', 'error');
      }
    };
    document.getElementById('btn-sub-send').onclick = async () => {
      const btn = document.getElementById('btn-sub-send');
      const finalUrl = attachedFile?.dataUrl || document.getElementById('sub-url').value.trim();
      btn.disabled = true;
      btn.innerHTML = `<i class="ti ti-loader"></i> Enviando...`;
      try {
        await apiAction('student.submitAssignment', {
          courseId: course.id,
          lessonId: document.getElementById('sub-lesson').value,
          fileName: document.getElementById('sub-name').value,
          fileUrl: finalUrl,
          notes: document.getElementById('sub-notes').value
        });
        showToast('Trabajo enviado correctamente para revisión docente.');
        renderClassroomTabPanel(panel, course, activeLec, enr, certObj, root, allowExams, allowAI);
      } catch (_) {
        btn.disabled = false;
        btn.innerHTML = `<i class="ti ti-send"></i> Enviar Entrega a Revisión`;
      }
    };
    return;
  }

  if (tab === 'tutor') {
    if (!allowAI) {
      panel.innerHTML = `<p style="color:var(--text-muted)">Las herramientas de Inteligencia Artificial se encuentran desactivadas para tu cuenta. El Administrador Master puede habilitarlas cuando lo solicites.</p>`;
      return;
    }
    const kitKey = `${course.id}:${activeLec?.id || 'course'}`;
    const storedKit = (activeLec?.flashcards?.length || activeLec?.studyNotes)
      ? { studyNotes: activeLec.studyNotes, flashcards: activeLec.flashcards || [], source: 'curso' }
      : generatedStudyKits[kitKey] || null;
    if (!classroomChatHistory[kitKey]) {
      classroomChatHistory[kitKey] = [
        { role: 'ai', text: `Hola ${(appState.user?.nombre || 'Alumno')}, soy tu Tutor IA para "${activeLec?.titulo || course.titulo}". Pregúntame sobre normativa, casos prácticos o criterios de evaluación.`, source: 'tutor' }
      ];
    }
    const msgs = classroomChatHistory[kitKey];

    const formatChatText = (raw) => escapeHTML(raw)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

    panel.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:1.25rem">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.65rem;flex-wrap:wrap">
            <h4 style="font-weight:900"><i class="ti ti-cards"></i> Guía de Estudio & Flashcards Activas</h4>
            <button class="btn btn-sm btn-secondary" id="btn-gen-study-kit"><i class="ti ti-sparkles"></i> ${storedKit ? 'Regenerar con IA' : 'Generar Kit IA'}</button>
          </div>
          ${storedKit ? `
            <div style="padding:0.85rem 1rem;border-radius:10px;background:var(--primary-soft);margin-bottom:0.8rem;font-size:0.83rem;color:var(--text-main);line-height:1.55">
              <strong style="display:block;margin-bottom:0.25rem;color:var(--primary)">Síntesis Clave de la Lección:</strong>
              ${escapeHTML(storedKit.studyNotes)}
            </div>
            <div style="display:flex;flex-direction:column;gap:0.55rem">
              ${(storedKit.flashcards || []).map((fc, i) => `
                <div class="flashcard-box" data-fc-idx="${i}" style="padding:0.85rem 1rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page);cursor:pointer">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap">
                    <strong style="font-size:0.85rem;flex:1;min-width:200px">${i + 1}. ${escapeHTML(fc.front)}</strong>
                    <span class="badge-pill badge-info" style="white-space:nowrap">Ver respuesta</span>
                  </div>
                  <div class="fc-back" style="display:none;margin-top:0.55rem;padding-top:0.55rem;border-top:1px dashed var(--border);font-size:0.82rem;color:var(--primary);font-weight:700">${escapeHTML(fc.back)}</div>
                </div>
              `).join('')}
            </div>
          ` : `<div style="padding:1rem;border:1px dashed var(--border);border-radius:10px;color:var(--text-muted);font-size:0.82rem">Presiona "Generar Kit IA" para sintetizar esta clase y obtener tarjetas de repaso activo.</div>`}
        </div>

        <div style="border:1px solid var(--border);border-radius:12px;padding:1rem;background:var(--bg-page)">
          <h4 style="font-weight:900;margin-bottom:0.55rem"><i class="ti ti-sparkles"></i> Tutor IA Contextual de la Clase</h4>
          <div id="tutor-chat-log" style="display:flex;flex-direction:column;gap:0.55rem;max-height:280px;overflow-y:auto;margin-bottom:0.75rem;padding-right:0.25rem">
            ${msgs.map(m => `
              <div style="padding:0.7rem 0.9rem;border-radius:10px;font-size:0.82rem;line-height:1.5;${m.role === 'user' ? 'background:var(--primary);color:#fff;align-self:flex-end;max-width:85%' : 'background:var(--bg-surface);border:1px solid var(--border);color:var(--text-main);max-width:92%'}">
                <div style="white-space:pre-line">${formatChatText(m.text)}</div>
              </div>
            `).join('')}
          </div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.6rem">
            ${['¿Qué entra en la evaluación?', 'Resume las normas clave', 'Dame un caso práctico'].map(q => `<button type="button" class="btn btn-sm btn-secondary tutor-quick" data-tq="${escapeHTML(q)}" style="font-size:0.74rem">${escapeHTML(q)}</button>`).join('')}
          </div>
          <div style="display:flex;gap:0.5rem">
            <input type="text" class="form-control" id="tutor-chat-input" placeholder="Consulta al Tutor IA sobre esta sesión y presiona Enter...">
            <button type="button" class="btn btn-primary btn-sm" id="btn-tutor-send" title="Enviar consulta"><i class="ti ti-send"></i></button>
          </div>
        </div>
      </div>
    `;

    const chatLogEl = document.getElementById('tutor-chat-log');
    if (chatLogEl) chatLogEl.scrollTop = chatLogEl.scrollHeight;

    panel.querySelectorAll('.flashcard-box').forEach(box => {
      box.onclick = () => {
        const back = box.querySelector('.fc-back');
        const pill = box.querySelector('.badge-pill');
        if (back) {
          const opening = back.style.display === 'none';
          back.style.display = opening ? 'block' : 'none';
          if (pill) pill.textContent = opening ? 'Ocultar respuesta' : 'Ver respuesta';
        }
      };
    });
    document.getElementById('btn-gen-study-kit').onclick = async () => {
      const btn = document.getElementById('btn-gen-study-kit');
      btn.disabled = true;
      btn.innerHTML = `<i class="ti ti-loader"></i> Generando...`;
      generatedStudyKits[kitKey] = await generateLessonStudyKitAI({
        courseTitle: course.titulo,
        lessonTitle: activeLec?.titulo || course.titulo,
        lessonContent: activeLec?.contenido || course.descripcion
      });
      if (activeLec) {
        activeLec.studyNotes = generatedStudyKits[kitKey].studyNotes;
        activeLec.flashcards = generatedStudyKits[kitKey].flashcards;
      }
      renderClassroomTabPanel(panel, course, activeLec, enr, certObj, root, allowExams, allowAI);
    };
    const sendTutorPrompt = async (txt) => {
      const question = (txt || document.getElementById('tutor-chat-input').value).trim();
      if (!question) return;
      const sendBtn = document.getElementById('btn-tutor-send');
      sendBtn.disabled = true;
      classroomChatHistory[kitKey].push({ role: 'user', text: question });
      document.getElementById('tutor-chat-input').value = '';
      const reply = await askClassroomTutorAI({
        courseTitle: course.titulo,
        lessonTitle: activeLec?.titulo || '',
        lessonContent: activeLec?.contenido || course.descripcion,
        userQuestion: question
      });
      classroomChatHistory[kitKey].push({ role: 'ai', text: reply.answer, source: reply.source });
      renderClassroomTabPanel(panel, course, activeLec, enr, certObj, root, allowExams, allowAI);
    };
    document.getElementById('btn-tutor-send').onclick = () => sendTutorPrompt();
    document.getElementById('tutor-chat-input').onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendTutorPrompt();
      }
    };
    panel.querySelectorAll('.tutor-quick').forEach(b => {
      b.onclick = () => sendTutorPrompt(b.getAttribute('data-tq'));
    });
    return;
  }

  if (tab === 'cert') {
    if (certObj && certObj.estado === 'revocado') {
      panel.innerHTML = `
        <div class="card" style="border-left:4px solid var(--danger);background:var(--danger-soft)">
          <h4 style="color:var(--danger);font-weight:800"><i class="ti ti-ban"></i> Certificado Revocado (${escapeHTML(certObj.code)})</h4>
          <p style="font-size:0.84rem;color:var(--text-secondary);margin-top:0.3rem">Este certificado fue suspendido por el Administrador Master durante auditoría. Contacta con soporte académico para mayor detalle.</p>
        </div>
      `;
      return;
    }
    if (certObj && certObj.estado === 'vigente') {
      const val = getCertValidity(certObj);
      const myRev = (appState.db?.reviews || []).find(r => r.courseId === course.id && r.email === appState.user?.email);
      let draftRating = myRev ? Number(myRev.rating) : 5;
      panel.innerHTML = `
        <div style="border:2px solid #10b981;border-radius:14px;padding:1.35rem;background:var(--primary-soft);margin-bottom:1.15rem">
          <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:0.85rem;margin-bottom:1rem;border-bottom:1px solid rgba(5,150,105,0.2)">
            <div>
              <div style="font-weight:800;font-size:0.92rem">Tu Certificado Oficial</div>
              <div style="font-size:0.76rem;color:var(--text-secondary)">Certificado de finalización acreditado obtenido${certObj.fechaVencimiento ? ` • Válido hasta: ${escapeHTML(certObj.fechaVencimiento)}` : ''}</div>
            </div>
            <span class="badge-pill ${val.badgeClass}">${escapeHTML(val.label)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:1.15rem;flex-wrap:wrap">
            <div style="width:58px;height:58px;border-radius:14px;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.85rem;flex-shrink:0">
              <i class="ti ti-award"></i>
            </div>
            <div style="flex:1">
              <div style="font-weight:900;color:var(--primary);font-size:0.98rem">¡Felicidades! — ${escapeHTML(certObj.acreditacion)}</div>
              <div style="font-size:0.83rem;color:var(--text-secondary)">${escapeHTML(certObj.estudiante)} (DNI: ${escapeHTML(certObj.dni)}) — Emitido el ${escapeHTML(certObj.fecha)} (${certObj.horas} horas)</div>
              <div style="font-family:monospace;font-size:0.78rem;font-weight:800;color:var(--primary);margin-top:0.25rem">${escapeHTML(certObj.code)}</div>
              <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.65rem">
                <button class="btn btn-sm btn-primary" id="btn-cls-dl-cert"><i class="ti ti-download"></i> Descargar PDF (con QR)</button>
                <button class="btn btn-sm btn-secondary" id="btn-cls-share-cert"><i class="ti ti-link"></i> Copiar enlace de verificación</button>
              </div>
            </div>
          </div>
        </div>

        <div style="padding:1rem;border:1px solid var(--border);border-radius:12px;background:var(--bg-page)">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.55rem">
            <h4 style="font-weight:800;font-size:0.92rem"><i class="ti ti-star"></i> Califica este Programa (Encuesta NPS)</h4>
            ${myRev ? `<span class="badge-pill badge-ok">Tu valoración: ${myRev.rating}/5 ★</span>` : ''}
          </div>
          <div style="display:flex;gap:0.35rem;margin-bottom:0.65rem" id="nps-stars-row">
            ${[1, 2, 3, 4, 5].map(st => `<button type="button" class="btn btn-sm ${st <= draftRating ? 'btn-primary' : 'btn-secondary'}" data-nps-star="${st}">${st} ★</button>`).join('')}
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            <input type="text" class="form-control" id="nps-comment" style="flex:1;min-width:220px" value="${escapeHTML(myRev?.comment || '')}" placeholder="Comparte brevemente tu experiencia con el curso y el docente...">
            <button type="button" class="btn btn-primary btn-sm" id="btn-nps-send"><i class="ti ti-send"></i> ${myRev ? 'Actualizar Valoración' : 'Enviar Valoración'}</button>
          </div>
        </div>
      `;
      document.getElementById('btn-cls-dl-cert').onclick = () => generateCertificatePDF(certObj);
      document.getElementById('btn-cls-share-cert')?.addEventListener('click', () => copyShareLink(`?verify=${encodeURIComponent(certObj.code)}`, 'Enlace de verificación'));
      panel.querySelectorAll('[data-nps-star]').forEach(b => {
        b.onclick = () => {
          draftRating = Number(b.getAttribute('data-nps-star'));
          panel.querySelectorAll('[data-nps-star]').forEach(sb => {
            const valN = Number(sb.getAttribute('data-nps-star'));
            sb.className = `btn btn-sm ${valN <= draftRating ? 'btn-primary' : 'btn-secondary'}`;
          });
        };
      });
      document.getElementById('btn-nps-send').onclick = async () => {
        try {
          await apiAction('student.submitReview', {
            courseId: course.id,
            rating: draftRating,
            comment: document.getElementById('nps-comment').value
          });
          showToast(`¡Gracias! Valoración de ${draftRating}/5 ★ registrada.`);
          renderClassroomTabPanel(panel, course, activeLec, enr, certObj, root, allowExams, allowAI);
        } catch (_) {}
      };
    } else {
      const evals = (course.modulos || []).map(m => m.evaluacion).filter(Boolean);
      panel.innerHTML = `
        <h4 style="font-weight:800;margin-bottom:0.5rem"><i class="ti ti-certificate"></i> Requisitos para emitir tu Certificado (${course.horas || 120} horas)</h4>
        <p style="font-size:0.84rem;color:var(--text-secondary);margin-bottom:1rem">Aprueba las evaluaciones del curso con nota mínima de 12/20 para desbloquear automáticamente tu certificado oficial con tu DNI.</p>
        <div style="display:flex;flex-direction:column;gap:0.5rem">
          ${evals.length > 0 ? evals.map(ev => {
            const st = enr.evals?.[ev.id];
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:0.7rem 0.9rem;background:var(--bg-page);border:1px solid var(--border);border-radius:9px">
                <span style="font-weight:700;font-size:0.84rem">${escapeHTML(ev.titulo)}</span>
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
    if (!allowExams) {
      panel.innerHTML = `<p style="color:var(--text-muted)">Las evaluaciones han sido deshabilitadas para tu empresa.</p>`;
      return;
    }
    const evals = (course.modulos || []).map(m => m.evaluacion).filter(Boolean);
    const selectedEval = evals.find(e => e.id === appState.activeEvalId) || evals[0];
    if (!selectedEval) {
      panel.innerHTML = `<p style="color:var(--text-muted)">Este curso se evalúa por asistencia y completitud de clases.</p>`;
      return;
    }
    appState.activeEvalId = selectedEval.id;
    const evState = enr.evals?.[selectedEval.id] || { attempts: 0, bestScore: null, passed: false };
    const noAttemptsLeft = evState.attempts >= selectedEval.intentosMaximos;
    const durMin = Number(selectedEval.duracionMinutos || 25);
    const hashKey = (str) => {
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    };
    const rawQuestions = allowAI
      ? (selectedEval.preguntas || [])
      : (selectedEval.preguntas || []).filter(q => q.tipo !== 'abierta_llm');
    const baseQuestions = rawQuestions.length > 0 ? rawQuestions : (selectedEval.preguntas || []);
    const questions = selectedEval.mezclarPreguntas
      ? [...baseQuestions].sort((a, b) => {
          const seed = `${appState.user?.email || ''}:${selectedEval.id}:${evState.attempts}`;
          return hashKey(`${seed}:${a.id}`) - hashKey(`${seed}:${b.id}`);
        })
      : baseQuestions;
    const visibleFeedback = Array.isArray(evState.lastFeedback)
      ? (allowAI ? evState.lastFeedback : evState.lastFeedback.filter(fb => fb.tipo !== 'abierta_llm'))
      : [];

    const evalKey = `${course.id}:${selectedEval.id}`;
    const evalStarted = !noAttemptsLeft && startedEvalKey === evalKey;

    panel.innerHTML = `
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-bottom:1rem">
        ${evals.map(e => `<button class="btn btn-sm ${e.id === selectedEval.id ? 'btn-primary' : 'btn-secondary'}" data-switch-ev="${escapeHTML(e.id)}">${escapeHTML((e.titulo || '').split('—')[0])}</button>`).join('')}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.6rem;padding:0.85rem;background:var(--bg-subtle);border-radius:10px;margin-bottom:1rem">
        <div>
          <div style="font-weight:800;font-size:0.95rem">${escapeHTML(selectedEval.titulo)}</div>
          <div style="font-size:0.76rem;color:var(--text-muted)">Nota mínima: ${selectedEval.puntajeAprobacion}/20 • Intentos: ${evState.attempts}/${selectedEval.intentosMaximos} • Duración: ${durMin} min</div>
        </div>
        <div style="display:flex;gap:0.45rem;align-items:center;flex-wrap:wrap">
          ${evalStarted ? `
            <span class="badge-pill badge-info" id="eval-timer-badge"><i class="ti ti-clock"></i> ${durMin}:00</span>
            <span class="badge-pill badge-info" id="eval-proctor-badge" title="Cambios de pestaña detectados">Cambios pestaña: 0</span>
          ` : ''}
          <span class="badge-pill ${evState.passed ? 'badge-ok' : 'badge-warn'}">
            ${evState.bestScore !== null ? `Mejor Nota: ${evState.bestScore}/20` : 'Sin rendir'}
          </span>
        </div>
      </div>

      ${visibleFeedback.length > 0 ? `
        <div style="padding:0.95rem;border:1px solid var(--border);border-radius:12px;background:var(--bg-page);margin-bottom:1.1rem">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.65rem;flex-wrap:wrap;gap:0.5rem">
            <strong style="font-size:0.88rem"><i class="ti ti-report-analytics"></i> Retroalimentación del Último Intento</strong>
            <span style="font-size:0.75rem;color:var(--text-muted)">Cambios de pestaña registrados: ${evState.tabSwitches || 0}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:0.55rem">
            ${visibleFeedback.map((fb, fIdx) => `
              <div style="padding:0.65rem 0.85rem;border-radius:8px;border:1px solid var(--border);background:var(--bg-surface);font-size:0.8rem">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.25rem;flex-wrap:wrap">
                  <strong>Pregunta ${fIdx + 1} (${fb.tipo === 'abierta_llm' ? 'Caso Abierto LLM' : (fb.tipo === 'abierta_regular' ? 'Respuesta Abierta' : 'Opción Múltiple')})</strong>
                  <span class="badge-pill ${fb.passed ? 'badge-ok' : 'badge-err'}">${fb.score}/20 • ${escapeHTML(fb.source || 'eval')}</span>
                </div>
                ${fb.feedback ? `<div style="color:var(--text-secondary)">${escapeHTML(fb.feedback)}</div>` : ''}
                ${Array.isArray(fb.criteriaBreakdown) && fb.criteriaBreakdown.length > 0 ? `
                  <div style="margin-top:0.4rem;display:flex;flex-direction:column;gap:0.2rem">
                    ${fb.criteriaBreakdown.map(cb => `<div style="font-size:0.75rem;color:${cb.met ? 'var(--primary)' : 'var(--warning)'}">${cb.met ? '✓' : '•'} ${escapeHTML(cb.criterion)} — <em>${escapeHTML(cb.comment)}</em></div>`).join('')}
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${noAttemptsLeft ? `
        <div class="empty-state" style="padding:1.75rem 1.25rem">
          <i class="ti ti-lock" style="font-size:2rem;color:var(--text-muted)"></i>
          <h4 style="font-size:1rem;font-weight:800;margin:0.45rem 0 0.25rem">Intentos máximos alcanzados (${evState.attempts}/${selectedEval.intentosMaximos})</h4>
          <p style="font-size:0.82rem">Tu nota registrada es <strong>${evState.bestScore ?? 0}/20</strong>. Contacta con coordinación si requieres habilitación adicional.</p>
        </div>
      ` : !evalStarted ? `
        <div style="padding:1.35rem;border:1px solid var(--border);border-radius:12px;background:var(--bg-page);text-align:center">
          <i class="ti ti-clipboard-check" style="font-size:2.2rem;color:var(--primary)"></i>
          <h4 style="font-size:1.05rem;font-weight:900;margin:0.45rem 0 0.3rem">${evState.attempts > 0 ? '¿Listo para un nuevo intento?' : 'Evaluación lista para iniciar'}</h4>
          <p style="font-size:0.83rem;color:var(--text-secondary);max-width:480px;margin:0 auto 1rem">
            Dispones de <strong>${durMin} minutos</strong> y <strong>${questions.length} pregunta(s)</strong> (quedan <strong>${selectedEval.intentosMaximos - evState.attempts}</strong> intento(s)). El temporizador inicia al presionar el botón.
          </p>
          <button type="button" class="btn btn-primary" id="btn-start-eval"><i class="ti ti-player-play"></i> Iniciar Evaluación</button>
        </div>
      ` : `
      <form id="eval-quiz-form" style="display:flex;flex-direction:column;gap:1rem">
        ${questions.map((q, idx) => `
          <div style="padding:1rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page)">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.45rem">
              <span class="badge-pill ${q.tipo === 'abierta_llm' ? 'badge-warn' : 'badge-info'}">${q.tipo === 'abierta_llm' ? (allowAI ? 'Caso Abierto — Calificado por IA' : 'Pregunta Abierta de Análisis') : 'Opción Múltiple'}</span>
              ${q.bloom ? `<span class="badge-pill badge-ok">Bloom: ${escapeHTML(q.bloom)}</span>` : ''}
            </div>
            ${q.contextScenario ? `<div style="padding:0.55rem 0.75rem;border-left:3px solid var(--primary);background:var(--bg-surface);border-radius:6px;font-size:0.8rem;color:var(--text-secondary);margin-bottom:0.55rem"><strong>Caso Situacional:</strong> ${escapeHTML(q.contextScenario)}</div>` : ''}
            <div style="font-weight:800;margin-bottom:0.65rem">${idx + 1}. ${escapeHTML(q.texto)}</div>
            ${q.tipo === 'abierta_llm' ? `
              <textarea class="form-control" name="open_${escapeHTML(q.id)}" id="open_${escapeHTML(q.id)}" rows="4" required placeholder="Redacta tu análisis técnico, controles jerárquicos y sustento normativo..."></textarea>
              ${allowAI && Array.isArray(q.rubrica) && q.rubrica.length > 0 ? `
                <div style="font-size:0.74rem;color:var(--text-muted);margin-top:0.45rem">
                  <strong>Rúbrica LLM evaluada:</strong> ${q.rubrica.map(r => escapeHTML(r)).join(' • ')}
                </div>
              ` : ''}
            ` : `
              <div style="display:flex;flex-direction:column;gap:0.45rem">
                ${(q.opciones || []).map(op => `
                  <label style="display:flex;align-items:center;gap:0.6rem;padding:0.55rem 0.75rem;border:1px solid var(--border);border-radius:8px;background:var(--bg-surface);cursor:pointer">
                    <input type="radio" name="q_${escapeHTML(q.id)}" value="${escapeHTML(op.id)}" required>
                    <span>${escapeHTML(op.texto)}</span>
                  </label>
                `).join('')}
              </div>
            `}
          </div>
        `).join('')}
        <button type="submit" id="btn-eval-submit" class="btn btn-primary">
          <i class="ti ti-send"></i> ${allowAI ? 'Enviar Evaluación y Calificar con IA' : 'Enviar Evaluación y Calificar'}
        </button>
      </form>
      `}
    `;

    panel.querySelectorAll('[data-switch-ev]').forEach(b => {
      b.onclick = () => {
        clearExamWatchers();
        startedEvalKey = null;
        appState.activeEvalId = b.getAttribute('data-switch-ev');
        renderClassroomTabPanel(panel, course, activeLec, enr, certObj, root, allowExams, allowAI);
      };
    });

    const dlStorageKey = `eduforge_exam_dl_${evalKey}`;
    const btnStartEval = document.getElementById('btn-start-eval');
    if (btnStartEval) {
      btnStartEval.onclick = () => {
        startedEvalKey = evalKey;
        try { sessionStorage.setItem(dlStorageKey, String(Date.now() + durMin * 60 * 1000)); } catch {}
        renderClassroomTabPanel(panel, course, activeLec, enr, certObj, root, allowExams, allowAI);
      };
    }

    const quizForm = document.getElementById('eval-quiz-form');
    if (evalStarted && quizForm) {
      let deadlineTs = Date.now() + durMin * 60 * 1000;
      try {
        const storedDl = Number(sessionStorage.getItem(dlStorageKey) || 0);
        if (storedDl > Date.now()) deadlineTs = storedDl;
        else sessionStorage.setItem(dlStorageKey, String(deadlineTs));
      } catch {}
      let remainingSec = Math.max(1, Math.ceil((deadlineTs - Date.now()) / 1000));
      let tabSwitches = 0;
      const timerEl = document.getElementById('eval-timer-badge');
      const proctorEl = document.getElementById('eval-proctor-badge');

      const submitEvalNow = async () => {
        const submitBtn = document.getElementById('btn-eval-submit');
        if (!submitBtn || submitBtn.disabled) return;
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="ti ti-loader"></i> ${allowAI ? 'Calificando con Motor IA...' : 'Calificando evaluación...'}`;
        try {
          const answers = {};
          const openResults = {};
          for (const q of questions) {
            if (q.tipo === 'abierta_llm') {
              const txt = document.getElementById(`open_${q.id}`)?.value || '';
              answers[q.id] = txt;
              if (allowAI) {
                openResults[q.id] = await gradeOpenAnswerWithLLM({
                  questionText: q.texto,
                  contextScenario: q.contextScenario,
                  rubric: q.rubrica,
                  keywords: q.palabrasClave,
                  studentAnswer: txt,
                  courseTitle: course.titulo
                });
              }
            } else {
              const checked = panel.querySelector(`input[name="q_${q.id}"]:checked`);
              if (checked) answers[q.id] = checked.value;
            }
          }
          clearExamWatchers();
          startedEvalKey = null;
          try { sessionStorage.removeItem(dlStorageKey); } catch {}
          const hadCertBefore = Boolean(certObj);
          const res = await apiAction('student.submitEval', { courseId: course.id, evalId: selectedEval.id, answers, openResults, tabSwitches });
          showToast(`Obtuviste ${res.score}/20 (${res.passed ? 'APROBADO' : 'NO APROBADO'})`, res.passed ? 'success' : 'error');
          if (res.certificateCode && !hadCertBefore) {
            showToast(`¡Certificado Oficial ${res.certificateCode} emitido!`);
            appState.classroomTab = 'cert';
          }
          renderClassroomProView(root);
        } catch (_) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = `<i class="ti ti-send"></i> ${allowAI ? 'Enviar Evaluación y Calificar con IA' : 'Enviar Evaluación y Calificar'}`;
        }
      };

      activeExamTimer = setInterval(() => {
        remainingSec = Math.max(0, Math.ceil((deadlineTs - Date.now()) / 1000));
        const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
        const ss = String(remainingSec % 60).padStart(2, '0');
        if (timerEl) timerEl.innerHTML = `<i class="ti ti-clock"></i> ${mm}:${ss}`;
        if (remainingSec === 0) {
          clearExamWatchers();
          showToast('Tiempo agotado: enviando tus respuestas actuales...', 'error');
          submitEvalNow();
        }
      }, 1000);
      activeProctorHandler = () => {
        if (document.hidden) {
          tabSwitches += 1;
          if (proctorEl) proctorEl.textContent = `Cambios pestaña: ${tabSwitches}`;
        }
      };
      document.addEventListener('visibilitychange', activeProctorHandler);
      quizForm.onsubmit = (e) => { e.preventDefault(); submitEvalNow(); };
    }
    return;
  }

  if (tab === 'comments') {
    const list = (appState.db?.comments || []).filter(c => (!c.courseId || c.courseId === course.id) && c.leccionId === activeLec?.id);
    panel.innerHTML = `
      <div style="display:flex;gap:0.6rem;margin-bottom:1.1rem">
        <input type="text" class="form-control" id="cls-comment-input" placeholder="Escribe tu consulta académica sobre esta lección...">
        <button class="btn btn-primary" id="btn-cls-comment-send">Publicar</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:0.75rem">
        ${list.length === 0 ? `<p style="color:var(--text-muted);font-size:0.84rem">Sé el primero en realizar una consulta en esta clase.</p>` : list.map(cm => `
          <div style="padding:0.9rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page)">
            <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.3rem">
              <strong>${escapeHTML(cm.usuario.nombre)} ${escapeHTML(cm.usuario.apellido)}</strong>
              <span class="badge-pill badge-info">${escapeHTML(cm.usuario.rol)}</span>
            </div>
            <p style="font-size:0.85rem;color:var(--text-secondary)">${escapeHTML(cm.contenido)}</p>
            ${(cm.respuestas || []).map(r => `
              <div style="margin-top:0.6rem;margin-left:1rem;padding:0.6rem 0.8rem;border-left:3px solid var(--primary);background:var(--bg-surface);border-radius:6px;font-size:0.82rem">
                <strong>${escapeHTML(r.usuario.nombre)} ${escapeHTML(r.usuario.apellido)} (${escapeHTML(r.usuario.rol)}):</strong> ${escapeHTML(r.contenido)}
              </div>
            `).join('')}
          </div>
        `).join('')}
      </div>
    `;
    const sendComment = async () => {
      const val = document.getElementById('cls-comment-input').value.trim();
      if (!val || !activeLec) return;
      const sendBtn = document.getElementById('btn-cls-comment-send');
      sendBtn.disabled = true;
      try {
        await apiAction('comment.add', { courseId: course.id, leccionId: activeLec.id, contenido: val });
        renderClassroomTabPanel(panel, course, activeLec, enr, certObj, root, allowExams, allowAI);
      } catch (_) {
        sendBtn.disabled = false;
      }
    };
    document.getElementById('btn-cls-comment-send').onclick = sendComment;
    document.getElementById('cls-comment-input').onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendComment();
      }
    };
    return;
  }

  if (tab === 'notes') {
    if (!activeLec) {
      panel.innerHTML = `<p style="color:var(--text-muted)">Selecciona una clase para redactar tus apuntes.</p>`;
      return;
    }
    const savedNote = enr.notes?.[activeLec.id] || '';
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.4rem">
        <h4 style="font-weight:800"><i class="ti ti-notebook"></i> Mis Apuntes Privados (${escapeHTML(activeLec.titulo)})</h4>
        <span id="cls-note-state" style="font-size:0.75rem;color:var(--text-muted);font-weight:700">${savedNote ? 'Guardado' : ''}</span>
      </div>
      <textarea class="form-control" id="cls-note-text" rows="5" placeholder="Anota artículos legales, fórmulas o puntos clave de esta clase...">${escapeHTML(savedNote)}</textarea>
      <button class="btn btn-primary btn-sm" id="btn-save-note" style="margin-top:0.65rem"><i class="ti ti-device-floppy"></i> Guardar Apunte</button>
    `;
    const noteEl = document.getElementById('cls-note-text');
    const noteStateEl = document.getElementById('cls-note-state');
    noteEl.oninput = () => {
      if (noteStateEl) {
        noteStateEl.textContent = 'Cambios sin guardar';
        noteStateEl.style.color = 'var(--warning)';
      }
    };
    document.getElementById('btn-save-note').onclick = async () => {
      try {
        await apiAction('student.saveNote', { courseId: course.id, lessonId: activeLec.id, note: noteEl.value });
        if (noteStateEl) {
          noteStateEl.textContent = 'Guardado ✓';
          noteStateEl.style.color = 'var(--primary)';
        }
        showToast('Apunte guardado en tu cuaderno digital.');
      } catch (_) {}
    };
  }
}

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
                <td><strong>${escapeHTML(o.id)}</strong></td>
                <td>${escapeHTML((o.cursos || []).join(', '))}</td>
                <td><strong>${escapeHTML(o.moneda)} ${Number(o.total || 0).toFixed(2)}</strong></td>
                <td>${escapeHTML(o.cupon || '-')}</td>
                <td>${escapeHTML(o.metodo)}</td>
                <td><span class="badge-pill ${o.estado === 'COMPLETADO' ? 'badge-ok' : 'badge-warn'}">${escapeHTML(o.estado)}</span></td>
                <td>${escapeHTML(o.fecha)}</td>
                <td><button class="btn-icon" data-dl-inv="${escapeHTML(o.id)}" title="Descargar Comprobante PDF"><i class="ti ti-file-download"></i></button></td>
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

export function renderMyCertificatesView(root) {
  const email = appState.user.email;
  const officialCerts = Object.values(appState.db?.certificates || {}).filter(c => c.email === email);
  const externalCerts = appState.db?.externalCertificates?.[email] || [];
  const allowVault = !(appState.user.b2b && appState.user.b2b.habilitarBovedaExterna === false);

  const renderCertResultsHTML = (rawQ) => {
    const q = (rawQ || '').toLowerCase();
    const filteredOfficial = officialCerts.filter(c => `${c.curso} ${c.code}`.toLowerCase().includes(q));
    const filteredExternal = allowVault
      ? externalCerts.filter(ext => `${ext.titulo} ${ext.institucion} ${ext.archivo}`.toLowerCase().includes(q))
      : [];
    if (filteredOfficial.length === 0 && filteredExternal.length === 0) {
      return `
        <div class="empty-state" style="margin-bottom:2rem">
          <i class="ti ti-certificate-off" style="font-size:2.4rem;color:var(--text-muted)"></i>
          <h3 style="font-size:1.05rem;font-weight:800;color:var(--text-main);margin:0.5rem 0 0.25rem">${q ? 'Sin coincidencias en tus certificados' : 'Aún no tienes certificados emitidos'}</h3>
          <p style="font-size:0.84rem;margin-bottom:1rem">${q ? 'Ningún certificado oficial ni externo coincide con tu búsqueda actual.' : 'Completa y aprueba un programa para generar tu certificado oficial o sube un diploma externo a tu bóveda.'}</p>
          ${q ? `<button class="btn btn-primary btn-sm" id="btn-cert-reset"><i class="ti ti-refresh"></i> Limpiar búsqueda</button>` : ''}
        </div>
      `;
    }
    return `
      <div class="courses-grid" style="margin-bottom:2rem">
        ${filteredOfficial.map(cert => {
          const course = appState.db.courses.find(c => c.id === cert.cursoId);
          const val = getCertValidity(cert);
          return `
            <div class="course-card">
              <div class="course-thumb" style="height:130px;background-image:url('${escapeHTML(course?.miniatura || 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&q=80&w=700')}')">
                <div style="position:absolute;top:0.7rem;right:0.7rem">
                  <span class="badge-pill ${val.badgeClass}">${escapeHTML(val.label)}</span>
                </div>
              </div>
              <div class="course-card-body">
                <h3 style="font-size:0.96rem;font-weight:800">${escapeHTML(cert.curso)}</h3>
                <div class="course-card-meta"><span><i class="ti ti-calendar"></i> Emitido: ${escapeHTML(cert.fecha)}${cert.fechaVencimiento ? ` • Vence: ${escapeHTML(cert.fechaVencimiento)}` : ''}</span></div>
                <div class="course-card-meta"><span><i class="ti ti-clock"></i> ${cert.horas || 150} horas académicas • Nota: ${cert.nota}/20</span></div>
                <div style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-subtle);padding:0.45rem 0.65rem;border-radius:7px;margin-top:0.35rem;gap:0.35rem">
                  <code style="font-size:0.72rem;font-weight:800;color:var(--primary);overflow:hidden;text-overflow:ellipsis">${escapeHTML(cert.code)}</code>
                  <div style="display:flex;gap:0.25rem;flex-shrink:0">
                    <button class="btn-icon" style="width:26px;height:26px" data-copy-code="${escapeHTML(cert.code)}" title="Copiar código"><i class="ti ti-copy"></i></button>
                    <button class="btn-icon" style="width:26px;height:26px" data-share-cert="${escapeHTML(cert.code)}" title="Copiar enlace de verificación"><i class="ti ti-link"></i></button>
                  </div>
                </div>
                <div style="display:flex;gap:0.45rem;margin-top:0.65rem">
                  <button class="btn btn-primary" style="flex:1" data-dl-cert="${escapeHTML(cert.code)}" ${cert.estado === 'revocado' ? 'disabled' : ''}><i class="ti ti-download"></i> Descargar PDF</button>
                  <button class="btn-icon" data-verify-jump="${escapeHTML(cert.code)}" title="Verificar en Validador"><i class="ti ti-external-link"></i></button>
                </div>
              </div>
            </div>
          `;
        }).join('')}

        ${allowVault ? filteredExternal.map(ext => {
          const safeExtUrl = sanitizeUrl(ext.fileUrl || '', { allowData: true });
          return `
            <div class="course-card">
              <div class="course-card-body">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <span class="badge-pill badge-warn">Diploma Externo (Bóveda)</span>
                  <span style="font-size:0.75rem;color:var(--text-muted)">${ext.horas || 24} h</span>
                </div>
                <h3 style="font-size:0.98rem;font-weight:800;margin-top:0.3rem">${escapeHTML(ext.titulo)}</h3>
                <div class="course-card-meta"><span><i class="ti ti-building"></i> ${escapeHTML(ext.institucion)} • ${escapeHTML(ext.fecha)}</span></div>
                <div style="font-family:monospace;font-size:0.66rem;background:var(--bg-page);padding:0.45rem;border-radius:6px;border:1px solid var(--border);word-break:break-all">${escapeHTML(ext.hash)}</div>
                <div style="margin-top:auto;padding-top:0.6rem;display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
                  <span style="font-size:0.78rem;color:var(--primary);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><i class="ti ti-paperclip"></i> ${escapeHTML(ext.archivo)}</span>
                  ${safeExtUrl ? `<a class="btn btn-xs btn-secondary" href="${escapeHTML(safeExtUrl)}" download="${escapeHTML(ext.archivo || 'diploma_externo.pdf')}"><i class="ti ti-download"></i></a>` : ''}
                </div>
              </div>
            </div>
          `;
        }).join('') : ''}
      </div>
    `;
  };

  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1.25rem">
      <div>
        <h2 style="font-size:1.45rem;font-weight:900">Mis <span style="color:var(--primary)">Certificados & Bóveda Profesional</span></h2>
        <p style="font-size:0.84rem;color:var(--text-muted)">Descarga tus certificados oficiales acreditados y centraliza tus diplomas externos en un solo repositorio verificable.</p>
      </div>
      <div style="display:flex;gap:0.6rem;align-items:center">
        <span class="badge-pill badge-ok" style="padding:0.45rem 0.85rem;font-size:0.78rem"><i class="ti ti-certificate"></i> ${officialCerts.length + externalCerts.length} certificado(s)</span>
        ${allowVault ? `<button class="btn btn-primary" id="btn-upload-ext"><i class="ti ti-upload"></i> Subir Certificado Externo</button>` : ''}
      </div>
    </div>

    <div style="max-width:360px;margin-bottom:1.25rem" class="search-input-wrap">
      <i class="ti ti-search"></i>
      <input type="text" class="form-control" id="cert-q-input" placeholder="Buscar por curso o código..." value="${escapeHTML(appState.myCertQuery || '')}">
    </div>

    <div id="cert-results-wrap">${renderCertResultsHTML(appState.myCertQuery)}</div>
  `;

  const bindCertCardEvents = () => {
    document.getElementById('btn-cert-reset')?.addEventListener('click', () => {
      appState.myCertQuery = '';
      const inp = document.getElementById('cert-q-input');
      if (inp) inp.value = '';
      const wrap = document.getElementById('cert-results-wrap');
      if (wrap) wrap.innerHTML = renderCertResultsHTML('');
      bindCertCardEvents();
    });
    root.querySelectorAll('[data-copy-code]').forEach(b => {
      b.onclick = () => {
        navigator.clipboard?.writeText(b.getAttribute('data-copy-code'));
        showToast('Código copiado al portapapeles.');
      };
    });
    root.querySelectorAll('[data-share-cert]').forEach(b => {
      b.onclick = () => copyShareLink(`?verify=${encodeURIComponent(b.getAttribute('data-share-cert'))}`, 'Enlace de verificación');
    });
    root.querySelectorAll('[data-dl-cert]').forEach(b => {
      b.onclick = () => {
        const cert = appState.db.certificates[b.getAttribute('data-dl-cert')];
        if (cert) generateCertificatePDF(cert);
      };
    });
    root.querySelectorAll('[data-verify-jump]').forEach(b => {
      b.onclick = () => navigateTo('validator', { certQuery: b.getAttribute('data-verify-jump') });
    });
  };
  bindCertCardEvents();

  document.getElementById('cert-q-input').oninput = e => {
    appState.myCertQuery = e.target.value;
    const wrap = document.getElementById('cert-results-wrap');
    if (wrap) wrap.innerHTML = renderCertResultsHTML(appState.myCertQuery);
    bindCertCardEvents();
  };

  const btnExt = document.getElementById('btn-upload-ext');
  if (btnExt) {
    btnExt.onclick = () => {
      openModal(`
        <h3 style="font-size:1.2rem;font-weight:900;margin-bottom:1rem"><i class="ti ti-upload"></i> Registrar Certificado Externo en tu Bóveda</h3>
        <div class="form-group"><label>Nombre del Curso / Diplomado *</label><input type="text" class="form-control" id="ext-title" placeholder="Ej: Especialista en Seguridad Minera DS 024"></div>
        <div class="form-grid-2">
          <div class="form-group"><label>Institución Emisora *</label><input type="text" class="form-control" id="ext-inst" placeholder="Ej: CIP, SGS, TECSUP"></div>
          <div class="form-group"><label>Horas Lectivas</label><input type="number" class="form-control" id="ext-hours" value="48"></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label>Fecha de Emisión *</label><input type="date" class="form-control" id="ext-date" value="${new Date().toISOString().slice(0, 10)}"></div>
          <div class="form-group"><label>Archivo PDF / Imagen (Máx 1.5MB)</label><input type="file" class="form-control" id="ext-file" accept=".pdf,.png,.jpg,.jpeg"></div>
        </div>
        <button class="btn btn-primary" id="btn-save-ext" style="width:100%"><i class="ti ti-shield-lock"></i> Sellar con SHA-256 y Guardar</button>
      `);
      document.getElementById('btn-save-ext').onclick = async () => {
        try {
          const fEl = document.getElementById('ext-file');
          const fileObj = fEl.files?.[0];
          let fileUrl = '';
          if (fileObj) {
            if (fileObj.size > 1.5 * 1024 * 1024) {
              showToast('El archivo excede 1.5 MB.', 'error');
              return;
            }
            const up = await uploadFileToStorageOrLocal('submissions', `ext-certs/${Date.now()}_${fileObj.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`, fileObj);
            fileUrl = up.url || '';
          }
          await apiAction('student.uploadExternalCert', {
            titulo: document.getElementById('ext-title').value,
            institucion: document.getElementById('ext-inst').value,
            horas: document.getElementById('ext-hours').value,
            fecha: document.getElementById('ext-date').value,
            archivo: fileObj?.name || 'certificado_externo.pdf',
            fileUrl
          });
          closeModal();
          showToast('Certificado externo sellado y añadido a tu bóveda.');
          renderMyCertificatesView(root);
        } catch (_) {}
      };
    };
  }
}

export function renderMyProfileView(root) {
  const u = appState.user;
  root.innerHTML = `
    <div style="max-width:960px;margin:0 auto">
      <h2 style="font-size:1.45rem;font-weight:900;margin-bottom:0.25rem">Mi Perfil</h2>
      <p style="font-size:0.84rem;color:var(--text-muted);margin-bottom:1.25rem">Gestiona tu información personal y documento de identidad oficial para tus certificados.</p>

      <div class="profile-split">
        <div class="card" style="text-align:center">
          <div class="avatar-circle" style="width:84px;height:84px;font-size:1.85rem;margin:0 auto 0.85rem">${escapeHTML(u.avatar || 'US')}</div>
          <h3 style="font-size:1.08rem;font-weight:800">${escapeHTML(u.nombre)} ${escapeHTML(u.apellido)}</h3>
          <span class="badge-pill badge-ok" style="margin-top:0.3rem">${escapeHTML((u.rol || '').toUpperCase())}</span>
          ${u.b2b ? `<div style="font-size:0.78rem;color:var(--primary);font-weight:700;margin-top:0.45rem">${escapeHTML(u.b2b.nombre)}</div>` : ''}

          <div style="text-align:left;border-top:1px solid var(--border);margin-top:1rem;padding-top:0.9rem;font-size:0.8rem;display:flex;flex-direction:column;gap:0.5rem">
            <div><span style="color:var(--text-muted);font-weight:700;display:block;font-size:0.68rem">CORREO</span>${escapeHTML(u.email)}</div>
            <div><span style="color:var(--text-muted);font-weight:700;display:block;font-size:0.68rem">DOCUMENTO (DNI)</span>${escapeHTML(u.dni || 'Sin registrar')}</div>
            <div><span style="color:var(--text-muted);font-weight:700;display:block;font-size:0.68rem">CELULAR</span>${escapeHTML(u.celular || '-')}</div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:1rem">Editar Perfil</h3>
          <div class="form-grid-2">
            <div class="form-group"><label>Nombre *</label><input type="text" class="form-control" id="pf-nombre" value="${escapeHTML(u.nombre)}"></div>
            <div class="form-group"><label>Apellido *</label><input type="text" class="form-control" id="pf-apellido" value="${escapeHTML(u.apellido)}"></div>
          </div>
          <div class="form-grid-2">
            <div class="form-group"><label>Documento de Identidad (DNI) *</label><input type="text" class="form-control" id="pf-dni" value="${escapeHTML(u.dni || '')}"></div>
            <div class="form-group"><label>Celular (+51)</label><input type="text" class="form-control" id="pf-cel" value="${escapeHTML(u.celular || '+51 ')}"></div>
          </div>
          <div class="form-group"><label>Cargo / Especialidad</label><input type="text" class="form-control" id="pf-cargo" value="${escapeHTML(u.cargo || '')}"></div>
          <div class="form-group"><label>Acerca de mí</label><textarea class="form-control" id="pf-bio" rows="3">${escapeHTML(u.bio || '')}</textarea></div>

          <h4 style="font-size:0.9rem;font-weight:800;margin:1rem 0 0.35rem">Cambio de Contraseña</h4>
          <p style="font-size:0.75rem;color:var(--text-muted);margin-bottom:0.75rem">Si no deseas cambiar tu contraseña actual, deja estos campos en blanco.</p>
          <div class="form-grid-2">
            <div class="form-group">
              <div style="position:relative">
                <input type="password" class="form-control" id="pf-pass1" placeholder="Nueva Contraseña">
                <button type="button" id="btn-pf-eye1" aria-label="Mostrar contraseña" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);border:none;background:none;color:var(--text-muted);cursor:pointer"><i class="ti ti-eye"></i></button>
              </div>
            </div>
            <div class="form-group">
              <div style="position:relative">
                <input type="password" class="form-control" id="pf-pass2" placeholder="Confirmar Nueva Contraseña">
                <button type="button" id="btn-pf-eye2" aria-label="Mostrar confirmación" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);border:none;background:none;color:var(--text-muted);cursor:pointer"><i class="ti ti-eye"></i></button>
              </div>
            </div>
          </div>

          <button class="btn btn-primary" id="btn-pf-save"><i class="ti ti-device-floppy"></i> Guardar Cambios</button>
        </div>
      </div>
    </div>
  `;

  [
    ['pf-pass1', 'btn-pf-eye1'],
    ['pf-pass2', 'btn-pf-eye2']
  ].forEach(([inpId, btnId]) => {
    const btn = document.getElementById(btnId);
    const inp = document.getElementById(inpId);
    if (btn && inp) {
      btn.onclick = () => {
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.querySelector('i').className = show ? 'ti ti-eye-off' : 'ti ti-eye';
      };
    }
  });

  document.getElementById('btn-pf-save').onclick = async () => {
    const nom = document.getElementById('pf-nombre').value.trim();
    const ape = document.getElementById('pf-apellido').value.trim();
    if (!nom || !ape) {
      showToast('Nombre y apellido son obligatorios.', 'error');
      return;
    }
    const p1 = document.getElementById('pf-pass1').value;
    const p2 = document.getElementById('pf-pass2').value;
    if (p1 && p1.length < 6) {
      showToast('La nueva contraseña debe tener al menos 6 caracteres.', 'error');
      return;
    }
    if (p1 && p1 !== p2) {
      showToast('Las contraseñas nuevas no coinciden.', 'error');
      return;
    }
    try {
      await apiAction('profile.update', {
        nombre: nom,
        apellido: ape,
        dni: document.getElementById('pf-dni').value.trim(),
        celular: document.getElementById('pf-cel').value.trim(),
        cargo: document.getElementById('pf-cargo').value.trim(),
        bio: document.getElementById('pf-bio').value.trim(),
        newPassword: p1 || undefined
      });
      showToast('Perfil y DNI actualizados en tus certificados.');
      renderMyProfileView(root);
    } catch (_) {}
  };
}
