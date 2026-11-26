// EduForge Enterprise V5 — Main Application Router & Shell Controller
import {
  appState, onStateChange, refreshBootstrap, apiAction, navigateTo,
  toggleTheme, openModal, closeModal, showToast, removeFromCart
} from './state.js';
import {
  renderPublicCatalogView, renderCourseDetailView, renderAboutAndB2BView,
  renderCertificateValidatorView, openAuthModal, openCheckoutModal, routeAfterLogin
} from './public-views.js';
import {
  renderStudentDashboardView, renderMyCoursesView, renderClassroomProView,
  renderMyOrdersView, renderMyCertificatesView, renderMyProfileView
} from './student-views.js';
import { renderCompanyPortalView } from './company-views.js';
import { renderMasterConsoleView } from './master-views.js';

let profilePopoverOpen = false;

async function boot() {
  onStateChange(renderShell);
  await refreshBootstrap();

  // Route initial view based on logged-in user (or stay on open Public Portal!)
  if (appState.user) {
    if (appState.user.rol === 'master') appState.view = 'master-console';
    else if (appState.user.rol === 'empresa' || appState.user.rol === 'colaborador') appState.view = 'company-portal';
    else appState.view = 'student-dashboard';
  } else {
    appState.view = 'public-catalog';
  }

  document.getElementById('modal-close-x').onclick = closeModal;
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target.id === 'modal-overlay') closeModal();
  });
  document.getElementById('btn-mobile-menu').onclick = () => {
    document.getElementById('app-sidebar').classList.toggle('mobile-open');
  };
  document.getElementById('brand-home-trigger').onclick = () => {
    if (!appState.user) navigateTo('public-catalog');
    else routeAfterLogin(appState.user);
  };
  document.getElementById('btn-exit-impersonation').onclick = async () => {
    await apiAction('auth.impersonate', { targetEmail: null });
    showToast('Has regresado a la Consola Administrador Master.');
    navigateTo('master-console', { masterTab: 'companies' });
  };
  document.addEventListener('click', e => {
    if (!e.target.closest('#profile-chip-wrap') && profilePopoverOpen) {
      profilePopoverOpen = false;
      const pop = document.getElementById('user-popover');
      if (pop) pop.style.display = 'none';
    }
  });

  renderShell();
}

function renderShell() {
  renderRibbons();
  renderSidebar();
  renderTopbar();
  renderViewport();
}

function renderRibbons() {
  const impBanner = document.getElementById('impersonation-banner');
  if (appState.impersonating && appState.user) {
    impBanner.style.display = 'flex';
    document.getElementById('imp-target-label').textContent = `${appState.user.nombre} ${appState.user.apellido} (${appState.user.rol.toUpperCase()} — ${appState.user.email})`;
  } else {
    impBanner.style.display = 'none';
  }

  const cyber = document.getElementById('cyber-banner');
  const disc = appState.db?.settings?.globalDiscount || 0;
  if (disc > 0) {
    cyber.style.display = 'block';
    cyber.innerHTML = `🔥 <strong>CAMPAÑA CYBER ACTIVA:</strong> Todos los programas del catálogo cuentan con un <strong>${disc}% de descuento automático</strong> aplicado.`;
  } else {
    cyber.style.display = 'none';
  }
}

function renderSidebar() {
  const sb = document.getElementById('app-sidebar');
  const nav = document.getElementById('sidebar-nav');
  const footer = document.getElementById('sidebar-footer');
  const logoEl = document.getElementById('sidebar-brand-logo');
  const nameEl = document.getElementById('sidebar-brand-name');
  const subEl = document.getElementById('sidebar-brand-sub');
  const u = appState.user;

  // Forest sidebar on public pages (like reference screenshots 1, 7, 8, 9), crisp light/themed sidebar when logged in!
  sb.classList.toggle('public-forest', !u);

  if (u?.b2b?.habilitarWhiteLabel) {
    logoEl.textContent = u.b2b.siglas.slice(0, 3);
    nameEl.textContent = u.b2b.siglas;
    subEl.textContent = u.b2b.nombre;
  } else {
    logoEl.textContent = 'EF';
    nameEl.textContent = appState.db?.settings?.platformName || 'EduForge';
    subEl.textContent = u ? `Portal ${u.rol.toUpperCase()}` : 'Portal Institucional';
  }

  let items = [];
  if (!u) {
    items = [
      { section: 'Navegación Pública' },
      { view: 'public-catalog', icon: 'tabler-books', label: 'Catálogo de Cursos' },
      { view: 'about', icon: 'tabler-building-community', label: 'Nosotros & Planes B2B' },
      { view: 'validator', icon: 'tabler-shield-check', label: 'Verificar Certificado' }
    ];
  } else if (u.rol === 'master') {
    items = [
      { section: 'Gobierno Master SaaS' },
      { view: 'master-console', tab: 'dashboard', icon: 'tabler-crown', label: 'Dashboard & MRR' },
      { view: 'master-console', tab: 'companies', icon: 'tabler-building-skyscraper', label: 'Empresas & Licencias', badge: Object.keys(appState.db.b2b || {}).length },
      { view: 'master-console', tab: 'plans', icon: 'tabler-layers-intersect', label: 'Planes SaaS' },
      { view: 'master-console', tab: 'courses', icon: 'tabler-books', label: 'Catálogo Maestro' },
      { view: 'master-console', tab: 'finance', icon: 'tabler-coin', label: 'Finanzas & Pedidos' },
      { view: 'master-console', tab: 'quotes', icon: 'tabler-file-analytics', label: 'Cotizaciones B2B', badge: (appState.db.quotes || []).filter(q => q.estado === 'pendiente').length || '' },
      { view: 'master-console', tab: 'certs', icon: 'tabler-certificate', label: 'Certificados & CIP' },
      { view: 'master-console', tab: 'users', icon: 'tabler-shield-lock', label: 'Usuarios & Auditoría' },
      { section: 'Vista Pública' },
      { view: 'public-catalog', icon: 'tabler-world', label: 'Ver Portal Público' },
      { view: 'validator', icon: 'tabler-qrcode', label: 'Validador Oficial' }
    ];
  } else if (u.rol === 'empresa') {
    const comp = u.b2b;
    const count = (appState.db.users || []).filter(x => x.b2bId === u.b2bId && x.rol === 'estudiante').length;
    items = [
      { section: 'Portal Cuenta Empresa' },
      { view: 'company-portal', cTab: 'overview', icon: 'tabler-building-analytics', label: 'Cumplimiento & KPIs' },
      { view: 'company-portal', cTab: 'clients', icon: 'tabler-users-group', label: 'Clientes / Personal', badge: comp ? `${count}/${comp.maxClients}` : '' },
      { view: 'company-portal', cTab: 'courses', icon: 'tabler-books', label: 'Cursos & Clases' },
      { view: 'company-portal', cTab: 'staff', icon: 'tabler-chalkboard', label: 'Instructores & Roles' },
      { view: 'company-portal', cTab: 'quotes', icon: 'tabler-license', label: 'Ampliar Licencias' },
      { view: 'company-portal', cTab: 'audit', icon: 'tabler-palette', label: 'Certificados & Marca' },
      { section: 'Cuenta' },
      { view: 'my-profile', icon: 'tabler-user-cog', label: 'Mi Perfil' },
      { view: 'validator', icon: 'tabler-shield-check', label: 'Verificar Certificado' }
    ];
  } else if (u.rol === 'colaborador') {
    items = [
      { section: 'Portal Colaborador' },
      { view: 'company-portal', cTab: 'courses', icon: 'tabler-book-upload', label: 'Gestionar Clases' },
      { view: 'company-portal', cTab: 'overview', icon: 'tabler-chart-bar', label: 'Avance de Alumnos' },
      { view: 'public-catalog', icon: 'tabler-compass', label: 'Explorar Catálogo' },
      { view: 'my-profile', icon: 'tabler-user', label: 'Mi Perfil' }
    ];
  } else {
    // Student / Client (Matches Screenshots 2, 4, 5, 6, 11!)
    items = [
      { section: 'Zona Estudiante' },
      { view: 'student-dashboard', icon: 'tabler-home', label: 'Dashboard' },
      { view: 'my-orders', icon: 'tabler-shopping-cart', label: 'Mis Pedidos' },
      { view: 'my-courses', icon: 'tabler-book', label: 'Mis Cursos' },
      { view: 'my-certificates', icon: 'tabler-certificate', label: 'Mis Certificados' },
      { view: 'public-catalog', icon: 'tabler-search', label: 'Explorar Cursos' },
      { section: 'Cuenta & Verificación' },
      { view: 'my-profile', icon: 'tabler-user-circle', label: 'Mi Perfil' },
      { view: 'validator', icon: 'tabler-shield-check', label: 'Verificar Certificado' }
    ];
  }

  nav.innerHTML = items.map((it, idx) => {
    if (it.section) return `<li class="nav-section-label">${it.section}</li>`;
    const isAct = appState.view === it.view && (!it.tab || appState.masterTab === it.tab) && (!it.cTab || appState.companyTab === it.cTab);
    return `
      <li>
        <button class="nav-item ${isAct ? 'active' : ''}" data-nav-idx="${idx}">
          <i class="${it.icon}"></i>
          <span>${it.label}</span>
          ${it.badge ? `<span class="nav-badge">${it.badge}</span>` : ''}
        </button>
      </li>
    `;
  }).join('');

  nav.querySelectorAll('[data-nav-idx]').forEach(btn => {
    btn.onclick = () => {
      const it = items[Number(btn.getAttribute('data-nav-idx'))];
      const extra = {};
      if (it.tab) extra.masterTab = it.tab;
      if (it.cTab) extra.companyTab = it.cTab;
      navigateTo(it.view, extra);
    };
  });

  if (!u) {
    footer.innerHTML = `
      <button class="btn btn-lime" id="sb-btn-login" style="width:100%"><i class="tabler-login"></i> Iniciar Sesión / Demo</button>
    `;
    document.getElementById('sb-btn-login').onclick = () => openAuthModal('login');
  } else {
    footer.innerHTML = `
      <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.65rem">
        <div class="avatar-circle">${u.avatar}</div>
        <div style="overflow:hidden">
          <div style="font-weight:800;font-size:0.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${u.nombre} ${u.apellido}</div>
          <div style="font-size:0.7rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${u.email}</div>
        </div>
      </div>
      <button class="btn btn-sm btn-secondary" id="sb-btn-switch" style="width:100%"><i class="tabler-arrows-exchange"></i> Cambiar Nivel de Cuenta</button>
    `;
    document.getElementById('sb-btn-switch').onclick = () => openAuthModal('login');
  }
}

function renderTopbar() {
  const titleMap = {
    'public-catalog': ['Portal Institucional', 'Catálogo de Cursos'],
    'course-detail': ['Catálogo / Programa', 'Ficha Técnica del Curso'],
    'about': ['Institucional & SaaS', 'Nosotros y Soluciones B2B'],
    'validator': ['Registro Criptográfico', 'Verificador Oficial de Certificados'],
    'student-dashboard': ['Portal Estudiante', 'Mi Dashboard Académico'],
    'my-courses': ['Portal Estudiante', 'Mis Cursos Matriculados'],
    'classroom': ['Aula Virtual Pro', 'Sala de Clases Interactiva'],
    'my-orders': ['Facturación Cliente', 'Historial de Pedidos'],
    'my-certificates': ['Logros & Bóveda SHA-256', 'Mis Certificados'],
    'my-profile': ['Configuración Personal', 'Mi Perfil y Documento DNI'],
    'company-portal': ['Nivel 2 • Cuenta Empresa B2B', 'Gestión Corporativa de Personal y Licencias'],
    'master-console': ['Nivel 1 • Administrador Master', 'Consola Global de Gobierno SaaS']
  };
  const [bc, tt] = titleMap[appState.view] || ['EduForge', 'Plataforma'];
  document.getElementById('topbar-breadcrumb').textContent = bc;
  document.getElementById('topbar-title').textContent = tt;

  const right = document.getElementById('topbar-actions');
  const u = appState.user;

  right.innerHTML = `
    <button class="btn-icon" id="tb-cart-btn" title="Carrito de Matrícula">
      <i class="tabler-shopping-cart"></i>
      ${appState.cart.length > 0 ? `<span class="cart-dot">${appState.cart.length}</span>` : ''}
    </button>

    <button class="btn-icon" id="tb-theme-btn" title="Cambiar Tema Claro / Oscuro">
      <i class="${appState.theme === 'dark' ? 'tabler-sun' : 'tabler-moon'}"></i>
    </button>

    ${!u ? `
      <button class="btn btn-sm btn-secondary" id="tb-login-btn">Iniciar Sesión</button>
      <button class="btn btn-sm btn-primary" id="tb-reg-btn">Registrarse</button>
    ` : `
      <div id="profile-chip-wrap" style="position:relative">
        <div class="profile-chip" id="tb-profile-trigger">
          <div class="avatar-circle">${u.avatar}</div>
          <div style="text-align:left;line-height:1.15">
            <div style="font-weight:800;font-size:0.8rem">${u.nombre.split(' ')[0]} ${u.apellido.split(' ')[0]}</div>
            <div style="font-size:0.68rem;color:var(--primary);font-weight:700">${u.rol.toUpperCase()}</div>
          </div>
          <i class="tabler-chevron-down" style="font-size:0.9rem;color:var(--text-muted)"></i>
        </div>

        <!-- Matches Capture 10 User Popover -->
        <div class="popover-menu" id="user-popover" style="display:none">
          <div style="padding:0.5rem 0.6rem 0.7rem;border-bottom:1px solid var(--border);margin-bottom:0.4rem">
            <div style="font-weight:800;font-size:0.88rem">${u.nombre} ${u.apellido}</div>
            <div style="font-size:0.74rem;color:var(--text-muted)">${u.email}</div>
          </div>
          <button class="nav-item" id="pop-profile"><i class="tabler-user"></i> Mi Perfil</button>
          ${u.rol === 'estudiante' ? `<button class="nav-item" id="pop-courses"><i class="tabler-book"></i> Mis Cursos</button>` : ''}
          <button class="nav-item" id="pop-switch"><i class="tabler-arrows-exchange"></i> Cambiar de Rol / Demo</button>
          <div style="border-top:1px solid var(--border);margin-top:0.4rem;padding-top:0.4rem">
            <button class="nav-item" id="pop-logout" style="color:var(--danger)"><i class="tabler-logout"></i> Cerrar Sesión</button>
          </div>
        </div>
      </div>
    `}
  `;

  document.getElementById('tb-theme-btn').onclick = toggleTheme;
  document.getElementById('tb-cart-btn').onclick = () => {
    if (appState.cart.length === 0) {
      openModal(`
        <div style="text-align:center;padding:1.25rem 0">
          <i class="tabler-shopping-cart-off" style="font-size:3rem;color:var(--text-muted)"></i>
          <h3 style="font-size:1.15rem;font-weight:800;margin:0.5rem 0">Tu carrito está vacío</h3>
          <p style="font-size:0.84rem;color:var(--text-muted);margin-bottom:1rem">Explora el catálogo para agregar programas de especialización.</p>
          <button class="btn btn-primary" id="btn-empty-go-cat">Explorar Cursos</button>
        </div>
      `);
      document.getElementById('btn-empty-go-cat').onclick = () => { closeModal(); navigateTo('public-catalog'); };
    } else {
      openCheckoutModal();
    }
  };

  if (!u) {
    document.getElementById('tb-login-btn').onclick = () => openAuthModal('login');
    document.getElementById('tb-reg-btn').onclick = () => openAuthModal('register');
  } else {
    document.getElementById('tb-profile-trigger').onclick = () => {
      profilePopoverOpen = !profilePopoverOpen;
      document.getElementById('user-popover').style.display = profilePopoverOpen ? 'block' : 'none';
    };
    document.getElementById('pop-profile').onclick = () => { profilePopoverOpen = false; navigateTo('my-profile'); };
    const popCrs = document.getElementById('pop-courses');
    if (popCrs) popCrs.onclick = () => { profilePopoverOpen = false; navigateTo('my-courses'); };
    document.getElementById('pop-switch').onclick = () => { profilePopoverOpen = false; openAuthModal('login'); };
    document.getElementById('pop-logout').onclick = async () => {
      profilePopoverOpen = false;
      await apiAction('auth.logout');
      showToast('Sesión cerrada.');
      navigateTo('public-catalog');
    };
  }
}

function renderViewport() {
  const root = document.getElementById('view-root');
  switch (appState.view) {
    case 'public-catalog': return renderPublicCatalogView(root);
    case 'course-detail': return renderCourseDetailView(root);
    case 'about': return renderAboutAndB2BView(root);
    case 'validator': return renderCertificateValidatorView(root);
    case 'student-dashboard': return renderStudentDashboardView(root);
    case 'my-courses': return renderMyCoursesView(root);
    case 'classroom': return renderClassroomProView(root);
    case 'my-orders': return renderMyOrdersView(root);
    case 'my-certificates': return renderMyCertificatesView(root);
    case 'my-profile': return renderMyProfileView(root);
    case 'company-portal': return renderCompanyPortalView(root);
    case 'master-console': return renderMasterConsoleView(root);
    default: return renderPublicCatalogView(root);
  }
}

boot();
