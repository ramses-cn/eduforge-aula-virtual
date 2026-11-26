// EduForge Enterprise V3 Client Logic

// Global App State
let currentUser = null;
let currentView = 'dashboard';
let activeLessonId = null;
let courseData = null;
let currentB2BTab = 'b2b-companies'; // Tab active for Super Admin console
let financeSettings = { currency: 'PEN', enableTax: true, taxRate: 18, globalDiscount: 0 };

// DOM Elements
const loginScreen = document.getElementById('login-screen');
const appContainer = document.getElementById('app-container');
const viewRoot = document.getElementById('view-root');
const viewTitle = document.getElementById('view-title');
const sidebarNav = document.getElementById('sidebar-nav');
const roleDisplayBadge = document.getElementById('role-display-badge');
const btnToggleRole = document.getElementById('btn-toggle-role');
const userDisplayName = document.getElementById('user-display-name');
const userDisplayRole = document.getElementById('user-display-role');
const userDisplayAvatar = document.getElementById('user-display-avatar');
const modalOverlay = document.getElementById('modal-overlay');
const modalContentRoot = document.getElementById('modal-content-root');

// Auth Handlers
const btnLoginSubmit = document.getElementById('btn-login-submit');
const btnLoginOauthGoogle = document.getElementById('btn-login-oauth-google');
const inputLoginEmail = document.getElementById('input-login-email');
const loginAlert = document.getElementById('login-alert');
const btnLogout = document.getElementById('btn-logout');

// Initial Launch
checkAuth();

async function checkAuth() {
  const cookies = document.cookie.split(';');
  let email = null;
  
  for (let cookie of cookies) {
    const [name, val] = cookie.trim().split('=');
    if (name === 'user_email') {
      email = decodeURIComponent(val);
      break;
    }
  }

  if (email) {
    await executeLoginFlow(email, true);
  } else {
    loginScreen.style.display = 'flex';
    appContainer.style.display = 'none';
  }
}

async function executeLoginFlow(email, isSilent = false) {
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    
    const data = await response.json();
    
    if (response.ok) {
      currentUser = data.user;
      loginScreen.style.display = 'none';
      appContainer.style.display = 'flex';
      
      await loadFinanceSettings();
      initApp();
    } else {
      if (!isSilent) {
        showLoginError(data.error || 'Error de autenticación.');
      } else {
        document.cookie = 'user_email=; Path=/; Max-Age=0';
        loginScreen.style.display = 'flex';
        appContainer.style.display = 'none';
      }
    }
  } catch (err) {
    if (!isSilent) {
      showLoginError('Error de red. No se pudo conectar al servidor.');
    }
  }
}

function showLoginError(msg) {
  loginAlert.textContent = msg;
  loginAlert.style.display = 'block';
}

function executeLogout() {
  document.cookie = 'user_email=; Path=/; Max-Age=0';
  currentUser = null;
  courseData = null;
  
  // Reset branding colors
  document.documentElement.style.setProperty('--primary', '#10b981');
  document.documentElement.style.setProperty('--primary-glow', 'rgba(16, 185, 129, 0.15)');

  loginScreen.style.display = 'flex';
  appContainer.style.display = 'none';
}

// Bind auth buttons
btnLoginSubmit.addEventListener('click', () => {
  const email = inputLoginEmail.value.trim();
  if (email) {
    executeLoginFlow(email);
  } else {
    showLoginError('Por favor ingresa un correo electrónico.');
  }
});

btnLoginOauthGoogle.addEventListener('click', () => {
  executeLoginFlow('psico.csar@gmail.com');
});

btnLogout.addEventListener('click', () => {
  executeLogout();
});

// Load global finance configurations
async function loadFinanceSettings() {
  try {
    const res = await fetch('/api/admin/settings');
    if (res.ok) {
      financeSettings = await res.json();
    }
  } catch (err) {
    console.error("Failed to load finance settings: ", err);
  }
}

// Format price helper based on currency setting
function formatPrice(amount) {
  const val = parseFloat(amount);
  if (isNaN(val)) return amount; // E.g. "Empresa (SaaS)"
  if (val === 0) return 'GRATIS';
  
  const symbol = financeSettings.currency === 'PEN' ? 'S/' : (financeSettings.currency === 'EUR' ? '€' : '$');
  return `${symbol} ${val.toFixed(2)}`;
}

// Theme State Management
let currentTheme = localStorage.getItem('theme') || 'light';

function applyTheme(theme) {
  currentTheme = theme;
  localStorage.setItem('theme', theme);
  const iconEl = document.getElementById('theme-toggle-icon');
  
  if (theme === 'dark') {
    document.documentElement.classList.add('dark-theme');
    if (iconEl) {
      iconEl.className = 'tabler-sun';
      iconEl.style.color = '#f59e0b';
    }
  } else {
    document.documentElement.classList.remove('dark-theme');
    if (iconEl) {
      iconEl.className = 'tabler-moon';
      iconEl.style.color = 'var(--text-main)';
    }
  }
}

// Initial theme setup on script load
applyTheme(currentTheme);

// App Initiation
function initApp() {
  // Apply Multi-Tenant B2B Branding Colors dynamically
  if (currentUser.b2b && currentUser.b2b.themeColor) {
    document.documentElement.style.setProperty('--primary', currentUser.b2b.themeColor);
    document.documentElement.style.setProperty('--primary-glow', currentUser.b2b.themeColor + '25');
  } else {
    document.documentElement.style.setProperty('--primary', '#059669');
    document.documentElement.style.setProperty('--primary-glow', 'rgba(5, 150, 105, 0.12)');
  }

  applyTheme(currentTheme);
  
  // Bind theme toggle button
  const btnTheme = document.getElementById('btn-theme-toggle');
  if (btnTheme) {
    btnTheme.onclick = () => {
      const next = currentTheme === 'light' ? 'dark' : 'light';
      applyTheme(next);
    };
  }

  renderSidebar();
  renderHeader();
  renderView(currentView);

  // Toggle role button handler (swaps active accounts to simulate roles)
  btnToggleRole.removeEventListener('click', toggleRoleAction);
  btnToggleRole.addEventListener('click', toggleRoleAction);
}

async function toggleRoleAction() {
  let nextEmail = 'psico.csar@gmail.com'; // César
  if (currentUser.rol === 'estudiante') {
    nextEmail = 'jose.saucedo@gmail.com'; // to Super Admin
  } else if (currentUser.rol === 'administrador') {
    nextEmail = 'maria.lopez@eduforge.com'; // to Collaborator
  }
  
  await executeLoginFlow(nextEmail);
}

function renderSidebar() {
  const role = currentUser.rol;
  let navItems = [];

  if (role === 'administrador') {
    navItems = [
      { view: 'dashboard', label: 'Métricas Generales', icon: 'tabler-chart-pie' },
      { view: 'admin-management', label: 'Gestionar Lecciones', icon: 'tabler-edit' },
      { view: 'b2b-config', label: 'Consola B2B SaaS', icon: 'tabler-settings-automation' },
      { view: 'catalog', label: 'Catálogo Cursos', icon: 'tabler-compass' },
      { view: 'validator', label: 'Validar Certificado', icon: 'tabler-shield-check' }
    ];
  } else if (role === 'colaborador') {
    navItems = [
      { view: 'dashboard', label: 'Inicio Creador', icon: 'tabler-school' },
      { view: 'admin-management', label: 'Gestionar Lecciones', icon: 'tabler-edit' },
      { view: 'catalog', label: 'Explorar Cursos', icon: 'tabler-compass' },
      { view: 'validator', label: 'Validar Certificado', icon: 'tabler-shield-check' }
    ];
  } else {
    // Regular Student - if B2B, show quote requester tab!
    navItems = [
      { view: 'dashboard', label: 'Mi Dashboard', icon: 'tabler-dashboard' },
      { view: 'portfolio', label: 'Mi Portafolio', icon: 'tabler-briefcase' }
    ];

    if (currentUser.b2b) {
      navItems.push({ view: 'b2b-quotes-student', label: 'Cotizaciones B2B', icon: 'tabler-file-text' });
    }

    navItems.push(
      { view: 'catalog', label: 'Explorar Cursos', icon: 'tabler-compass' },
      { view: 'validator', label: 'Validar Certificado', icon: 'tabler-shield-check' }
    );
  }

  roleDisplayBadge.textContent = role === 'administrador' ? 'Super Admin' : (role === 'colaborador' ? 'Colaborador' : 'Estudiante');
  btnToggleRole.textContent = role === 'administrador' ? 'Simular Colaborador' : (role === 'colaborador' ? 'Simular Estudiante' : 'Simular Administrador');

  sidebarNav.innerHTML = navItems.map(item => `
    <li>
      <a class="nav-link ${currentView === item.view ? 'active' : ''}" data-view="${item.view}">
        <i class="${item.icon}"></i>
        <span>${item.label}</span>
      </a>
    </li>
  `).join('');

  sidebarNav.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', () => {
      const targetView = link.getAttribute('data-view');
      navigate(targetView);
    });
  });
}

function renderHeader() {
  userDisplayName.textContent = `${currentUser.nombre} ${currentUser.apellido}`;
  userDisplayAvatar.textContent = currentUser.avatar;

  if (currentUser.rol === 'administrador') {
    userDisplayRole.textContent = 'Super Administrador / SaaS';
    userDisplayAvatar.style.background = 'linear-gradient(135deg, #ef4444, #f59e0b)';
  } else if (currentUser.rol === 'colaborador') {
    userDisplayRole.textContent = 'Colaborador Académico (Loader)';
    userDisplayAvatar.style.background = 'linear-gradient(135deg, #3b82f6, #06b6d4)';
  } else {
    userDisplayRole.textContent = currentUser.b2b ? `Estudiante - ${currentUser.b2b.nombre}` : 'Estudiante Regular';
    userDisplayAvatar.style.background = 'linear-gradient(135deg, var(--primary), var(--secondary))';
  }

  const header = document.querySelector('header');
  const existingBadge = document.getElementById('header-branding-badge');
  if (existingBadge) existingBadge.remove();

  if (currentUser.b2b) {
    const badge = document.createElement('div');
    badge.id = 'header-branding-badge';
    badge.className = 'branding-indicator';
    badge.innerHTML = `<i class="tabler-building"></i> ${currentUser.b2b.nombre}`;
    header.insertBefore(badge, header.querySelector('.user-profile'));
  }
}

function navigate(viewName) {
  currentView = viewName;
  renderSidebar();
  renderView(viewName);
}

async function fetchCourse() {
  const response = await fetch('/api/course');
  courseData = await response.json();
}

async function renderView(viewName) {
  viewRoot.classList.remove('animated');
  void viewRoot.offsetWidth; 
  viewRoot.classList.add('animated');

  await fetchCourse();
  await loadFinanceSettings();

  switch (viewName) {
    case 'dashboard':
      renderDashboardView();
      break;
    case 'catalog':
      renderCatalogView();
      break;
    case 'validator':
      renderValidatorView();
      break;
    case 'classroom':
      renderClassroomView();
      break;
    case 'admin-management':
      renderAdminManagementView();
      break;
    case 'b2b-config':
      renderB2BConfigView();
      break;
    case 'portfolio':
      renderPortfolioView();
      break;
    case 'b2b-quotes-student':
      renderB2BQuotesStudentView();
      break;
    default:
      renderDashboardView();
  }
}

/* ==========================================================================
   VIEW: DASHBOARD
   ========================================================================== */
async function renderDashboardView() {
  const role = currentUser.rol;
  
  if (role === 'administrador') {
    viewTitle.textContent = 'Métricas y Gestión SaaS';
    const res = await fetch('/api/admin/kpis');
    const data = await res.json();

    viewRoot.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-icon primary"><i class="tabler-users"></i></div>
          <div class="kpi-info">
            <h3>${data.totalStudents}</h3>
            <p>Alumnos Totales</p>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon secondary"><i class="tabler-progress"></i></div>
          <div class="kpi-info">
            <h3>${data.averageProgress}%</h3>
            <p>Avance Promedio</p>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon warning"><i class="tabler-clipboard-check"></i></div>
          <div class="kpi-info">
            <h3>${data.examsTaken}</h3>
            <p>Evaluaciones Rendidas</p>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon danger"><i class="tabler-certificate"></i></div>
          <div class="kpi-info">
            <h3>${data.certificatesIssued}</h3>
            <p>Certificados Emitidos</p>
          </div>
        </div>
      </div>

      <div class="layout-split">
        <div class="panel-card">
          <div class="panel-header">
            <h2><i class="tabler-users"></i> Estado Académico General de Alumnos</h2>
          </div>
          <div class="admin-table-container">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Alumno</th>
                  <th>Correo</th>
                  <th>Progreso</th>
                  <th>Mejor Nota Examen</th>
                  <th>Estado Certificado</th>
                </tr>
              </thead>
              <tbody>
                ${data.studentList.map(s => `
                  <tr>
                    <td><strong>${s.nombre}</strong></td>
                    <td>${s.email}</td>
                    <td>
                      <div style="display:flex; align-items:center; gap:0.5rem">
                        <div class="progress-bar-bg" style="width:100px; margin-top:0">
                          <div class="progress-bar-fill" style="width: ${s.progreso}%"></div>
                        </div>
                        <span>${s.progreso}%</span>
                      </div>
                    </td>
                    <td><strong>${s.nota !== null ? s.nota + '/20' : 'No rendido'}</strong></td>
                    <td>
                      <span style="color: ${s.certificado ? 'var(--primary)' : 'var(--text-dark)'}; font-weight:700">
                        ${s.certificado ? `Emitido (${s.certificado})` : 'Pendiente'}
                      </span>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
        
        <div class="panel-card">
          <div class="panel-header">
            <h2><i class="tabler-adjustments"></i> Consola Súper Admin</h2>
          </div>
          <div style="display:flex; flex-direction:column; gap:1rem">
            <button class="btn btn-primary" id="btn-quick-manage"><i class="tabler-edit"></i> Cargar Lecciones</button>
            <button class="btn btn-secondary" id="btn-quick-b2b"><i class="tabler-settings-automation"></i> Configurar B2B Empresas</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-quick-manage').addEventListener('click', () => navigate('admin-management'));
    document.getElementById('btn-quick-b2b').addEventListener('click', () => navigate('b2b-config'));

  } else if (role === 'colaborador') {
    viewTitle.textContent = 'Consola de Carga de Contenidos';
    
    viewRoot.innerHTML = `
      <div class="panel-card" style="background:linear-gradient(135deg, #0f1e36, #070e1c); border-color:#0284c7">
        <h2>Bienvenido(a), ${currentUser.nombre}</h2>
        <p style="color:var(--text-muted); margin-top:0.5rem">Tienes el rol de <strong>Colaborador Académico / Content Loader</strong>. Tus permisos te permiten cargar, estructurar y editar el material de clases y lecciones, pero no ver las métricas de negocio ni las notas globales de estudiantes.</p>
      </div>

      <div class="layout-split" style="margin-top:2rem">
        <div class="panel-card">
          <div class="panel-header">
            <h2><i class="tabler-checkup-list"></i> Tareas Recomendadas</h2>
          </div>
          <ul style="list-style:none; display:flex; flex-direction:column; gap:1rem; color:var(--text-muted)">
            <li><i class="tabler-circle-check" style="color:var(--primary)"></i> Cargar material de la Lección 03 del curso SSOMAC.</li>
            <li><i class="tabler-circle-check" style="color:var(--primary)"></i> Programar enlaces Zoom para la Semana 03.</li>
            <li><i class="tabler-circle" style="color:var(--text-dark)"></i> Actualizar brochure del curso Supervisor SSOMAC.</li>
          </ul>
        </div>

        <div class="panel-card">
          <div class="panel-header">
            <h2><i class="tabler-edit"></i> Gestión Rápida</h2>
          </div>
          <button class="btn btn-primary" id="btn-colab-manage" style="width:100%"><i class="tabler-plus"></i> Gestionar Contenidos</button>
        </div>
      </div>
    `;

    document.getElementById('btn-colab-manage').addEventListener('click', () => navigate('admin-management'));

  } else {
    // Student Dashboard
    viewTitle.textContent = 'Mi Dashboard Académico';
    const progress = courseData.progress || { lecCompleted: {}, examAttempts: 0, passed: false };
    
    const allLessons = courseData.modulos.flatMap(m => m.lecciones);
    const totalLessons = allLessons.length;
    const completedCount = allLessons.filter(l => progress.lecCompleted[l.id]).length;
    const progressPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

    viewRoot.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-icon primary"><i class="tabler-school"></i></div>
          <div class="kpi-info">
            <h3>1</h3>
            <p>Curso Inscrito</p>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon secondary"><i class="tabler-clock"></i></div>
          <div class="kpi-info">
            <h3>${progressPct}%</h3>
            <p>Progreso General</p>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon warning"><i class="tabler-clipboard-check"></i></div>
          <div class="kpi-info">
            <h3>${progress.examAttempts}</h3>
            <p>Intentos de Examen</p>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon danger"><i class="tabler-certificate"></i></div>
          <div class="kpi-info">
            <h3>${progress.passed ? '1' : '0'}</h3>
            <p>Certificados Ganados</p>
          </div>
        </div>
      </div>

      <div class="layout-split">
        <div>
          <h2 style="font-size:1.25rem; font-weight:800; margin-bottom:1.5rem">Mis Cursos Activos</h2>
          <div class="course-card-premium">
            <div class="course-banner" style="background-image: url('${courseData.miniatura}')">
              <span class="course-category">${courseData.categoria}</span>
            </div>
            <div class="course-body">
              <h3>${courseData.titulo}</h3>
              <p>${courseData.descripcion.substring(0, 180)}...</p>
              
              <div class="course-meta">
                <div class="course-avatar">${courseData.profesor.avatar}</div>
                <div class="course-author">Por ${courseData.profesor.nombre} ${courseData.profesor.apellido}</div>
              </div>
              
              <div class="progress-container">
                <div class="progress-header">
                  <span>Tu Avance</span>
                  <span>${progressPct}%</span>
                </div>
                <div class="progress-bar-bg">
                  <div class="progress-bar-fill" style="width: ${progressPct}%"></div>
                </div>
              </div>
            </div>
            <div class="course-footer">
              <span style="font-size:0.85rem; color:var(--text-muted)">${completedCount} de ${totalLessons} clases vistas</span>
              <button class="btn btn-primary" id="btn-enter-classroom"><i class="tabler-player-play"></i> Continuar Curso</button>
            </div>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-header">
            <h2><i class="tabler-bell"></i> Avisos del Profesor</h2>
          </div>
          <div style="display:flex; flex-direction:column; gap:1.25rem">
            <div style="border-left: 3px solid var(--warning); padding-left: 1rem">
              <h4 style="font-size:0.9rem; font-weight:700">Examen de la Semana 02 Activo</h4>
              <p style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem">Cierra mañana. ¡No olvides rendirlo!</p>
            </div>
            <div style="border-left: 3px solid var(--primary); padding-left: 1rem">
              <h4 style="font-size:0.9rem; font-weight:700">Clase en vivo el Miércoles</h4>
              <p style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem">Nos vemos el 22 de Julio a las 7:00 PM.</p>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-enter-classroom').addEventListener('click', () => {
      const firstIncomplete = allLessons.find(l => !progress.lecCompleted[l.id]);
      activeLessonId = firstIncomplete ? firstIncomplete.id : allLessons[0].id;
      navigate('classroom');
    });
  }
}

/* ==========================================================================
   VIEW: CLASSROOM
   ========================================================================== */
function renderClassroomView() {
  viewTitle.textContent = 'Aula Virtual';
  const progress = courseData.progress || { lecCompleted: {}, examAttempts: 0, passed: false };

  viewRoot.innerHTML = `
    <div class="classroom-grid">
      <nav class="classroom-sidebar" id="classroom-sidebar-nav">
        <!-- Sidebar Navigation -->
      </nav>

      <section class="lesson-content-area" id="lesson-content-root">
        <!-- Active lesson -->
      </section>
    </div>
  `;

  renderClassroomSidebar(progress);
  renderActiveLessonContent(progress);
}

function renderClassroomSidebar(progress) {
  const sidebarNavEl = document.getElementById('classroom-sidebar-nav');
  let html = '';

  courseData.modulos.forEach(mod => {
    html += `<div style="margin-bottom:1.5rem">`;
    html += `<h4 class="module-title">${mod.titulo}</h4>`;
    html += `<ul class="module-lessons">`;
    
    mod.lecciones.forEach(lec => {
      const isActive = lec.id === activeLessonId;
      const isCompleted = !!progress.lecCompleted[lec.id];
      html += `
        <li class="lesson-item ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}" data-lesson-id="${lec.id}">
          <i class="status-icon ${isCompleted ? 'tabler-circle-check-filled' : 'tabler-circle-play'}"></i>
          <span>${lec.titulo.split(':')[1]?.trim() || lec.titulo}</span>
        </li>
      `;
    });
    
    html += `</ul>`;
    html += `</div>`;
  });

  html += `
    <div style="margin-top:auto; padding-top: 1.5rem; border-top:1px solid var(--border-color)">
      ${progress.passed 
        ? `<button class="btn btn-primary" id="btn-sidebar-certificate" style="width:100%"><i class="tabler-certificate"></i> Descargar Certificado</button>`
        : `<button class="btn ${progress.examAttempts >= courseData.examen.intentosMaximos ? 'btn-secondary' : 'btn-primary'}" id="btn-sidebar-exam" style="width:100%; background:linear-gradient(135deg, #f59e0b, #d97706); color:#fff"><i class="tabler-clipboard-text"></i> Examen Final</button>`
      }
    </div>
  `;

  sidebarNavEl.innerHTML = html;

  sidebarNavEl.querySelectorAll('.lesson-item').forEach(item => {
    item.addEventListener('click', () => {
      activeLessonId = item.getAttribute('data-lesson-id');
      renderClassroomView();
    });
  });

  const examBtn = document.getElementById('btn-sidebar-exam');
  if (examBtn) {
    examBtn.addEventListener('click', () => renderExamView());
  }

  const certBtn = document.getElementById('btn-sidebar-certificate');
  if (certBtn) {
    certBtn.addEventListener('click', () => renderCertificateView());
  }
}

async function renderActiveLessonContent(progress) {
  const contentRoot = document.getElementById('lesson-content-root');
  const allLessons = courseData.modulos.flatMap(m => m.lecciones);
  const activeLec = allLessons.find(l => l.id === activeLessonId) || allLessons[0];
  
  if (!activeLec) {
    contentRoot.innerHTML = `<div class="no-video"><i class="tabler-alert-circle"></i><p>No hay lecciones en este curso.</p></div>`;
    return;
  }

  activeLessonId = activeLec.id;
  const isCompleted = !!progress.lecCompleted[activeLec.id];

  let mediaHtml = '';
  if (activeLec.esEnVivo) {
    mediaHtml = `
      <div class="no-video">
        <i class="tabler-video"></i>
        <h3 style="font-weight:800; font-size:1.3rem">Clase Interactiva en Vivo</h3>
        <p style="color:var(--text-muted)">Programada para: <strong>${new Date(activeLec.fechaProgramada).toLocaleString('es-PE')}</strong></p>
        <a class="btn btn-primary" href="https://zoom.us" target="_blank" style="margin-top:1rem"><i class="tabler-brand-zoom"></i> Entrar a la Reunión</a>
      </div>
    `;
  } else if (activeLec.video_url) {
    mediaHtml = `<iframe src="${activeLec.video_url}" frameborder="0" allowfullscreen></iframe>`;
  } else {
    mediaHtml = `
      <div class="no-video">
        <i class="tabler-video-off"></i>
        <p>Video no disponible para esta lección.</p>
      </div>
    `;
  }

  let resourcesHtml = '';
  if (activeLec.recursos && activeLec.recursos.length > 0) {
    resourcesHtml = `
      <div class="resources-section">
        <h4 class="resources-title"><i class="tabler-paperclip"></i> Recursos Descargables</h4>
        <div class="resources-grid">
          ${activeLec.recursos.map(r => `
            <a class="resource-card" href="${r.url}" target="_blank">
              <div class="resource-icon ${r.tipo}"><i class="tabler-file-download"></i></div>
              <div class="resource-info">
                <span class="resource-name">${r.nombre}</span>
                <span class="resource-type">${r.tipo}</span>
              </div>
            </a>
          `).join('')}
        </div>
      </div>
    `;
  }

  contentRoot.innerHTML = `
    <div class="video-container">
      ${mediaHtml}
    </div>
    
    <div class="lesson-content">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem; margin-bottom:1.5rem">
        <h2>${activeLec.titulo}</h2>
        <button class="btn ${isCompleted ? 'btn-secondary' : 'btn-primary'}" id="btn-toggle-completed">
          <i class="${isCompleted ? 'tabler-circle-check-filled' : 'tabler-circle'}"></i>
          <span>${isCompleted ? 'Marcar como pendiente' : 'Marcar como vista'}</span>
        </button>
      </div>
      <p class="lesson-text">${activeLec.contenido || 'Sin descripción disponible.'}</p>
      
      ${resourcesHtml}
      
      <!-- Comments Area -->
      <div class="comments-section">
        <h3 class="resources-title"><i class="tabler-messages"></i> Comentarios y Consultas</h3>
        
        <div class="comment-input-box">
          <div class="comment-avatar">${currentUser.avatar}</div>
          <textarea class="comment-textarea" placeholder="Escribe una pregunta o aporte sobre esta lección..." id="input-comment-root"></textarea>
          <button class="btn btn-primary" id="btn-submit-comment-root" style="align-self:flex-end; padding: 0.85rem 1.5rem">Enviar</button>
        </div>
        
        <div class="comments-list" id="comments-list-root">
          <!-- Comments loaded asynchronously -->
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-toggle-completed').addEventListener('click', async () => {
    await fetch('/api/course/lessons/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessonId: activeLec.id })
    });
    renderClassroomView();
  });

  document.getElementById('btn-submit-comment-root').addEventListener('click', async () => {
    const txtarea = document.getElementById('input-comment-root');
    const val = txtarea.value.trim();
    if (val) {
      await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leccionId: activeLec.id, contenido: val })
      });
      txtarea.value = '';
      loadComments(activeLec.id);
    }
  });

  loadComments(activeLec.id);
}

async function loadComments(leccionId) {
  const commentsList = document.getElementById('comments-list-root');
  
  const response = await fetch(`/api/comments?leccionId=${leccionId}`);
  const comments = await response.json();

  if (comments.length === 0) {
    commentsList.innerHTML = `<p style="font-size:0.9rem; color:var(--text-dark); text-align:center; padding:2rem 0">No hay comentarios sobre esta clase todavía. ¡Sé el primero!</p>`;
    return;
  }

  commentsList.innerHTML = comments.map(c => `
    <div class="comment-card">
      <div class="comment-avatar">${c.usuario.avatar}</div>
      <div class="comment-content">
        <div class="comment-header">
          <span class="comment-user">${c.usuario.nombre} ${c.usuario.apellido}</span>
          ${c.usuario.rol !== 'ESTUDIANTE' ? `<span class="comment-role-badge profesor">${c.usuario.rol}</span>` : ''}
          <span class="comment-date">${new Date(c.creado_en).toLocaleString()}</span>
        </div>
        <span class="comment-text">${c.contenido}</span>
        <div class="comment-actions">
          <button class="comment-action btn-reply-comment" data-comment-id="${c.id}">Responder</button>
        </div>
        
        <!-- Replies -->
        ${c.respuestas && c.respuestas.length > 0 ? `
          <div class="comment-replies">
            ${c.respuestas.map(r => `
              <div class="comment-card">
                <div class="comment-avatar" style="width:28px; height:28px; font-size:0.7rem">${r.usuario.avatar}</div>
                <div class="comment-content">
                  <div class="comment-header">
                    <span class="comment-user" style="font-size:0.8rem">${r.usuario.nombre} ${r.usuario.apellido}</span>
                    ${r.usuario.rol !== 'ESTUDIANTE' ? `<span class="comment-role-badge profesor">${r.usuario.rol}</span>` : ''}
                    <span class="comment-date" style="font-size:0.7rem">${new Date(r.creado_en).toLocaleString()}</span>
                  </div>
                  <span class="comment-text" style="font-size:0.85rem">${r.contenido}</span>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `).join('');

  commentsList.querySelectorAll('.btn-reply-comment').forEach(btn => {
    btn.addEventListener('click', () => {
      const commentId = btn.getAttribute('data-comment-id');
      openReplyModal(leccionId, commentId);
    });
  });
}

function openReplyModal(leccionId, commentId) {
  modalContentRoot.innerHTML = `
    <h3 style="margin-bottom:1rem; font-weight:800"><i class="tabler-message-circle"></i> Responder comentario</h3>
    <textarea class="comment-textarea" style="width:100%; margin-bottom:1.5rem" placeholder="Escribe tu respuesta..." id="input-reply-modal"></textarea>
    <div style="display:flex; justify-content:flex-end; gap:0.75rem">
      <button class="btn btn-secondary" id="btn-close-modal">Cancelar</button>
      <button class="btn btn-primary" id="btn-submit-reply">Enviar Respuesta</button>
    </div>
  `;
  
  modalOverlay.classList.add('open');

  document.getElementById('btn-close-modal').addEventListener('click', () => {
    modalOverlay.classList.remove('open');
  });

  document.getElementById('btn-submit-reply').addEventListener('click', async () => {
    const input = document.getElementById('input-reply-modal');
    if (input.value.trim()) {
      await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leccionId, parentId: commentId, contenido: input.value.trim() })
      });
      modalOverlay.classList.remove('open');
      loadComments(leccionId);
    }
  });
}

/* ==========================================================================
   VIEW: EXAM
   ========================================================================== */
function renderExamView() {
  viewTitle.textContent = 'Evaluación Final';
  const progress = courseData.progress || { examAttempts: 0, passed: false };
  const answers = {};

  if (progress.examAttempts >= courseData.examen.intentosMaximos && !progress.passed) {
    viewRoot.innerHTML = `
      <div class="result-box failed">
        <div class="result-icon"><i class="tabler-lock"></i></div>
        <h2>Intentos Agotados</h2>
        <p>Has superado el número de intentos permitidos (${courseData.examen.intentosMaximos}). Contacta con el área administrativa para reiniciar tu evaluación.</p>
        <button class="btn btn-secondary" id="btn-exit-exam" style="margin-top:1rem"><i class="tabler-arrow-left"></i> Volver al aula</button>
      </div>
    `;
    document.getElementById('btn-exit-exam').addEventListener('click', () => navigate('classroom'));
    return;
  }

  viewRoot.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <h2><i class="tabler-clipboard-text"></i> ${courseData.examen.titulo}</h2>
        <span style="font-weight:700; color:var(--warning)">Intento ${progress.examAttempts + 1} de ${courseData.examen.intentosMaximos}</span>
      </div>
      <p style="color:var(--text-muted); margin-bottom:2rem">Responde todas las preguntas de la evaluación. Requiere una nota mínima de aprobación de <strong>${courseData.examen.puntajeAprobacion}/20</strong>.</p>
      
      <div class="exam-layout">
        ${courseData.examen.preguntas.map((q, idx) => `
          <div class="question-card" id="q-card-${q.id}">
            <div class="question-header">
              <div class="question-number">${idx + 1}</div>
              <span class="question-text">${q.texto}</span>
            </div>
            <div class="options-list">
              ${q.opciones.map(opt => `
                <div class="option-item" data-question-id="${q.id}" data-option-id="${opt.id}">
                  <div class="option-radio"></div>
                  <span class="option-text">${opt.texto}</span>
                </div>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>
      
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:3rem; border-top:1px solid var(--border-color); padding-top:2rem">
        <button class="btn btn-secondary" id="btn-exit-exam-2"><i class="tabler-chevron-left"></i> Regresar</button>
        <button class="btn btn-primary" id="btn-submit-exam" disabled><i class="tabler-send"></i> Enviar Evaluación</button>
      </div>
    </div>
  `;

  document.getElementById('btn-exit-exam-2').addEventListener('click', () => navigate('classroom'));

  const optionItems = viewRoot.querySelectorAll('.option-item');
  const submitBtn = document.getElementById('btn-submit-exam');

  optionItems.forEach(item => {
    item.addEventListener('click', () => {
      const qId = item.getAttribute('data-question-id');
      const optId = item.getAttribute('data-option-id');

      viewRoot.querySelectorAll(`.option-item[data-question-id="${qId}"]`).forEach(sibling => {
        sibling.classList.remove('selected');
      });

      item.classList.add('selected');
      answers[qId] = optId;

      const answeredCount = Object.keys(answers).length;
      if (answeredCount === courseData.examen.preguntas.length) {
        submitBtn.removeAttribute('disabled');
      }
    });
  });

  submitBtn.addEventListener('click', async () => {
    const res = await fetch('/api/exam/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers })
    });
    const result = await res.json();
    if (res.ok) {
      renderExamResult(result);
    } else {
      alert(result.error);
    }
  });
}

function renderExamResult(result) {
  viewRoot.innerHTML = `
    <div class="result-box ${result.passed ? 'passed' : 'failed'}">
      <div class="result-icon"><i class="tabler-${result.passed ? 'trophy' : 'circle-x'}"></i></div>
      <h2>${result.passed ? '¡Felicidades, Aprobaste!' : 'No alcanzaste la nota mínima'}</h2>
      
      <div class="score-display">Nota: ${result.score}/20</div>
      <p style="color:var(--text-muted)">Preguntas correctas: ${result.correctCount} de ${result.totalQuestions}</p>
      
      <div style="margin-top:2rem; display:flex; gap:1rem; flex-wrap:wrap; justify-content:center">
        <button class="btn btn-secondary" id="btn-result-back"><i class="tabler-school"></i> Volver al aula</button>
        ${result.passed 
          ? `<button class="btn btn-primary" id="btn-result-cert"><i class="tabler-certificate"></i> Ver Certificado</button>`
          : result.attemptsLeft > 0 
            ? `<button class="btn btn-primary" id="btn-result-retry" style="background:var(--warning)"><i class="tabler-refresh"></i> Reintentar (${result.attemptsLeft} intentos restantes)</button>`
            : ''
        }
      </div>
    </div>
  `;

  document.getElementById('btn-result-back').addEventListener('click', () => navigate('classroom'));

  const certBtn = document.getElementById('btn-result-cert');
  if (certBtn) {
    certBtn.addEventListener('click', () => renderCertificateView());
  }

  const retryBtn = document.getElementById('btn-result-retry');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => renderExamView());
  }
}

/* ==========================================================================
   VIEW: CERTIFICATE & PDF EXPORT
   ========================================================================== */
async function renderCertificateView() {
  viewTitle.textContent = 'Mi Certificado Académico';
  const progress = courseData.progress || {};

  const response = await fetch(`/api/certificates/validate?code=${progress.certificateCode}`);
  const cert = await response.json();

  if (!response.ok) {
    viewRoot.innerHTML = `<div class="result-box failed"><h2>Certificado no emitido</h2><p>Debes aprobar el examen final para generar tu certificado.</p></div>`;
    return;
  }

  const cleanHash = "SHA-256: 4f98d7e2c6a0b1c9d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5";

  viewRoot.innerHTML = `
    <div class="certificate-preview-box">
      <div class="certificate-border-glow"></div>
      <div class="certificate-logo">EDUFORGE</div>
      <div class="cert-header">Certificado de Aprobación</div>
      <div class="cert-title">Otorgado a:</div>
      <div class="cert-name">${cert.estudiante}</div>
      <div class="cert-to">Por haber aprobado con éxito el programa especial de:</div>
      <div style="font-size:1.4rem; font-weight:800; color:var(--primary); margin-bottom: 2rem">${cert.curso}</div>
      
      <p class="cert-description">
        Emitido con fecha del <strong>${cert.fecha}</strong> al haber cumplido satisfactoriamente con todos los requisitos académicos del curso y aprobado la evaluación final con una nota sobresaliente de <strong>${cert.nota}/20</strong>.
      </p>
      
      <div class="cert-footer-info">
        <div class="cert-sign-box">
          <div class="cert-signature">${cert.gerente}</div>
          <div class="cert-sign-title">Gerente General</div>
        </div>
        <div class="cert-sign-box">
          <div class="cert-signature">${cert.directora}</div>
          <div class="cert-sign-title">Directora Académica</div>
        </div>
      </div>
      
      <div class="cert-code">ID de Autenticidad: ${progress.certificateCode}</div>
      <div class="crypto-hash" style="position:absolute; bottom:1rem; left:2rem; width:45%; text-align:left; border:none; padding:0; background:none">
        Firma Block: <span style="font-family:monospace; font-size:0.6rem">${cleanHash}</span>
      </div>
    </div>
    
    <div style="margin-top:2rem; text-align:center">
      <button class="btn btn-primary" id="btn-download-cert-pdf"><i class="tabler-file-download"></i> Descargar en PDF</button>
      <button class="btn btn-secondary" id="btn-cert-back-class" style="margin-left:1rem"><i class="tabler-school"></i> Volver a Clases</button>
    </div>
  `;

  document.getElementById('btn-cert-back-class').addEventListener('click', () => navigate('classroom'));
  
  document.getElementById('btn-download-cert-pdf').addEventListener('click', () => {
    downloadCertificatePDF(progress.certificateCode, cert, cleanHash);
  });
}

function downloadCertificatePDF(certCode, certObj, hashStr) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(1.5);
  doc.rect(10, 10, 277, 190);
  
  doc.setDrawColor(163, 230, 53);
  doc.setLineWidth(0.5);
  doc.rect(12, 12, 273, 186);

  doc.setFillColor(11, 19, 41);
  doc.rect(13, 13, 271, 184, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.text('EDUFORGE ACADEMY', 148, 40, { align: 'center' });

  doc.setTextColor(163, 230, 53);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'normal');
  doc.text('CERTIFICADO DE APROBACIÓN', 148, 55, { align: 'center' });

  doc.setTextColor(148, 163, 184);
  doc.setFontSize(10);
  doc.text('Otorgado con honor y reconocimiento a:', 148, 75, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.text(certObj.estudiante, 148, 90, { align: 'center' });

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text('Por haber acreditado y aprobado satisfactoriamente el programa de especialización:', 148, 105, { align: 'center' });

  doc.setTextColor(16, 185, 129);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(certObj.curso, 148, 118, { align: 'center' });

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Emitido el ${certObj.fecha} con una calificación sobresaliente de ${certObj.nota}/20.`, 148, 130, { align: 'center' });

  doc.setDrawColor(255, 255, 255, 0.1);
  doc.line(45, 160, 115, 160);
  doc.line(180, 160, 250, 160);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(12);
  doc.text(certObj.gerente, 80, 157, { align: 'center' });
  doc.text(certObj.directora, 215, 157, { align: 'center' });

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Gerente General', 80, 166, { align: 'center' });
  doc.text('Directora Académica', 215, 166, { align: 'center' });

  doc.setTextColor(100, 116, 139);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7);
  doc.text(`ID DE VERIFICACIÓN: ${certCode}`, 258, 182, { align: 'right' });
  doc.text(`HASH INTEGRIDAD: ${hashStr}`, 16, 182, { align: 'left' });

  doc.save(`certificado_${certCode.toLowerCase()}.pdf`);
}

/* ==========================================================================
   VIEW: CATALOG & INTERACTIVE CHECKOUT & TAXES
   ========================================================================== */
async function renderCatalogView() {
  viewTitle.textContent = 'Explorar Cursos';
  
  const response = await fetch('/api/catalog');
  const catalog = await response.json();

  let bannerHtml = '';
  if (financeSettings.globalDiscount > 0) {
    bannerHtml = `
      <div class="alert-message success" style="margin-bottom:1.5rem; justify-content:center; gap:0.5rem">
        <i class="tabler-flame-filled animated" style="color:var(--warning)"></i>
        <strong>¡OFERTA CYBEREDC ACTIVA!</strong>
        <span>Todos los cursos tienen un <strong>${financeSettings.globalDiscount}% de descuento</strong> automático aplicado.</span>
      </div>
    `;
  }

  viewRoot.innerHTML = `
    ${bannerHtml}
    <div class="catalog-grid">
      ${catalog.map(c => {
        // Compute active price with global discount
        let displayPrice = '';
        if (isNaN(parseFloat(c.precio))) {
          displayPrice = c.precio; // "Empresa (SaaS)" or "GRATIS"
        } else {
          const rawVal = parseFloat(c.precio);
          if (rawVal === 0) {
            displayPrice = 'GRATIS';
          } else {
            const finalVal = rawVal * (1 - (financeSettings.globalDiscount / 100));
            displayPrice = formatPrice(finalVal);
          }
        }

        return `
          <div class="catalog-card">
            <div class="catalog-header">
              <span class="catalog-category">${c.categoria}</span>
              <span class="catalog-price" id="catalog-price-${c.id}">${displayPrice}</span>
            </div>
            <h3 class="catalog-title">${c.titulo}</h3>
            
            <div class="catalog-footer">
              ${c.estado === 'adquirido'
                ? `<button class="btn btn-secondary btn-catalog-learn" data-id="${c.id}"><i class="tabler-school"></i> Estudiar</button>`
                : `<button class="btn btn-primary btn-catalog-buy" data-id="${c.id}"><i class="tabler-shopping-cart"></i> Inscribirse</button>`
              }
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  viewRoot.querySelectorAll('.btn-catalog-learn').forEach(btn => {
    btn.addEventListener('click', () => {
      const firstLec = courseData.modulos[0].lecciones[0];
      activeLessonId = firstLec ? firstLec.id : null;
      navigate('classroom');
    });
  });

  viewRoot.querySelectorAll('.btn-catalog-buy').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const item = catalog.find(c => c.id === id);
      openCheckoutModal(item);
    });
  });
}

function openCheckoutModal(item) {
  let cyberDiscount = financeSettings.globalDiscount;
  let originalPriceFloat = parseFloat(item.precio) || 0;
  let couponDiscount = 0;
  let appliedCouponCode = '';

  const renderCheckoutBody = () => {
    // Total discount applied
    let totalDiscountPercent = cyberDiscount + couponDiscount;
    if (totalDiscountPercent > 100) totalDiscountPercent = 100;
    
    // Net total to pay
    let netTotal = originalPriceFloat * (1 - (totalDiscountPercent / 100));
    
    // Taxes calculations
    let subtotal = netTotal;
    let taxAmount = 0;
    
    if (financeSettings.enableTax && netTotal > 0) {
      // Net price includes tax, so we extract it: Subtotal = Total / (1 + Rate)
      subtotal = netTotal / (1 + (financeSettings.taxRate / 100));
      taxAmount = netTotal - subtotal;
    }

    modalContentRoot.innerHTML = `
      <div class="checkout-modal">
        <h2><i class="tabler-credit-card"></i> Inscribirse al Curso</h2>
        <p style="color:var(--text-muted); margin-bottom:1.5rem">
          Adquiriendo: <strong>${item.titulo}</strong>
        </p>
        
        <div id="checkout-form-container">
          <!-- Price breakdown table -->
          <div style="background-color:rgba(255,255,255,0.02); border:1px solid var(--border-color); padding:1.25rem; border-radius:8px; margin-bottom:1.5rem; display:flex; flex-direction:column; gap:0.6rem">
            <div style="display:flex; justify-content:space-between; font-size:0.85rem; color:var(--text-muted)">
              <span>Precio Base:</span>
              <span>${formatPrice(originalPriceFloat)}</span>
            </div>
            
            ${totalDiscountPercent > 0 ? `
              <div style="display:flex; justify-content:space-between; font-size:0.85rem; color:var(--danger)">
                <span>Descuento aplicado (${totalDiscountPercent}%):</span>
                <span>- ${formatPrice(originalPriceFloat - netTotal)}</span>
              </div>
            ` : ''}

            ${financeSettings.enableTax ? `
              <div style="display:flex; justify-content:space-between; font-size:0.85rem; color:var(--text-muted); border-top:1px dashed var(--border-color); padding-top:0.5rem">
                <span>Subtotal (Neto):</span>
                <span>${formatPrice(subtotal)}</span>
              </div>
              <div style="display:flex; justify-content:space-between; font-size:0.85rem; color:var(--text-muted)">
                <span>Impuesto (IGV ${financeSettings.taxRate}%):</span>
                <span>${formatPrice(taxAmount)}</span>
              </div>
            ` : ''}

            <div style="display:flex; justify-content:space-between; font-size:1.1rem; font-weight:800; border-top:1px solid var(--border-color); padding-top:0.75rem">
              <span>Total a Pagar:</span>
              <span style="color:var(--secondary)">${formatPrice(netTotal)}</span>
            </div>
          </div>

          <!-- Coupon Input -->
          <div class="form-group" style="margin-bottom:1.5rem">
            <label>¿Tienes un cupón de descuento?</label>
            <div style="display:flex; gap:0.5rem; margin-top:0.25rem">
              <input type="text" class="form-control" placeholder="Ej: IPG50" id="input-coupon-code" value="${appliedCouponCode}" style="text-transform:uppercase">
              <button class="btn btn-secondary" id="btn-apply-coupon" style="padding:0 1rem">Aplicar</button>
            </div>
            <div id="coupon-feedback" style="font-size:0.8rem; margin-top:0.35rem; display:none"></div>
          </div>

          <!-- Payment Inputs -->
          <div class="form-group">
            <label>Número de Tarjeta</label>
            <input type="text" class="form-control" placeholder="4111 2222 3333 4444" id="checkout-card-num">
          </div>
          <div class="card-inputs-grid">
            <div class="form-group">
              <label>Expiración</label>
              <input type="text" class="form-control" placeholder="MM/AA" id="checkout-card-exp">
            </div>
            <div class="form-group">
              <label>CVC</label>
              <input type="password" class="form-control" placeholder="123" id="checkout-card-cvc">
            </div>
          </div>
          <button class="btn btn-primary" id="btn-submit-payment" style="width:100%; justify-content:center; margin-top:1rem">Pagar y Matricularse</button>
        </div>
      </div>
    `;

    // Apply Coupon handler
    document.getElementById('btn-apply-coupon').addEventListener('click', async () => {
      const codeInput = document.getElementById('input-coupon-code');
      const feedback = document.getElementById('coupon-feedback');
      const code = codeInput.value.trim().toUpperCase();
      
      if (!code) return;

      const res = await fetch(`/api/coupons/validate?code=${encodeURIComponent(code)}`);
      if (res.ok) {
        const coupon = await res.json();
        couponDiscount = coupon.value;
        appliedCouponCode = code;
        
        renderCheckoutBody();
        
        const feedbackNew = document.getElementById('coupon-feedback');
        feedbackNew.textContent = `¡Cupón ${code} aplicado! Descuento de ${couponDiscount}% añadido.`;
        feedbackNew.style.color = 'var(--primary)';
        feedbackNew.style.display = 'block';
      } else {
        feedback.textContent = 'Cupón no válido.';
        feedback.style.color = 'var(--danger)';
        feedback.style.display = 'block';
      }
    });

    // Payment submit handler
    document.getElementById('btn-submit-payment').addEventListener('click', () => {
      const container = document.getElementById('checkout-form-container');
      container.innerHTML = `
        <div class="processing-overlay">
          <div class="spinner"></div>
          <h4 style="font-weight:700; margin-top:1rem">Procesando pago seguro...</h4>
          <p style="font-size:0.8rem; color:var(--text-dark)">Por favor no cierres esta ventana</p>
        </div>
      `;

      setTimeout(async () => {
        const res = await fetch('/api/course/buy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ courseId: item.id })
        });

        if (res.ok) {
          container.innerHTML = `
            <div class="processing-overlay">
              <i class="tabler-circle-check-filled success-icon-animation"></i>
              <h4 style="font-weight:800; margin-top:1rem; color:var(--primary)">¡Inscripción Exitosa!</h4>
              <p style="font-size:0.85rem; color:var(--text-muted); text-align:center">El curso ha sido añadido a tu aula virtual.</p>
              <button class="btn btn-primary" id="btn-checkout-success-done" style="margin-top:1.5rem">Ir a Mi Dashboard</button>
            </div>
          `;
          document.getElementById('btn-checkout-success-done').addEventListener('click', () => {
            modalOverlay.classList.remove('open');
            navigate('dashboard');
          });
        } else {
          container.innerHTML = `
            <div class="processing-overlay">
              <i class="tabler-circle-x-filled" style="font-size:3.5rem; color:var(--danger)"></i>
              <h4 style="font-weight:800; margin-top:1rem; color:var(--danger)">Pago Rechazado</h4>
              <p style="font-size:0.85rem; color:var(--text-muted)">Hubo un problema al procesar la tarjeta.</p>
              <button class="btn btn-secondary" id="btn-checkout-fail-close" style="margin-top:1.5rem">Cerrar</button>
            </div>
          `;
          document.getElementById('btn-checkout-fail-close').addEventListener('click', () => {
            modalOverlay.classList.remove('open');
          });
        }
      }, 2000);
    });
  };

  renderCheckoutBody();
}

/* ==========================================================================
   VIEW: VALIDATOR
   ========================================================================== */
function renderValidatorView() {
  viewTitle.textContent = 'Validar Autenticidad de Certificado';

  viewRoot.innerHTML = `
    <div class="validator-container">
      <div class="validator-logo" style="color:var(--primary)"><i class="tabler-shield-check"></i> VALIDADOR</div>
      <p style="color:var(--text-muted); margin-bottom:2rem">Ingresa el código único ubicado en la parte inferior del certificado para comprobar su autenticidad y validez en nuestros registros.</p>
      
      <div class="validator-search-bar">
        <input type="text" class="form-control" placeholder="Ej: CER-2026-X8F9A" id="input-cert-code">
        <button class="btn btn-primary" id="btn-search-cert"><i class="tabler-search"></i> Buscar</button>
      </div>
      
      <div id="validator-result-root"></div>
    </div>
  `;

  const searchBtn = document.getElementById('btn-search-cert');
  const inputCode = document.getElementById('input-cert-code');

  const executeSearch = async () => {
    const code = inputCode.value.trim();
    if (!code) return;

    const res = await fetch(`/api/certificates/validate?code=${encodeURIComponent(code)}`);
    const resultRoot = document.getElementById('validator-result-root');

    if (res.ok) {
      const cert = await res.json();
      const mockHash = "SHA-256: 4f98d7e2c6a0b1c9d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5";
      
      resultRoot.innerHTML = `
        <div class="alert-message success">
          <i class="tabler-circle-check-filled" style="font-size:1.5rem"></i>
          <div>
            <strong>CERTIFICADO AUTÉNTICO Y VÁLIDO</strong>
            <p style="font-size:0.8rem; font-weight:normal; margin-top:0.25rem; color:rgba(255,255,255,0.7)">El certificado código ${code.toUpperCase()} se encuentra registrado oficialmente en la cadena de seguridad.</p>
          </div>
        </div>
        
        <div class="panel-card" style="text-align:left">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem">
            <div>
              <span style="font-size:0.8rem; color:var(--text-dark); font-weight:700">ESTUDIANTE</span>
              <p style="font-weight:700; margin-top:0.25rem">${cert.estudiante}</p>
            </div>
            <div>
              <span style="font-size:0.8rem; color:var(--text-dark); font-weight:700">PROGRAMA</span>
              <p style="font-weight:700; margin-top:0.25rem">${cert.curso}</p>
            </div>
            <div>
              <span style="font-size:0.8rem; color:var(--text-dark); font-weight:700">FECHA DE EMISIÓN</span>
              <p style="font-weight:700; margin-top:0.25rem">${cert.fecha}</p>
            </div>
            <div>
              <span style="font-size:0.8rem; color:var(--text-dark); font-weight:700">CALIFICACIÓN</span>
              <p style="font-weight:700; margin-top:0.25rem; color:var(--primary)">${cert.nota}/20 (Aprobado)</p>
            </div>
          </div>
          <div class="crypto-hash" style="margin-top:1.5rem">
            <strong>Blockchain Verification Block:</strong><br>${mockHash}
          </div>
        </div>
      `;
    } else {
      resultRoot.innerHTML = `
        <div class="alert-message danger">
          <i class="tabler-circle-x-filled" style="font-size:1.5rem"></i>
          <div>
            <strong>CÓDIGO DE CERTIFICADO INVÁLIDO</strong>
            <p style="font-size:0.8rem; font-weight:normal; margin-top:0.25rem; color:rgba(255,255,255,0.7)">No se encontraron registros activos para el código ingresado. Verifica e inténtalo de nuevo.</p>
          </div>
        </div>
      `;
    }
  };

  searchBtn.addEventListener('click', executeSearch);
  inputCode.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') executeSearch();
  });
}

/* ==========================================================================
   VIEW: PORTFOLIO & EXTERNAL CERTIFICATES
   ========================================================================== */
async function renderPortfolioView() {
  viewTitle.textContent = 'Mi Portafolio de Certificados';
  const progress = courseData.progress || {};

  const response = await fetch('/api/student/external-certificates');
  const externalList = await response.json();

  let html = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem">
      <p style="color:var(--text-muted)">Administra e integra todos tus certificados en un portafolio profesional consolidado (Blockchain Verified).</p>
      <button class="btn btn-primary" id="btn-upload-external"><i class="tabler-upload"></i> Subir Certificado Externo</button>
    </div>

    <div class="portfolio-grid">
  `;

  if (progress.passed) {
    const mockHash = "SHA-256: 4f98d7e2c6a0b1c9d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5";
    html += `
      <div class="portfolio-card">
        <span class="cert-badge oficial">Oficial (EduForge)</span>
        <i class="tabler-certificate" style="font-size:2.5rem; color:var(--primary)"></i>
        <h3>${courseData.titulo}</h3>
        <div class="meta-inst">EduForge Industrial Academy</div>
        <div class="meta-date">Emitido: ${progress.certificateCode}</div>
        
        <div class="crypto-hash">
          Hash: ${mockHash}
        </div>
        
        <button class="btn btn-secondary" id="btn-portfolio-download-oficial" style="margin-top:auto; font-size:0.8rem; justify-content:center">
          <i class="tabler-file-download"></i> Descargar PDF
        </button>
      </div>
    `;
  }

  externalList.forEach(c => {
    html += `
      <div class="portfolio-card">
        <span class="cert-badge externo">Externo</span>
        <i class="tabler-award" style="font-size:2.5rem; color:var(--warning)"></i>
        <h3>${c.titulo}</h3>
        <div class="meta-inst">${c.institucion}</div>
        <div class="meta-date">Fecha: ${c.fecha}</div>
        
        <div class="crypto-hash">
          Hash: ${c.hash}
        </div>
        
        <a class="btn btn-secondary" href="#" onclick="alert('Descargando archivo: ${c.archivo}'); return false;" style="margin-top:auto; font-size:0.8rem; justify-content:center; text-decoration:none">
          <i class="tabler-external-link"></i> Ver Adjunto
        </a>
      </div>
    `;
  });

  if (!progress.passed && externalList.length === 0) {
    html += `
      <div style="grid-column:1/-1; text-align:center; padding:4rem 0; color:var(--text-dark)">
        <i class="tabler-briefcase" style="font-size:4rem; margin-bottom:1rem; display:block"></i>
        <h3>Tu portafolio está vacío</h3>
        <p>Completa y aprueba tu curso para ganar tu certificado oficial, o sube tus diplomas de otros institutos.</p>
      </div>
    `;
  }

  html += `</div>`;
  viewRoot.innerHTML = html;

  const btnDownloadOficial = document.getElementById('btn-portfolio-download-oficial');
  if (btnDownloadOficial) {
    btnDownloadOficial.addEventListener('click', async () => {
      const res = await fetch(`/api/certificates/validate?code=${progress.certificateCode}`);
      const cert = await res.json();
      downloadCertificatePDF(progress.certificateCode, cert, "SHA-256: 4f98d7e2c6a0b1c9d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5");
    });
  }

  document.getElementById('btn-upload-external').addEventListener('click', () => {
    openUploadExternalModal();
  });
}

function openUploadExternalModal() {
  modalContentRoot.innerHTML = `
    <h3 style="margin-bottom:1.5rem; font-weight:900"><i class="tabler-upload"></i> Subir Certificado Externo</h3>
    
    <div class="form-group">
      <label>Título de la Certificación</label>
      <input type="text" class="form-control" id="form-ext-title" placeholder="Ej: Especialista en Lean Manufacturing">
    </div>
    
    <div class="form-group">
      <label>Institución Emisora</label>
      <input type="text" class="form-control" id="form-ext-inst" placeholder="Ej: TECSUP, SENATI, PUCP">
    </div>
    
    <div class="form-group">
      <label>Fecha de Emisión</label>
      <input type="date" class="form-control" id="form-ext-date">
    </div>

    <div class="form-group" style="margin-bottom:2rem">
      <label>Adjuntar Documento (PDF/Imagen)</label>
      <input type="file" class="form-control" id="form-ext-file">
    </div>

    <div style="display:flex; justify-content:flex-end; gap:0.75rem">
      <button class="btn btn-secondary" id="btn-close-ext-modal">Cancelar</button>
      <button class="btn btn-primary" id="btn-save-ext-cert">Guardar en Portafolio</button>
    </div>
  `;

  modalOverlay.classList.add('open');

  document.getElementById('btn-close-ext-modal').addEventListener('click', () => {
    modalOverlay.classList.remove('open');
  });

  document.getElementById('btn-save-ext-cert').addEventListener('click', async () => {
    const title = document.getElementById('form-ext-title').value.trim();
    const inst = document.getElementById('form-ext-inst').value.trim();
    const date = document.getElementById('form-ext-date').value;
    const fileInput = document.getElementById('form-ext-file');
    const fileName = fileInput.files[0] ? fileInput.files[0].name : "diploma_digital.pdf";

    if (!title || !inst || !date) {
      alert('Por favor completa todos los campos.');
      return;
    }

    await fetch('/api/student/external-certificates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titulo: title, institucion: inst, fecha: date, archivo: fileName })
    });

    modalOverlay.classList.remove('open');
    renderPortfolioView();
    alert('Certificado guardado con éxito en tu portafolio personal.');
  });
}

/* ==========================================================================
   VIEW: B2B STUDENT QUOTATIONS REQUESTER
   ========================================================================== */
async function renderB2BQuotesStudentView() {
  viewTitle.textContent = 'Solicitar Licencias Corporativas B2B';

  const res = await fetch('/api/admin/quotes');
  const quotesList = await res.json();

  viewRoot.innerHTML = `
    <div class="layout-split">
      <div class="panel-card">
        <div class="panel-header">
          <h2><i class="tabler-file-text"></i> Historial de Cotizaciones de la Empresa</h2>
          <button class="btn btn-primary" id="btn-student-request-quote"><i class="tabler-plus"></i> Solicitar Licencias</button>
        </div>

        <div class="admin-table-container">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Curso</th>
                <th>Licencias</th>
                <th>Precio Unit.</th>
                <th>Total Propuesto</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${quotesList.length === 0 ? `<tr><td colspan="6" style="text-align:center; color:var(--text-dark)">No hay solicitudes registradas.</td></tr>` : ''}
              ${quotesList.map(q => `
                <tr>
                  <td>${q.fecha}</td>
                  <td><strong>${q.curso}</strong></td>
                  <td>${q.licencias} accesos</td>
                  <td>${formatPrice(q.precioUnitario)}</td>
                  <td><strong style="color:var(--primary)">${formatPrice(q.total)}</strong></td>
                  <td>
                    <span style="font-size:0.75rem; font-weight:800; padding:0.25rem 0.5rem; border-radius:4px; 
                      background: ${q.estado === 'aprobada' ? 'var(--primary-glow)' : 'var(--warning-glow)'}; 
                      color: ${q.estado === 'aprobada' ? 'var(--primary)' : 'var(--warning)'}">
                      ${q.estado.toUpperCase()}
                    </span>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel-card" style="background:rgba(255,255,255,0.01)">
        <h3>¿Qué es el Cotizador Corporativo?</h3>
        <p style="color:var(--text-muted); font-size:0.85rem; margin-top:0.5rem; line-height:1.5">
          Como administrador de tu organización, puedes solicitar un lote de licencias de capacitación para tu personal. El administrador de la academia evaluará la cotización y ofrecerá descuentos por volumen, emitiendo una propuesta formal en PDF para tu aprobación.
        </p>
      </div>
    </div>
  `;

  document.getElementById('btn-student-request-quote').addEventListener('click', () => {
    openStudentQuoteModal();
  });
}

function openStudentQuoteModal() {
  modalContentRoot.innerHTML = `
    <h3 style="margin-bottom:1.5rem; font-weight:900"><i class="tabler-file-text"></i> Solicitar Propuesta Comercial</h3>

    <div class="form-group">
      <label>Curso de Interés</label>
      <select class="form-control" id="quote-form-course">
        <option value="Supervisor SSOMAC">Supervisor SSOMAC</option>
        <option value="Economía Circular">Economía Circular</option>
        <option value="Derecho Ambiental">Derecho Ambiental</option>
      </select>
    </div>

    <div class="form-group" style="margin-bottom:2rem">
      <label>Cantidad de Licencias / Alumnos a capacitar</label>
      <input type="number" class="form-control" id="quote-form-licenses" min="5" value="10">
    </div>

    <div style="display:flex; justify-content:flex-end; gap:0.75rem">
      <button class="btn btn-secondary" id="btn-close-qmodal">Cancelar</button>
      <button class="btn btn-primary" id="btn-send-qrequest">Enviar Solicitud</button>
    </div>
  `;

  modalOverlay.classList.add('open');

  document.getElementById('btn-close-qmodal').addEventListener('click', () => {
    modalOverlay.classList.remove('open');
  });

  document.getElementById('btn-send-qrequest').addEventListener('click', async () => {
    const curso = document.getElementById('quote-form-course').value;
    const licencias = parseInt(document.getElementById('quote-form-licenses').value) || 0;

    if (licencias < 1) {
      alert('Ingresa una cantidad de licencias válida.');
      return;
    }

    // Dynamic price calculation based on licenses requested (B2B discount)
    let basePrice = 300.00;
    if (curso === 'Economía Circular') basePrice = 890.00;
    
    // Scale discount: 10+ is 20% off, 50+ is 40% off
    let unitPrice = basePrice;
    if (licencias >= 50) unitPrice = basePrice * 0.6;
    else if (licencias >= 10) unitPrice = basePrice * 0.8;

    const total = unitPrice * licencias;

    await fetch('/api/admin/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'add',
        empresa: currentUser.b2b.nombre,
        curso,
        licencias,
        precioUnitario: unitPrice,
        total
      })
    });

    modalOverlay.classList.remove('open');
    renderB2BQuotesStudentView();
    alert('Tu solicitud de cotización ha sido enviada al administrador.');
  });
}

/* ==========================================================================
   VIEW: B2B SUPER ADMIN CONFIG CONSOLE (5 TABS)
   ========================================================================== */
async function renderB2BConfigView() {
  viewTitle.textContent = 'Consola de Configuración SaaS y Empresas';
  
  viewRoot.innerHTML = `
    <!-- Tabs Navigation -->
    <div class="admin-tab-nav">
      <button class="admin-tab ${currentB2BTab === 'b2b-companies' ? 'active' : ''}" data-tab="b2b-companies"><i class="tabler-building"></i> Empresas & Planes</button>
      <button class="admin-tab ${currentB2BTab === 'b2b-courses' ? 'active' : ''}" data-tab="b2b-courses"><i class="tabler-compass"></i> Cursos & Precios</button>
      <button class="admin-tab ${currentB2BTab === 'b2b-coupons' ? 'active' : ''}" data-tab="b2b-coupons"><i class="tabler-ticket"></i> Cupones</button>
      <button class="admin-tab ${currentB2BTab === 'b2b-quotes' ? 'active' : ''}" data-tab="b2b-quotes"><i class="tabler-file-analytics"></i> Cotizaciones B2B</button>
      <button class="admin-tab ${currentB2BTab === 'b2b-settings' ? 'active' : ''}" data-tab="b2b-settings"><i class="tabler-coin"></i> Finanzas & Cyber</button>
      <button class="admin-tab ${currentB2BTab === 'b2b-collaborators' ? 'active' : ''}" data-tab="b2b-collaborators"><i class="tabler-users"></i> Colaboradores</button>
    </div>

    <!-- Dynamic tab content -->
    <div id="b2b-tab-content" class="animated">
      <!-- Injected dynamically -->
    </div>
  `;

  // Tab change handlers
  viewRoot.querySelectorAll('.admin-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      currentB2BTab = tab.getAttribute('data-tab');
      renderB2BConfigView();
    });
  });

  if (currentB2BTab === 'b2b-companies') {
    renderB2BCompaniesTab();
  } else if (currentB2BTab === 'b2b-courses') {
    renderB2BCoursesTab();
  } else if (currentB2BTab === 'b2b-coupons') {
    renderB2BCouponsTab();
  } else if (currentB2BTab === 'b2b-quotes') {
    renderB2BQuotesAdminTab();
  } else if (currentB2BTab === 'b2b-settings') {
    renderB2BFinanceSettingsTab();
  } else {
    renderB2BCollaboratorsTab();
  }
}

async function renderB2BCompaniesTab() {
  const content = document.getElementById('b2b-tab-content');
  
  const res = await fetch('/api/admin/b2b');
  const companies = await res.json();

  content.innerHTML = `
    <div class="b2b-config-grid">
      ${Object.keys(companies).map(key => {
        const c = companies[key];
        return `
          <div class="b2b-card" id="b2b-card-${key}">
            <div style="display:flex; justify-content:space-between; align-items:center">
              <h3>${c.nombre}</h3>
              <span class="catalog-category" style="background:var(--primary-glow); color:var(--primary)">${c.plan}</span>
            </div>
            
            <div class="form-group">
              <label>Plan SaaS Contratado</label>
              <select class="form-control select-b2b-plan" data-id="${key}">
                <option value="Basic Plan" ${c.plan === 'Basic Plan' ? 'selected' : ''}>Basic Plan (Precios ocultos)</option>
                <option value="Enterprise Premium" ${c.plan === 'Enterprise Premium' ? 'selected' : ''}>Enterprise Premium (Ilimitado)</option>
              </select>
            </div>

            <div class="form-group">
              <label>Color de Marca Corporativa</label>
              <div class="color-dot-picker">
                <div class="color-dot ${c.themeColor === '#0ea5e9' ? 'selected' : ''}" style="background-color:#0ea5e9" data-color="#0ea5e9" data-id="${key}"></div>
                <div class="color-dot ${c.themeColor === '#f59e0b' ? 'selected' : ''}" style="background-color:#f59e0b" data-color="#f59e0b" data-id="${key}"></div>
                <div class="color-dot ${c.themeColor === '#10b981' ? 'selected' : ''}" style="background-color:#10b981" data-color="#10b981" data-id="${key}"></div>
                <div class="color-dot ${c.themeColor === '#ec4899' ? 'selected' : ''}" style="background-color:#ec4899" data-color="#ec4899" data-id="${key}"></div>
              </div>
            </div>

            <div style="display:flex; flex-direction:column; gap:0.75rem; margin-top:0.5rem">
              <div style="display:flex; justify-content:space-between; align-items:center">
                <span style="font-size:0.85rem; font-weight:600">Habilitar Precios de Cursos</span>
                <input type="checkbox" class="chk-b2b-prices" data-id="${key}" ${c.habilitarPrecios ? 'checked' : ''}>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center">
                <span style="font-size:0.85rem; font-weight:600">Permitir Exámenes y Evaluaciones</span>
                <input type="checkbox" class="chk-b2b-exams" data-id="${key}" ${c.habilitarExamenes ? 'checked' : ''}>
              </div>
            </div>

            <button class="btn btn-primary btn-save-b2b" data-id="${key}" style="margin-top:1rem; justify-content:center"><i class="tabler-device-floppy"></i> Guardar Ajustes</button>
          </div>
        `;
      }).join('')}
    </div>
  `;

  content.querySelectorAll('.color-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      const companyId = dot.getAttribute('data-id');
      const container = document.getElementById(`b2b-card-${companyId}`);
      container.querySelectorAll('.color-dot').forEach(d => d.classList.remove('selected'));
      dot.classList.add('selected');
    });
  });

  content.querySelectorAll('.btn-save-b2b').forEach(btn => {
    btn.addEventListener('click', async () => {
      const companyId = btn.getAttribute('data-id');
      const card = document.getElementById(`b2b-card-${companyId}`);
      
      const planVal = card.querySelector('.select-b2b-plan').value;
      const themeDot = card.querySelector('.color-dot.selected');
      const themeColor = themeDot ? themeDot.getAttribute('data-color') : '#10b981';
      const enablePrices = card.querySelector('.chk-b2b-prices').checked;
      const enableExams = card.querySelector('.chk-b2b-exams').checked;

      const res = await fetch('/api/admin/b2b/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          plan: planVal,
          themeColor,
          habilitarPrecios: enablePrices,
          habilitarExamenes: enableExams
        })
      });

      if (res.ok) {
        alert('Configuración corporativa guardada con éxito.');
        renderB2BConfigView();
      }
    });
  });
}

async function renderB2BCoursesTab() {
  const content = document.getElementById('b2b-tab-content');
  
  const res = await fetch('/api/catalog');
  const catalog = await res.json();

  content.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <h2><i class="tabler-compass"></i> Cursos y Precios en el Catálogo</h2>
        <button class="btn btn-primary" id="btn-admin-add-course"><i class="tabler-plus"></i> Agregar Curso</button>
      </div>

      <div class="admin-table-container">
        <table class="admin-table">
          <thead>
            <tr>
              <th>ID del Curso</th>
              <th>Título del Curso</th>
              <th>Categoría</th>
              <th>Precio de Venta</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${catalog.map(c => `
              <tr>
                <td><code style="font-size:0.75rem">${c.id}</code></td>
                <td><strong>${c.titulo}</strong></td>
                <td><span class="catalog-category">${c.categoria}</span></td>
                <td><strong style="color:var(--secondary)">${formatPrice(c.precio)}</strong></td>
                <td>
                  <span style="font-size:0.75rem; font-weight:800; padding:0.2rem 0.5rem; border-radius:4px; 
                    background: ${c.estado === 'adquirido' ? 'var(--primary-glow)' : 'rgba(255,255,255,0.05)'}; 
                    color: ${c.estado === 'adquirido' ? 'var(--primary)' : 'var(--text-muted)'}">
                    ${c.estado === 'adquirido' ? 'Adquirido' : 'Disponible'}
                  </span>
                </td>
                <td>
                  <button class="btn-icon btn-admin-edit-course" data-id="${c.id}"><i class="tabler-pencil"></i></button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('btn-admin-add-course').addEventListener('click', () => {
    openCourseEditModal(null);
  });

  content.querySelectorAll('.btn-admin-edit-course').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const item = catalog.find(c => c.id === id);
      openCourseEditModal(item);
    });
  });
}

function openCourseEditModal(item = null) {
  const isEdit = !!item;
  
  modalContentRoot.innerHTML = `
    <h3 style="margin-bottom:1.5rem; font-weight:900">
      <i class="tabler-${isEdit ? 'pencil' : 'plus'}"></i> 
      ${isEdit ? 'Editar Curso y Parámetros' : 'Agregar Nuevo Curso'}
    </h3>

    <div style="max-height:480px; overflow-y:auto; padding-right:0.5rem">
      <div class="form-group">
        <label>Título del Curso</label>
        <input type="text" class="form-control" id="course-form-title" placeholder="Ej: Especialista en IPERC" value="${isEdit ? item.titulo : ''}">
      </div>

      <div class="form-group">
        <label>Categoría</label>
        <input type="text" class="form-control" id="course-form-category" placeholder="Ej: Seguridad, Ambiental, Calidad" value="${isEdit ? item.categoria : 'Seguridad'}">
      </div>

      <div class="form-group">
        <label>Precio Base de Venta (Valor numérico puro, ej: 350.00)</label>
        <input type="number" step="0.01" class="form-control" id="course-form-price" placeholder="Ej: 350.00" value="${isEdit ? item.precio : '350.00'}">
      </div>

      <h4 style="margin: 1.5rem 0 0.75rem 0; font-weight:800; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem">Datos del Aula Virtual</h4>

      <div class="form-group">
        <label>Profesor / Instructor (Nombre)</label>
        <input type="text" class="form-control" id="course-form-prof-name" placeholder="Ej: Ing. José" value="${isEdit && courseData.id === item.id ? courseData.profesor.nombre : 'Ing. José'}">
      </div>

      <div class="form-group">
        <label>Profesor / Instructor (Apellido)</label>
        <input type="text" class="form-control" id="course-form-prof-lastname" placeholder="Ej: Saucedo" value="${isEdit && courseData.id === item.id ? courseData.profesor.apellido : 'Saucedo'}">
      </div>

      <div class="form-group">
        <label>Grupo de WhatsApp</label>
        <input type="text" class="form-control" id="course-form-whatsapp" placeholder="Ej: https://chat.whatsapp.com/..." value="${isEdit && courseData.id === item.id ? courseData.whatsappGroup : ''}">
      </div>

      <div class="form-group">
        <label>Brochure PDF Enlace</label>
        <input type="text" class="form-control" id="course-form-brochure" placeholder="Ej: https://..." value="${isEdit && courseData.id === item.id ? courseData.brochure : ''}">
      </div>

      <div class="form-group">
        <label>Descripción Completa del Curso</label>
        <textarea class="form-control" id="course-form-desc" rows="3" placeholder="Ingresa los objetivos del curso...">${isEdit && courseData.id === item.id ? courseData.descripcion : ''}</textarea>
      </div>
    </div>

    <div style="display:flex; justify-content:flex-end; gap:0.75rem; margin-top:2rem; border-top:1px solid var(--border-color); padding-top:1.5rem">
      <button class="btn btn-secondary" id="btn-close-course-modal">Cancelar</button>
      <button class="btn btn-primary" id="btn-save-course-item">Guardar Curso</button>
    </div>
  `;

  modalOverlay.classList.add('open');

  document.getElementById('btn-close-course-modal').addEventListener('click', () => {
    modalOverlay.classList.remove('open');
  });

  document.getElementById('btn-save-course-item').addEventListener('click', async () => {
    const titleVal = document.getElementById('course-form-title').value.trim();
    const catVal = document.getElementById('course-form-category').value.trim();
    const priceVal = document.getElementById('course-form-price').value.trim();
    const profNameVal = document.getElementById('course-form-prof-name').value.trim();
    const profLastnameVal = document.getElementById('course-form-prof-lastname').value.trim();
    const waVal = document.getElementById('course-form-whatsapp').value.trim();
    const brVal = document.getElementById('course-form-brochure').value.trim();
    const descVal = document.getElementById('course-form-desc').value.trim();

    if (!titleVal || !catVal || !priceVal) {
      alert('Ingresa los campos requeridos.');
      return;
    }

    const payload = {
      action: isEdit ? 'edit' : 'add',
      titulo: titleVal,
      categoria: catVal,
      precio: parseFloat(priceVal).toFixed(2),
      profesorNombre: profNameVal,
      profesorApellido: profLastnameVal,
      whatsappGroup: waVal,
      brochure: brVal,
      descripcion: descVal
    };

    if (isEdit) {
      payload.id = item.id;
    }

    const res = await fetch('/api/admin/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      modalOverlay.classList.remove('open');
      renderB2BCoursesTab();
      alert('Curso actualizado.');
    }
  });
}

async function renderB2BCouponsTab() {
  const content = document.getElementById('b2b-tab-content');
  
  const res = await fetch('/api/admin/coupons');
  const coupons = await res.json();

  content.innerHTML = `
    <div class="layout-split">
      <div class="panel-card">
        <div class="panel-header">
          <h2><i class="tabler-ticket"></i> Cupones de Descuento Activos</h2>
          <button class="btn btn-primary" id="btn-admin-add-coupon"><i class="tabler-plus"></i> Crear Cupón</button>
        </div>

        <div class="admin-table-container">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Código de Cupón</th>
                <th>Tipo de Descuento</th>
                <th>Valor / Porcentaje</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              ${coupons.map(c => `
                <tr>
                  <td><code style="font-size:0.9rem; font-weight:800; color:var(--secondary)">${c.code}</code></td>
                  <td>${c.type === 'percent' ? 'Porcentual' : 'Fijo'}</td>
                  <td><strong>${c.value}%</strong></td>
                  <td>
                    <button class="btn-icon delete btn-admin-delete-coupon" data-code="${c.code}"><i class="tabler-trash"></i></button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
      
      <div class="panel-card" style="background:rgba(255,255,255,0.01)">
        <h3>¿Cómo funcionan los cupones?</h3>
        <p style="color:var(--text-muted); font-size:0.85rem; margin-top:0.5rem; line-height:1.5">
          Los cupones se ingresan durante la pasarela de pago del estudiante. Al aplicarse, recalculan dinámicamente el precio final antes de facturar. Un cupón del 100% (ej. <code>IPGFREE</code>) liberará el curso sin costo.
        </p>
      </div>
    </div>
  `;

  document.getElementById('btn-admin-add-coupon').addEventListener('click', () => {
    openCouponAddModal();
  });

  content.querySelectorAll('.btn-admin-delete-coupon').forEach(btn => {
    btn.addEventListener('click', async () => {
      const code = btn.getAttribute('data-code');
      if (confirm(`¿Estás seguro de que deseas eliminar el cupón ${code}?`)) {
        const resDel = await fetch('/api/admin/coupons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete', code })
        });
        if (resDel.ok) {
          renderB2BCouponsTab();
        }
      }
    });
  });
}

function openCouponAddModal() {
  modalContentRoot.innerHTML = `
    <h3 style="margin-bottom:1.5rem; font-weight:900"><i class="tabler-plus"></i> Crear Nuevo Cupón</h3>
    
    <div class="form-group">
      <label>Código del Cupón (ej: VERANO25)</label>
      <input type="text" class="form-control" id="coupon-form-code" placeholder="Ej: SSOMAC30" style="text-transform:uppercase">
    </div>

    <div class="form-group" style="margin-bottom:2rem">
      <label>Porcentaje de Descuento (1 - 100)</label>
      <input type="number" class="form-control" id="coupon-form-value" min="1" max="100" value="20">
    </div>

    <div style="display:flex; justify-content:flex-end; gap:0.75rem">
      <button class="btn btn-secondary" id="btn-close-coupon-modal">Cancelar</button>
      <button class="btn btn-primary" id="btn-save-coupon-item">Crear Cupón</button>
    </div>
  `;

  modalOverlay.classList.add('open');

  document.getElementById('btn-close-coupon-modal').addEventListener('click', () => {
    modalOverlay.classList.remove('open');
  });

  document.getElementById('btn-save-coupon-item').addEventListener('click', async () => {
    const codeVal = document.getElementById('coupon-form-code').value.trim().toUpperCase();
    const valueVal = parseInt(document.getElementById('coupon-form-value').value);

    if (!codeVal || isNaN(valueVal) || valueVal < 1 || valueVal > 100) {
      alert('Ingresa un código de cupón válido y un porcentaje entre 1 y 100.');
      return;
    }

    const res = await fetch('/api/admin/coupons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add', code: codeVal, value: valueVal })
    });

    if (res.ok) {
      modalOverlay.classList.remove('open');
      renderB2BCouponsTab();
      alert('Cupón creado con éxito.');
    }
  });
}

async function renderB2BQuotesAdminTab() {
  const content = document.getElementById('b2b-tab-content');
  
  const res = await fetch('/api/admin/quotes');
  const quotes = await res.json();

  content.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <h2><i class="tabler-file-analytics"></i> Solicitudes de Cotizaciones B2B</h2>
      </div>

      <div class="admin-table-container">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Empresa</th>
              <th>Curso</th>
              <th>Licencias</th>
              <th>Precio Unit.</th>
              <th>Total</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${quotes.length === 0 ? `<tr><td colspan="8" style="text-align:center; color:var(--text-dark)">No hay solicitudes registradas.</td></tr>` : ''}
            ${quotes.map(q => `
              <tr>
                <td>${q.fecha}</td>
                <td><strong>${q.empresa}</strong><br><small style="color:var(--text-dark)">${q.contacto}</small></td>
                <td>${q.curso}</td>
                <td>${q.licencias} accesos</td>
                <td>${formatPrice(q.precioUnitario)}</td>
                <td><strong style="color:var(--primary)">${formatPrice(q.total)}</strong></td>
                <td>
                  <span style="font-size:0.75rem; font-weight:800; padding:0.25rem 0.5rem; border-radius:4px; 
                    background: ${q.estado === 'aprobada' ? 'var(--primary-glow)' : 'var(--warning-glow)'}; 
                    color: ${q.estado === 'aprobada' ? 'var(--primary)' : 'var(--warning)'}">
                    ${q.estado.toUpperCase()}
                  </span>
                </td>
                <td>
                  <div class="list-actions">
                    ${q.estado === 'pendiente' ? `
                      <button class="btn-icon btn-approve-quote" data-id="${q.id}" title="Aprobar Propuesta"><i class="tabler-check" style="color:var(--primary)"></i></button>
                    ` : ''}
                    <button class="btn-icon btn-download-quote-pdf" data-id="${q.id}" title="Descargar Cotización Oficial PDF"><i class="tabler-file-download"></i></button>
                    <button class="btn-icon delete btn-delete-quote" data-id="${q.id}" title="Eliminar"><i class="tabler-trash"></i></button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  content.querySelectorAll('.btn-approve-quote').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const resApp = await fetch('/api/admin/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve', id })
      });
      if (resApp.ok) {
        alert('Cotización comercial aprobada.');
        renderB2BQuotesAdminTab();
      }
    });
  });

  content.querySelectorAll('.btn-delete-quote').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      if (confirm('¿Estás seguro de que deseas eliminar esta cotización?')) {
        const resDel = await fetch('/api/admin/quotes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete', id })
        });
        if (resDel.ok) {
          renderB2BQuotesAdminTab();
        }
      }
    });
  });

  content.querySelectorAll('.btn-download-quote-pdf').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const quote = quotes.find(q => q.id === id);
      downloadQuotePDF(quote);
    });
  });
}

function downloadQuotePDF(q) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  // Draw header card design
  doc.setFillColor(11, 19, 41);
  doc.rect(0, 0, 210, 45, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('EDUFORGE ACADEMY', 15, 20);

  doc.setTextColor(163, 230, 53);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('PROPUESTA COMERCIAL - SERVICIOS DE CAPACITACIÓN B2B', 15, 30);

  doc.setTextColor(100, 116, 139);
  doc.setFont('courier', 'bold');
  doc.text(`COTIZACIÓN N°: ${q.id.toUpperCase()}`, 195, 20, { align: 'right' });
  doc.text(`Fecha: ${q.fecha}`, 195, 30, { align: 'right' });

  // Body details
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('INFORMACIÓN DE LA PROPUESTA', 15, 60);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Cliente corporativo: ${q.empresa}`, 15, 70);
  doc.text(`Contacto autorizado: ${q.contacto}`, 15, 77);
  doc.text(`Estado de la solicitud: ${q.estado.toUpperCase()}`, 15, 84);

  // Table items header
  doc.setFillColor(241, 245, 249);
  doc.rect(15, 95, 180, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Descripción del Servicio', 17, 101);
  doc.text('Licencias', 110, 101);
  doc.text('Precio Unit.', 140, 101);
  doc.text('Total Neto', 175, 101);

  doc.line(15, 95, 195, 95);
  doc.line(15, 105, 195, 105);

  // Table items row
  doc.setFont('helvetica', 'normal');
  doc.text(`Capacitación especializada en: ${q.curso}`, 17, 115);
  doc.text(`${q.licencias} accesos`, 110, 115);
  doc.text(formatPrice(q.precioUnitario), 140, 115);
  doc.text(formatPrice(q.total), 175, 115);

  doc.line(15, 122, 195, 122);

  // Calculations block
  const isPen = financeSettings.currency === 'PEN';
  let totalNet = q.total;
  let subtotal = totalNet;
  let tax = 0;
  if (financeSettings.enableTax) {
    subtotal = totalNet / (1 + (financeSettings.taxRate / 100));
    tax = totalNet - subtotal;
  }

  doc.setFont('helvetica', 'bold');
  doc.text('Subtotal (Neto):', 130, 135);
  doc.text(formatPrice(subtotal), 175, 135);

  if (financeSettings.enableTax) {
    doc.text(`Impuesto (IGV ${financeSettings.taxRate}%):`, 130, 142);
    doc.text(formatPrice(tax), 175, 142);
  }

  doc.setFontSize(12);
  doc.setTextColor(16, 185, 129);
  doc.text('TOTAL PROPUESTO:', 130, 150);
  doc.text(formatPrice(totalNet), 175, 150);

  // Signatures
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.line(75, 185, 135, 185);
  doc.text('Leonardo R. Arias Limaylla', 105, 190, { align: 'center' });
  doc.text('Gerente General - EduForge S.A.C.', 105, 195, { align: 'center' });

  // Save Quote
  doc.save(`cotizacion_${q.id.toLowerCase()}.pdf`);
}

async function renderB2BFinanceSettingsTab() {
  const content = document.getElementById('b2b-tab-content');
  
  content.innerHTML = `
    <div class="layout-split">
      <div class="panel-card">
        <div class="panel-header">
          <h2><i class="tabler-coin"></i> Configuración Financiera y Divisas</h2>
        </div>

        <div class="form-group">
          <label>Moneda Base del Sistema</label>
          <select class="form-control" id="fin-form-currency">
            <option value="PEN" ${financeSettings.currency === 'PEN' ? 'selected' : ''}>Soles Peruanos (PEN - S/)</option>
            <option value="USD" ${financeSettings.currency === 'USD' ? 'selected' : ''}>Dólares Americanos (USD - $)</option>
            <option value="EUR" ${financeSettings.currency === 'EUR' ? 'selected' : ''}>Euros (EUR - €)</option>
          </select>
        </div>

        <div style="display:flex; flex-direction:column; gap:0.75rem; margin-top:1.5rem">
          <div style="display:flex; justify-content:space-between; align-items:center">
            <span style="font-weight:600">Habilitar desglose de Impuestos (IGV)</span>
            <input type="checkbox" id="fin-form-tax-enable" ${financeSettings.enableTax ? 'checked' : ''}>
          </div>
          
          <div class="form-group" id="fin-group-tax-rate" style="margin-top:0.5rem; display: ${financeSettings.enableTax ? 'block' : 'none'}">
            <label>Tasa de Impuestos (%)</label>
            <input type="number" class="form-control" id="fin-form-tax-rate" min="0" max="50" value="${financeSettings.taxRate}">
          </div>
        </div>

        <button class="btn btn-primary" id="btn-save-fin-settings" style="width:100%; justify-content:center; margin-top:2rem"><i class="tabler-device-floppy"></i> Guardar Ajustes Financieros</button>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2><i class="tabler-flame"></i> Campaña de Descuento Global (Cyber)</h2>
        </div>

        <p style="color:var(--text-muted); font-size:0.85rem; margin-bottom:1.5rem">
          Configura una oferta global para todo el catálogo sin requerir cupones. Al activarse superior a <strong>0%</strong>, se mostrará una barra de anuncios en la plataforma y se rebajarán los precios automáticamente.
        </p>

        <div class="form-group">
          <label>Porcentaje de Descuento Cyber (%)</label>
          <input type="number" class="form-control" id="fin-form-global-discount" min="0" max="90" value="${financeSettings.globalDiscount}">
        </div>

        <button class="btn btn-primary" id="btn-save-cyber-settings" style="width:100%; justify-content:center; margin-top:2rem"><i class="tabler-device-floppy"></i> Activar Campaña</button>
      </div>
    </div>
  `;

  const taxChk = document.getElementById('fin-form-tax-enable');
  const taxGroup = document.getElementById('fin-group-tax-rate');

  taxChk.addEventListener('change', () => {
    taxGroup.style.display = taxChk.checked ? 'block' : 'none';
  });

  document.getElementById('btn-save-fin-settings').addEventListener('click', async () => {
    const currency = document.getElementById('fin-form-currency').value;
    const enableTax = taxChk.checked;
    const taxRate = parseInt(document.getElementById('fin-form-tax-rate').value) || 0;
    const discount = parseInt(document.getElementById('fin-form-global-discount').value) || 0;

    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currency, enableTax, taxRate, globalDiscount: discount })
    });

    if (res.ok) {
      alert('Ajustes financieros actualizados.');
      await loadFinanceSettings();
      renderB2BConfigView();
    }
  });

  document.getElementById('btn-save-cyber-settings').addEventListener('click', async () => {
    const currency = document.getElementById('fin-form-currency').value;
    const enableTax = taxChk.checked;
    const taxRate = parseInt(document.getElementById('fin-form-tax-rate').value) || 0;
    const discount = parseInt(document.getElementById('fin-form-global-discount').value) || 0;

    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currency, enableTax, taxRate, globalDiscount: discount })
    });

    if (res.ok) {
      alert('Campaña Cyber actualizada.');
      await loadFinanceSettings();
      renderB2BConfigView();
    }
  });
}

async function renderB2BCollaboratorsTab() {
  const content = document.getElementById('b2b-tab-content');
  
  const res = await fetch('/api/admin/collaborators');
  const staffList = await res.json();

  content.innerHTML = `
    <div class="layout-split">
      <div class="panel-card">
        <div class="panel-header">
          <h2><i class="tabler-users"></i> Colaboradores con acceso</h2>
        </div>
        <div class="admin-table-container">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Colaborador</th>
                <th>Correo</th>
                <th>Rol asignado</th>
              </tr>
            </thead>
            <tbody>
              ${staffList.map(c => `
                <tr>
                  <td><strong>${c.nombre} ${c.apellido}</strong></td>
                  <td>${c.email}</td>
                  <td>
                    <span style="font-size:0.75rem; font-weight:800; padding:0.25rem 0.5rem; border-radius:4px; 
                      background: ${c.rol === 'administrador' ? 'rgba(239,68,68,0.1)' : 'rgba(59,130,246,0.1)'}; 
                      color: ${c.rol === 'administrador' ? 'var(--danger)' : 'var(--info)'}">
                      ${c.rol.toUpperCase()}
                    </span>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2><i class="tabler-user-plus"></i> Asignar nuevo rol</h2>
        </div>
        
        <div class="form-group">
          <label>Nombre</label>
          <input type="text" class="form-control" id="form-col-name" placeholder="Ej: María">
        </div>
        <div class="form-group">
          <label>Apellido</label>
          <input type="text" class="form-control" id="form-col-lastname" placeholder="Ej: López">
        </div>
        <div class="form-group">
          <label>Correo electrónico institucional</label>
          <input type="email" class="form-control" id="form-col-email" placeholder="maria.lopez@eduforge.com">
        </div>
        <div class="form-group">
          <label>Rol de Permisos</label>
          <select class="form-control" id="form-col-role">
            <option value="colaborador">Colaborador (Creador de contenidos)</option>
            <option value="administrador">Administrador (Control total)</option>
          </select>
        </div>

        <button class="btn btn-primary" id="btn-save-colaborador" style="width:100%; justify-content:center; margin-top:1rem"><i class="tabler-send"></i> Registrar Colaborador</button>
      </div>
    </div>
  `;

  document.getElementById('btn-save-colaborador').addEventListener('click', async () => {
    const email = document.getElementById('form-col-email').value.trim();
    const nombre = document.getElementById('form-col-name').value.trim();
    const apellido = document.getElementById('form-col-lastname').value.trim();
    const rol = document.getElementById('form-col-role').value;

    if (!email || !nombre || !apellido) {
      alert('Completa todos los campos antes de continuar.');
      return;
    }

    const res = await fetch('/api/admin/collaborators', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, nombre, apellido, rol })
    });

    if (res.ok) {
      alert('Colaborador asignado correctamente.');
      renderB2BConfigView();
    }
  });
}

/* ==========================================================================
   VIEW: ADMIN MANAGEMENT PANEL (GUEST AND MANAGE LESSONS)
   ========================================================================== */
function renderAdminManagementView() {
  viewTitle.textContent = 'Gestor de Contenidos del Curso';

  viewRoot.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <h2><i class="tabler-list"></i> Distribución de Módulos y Lecciones</h2>
        <button class="btn btn-primary" id="btn-add-lesson"><i class="tabler-plus"></i> Agregar Clase</button>
      </div>
      
      <div class="admin-table-container">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Módulo / Semana</th>
              <th>Clase / Lección</th>
              <th>Tipo</th>
              <th>Video / Reunión Link</th>
              <th>Materiales</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody id="admin-lessons-tbody"></tbody>
        </table>
      </div>
    </div>
  `;

  renderAdminLessonsList();

  document.getElementById('btn-add-lesson').addEventListener('click', () => {
    openLessonModal(null);
  });
}

function renderAdminLessonsList() {
  const tbody = document.getElementById('admin-lessons-tbody');
  let html = '';

  courseData.modulos.forEach(mod => {
    if (!mod.lecciones || mod.lecciones.length === 0) {
      html += `
        <tr>
          <td><strong>${mod.titulo}</strong></td>
          <td colspan="4" style="color:var(--text-dark); font-style:italic">No hay lecciones en este módulo.</td>
          <td></td>
        </tr>
      `;
    } else {
      mod.lecciones.forEach((lec, idx) => {
        const videoLink = lec.video_url || '';
        const truncatedLink = videoLink.length > 30 ? videoLink.substring(0, 30) + '...' : videoLink;
        
        html += `
          <tr>
            ${idx === 0 ? `<td rowspan="${mod.lecciones.length}"><strong>${mod.titulo}</strong></td>` : ''}
            <td>${lec.titulo}</td>
            <td>
              <span style="font-size:0.75rem; font-weight:800; padding:0.2rem 0.5rem; border-radius:4px; 
                background: ${lec.esEnVivo ? 'var(--warning-glow)' : 'rgba(16,185,129,0.1)'}; 
                color: ${lec.esEnVivo ? 'var(--warning)' : 'var(--primary)'}">
                ${lec.esEnVivo ? 'En Vivo' : 'Grabado'}
              </span>
            </td>
            <td>
              ${videoLink ? `<a href="${videoLink}" target="_blank" style="color:var(--primary); font-size:0.8rem">${truncatedLink}</a>` : '<span style="color:var(--text-dark)">Ninguno</span>'}
            </td>
            <td>
              <span style="font-size:0.8rem">${lec.recursos ? lec.recursos.length : 0} archivos</span>
            </td>
            <td>
              <div class="list-actions">
                <button class="btn-icon btn-edit-lesson" data-mod-id="${mod.id}" data-lec-id="${lec.id}"><i class="tabler-pencil"></i></button>
                <button class="btn-icon delete btn-delete-lesson" data-mod-id="${mod.id}" data-lec-id="${lec.id}"><i class="tabler-trash"></i></button>
              </div>
            </td>
          </tr>
        `;
      });
    }
  });

  tbody.innerHTML = html;

  tbody.querySelectorAll('.btn-edit-lesson').forEach(btn => {
    btn.addEventListener('click', () => {
      const modId = btn.getAttribute('data-mod-id');
      const lecId = btn.getAttribute('data-lec-id');
      openLessonModal({ modId, lecId });
    });
  });

  tbody.querySelectorAll('.btn-delete-lesson').forEach(btn => {
    btn.addEventListener('click', () => {
      const modId = btn.getAttribute('data-mod-id');
      const lecId = btn.getAttribute('data-lec-id');
      if (confirm('¿Estás seguro de que deseas eliminar esta lección?')) {
        deleteLesson(modId, lecId);
      }
    });
  });
}

function openLessonModal(targetKeys = null) {
  let mode = targetKeys ? 'editar' : 'agregar';
  let activeLec = null;
  let activeModId = '';

  if (mode === 'editar') {
    const mod = courseData.modulos.find(m => m.id === targetKeys.modId);
    activeModId = mod.id;
    activeLec = mod.lecciones.find(l => l.id === targetKeys.lecId);
  }

  modalContentRoot.innerHTML = `
    <h3 style="margin-bottom:1.5rem; font-weight:900">
      <i class="tabler-${mode === 'editar' ? 'pencil' : 'plus'}"></i> 
      ${mode === 'editar' ? 'Editar Lección' : 'Agregar Nueva Lección'}
    </h3>
    
    <div style="max-height: 480px; overflow-y: auto; padding-right: 0.5rem">
      <div class="form-group">
        <label>Módulo / Semana Destino</label>
        <select class="form-control" id="form-lec-mod">
          ${courseData.modulos.map(m => `
            <option value="${m.id}" ${m.id === activeModId ? 'selected' : ''}>${m.titulo}</option>
          `).join('')}
        </select>
      </div>
      
      <div class="form-group">
        <label>Título de la Lección</label>
        <input type="text" class="form-control" id="form-lec-title" placeholder="Ej: LECCIÓN 09: Auditoría del Sistema" value="${activeLec ? activeLec.titulo : ''}">
      </div>

      <div class="form-group">
        <label>Tipo de Clase</label>
        <select class="form-control" id="form-lec-type">
          <option value="grabado" ${activeLec && !activeLec.esEnVivo ? 'selected' : ''}>Grabada (Video YouTube)</option>
          <option value="en_vivo" ${activeLec && activeLec.esEnVivo ? 'selected' : ''}>En Vivo (Videoreunión)</option>
        </select>
      </div>

      <div class="form-group" id="form-group-video">
        <label>URL del Video de YouTube</label>
        <input type="text" class="form-control" id="form-lec-video" placeholder="Ej: https://www.youtube.com/embed/..." value="${activeLec ? activeLec.video_url : ''}">
      </div>

      <div class="form-group" id="form-group-live" style="display:none">
        <label>Fecha y Hora Programada</label>
        <input type="datetime-local" class="form-control" id="form-lec-date" value="${activeLec && activeLec.fechaProgramada ? activeLec.fechaProgramada.substring(0, 16) : ''}">
      </div>

      <div class="form-group">
        <label>Descripción / Contenido</label>
        <textarea class="form-control" id="form-lec-content" placeholder="Escribe el resumen de la clase..." rows="3">${activeLec ? activeLec.contenido : ''}</textarea>
      </div>
    </div>
    
    <div style="display:flex; justify-content:flex-end; gap:0.75rem; margin-top:2rem; border-top: 1px solid var(--border-color); padding-top:1.5rem">
      <button class="btn btn-secondary" id="btn-close-lec-modal">Cancelar</button>
      <button class="btn btn-primary" id="btn-save-lec">Guardar Cambios</button>
    </div>
  `;

  modalOverlay.classList.add('open');

  const typeSelect = document.getElementById('form-lec-type');
  const groupVideo = document.getElementById('form-group-video');
  const groupLive = document.getElementById('form-group-live');

  const toggleFields = () => {
    if (typeSelect.value === 'en_vivo') {
      groupVideo.style.display = 'none';
      groupLive.style.display = 'block';
    } else {
      groupVideo.style.display = 'block';
      groupLive.style.display = 'none';
    }
  };

  typeSelect.addEventListener('change', toggleFields);
  toggleFields();

  document.getElementById('btn-close-lec-modal').addEventListener('click', () => {
    modalOverlay.classList.remove('open');
  });

  document.getElementById('btn-save-lec').addEventListener('click', async () => {
    const modSelectId = document.getElementById('form-lec-mod').value;
    const titleVal = document.getElementById('form-lec-title').value.trim();
    const typeVal = typeSelect.value;
    const videoVal = document.getElementById('form-lec-video').value.trim();
    const dateVal = document.getElementById('form-lec-date').value;
    const contentVal = document.getElementById('form-lec-content').value.trim();

    if (!titleVal) {
      alert('Ingresa el título de la lección.');
      return;
    }

    const payload = {
      action: mode,
      moduloId: modSelectId,
      titulo: titleVal,
      contenido: contentVal,
      esEnVivo: typeVal === 'en_vivo',
      video_url: typeVal === 'en_vivo' ? '' : videoVal,
      fechaProgramada: typeVal === 'en_vivo' && dateVal ? new Date(dateVal).toISOString() : ''
    };

    if (mode === 'editar') {
      payload.lessonId = activeLec.id;
    }

    await fetch('/api/admin/lessons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    modalOverlay.classList.remove('open');
    renderView('admin-management');
    alert('Clase guardada correctamente.');
  });
}

async function deleteLesson(modId, lecId) {
  await fetch('/api/admin/lessons', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'delete', lessonId: lecId })
  });
  renderView('admin-management');
  alert('Clase eliminada correctamente.');
}
