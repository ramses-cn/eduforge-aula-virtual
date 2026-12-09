// EduForge Enterprise V8 — Main Application Router & Shell Controller
import './api-fallback.js';
import { initSupabaseAdapter } from './src/supabase-client.js';
import {
  appState, onStateChange, refreshBootstrap, apiAction, navigateTo, registerViewLeaveHook,
  parseHashToRoute, syncHashFromState, toggleTheme, openModal, closeModal, showToast, escapeHTML, removeFromCart
} from './src/state.js';
import {
  renderPublicCatalogView, renderCourseDetailView, renderAboutAndB2BView,
  renderCertificateValidatorView, openAuthModal, openCheckoutModal, getEffectiveHomeView
} from './src/public-views.js';
import {
  renderStudentDashboardView, renderMyCoursesView, renderClassroomProView,
  renderMyOrdersView, renderMyCertificatesView, renderMyProfileView, cleanupClassroomTimers
} from './src/student-views.js';
import { renderCompanyPortalView } from './src/company-views.js';
import { renderMasterConsoleView } from './src/master-views.js';

let profilePopoverOpen = false;

function closeMobileSidebar() {
  document.getElementById('app-sidebar')?.classList.remove('mobile-open');
  document.getElementById('mobile-backdrop')?.classList.remove('open');
  document.body.classList.remove('sidebar-scroll-lock');
}

function toggleMobileSidebar() {
  const sb = document.getElementById('app-sidebar');
  const mb = document.getElementById('mobile-backdrop');
  if (!sb) return;
  const next = !sb.classList.contains('mobile-open');
  sb.classList.toggle('mobile-open', next);
  mb?.classList.toggle('open', next);
  document.body.classList.toggle('sidebar-scroll-lock', next);
}

async function boot() {
  onStateChange(renderShell, renderChrome);
  registerViewLeaveHook((prevView, nextView) => {
    if (prevView === 'classroom' && nextView !== 'classroom') cleanupClassroomTimers();
  });
  try {
    await initSupabaseAdapter();
    await refreshBootstrap();
  } catch (err) {
    console.error('Boot error:', err);
    document.getElementById('view-root').innerHTML = `
      <div class="card" style="max-width:560px;margin:2rem auto;border-left:4px solid var(--danger)">
        <h3 style="color:var(--danger);font-weight:800">No se pudo inicializar EduForge</h3>
        <p style="font-size:0.85rem;color:var(--text-secondary);margin:0.5rem 0">${escapeHTML(err.message)}</p>
        <button class="btn btn-primary btn-sm" onclick="location.reload()">Reintentar</button>
      </div>
    `;
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const verifyParam = params.get('verify');
  const courseParam = params.get('course');
  const hashRoute = parseHashToRoute();

  if (verifyParam && verifyParam.trim()) {
    appState.certQuery = verifyParam.trim().toUpperCase();
    appState.view = 'validator';
  } else if (courseParam && courseParam.trim() && (appState.db?.courses || []).some(c => c.id === courseParam.trim())) {
    appState.selectedCourseId = courseParam.trim();
    appState.view = 'course-detail';
  } else if (hashRoute && hashRoute.view) {
    Object.assign(appState, hashRoute);
  } else {
    appState.view = appState.user ? getEffectiveHomeView(appState.user) : 'public-catalog';
  }

  if (verifyParam || courseParam) {
    try { history.replaceState(null, '', window.location.pathname + window.location.hash); } catch {}
  }

  if (!canAccessView(appState.view, appState.user)) {
    appState.view = appState.user ? getEffectiveHomeView(appState.user) : 'public-catalog';
  }

  document.getElementById('modal-close-x').onclick = closeModal;
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target.id === 'modal-overlay') closeModal();
  });
  document.getElementById('btn-mobile-menu').onclick = (e) => {
    e.stopPropagation();
    toggleMobileSidebar();
  };
  document.getElementById('btn-close-sidebar')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('mobile-backdrop')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('brand-home-trigger').onclick = () => {
    if (!appState.user) navigateTo('public-catalog');
    else navigateTo(getEffectiveHomeView(appState.user));
  };
  document.getElementById('btn-exit-impersonation').onclick = async () => {
    await apiAction('auth.impersonate', { targetEmail: null });
    showToast('Has regresado a la Consola Administrador Master.');
    navigateTo('master-console', { masterTab: 'companies' });
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeModal();
      closeMobileSidebar();
      if (profilePopoverOpen) {
        profilePopoverOpen = false;
        const pop = document.getElementById('user-popover');
        if (pop) pop.style.display = 'none';
      }
    }
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#profile-chip-wrap') && profilePopoverOpen) {
      profilePopoverOpen = false;
      const pop = document.getElementById('user-popover');
      if (pop) pop.style.display = 'none';
    }
    const sb = document.getElementById('app-sidebar');
    if (sb && sb.classList.contains('mobile-open') && !e.target.closest('#app-sidebar') && !e.target.closest('#btn-mobile-menu')) {
      closeMobileSidebar();
    }
  });
  window.addEventListener('hashchange', () => {
    const r = parseHashToRoute();
    if (r && r.view && r.view !== appState.view) {
      if (!canAccessView(r.view, appState.user)) {
        syncHashFromState();
        return;
      }
      Object.assign(appState, r);
      renderShell();
    }
  });
  window.addEventListener('storage', async (e) => {
    if (e.key === 'eduforge_v5_email' || e.key === 'eduforge_v8_cloud_db') {
      try {
        await refreshBootstrap();
        renderShell();
      } catch {}
    }
  });

  syncHashFromState();
  renderShell();
}

function renderChrome() {
  renderRibbons();
  renderSidebar();
  renderTopbar();
}

function renderShell() {
  renderChrome();
  renderViewport();
}

function renderRibbons() {
  const impBanner = document.getElementById('impersonation-banner');
  if (appState.impersonating && appState.user) {
    impBanner.style.display = 'flex';
    document.getElementById('imp-target-label').textContent = `${appState.user.nombre || ''} ${appState.user.apellido || ''} (${(appState.user.rol || '').toUpperCase()} — ${appState.user.email})`;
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

  sb.classList.toggle('public-forest', !u);

  if (u?.b2b?.habilitarWhiteLabel) {
    const siglas = u.b2b.siglas || 'B2B';
    logoEl.textContent = siglas.slice(0, 3);
    nameEl.textContent = siglas;
    subEl.textContent = u.b2b.nombre || '';
  } else {
    logoEl.textContent = 'EF';
    nameEl.textContent = appState.db?.settings?.platformName || 'EduForge';
    subEl.textContent = u ? `Portal ${(u.rol || '').toUpperCase()}` : 'Portal Institucional';
  }

  let items = [];
  if (!u) {
    items = [
      { section: 'Navegación Pública' },
      { view: 'public-catalog', icon: 'ti ti-books', label: 'Catálogo de Cursos' },
      { view: 'about', icon: 'ti ti-building-community', label: 'Nosotros & Planes B2B' },
      { view: 'validator', icon: 'ti ti-shield-check', label: 'Verificar Certificado' }
    ];
  } else if (u.rol === 'master') {
    items = [
      { section: 'Gobierno Master SaaS' },
      { view: 'master-console', tab: 'dashboard', icon: 'ti ti-crown', label: 'Dashboard & MRR' },
      { view: 'master-console', tab: 'companies', icon: 'ti ti-building-skyscraper', label: 'Empresas & Licencias', badge: Object.keys(appState.db.b2b || {}).length },
      { view: 'master-console', tab: 'plans', icon: 'ti ti-layers-intersect', label: 'Planes SaaS' },
      { view: 'master-console', tab: 'courses', icon: 'ti ti-books', label: 'Catálogo Maestro' },
      { view: 'master-console', tab: 'finance', icon: 'ti ti-coin', label: 'Finanzas & Pedidos' },
      { view: 'master-console', tab: 'quotes', icon: 'ti ti-file-analytics', label: 'Cotizaciones B2B', badge: (appState.db.quotes || []).filter(q => q.estado === 'pendiente').length || '' },
      { view: 'master-console', tab: 'certs', icon: 'ti ti-certificate', label: 'Certificados & CIP' },
      { view: 'master-console', tab: 'users', icon: 'ti ti-shield-lock', label: 'Usuarios & Auditoría' },
      { section: 'Vista Pública' },
      { view: 'public-catalog', icon: 'ti ti-world', label: 'Ver Portal Público' },
      { view: 'validator', icon: 'ti ti-qrcode', label: 'Validador Oficial' }
    ];
  } else if (u.rol === 'empresa') {
    const comp = u.b2b;
    const count = (appState.db.users || []).filter(x => x.b2bId === u.b2bId && x.rol === 'estudiante').length;
    items = [
      { section: 'Portal Cuenta Empresa' },
      { view: 'company-portal', cTab: 'overview', icon: 'ti ti-chart-bar', label: 'Cumplimiento & KPIs' },
      { view: 'company-portal', cTab: 'clients', icon: 'ti ti-users-group', label: 'Clientes / Personal', badge: comp ? `${count}/${comp.maxClients}` : '' },
      { view: 'company-portal', cTab: 'courses', icon: 'ti ti-books', label: 'Cursos & Clases' },
      { view: 'company-portal', cTab: 'staff', icon: 'ti ti-chalkboard', label: 'Instructores & Roles' },
      { view: 'company-portal', cTab: 'quotes', icon: 'ti ti-license', label: 'Ampliar Licencias' },
      { view: 'company-portal', cTab: 'audit', icon: 'ti ti-palette', label: 'Certificados & Marca' },
      { section: 'Cuenta' },
      { view: 'my-profile', icon: 'ti ti-user-cog', label: 'Mi Perfil' },
      { view: 'validator', icon: 'ti ti-shield-check', label: 'Verificar Certificado' }
    ];
  } else if (u.rol === 'colaborador') {
    items = [
      { section: 'Portal Colaborador' },
      { view: 'company-portal', cTab: 'courses', icon: 'ti ti-book-upload', label: 'Gestionar Clases' },
      { view: 'company-portal', cTab: 'overview', icon: 'ti ti-chart-bar', label: 'Avance de Alumnos' },
      { view: 'public-catalog', icon: 'ti ti-compass', label: 'Explorar Catálogo' },
      { view: 'my-profile', icon: 'ti ti-user', label: 'Mi Perfil' }
    ];
  } else {
    items = [
      { section: 'Zona Estudiante' },
      { view: 'student-dashboard', icon: 'ti ti-home', label: 'Dashboard' },
      { view: 'my-orders', icon: 'ti ti-shopping-cart', label: 'Mis Pedidos' },
      { view: 'my-courses', icon: 'ti ti-book', label: 'Mis Cursos' },
      { view: 'my-certificates', icon: 'ti ti-certificate', label: 'Mis Certificados' },
      { view: 'public-catalog', icon: 'ti ti-search', label: 'Explorar Cursos' },
      { section: 'Cuenta & Verificación' },
      { view: 'my-profile', icon: 'ti ti-user-circle', label: 'Mi Perfil' },
      { view: 'validator', icon: 'ti ti-shield-check', label: 'Verificar Certificado' }
    ];
  }

  nav.innerHTML = items.map((it, idx) => {
    if (it.section) return `<li class="nav-section-label">${escapeHTML(it.section)}</li>`;
    const isAct = appState.view === it.view && (!it.tab || appState.masterTab === it.tab) && (!it.cTab || appState.companyTab === it.cTab);
    return `
      <li>
        <button class="nav-item ${isAct ? 'active' : ''}" data-nav-idx="${idx}">
          <i class="${it.icon}"></i>
          <span>${escapeHTML(it.label)}</span>
          ${it.badge ? `<span class="nav-badge">${escapeHTML(it.badge)}</span>` : ''}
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
      <button class="btn btn-lime" id="sb-btn-login" style="width:100%"><i class="ti ti-login"></i> Iniciar Sesión</button>
    `;
    document.getElementById('sb-btn-login').onclick = () => openAuthModal('login');
  } else {
    footer.innerHTML = `
      <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.65rem">
        <div class="avatar-circle">${escapeHTML(u.avatar || 'US')}</div>
        <div style="overflow:hidden">
          <div style="font-weight:800;font-size:0.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHTML(u.nombre)} ${escapeHTML(u.apellido)}</div>
          <div style="font-size:0.7rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHTML(u.email)}</div>
        </div>
      </div>
      <button class="btn btn-sm btn-secondary" id="sb-btn-switch" style="width:100%"><i class="ti ti-arrows-exchange"></i> Cambiar de Cuenta</button>
    `;
    document.getElementById('sb-btn-switch').onclick = () => openAuthModal('login');
  }
}

function renderTopbar() {
  const activeCourse = (appState.db?.courses || []).find(c => c.id === appState.selectedCourseId);
  const titleMap = {
    'public-catalog': ['Portal Institucional', 'Catálogo de Cursos'],
    'course-detail': ['Catálogo / Programa', activeCourse ? activeCourse.titulo : 'Ficha Técnica del Curso'],
    'about': ['Institucional & SaaS', 'Nosotros y Soluciones B2B'],
    'validator': ['Registro Criptográfico', 'Verificador Oficial de Certificados'],
    'student-dashboard': ['Portal Estudiante', 'Mi Dashboard Académico'],
    'my-courses': ['Portal Estudiante', 'Mis Cursos Matriculados'],
    'classroom': ['Aula Virtual Pro', activeCourse ? activeCourse.titulo : 'Sala de Clases Interactiva'],
    'my-orders': ['Facturación Cliente', 'Historial de Pedidos'],
    'my-certificates': ['Logros & Bóveda SHA-256', 'Mis Certificados'],
    'my-profile': ['Configuración Personal', 'Mi Perfil y Documento DNI'],
    'company-portal': appState.user?.rol === 'colaborador'
      ? ['Nivel 2 • Portal Docente / Colaborador', 'Gestión de Clases, Evaluaciones y Seguimiento Académico']
      : ['Nivel 2 • Cuenta Empresa B2B', 'Gestión Corporativa de Personal y Licencias'],
    'master-console': ['Nivel 1 • Administrador Master', 'Consola Global de Gobierno SaaS']
  };
  const [bc, tt] = titleMap[appState.view] || ['EduForge', 'Plataforma'];
  document.getElementById('topbar-breadcrumb').textContent = bc;
  document.getElementById('topbar-title').textContent = tt;

  const right = document.getElementById('topbar-actions');
  const u = appState.user;
  const firstNom = escapeHTML((u?.nombre || 'Usuario').split(' ')[0]);
  const firstApe = escapeHTML((u?.apellido || '').split(' ')[0]);

  const canBuy = !u || (u.rol === 'estudiante' && !(u.b2b && u.b2b.habilitarPrecios === false));

  right.innerHTML = `
    ${canBuy ? `
      <button class="btn-icon" id="tb-cart-btn" title="Carrito de Matrícula">
        <i class="ti ti-shopping-cart"></i>
        ${appState.cart.length > 0 ? `<span class="cart-dot">${appState.cart.length}</span>` : ''}
      </button>
    ` : ''}

    <button class="btn-icon" id="tb-theme-btn" title="Cambiar Tema Claro / Oscuro">
      <i class="ti ${appState.theme === 'dark' ? 'ti-sun' : 'ti-moon'}"></i>
    </button>

    ${!u ? `
      <button class="btn btn-sm btn-secondary" id="tb-login-btn">Iniciar Sesión</button>
      <button class="btn btn-sm btn-primary" id="tb-reg-btn">Registrarse</button>
    ` : `
      <div id="profile-chip-wrap" style="position:relative">
        <div class="profile-chip" id="tb-profile-trigger">
          <div class="avatar-circle">${escapeHTML(u.avatar || 'US')}</div>
          <div class="profile-chip-meta" style="text-align:left;line-height:1.15">
            <div style="font-weight:800;font-size:0.8rem">${firstNom} ${firstApe}</div>
            <div style="font-size:0.68rem;color:var(--primary);font-weight:700">${escapeHTML((u.rol || '').toUpperCase())}</div>
          </div>
          <i class="ti ti-chevron-down" style="font-size:0.9rem;color:var(--text-muted)"></i>
        </div>

        <div class="popover-menu" id="user-popover" style="display:none">
          <div style="padding:0.5rem 0.6rem 0.7rem;border-bottom:1px solid var(--border);margin-bottom:0.4rem">
            <div style="font-weight:800;font-size:0.88rem">${escapeHTML(u.nombre)} ${escapeHTML(u.apellido)}</div>
            <div style="font-size:0.74rem;color:var(--text-muted)">${escapeHTML(u.email)}</div>
          </div>
          <button class="nav-item" id="pop-profile"><i class="ti ti-user"></i> Mi Perfil</button>
          ${u.rol === 'estudiante' ? `<button class="nav-item" id="pop-courses"><i class="ti ti-book"></i> Mis Cursos</button>` : ''}
          <button class="nav-item" id="pop-switch"><i class="ti ti-arrows-exchange"></i> Cambiar de Cuenta</button>
          <div style="border-top:1px solid var(--border);margin-top:0.4rem;padding-top:0.4rem">
            <button class="nav-item" id="pop-logout" style="color:var(--danger)"><i class="ti ti-logout"></i> Cerrar Sesión</button>
          </div>
        </div>
      </div>
    `}
  `;

  document.getElementById('tb-theme-btn').onclick = toggleTheme;
  const cartBtn = document.getElementById('tb-cart-btn');
  if (cartBtn) cartBtn.onclick = openCartDrawerModal;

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
      appState.companyTab = 'overview';
      appState.masterTab = 'dashboard';
      appState.classroomTab = 'about';
      appState.masterUserQuery = '';
      await apiAction('auth.logout');
      showToast('Sesión cerrada.');
      navigateTo('public-catalog');
    };
  }
}

function openCartDrawerModal() {
  const items = (appState.db?.courses || []).filter(c => appState.cart.includes(c.id));
  if (items.length === 0) {
    openModal(`
      <div style="text-align:center;padding:1.25rem 0">
        <i class="ti ti-shopping-cart-off" style="font-size:3rem;color:var(--text-muted)"></i>
        <h3 style="font-size:1.15rem;font-weight:800;margin:0.5rem 0">Tu carrito está vacío</h3>
        <p style="font-size:0.84rem;color:var(--text-muted);margin-bottom:1rem">Explora el catálogo para agregar programas de especialización.</p>
        <button class="btn btn-primary" id="btn-empty-go-cat">Explorar Cursos</button>
      </div>
    `);
    document.getElementById('btn-empty-go-cat').onclick = () => { closeModal(); navigateTo('public-catalog'); };
    return;
  }

  openModal(`
    <h3 style="font-size:1.2rem;font-weight:900;margin-bottom:0.85rem"><i class="ti ti-shopping-cart"></i> Tu Carrito (${items.length})</h3>
    <div style="display:flex;flex-direction:column;gap:0.55rem;margin-bottom:1.15rem">
      ${items.map(c => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.65rem 0.8rem;background:var(--bg-subtle);border-radius:8px;font-size:0.84rem">
          <span style="font-weight:700">${escapeHTML(c.titulo)}</span>
          <button class="btn-icon" data-rm-cart="${escapeHTML(c.id)}" title="Quitar del carrito"><i class="ti ti-trash" style="color:var(--danger)"></i></button>
        </div>
      `).join('')}
    </div>
    <button class="btn btn-primary" id="btn-cart-proceed" style="width:100%"><i class="ti ti-credit-card"></i> Continuar a Pago y Matrícula</button>
  `);
  document.querySelectorAll('[data-rm-cart]').forEach(b => {
    b.onclick = () => {
      removeFromCart(b.getAttribute('data-rm-cart'));
      openCartDrawerModal();
    };
  });
  document.getElementById('btn-cart-proceed').onclick = () => openCheckoutModal(null);
}

function canAccessView(view, user) {
  const publicViews = new Set(['public-catalog', 'course-detail', 'about', 'validator']);
  if (publicViews.has(view)) return true;
  if (!user) return false;
  if (view === 'my-profile') return true;
  if (view === 'master-console') return user.rol === 'master';
  if (view === 'company-portal') return user.rol === 'empresa' || user.rol === 'colaborador';
  const studentViews = new Set(['student-dashboard', 'my-courses', 'classroom', 'my-orders', 'my-certificates']);
  if (studentViews.has(view)) return user.rol === 'estudiante';
  return false;
}

function renderViewport() {
  const root = document.getElementById('view-root');
  if (!canAccessView(appState.view, appState.user)) {
    const fallback = appState.user ? getEffectiveHomeView(appState.user) : 'public-catalog';
    appState.view = fallback;
    syncHashFromState();
  }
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
