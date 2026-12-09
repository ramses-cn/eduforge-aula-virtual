// EduForge Enterprise V8 — Nivel 1: Consola de Gobierno SaaS del Administrador Master (cesar.nieto.ore@gmail.com)
import {
  appState, apiAction, navigateTo, formatMoney, openModal, closeModal, confirmModal, copyShareLink, showToast, escapeHTML, getCurrencyFactor, getCertValidity
} from './state.js';
import { openCourseBuilderSection } from './company-views.js';
import { routeAfterLogin } from './public-views.js';
import { generateCertificatePDF, generateQuotePDF, generateOrderInvoicePDF } from './pdf-generators.js';

export function renderMasterConsoleView(root) {
  const db = appState.db;
  const companies = Object.values(db.b2b || {});
  const users = db.users || [];
  const orders = db.orders || [];
  const quotes = db.quotes || [];
  const certs = Object.values(db.certificates || {});

  const totalMRR = companies.filter(c => c.status !== 'suspendida').reduce((s, c) => s + (Number(c.mrr) || 0), 0);
  // Normalize each order's total back into base PEN before formatting in active currency
  const b2cRevenuePEN = orders
    .filter(o => o.estado === 'COMPLETADO')
    .reduce((s, o) => s + (Number(o.total || 0) / getCurrencyFactor(o.moneda || 'PEN')), 0);
  const totalMaxSeats = companies.reduce((s, c) => s + (Number(c.maxClients) || 0), 0);
  const usedSeats = users.filter(u => u.b2bId && u.rol === 'estudiante').length;
  const pendingQuotesCount = quotes.filter(q => q.estado === 'pendiente').length;

  const tabs = [
    { id: 'dashboard', icon: 'ti ti-crown', label: 'Dashboard & MRR' },
    { id: 'companies', icon: 'ti ti-building-skyscraper', label: `Empresas (${companies.length})` },
    { id: 'plans', icon: 'ti ti-layers-intersect', label: 'Planes SaaS' },
    { id: 'courses', icon: 'ti ti-books', label: `Catálogo (${db.courses.length})` },
    { id: 'finance', icon: 'ti ti-coin', label: 'Finanzas & IA' },
    { id: 'quotes', icon: 'ti ti-file-analytics', label: `Lotes B2B (${pendingQuotesCount})` },
    { id: 'certs', icon: 'ti ti-certificate', label: `Certificados (${certs.length})` },
    { id: 'users', icon: 'ti ti-shield-lock', label: 'Usuarios & Auditoría' }
  ];

  root.innerHTML = `
    ${appState.masterTab === 'dashboard' ? `
      <div class="hero-banner" style="padding:1.45rem 1.9rem">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
          <div>
            <span class="badge-pill" style="background:rgba(163,230,53,0.22);color:#d9f99d"><i class="ti ti-crown"></i> CONSOLA ADMINISTRADOR MASTER</span>
            <h2 style="font-size:1.5rem;font-weight:900;margin-top:0.25rem">Control Global de Licencias, Empresas, Finanzas y Ecosistema</h2>
            <p style="font-size:0.82rem;color:rgba(255,255,255,0.82)">Titular Master: <strong>${escapeHTML(appState.realUser?.email || 'cesar.nieto.ore@gmail.com')}</strong> • Persistencia activa: <strong>${appState.mode === 'supabase' ? 'Supabase Cloud' : (appState.mode === 'disk' ? 'Almacenamiento Local' : 'Cloud Sync')}</strong></p>
          </div>
          <button class="btn btn-lime" id="btn-master-broadcast"><i class="ti ti-speakerphone"></i> Emitir Comunicado Global</button>
        </div>
      </div>
    ` : ''}

    <div class="pills-nav">
      ${tabs.map(t => `<button class="pill-tab ${appState.masterTab === t.id ? 'active' : ''}" data-m-tab="${t.id}"><i class="${t.icon}"></i> ${escapeHTML(t.label)}</button>`).join('')}
    </div>

    <div id="master-tab-body"></div>
  `;

  root.querySelectorAll('[data-m-tab]').forEach(b => {
    b.onclick = () => navigateTo('master-console', { masterTab: b.getAttribute('data-m-tab') });
  });

  const btnBroadcast = document.getElementById('btn-master-broadcast');
  if (btnBroadcast) btnBroadcast.onclick = () => {
    openModal(`
      <h3 style="font-size:1.18rem;font-weight:900;margin-bottom:0.85rem;padding-right:2.25rem"><i class="ti ti-speakerphone"></i> Publicar Comunicado Oficial en Toda la Plataforma</h3>
      <div class="form-group"><label>Título del Comunicado *</label><input type="text" class="form-control" id="ann-title" placeholder="Ej: Nuevas Acreditaciones ISO 2027 Disponibles"></div>
      <div class="form-group"><label>Mensaje Detallado *</label><textarea class="form-control" id="ann-msg" rows="3" placeholder="Escribe el anuncio para empresas y clientes..."></textarea></div>
      <button class="btn btn-primary" id="btn-ann-send" style="width:100%">Publicar Ahora</button>
    `);
    document.getElementById('btn-ann-send').onclick = async () => {
      try {
        await apiAction('master.postAnnouncement', {
          titulo: document.getElementById('ann-title').value,
          mensaje: document.getElementById('ann-msg').value
        });
        closeModal();
        showToast('Comunicado publicado en todos los dashboards.');
        renderMasterConsoleView(root);
      } catch (_) {}
    };
  };

  const body = document.getElementById('master-tab-body');

  if (appState.masterTab === 'dashboard') {
    const revList = db.reviews || [];
    const avgNps = revList.length ? (revList.reduce((s, r) => s + (Number(r.rating) || 0), 0) / revList.length).toFixed(1) : '5.0';
    const pendingSubsCount = (db.submissions || []).filter(s => s.status === 'pendiente').length;
    const expiringCertsMaster = certs.filter(c => ['por_vencer', 'vencido'].includes(getCertValidity(c).status)).length;
    body.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-icon green"><i class="ti ti-trending-up"></i></div><div><div class="kpi-val">${formatMoney(totalMRR)}</div><div class="kpi-lbl">MRR Suscripciones B2B</div></div></div>
        <div class="kpi-card"><div class="kpi-icon blue"><i class="ti ti-cash"></i></div><div><div class="kpi-val">${formatMoney(b2cRevenuePEN)}</div><div class="kpi-lbl">Ventas Directas B2C</div></div></div>
        <div class="kpi-card"><div class="kpi-icon amber"><i class="ti ti-license"></i></div><div><div class="kpi-val">${usedSeats} / ${totalMaxSeats}</div><div class="kpi-lbl">Cupos Clientes Usados</div></div></div>
        <div class="kpi-card"><div class="kpi-icon green"><i class="ti ti-star-filled"></i></div><div><div class="kpi-val">${avgNps}★ (${revList.length})</div><div class="kpi-lbl">NPS • ${expiringCertsMaster} cert. por vencer • ${pendingSubsCount} entrega(s)</div></div></div>
      </div>

      <div class="form-grid-2" style="align-items:start">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i class="ti ti-building-skyscraper"></i> Estado de Licencias por Empresa</h3>
            <button class="btn btn-sm btn-secondary" id="btn-dash-go-comp">Gestionar Cupos →</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:0.75rem">
            ${companies.map(c => {
              const count = users.filter(u => u.b2bId === c.id && u.rol === 'estudiante').length;
              const pct = Math.min(100, Math.round((count / Math.max(1, c.maxClients)) * 100));
              const st = c.status || 'activa';
              return `
                <div style="padding:0.85rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page)">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.35rem">
                    <strong>${escapeHTML(c.nombre)}</strong>
                    <span class="badge-pill ${st === 'activa' ? 'badge-ok' : (st === 'suspendida' ? 'badge-err' : 'badge-warn')}">${escapeHTML(st)}</span>
                  </div>
                  <div style="display:flex;justify-content:space-between;font-size:0.76rem;color:var(--text-muted);margin-bottom:0.3rem">
                    <span>Plan: ${escapeHTML(c.plan)} (${formatMoney(c.mrr)}/mes)</span>
                    <strong>${count} / ${c.maxClients} clientes (${pct}%)</strong>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${pct >= 100 ? 'var(--danger)' : 'var(--primary)'}"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3 class="card-title"><i class="ti ti-history"></i> Últimos Eventos de Auditoría SaaS</h3></div>
          <div style="display:flex;flex-direction:column;gap:0.55rem">
            ${(db.auditLogs || []).slice(0, 6).map(l => `
              <div style="padding:0.65rem 0.8rem;border-left:3px solid var(--primary);background:var(--bg-page);border-radius:6px;font-size:0.8rem">
                <div style="display:flex;justify-content:space-between;color:var(--text-muted);font-size:0.7rem">
                  <span><strong>${escapeHTML(l.rol)}</strong> • ${escapeHTML(l.actor)}</span><span>${escapeHTML(l.fecha)}</span>
                </div>
                <div style="font-weight:700;margin-top:0.15rem">${escapeHTML(l.accion)}: <span style="font-weight:500;color:var(--text-secondary)">${escapeHTML(l.detalle)}</span></div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-dash-go-comp').onclick = () => navigateTo('master-console', { masterTab: 'companies' });
    return;
  }

  if (appState.masterTab === 'companies') {
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:0.75rem">
        <div>
          <h3 style="font-size:1.18rem;font-weight:900">Gobierno de Cuentas Empresas y Límites de Clientes</h3>
          <p style="font-size:0.82rem;color:var(--text-muted)">Habilita cuántos clientes puede registrar cada empresa, activa/suspende contratos en 1 clic o supervisa su portal en vivo.</p>
        </div>
        <button class="btn btn-primary" id="btn-master-new-company"><i class="ti ti-plus"></i> Alta de Nueva Empresa B2B</button>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:1.15rem">
        ${companies.map(c => {
          const clientCount = users.filter(u => u.b2bId === c.id && u.rol === 'estudiante').length;
          const staffCount = users.filter(u => u.b2bId === c.id && u.rol === 'colaborador').length;
          const pct = Math.min(100, Math.round((clientCount / Math.max(1, c.maxClients)) * 100));
          const adminUser = users.find(u => u.b2bId === c.id && u.rol === 'empresa');
          const st = (c.status || 'activa').toUpperCase();

          return `
            <div class="card" style="border-top:4px solid ${escapeHTML(c.themeColor || 'var(--primary)')};display:flex;flex-direction:column;gap:0.85rem">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem">
                <div>
                  <h4 style="font-size:1.05rem;font-weight:900">${escapeHTML(c.nombre)}</h4>
                  <div style="font-size:0.75rem;color:var(--text-muted)">RUC: ${escapeHTML(c.ruc)} • Admin: <code>${escapeHTML(c.contactoEmail)}</code></div>
                </div>
                <span class="badge-pill ${c.status === 'activa' ? 'badge-ok' : (c.status === 'suspendida' ? 'badge-err' : 'badge-warn')}">${escapeHTML(st)}</span>
              </div>

              <div style="background:var(--bg-subtle);padding:0.85rem;border-radius:10px;border:1px solid var(--border)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem">
                  <span style="font-size:0.76rem;font-weight:800">TOPE DE CLIENTES HABILITADOS</span>
                  <div style="display:flex;align-items:center;gap:0.35rem">
                    <button class="btn btn-sm btn-secondary" data-seat-adj="${escapeHTML(c.id)}" data-delta="-5" title="Reducir 5 cupos">-5</button>
                    <span style="font-weight:900;font-size:0.95rem;padding:0 0.4rem;color:${clientCount >= c.maxClients ? 'var(--danger)' : 'var(--primary)'}">${clientCount} / ${c.maxClients}</span>
                    <button class="btn btn-sm btn-secondary" data-seat-adj="${escapeHTML(c.id)}" data-delta="5" title="Aumentar 5 cupos">+5</button>
                    <button class="btn btn-sm btn-primary" data-seat-adj="${escapeHTML(c.id)}" data-delta="25" title="Aumentar 25 cupos">+25</button>
                  </div>
                </div>
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${clientCount >= c.maxClients ? 'var(--danger)' : 'var(--primary)'}"></div></div>
                <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-muted);margin-top:0.45rem">
                  <span>Instructores: ${staffCount}/${c.maxStaff}</span>
                  <span>Cursos In-House máx: ${c.maxCourses}</span>
                  <span>Vence: ${escapeHTML(c.licenseEnd)}</span>
                </div>
              </div>

              <div style="display:flex;gap:0.35rem;flex-wrap:wrap">
                ${c.habilitarPrecios ? `<span class="badge-pill badge-info">Ecommerce B2C</span>` : `<span class="badge-pill badge-ok">Precios Ocultos (SaaS)</span>`}
                ${c.habilitarExamenes ? `<span class="badge-pill badge-ok">Exámenes</span>` : ''}
                ${c.habilitarCertificadosCIP ? `<span class="badge-pill badge-cip">Sello CIP</span>` : ''}
                ${c.habilitarCursosPropios ? `<span class="badge-pill badge-info">Cursos In-House</span>` : ''}
                ${c.habilitarWhiteLabel ? `<span class="badge-pill badge-ok">White-Label</span>` : ''}
                ${c.habilitarIA ? `<span class="badge-pill badge-ok"><i class="ti ti-sparkles"></i> IA Activa</span>` : `<span class="badge-pill" style="background:var(--bg-subtle);color:var(--text-muted)">IA Inactiva</span>`}
              </div>

              <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:auto;padding-top:0.5rem;border-top:1px solid var(--border)">
                <button class="btn btn-sm btn-primary" data-edit-comp="${escapeHTML(c.id)}" style="flex:1"><i class="ti ti-adjustments"></i> Configurar Licencia</button>
                <button class="btn btn-sm ${c.habilitarIA ? 'btn-secondary' : 'btn-primary'}" data-toggle-comp-ia="${escapeHTML(c.id)}" data-next-ia="${c.habilitarIA ? '0' : '1'}"><i class="ti ti-sparkles"></i> ${c.habilitarIA ? 'Desactivar IA' : 'Activar IA'}</button>
                ${adminUser ? `<button class="btn btn-sm btn-secondary" data-imp-email="${escapeHTML(adminUser.email)}" title="Supervisar portal de esta empresa"><i class="ti ti-eye"></i> Ver como Empresa</button>` : ''}
                <button class="btn btn-sm ${c.status === 'suspendida' ? 'btn-primary' : 'btn-danger'}" data-toggle-susp="${escapeHTML(c.id)}" data-next="${c.status === 'suspendida' ? 'activa' : 'suspendida'}">
                  <i class="ti ${c.status === 'suspendida' ? 'ti-lock-open' : 'ti-ban'}"></i> ${c.status === 'suspendida' ? 'Reactivar' : 'Suspender'}
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    body.querySelectorAll('[data-seat-adj]').forEach(b => {
      b.onclick = async () => {
        try {
          const b2bId = b.getAttribute('data-seat-adj');
          const deltaClients = Number(b.getAttribute('data-delta'));
          const res = await apiAction('master.quickLicenseAdjust', { b2bId, deltaClients });
          showToast(`Cupo actualizado: ${res.company.maxClients} clientes máximos para ${res.company.siglas}.`);
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });

    body.querySelectorAll('[data-toggle-comp-ia]').forEach(b => {
      b.onclick = async () => {
        try {
          const b2bId = b.getAttribute('data-toggle-comp-ia');
          const habilitarIA = b.getAttribute('data-next-ia') === '1';
          const res = await apiAction('master.quickLicenseAdjust', { b2bId, habilitarIA });
          showToast(`Funciones de IA ${habilitarIA ? 'ACTIVADAS' : 'DESACTIVADAS'} para ${res.company.siglas}.`);
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });

    body.querySelectorAll('[data-toggle-susp]').forEach(b => {
      b.onclick = async () => {
        const b2bId = b.getAttribute('data-toggle-susp');
        const status = b.getAttribute('data-next');
        const ok = await confirmModal({
          title: status === 'suspendida' ? 'Suspender licencia corporativa' : 'Reactivar licencia corporativa',
          message: status === 'suspendida'
            ? 'Los usuarios vinculados a esta empresa no podrán iniciar sesión mientras la licencia esté suspendida.'
            : 'Se restaurará el acceso inmediato de la empresa y todo su personal.',
          confirmLabel: status === 'suspendida' ? 'Suspender' : 'Reactivar',
          danger: status === 'suspendida'
        });
        if (!ok) return;
        try {
          await apiAction('master.quickLicenseAdjust', { b2bId, status });
          showToast(`Estado de empresa actualizado a ${status.toUpperCase()}.`);
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });

    body.querySelectorAll('[data-imp-email]').forEach(b => {
      b.onclick = async () => {
        try {
          const res = await apiAction('auth.impersonate', { targetEmail: b.getAttribute('data-imp-email') });
          showToast(`Supervisando en vivo como: ${res.user.nombre}`);
          routeAfterLogin(res.user);
        } catch (_) {}
      };
    });

    const openCompanyConfigModal = (comp = null) => {
      const allPublicCourses = db.courses.filter(x => !x.ownerB2B || x.ownerB2B === comp?.id);
      openModal(`
        <h3 style="font-size:1.22rem;font-weight:900;margin-bottom:0.9rem">${comp ? `Configurar Licencia SaaS — ${escapeHTML(comp.nombre)}` : 'Alta de Nueva Empresa Cliente B2B'}</h3>
        <div class="form-grid-2">
          <div class="form-group"><label>Razón Social *</label><input type="text" class="form-control" id="mc-nombre" value="${escapeHTML(comp?.nombre || '')}" placeholder="Ej: Minera Las Bambas S.A."></div>
          <div class="form-group"><label>RUC *</label><input type="text" class="form-control" id="mc-ruc" value="${escapeHTML(comp?.ruc || '')}" placeholder="20100000001"></div>
        </div>
        <div class="form-grid-3">
          <div class="form-group"><label>Siglas</label><input type="text" class="form-control" id="mc-siglas" value="${escapeHTML(comp?.siglas || '')}" placeholder="BAMBAS"></div>
          <div class="form-group"><label>Correo Admin Empresa *</label><input type="email" class="form-control" id="mc-email" value="${escapeHTML(comp?.contactoEmail || '')}" placeholder="empresa@cliente.pe"></div>
          <div class="form-group"><label>Color Marca</label><input type="color" class="form-control" id="mc-color" value="${escapeHTML(comp?.themeColor || '#059669')}" style="height:39px;padding:3px"></div>
        </div>
        <div class="form-grid-3">
          <div class="form-group"><label>Plan Contratado</label>
            <select class="form-control" id="mc-plan">
              ${db.plans.map(p => `<option value="${escapeHTML(p.nombre)}" ${comp?.plan === p.nombre ? 'selected' : ''}>${escapeHTML(p.nombre)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Estado Licencia</label>
            <select class="form-control" id="mc-status">
              ${['activa', 'por_vencer', 'trial', 'suspendida'].map(s => `<option value="${s}" ${comp?.status === s ? 'selected' : ''}>${s.toUpperCase()}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Vencimiento Licencia</label><input type="date" class="form-control" id="mc-end" value="${escapeHTML(comp?.licenseEnd || '2027-12-31')}"></div>
        </div>

        <div style="background:var(--bg-subtle);padding:0.9rem;border-radius:10px;margin-bottom:0.9rem">
          <div style="font-weight:800;font-size:0.8rem;margin-bottom:0.55rem;color:var(--primary)">CUOTAS Y LÍMITES ESTRICTOS CONTROLADOS POR MASTER</div>
          <div class="form-grid-2">
            <div class="form-group"><label>Máximo Clientes / Alumnos</label><input type="number" class="form-control" id="mc-max-cli" value="${comp?.maxClients ?? 50}"></div>
            <div class="form-group"><label>Máximo Instructores Staff</label><input type="number" class="form-control" id="mc-max-stf" value="${comp?.maxStaff ?? 5}"></div>
          </div>
          <div class="form-grid-2">
            <div class="form-group" style="margin-bottom:0"><label>Máx. Cursos Propios In-House</label><input type="number" class="form-control" id="mc-max-crs" value="${comp?.maxCourses ?? 10}"></div>
            <div class="form-group" style="margin-bottom:0"><label>MRR Mensual (${escapeHTML(db.settings.currency)})</label><input type="number" class="form-control" id="mc-mrr" value="${comp?.mrr ?? 1290}"></div>
          </div>
        </div>

        <div style="font-weight:800;font-size:0.8rem;margin-bottom:0.45rem">MÓDULOS HABILITADOS (FEATURE FLAGS)</div>
        <div class="form-grid-2" style="margin-bottom:0.9rem;font-size:0.82rem">
          <label><input type="checkbox" id="f-precios" ${comp?.habilitarPrecios ? 'checked' : ''}> Mostrar precios B2C en catálogo</label>
          <label><input type="checkbox" id="f-exam" ${comp?.habilitarExamenes !== false ? 'checked' : ''}> Habilitar Evaluaciones Semanales</label>
          <label><input type="checkbox" id="f-cip" ${comp?.habilitarCertificadosCIP !== false ? 'checked' : ''}> Habilitar Sello Convenio CIP</label>
          <label><input type="checkbox" id="f-vault" ${comp?.habilitarBovedaExterna !== false ? 'checked' : ''}> Habilitar Bóveda Diplomas Externos</label>
          <label><input type="checkbox" id="f-inhouse" ${comp?.habilitarCursosPropios ? 'checked' : ''}> Permitir crear Cursos Propios In-House</label>
          <label><input type="checkbox" id="f-wl" ${comp?.habilitarWhiteLabel !== false ? 'checked' : ''}> Habilitar Personalización White-Label</label>
          <label><input type="checkbox" id="f-ia" ${comp?.habilitarIA ? 'checked' : ''}> Activar Funciones de IA (Tutor IA, Flashcards y Generador LLM)</label>
        </div>

        <div style="font-weight:800;font-size:0.8rem;margin-bottom:0.45rem">CURSOS DEL CATÁLOGO MAESTRO AUTORIZADOS</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.35rem;max-height:130px;overflow-y:auto;padding:0.6rem;border:1px solid var(--border);border-radius:8px;margin-bottom:1rem;font-size:0.78rem">
          ${allPublicCourses.map(crs => `
            <label><input type="checkbox" class="chk-allowed-crs" value="${escapeHTML(crs.id)}" ${(!comp || (comp.allowedCourses || []).includes(crs.id)) ? 'checked' : ''}> ${escapeHTML(crs.titulo)}</label>
          `).join('')}
        </div>

        <button class="btn btn-primary" id="btn-mc-save-all" style="width:100%"><i class="ti ti-device-floppy"></i> Guardar Gobierno de Empresa</button>
      `, true);

      document.getElementById('btn-mc-save-all').onclick = async () => {
        try {
          const allowedCourses = [...document.querySelectorAll('.chk-allowed-crs:checked')].map(el => el.value);
          await apiAction('master.saveCompany', {
            id: comp?.id || null,
            nombre: document.getElementById('mc-nombre').value,
            ruc: document.getElementById('mc-ruc').value,
            siglas: document.getElementById('mc-siglas').value,
            contactoEmail: document.getElementById('mc-email').value,
            themeColor: document.getElementById('mc-color').value,
            plan: document.getElementById('mc-plan').value,
            status: document.getElementById('mc-status').value,
            licenseEnd: document.getElementById('mc-end').value,
            maxClients: document.getElementById('mc-max-cli').value,
            maxStaff: document.getElementById('mc-max-stf').value,
            maxCourses: document.getElementById('mc-max-crs').value,
            mrr: document.getElementById('mc-mrr').value,
            habilitarPrecios: document.getElementById('f-precios').checked,
            habilitarExamenes: document.getElementById('f-exam').checked,
            habilitarCertificadosCIP: document.getElementById('f-cip').checked,
            habilitarBovedaExterna: document.getElementById('f-vault').checked,
            habilitarCursosPropios: document.getElementById('f-inhouse').checked,
            habilitarWhiteLabel: document.getElementById('f-wl').checked,
            habilitarIA: document.getElementById('f-ia').checked,
            allowedCourses
          });
          closeModal();
          showToast('Licencia y cuotas corporativas guardadas.');
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    };

    document.getElementById('btn-master-new-company').onclick = () => openCompanyConfigModal(null);
    body.querySelectorAll('[data-edit-comp]').forEach(b => {
      b.onclick = () => openCompanyConfigModal(db.b2b[b.getAttribute('data-edit-comp')]);
    });
    return;
  }

  if (appState.masterTab === 'plans') {
    body.innerHTML = `
      <div class="form-grid-3">
        ${db.plans.map(p => `
          <div class="card" style="display:flex;flex-direction:column">
            <h3 style="font-size:1.15rem;font-weight:900;margin-bottom:0.75rem">${escapeHTML(p.nombre)}</h3>
            <div class="form-group"><label>Tarifa Mensual (${escapeHTML(db.settings.currency)})</label><input type="number" class="form-control" id="pl-price-${escapeHTML(p.id)}" value="${p.precioMensual}"></div>
            <div class="form-group"><label>Cupos de Clientes Incluidos</label><input type="number" class="form-control" id="pl-cli-${escapeHTML(p.id)}" value="${p.maxClientsDefault}"></div>
            <div class="form-grid-2" style="margin-bottom:1rem">
              <div class="form-group" style="margin-bottom:0"><label>Máx. Instructores</label><input type="number" class="form-control" id="pl-stf-${escapeHTML(p.id)}" value="${p.maxStaffDefault}"></div>
              <div class="form-group" style="margin-bottom:0"><label>Comisión B2C (%)</label><input type="number" class="form-control" id="pl-com-${escapeHTML(p.id)}" value="${p.commissionPct}"></div>
            </div>
            <button class="btn btn-primary btn-sm" data-save-plan="${escapeHTML(p.id)}" style="width:100%;margin-top:auto"><i class="ti ti-device-floppy"></i> Actualizar Plan</button>
          </div>
        `).join('')}
      </div>
    `;
    body.querySelectorAll('[data-save-plan]').forEach(b => {
      b.onclick = async () => {
        try {
          const id = b.getAttribute('data-save-plan');
          const orig = db.plans.find(x => x.id === id);
          await apiAction('master.savePlan', {
            id,
            nombre: orig.nombre,
            precioMensual: document.getElementById(`pl-price-${id}`).value,
            maxClientsDefault: document.getElementById(`pl-cli-${id}`).value,
            maxStaffDefault: document.getElementById(`pl-stf-${id}`).value,
            maxCoursesDefault: orig.maxCoursesDefault,
            commissionPct: document.getElementById(`pl-com-${id}`).value
          });
          showToast('Plan SaaS actualizado.');
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });
    return;
  }

  if (appState.masterTab === 'courses') {
    openCourseBuilderSection(body, db.courses, true, () => renderMasterConsoleView(root));
    return;
  }

  if (appState.masterTab === 'finance') {
    const s = db.settings;
    const llm = s.llm || { provider: 'expert-local', model: 'gemini-2.5-flash', apiKey: '' };
    body.innerHTML = `
      <div class="form-grid-2" style="margin-bottom:1.25rem;align-items:start">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.85rem"><i class="ti ti-coin"></i> Divisa, Impuestos (IGV) y Campaña Cyber</h3>
          <div class="form-grid-3">
            <div class="form-group"><label>Moneda Base</label>
              <select class="form-control" id="fin-curr">
                ${['PEN', 'USD', 'EUR'].map(c => `<option value="${c}" ${s.currency === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Tasa IGV (%)</label><input type="number" class="form-control" id="fin-tax" value="${s.taxRate}"></div>
            <div class="form-group"><label>Oferta Cyber Global (%)</label><input type="number" class="form-control" id="fin-cyber" min="0" max="90" value="${s.globalDiscount}"></div>
          </div>
          <label style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.9rem;font-weight:700;font-size:0.84rem">
            <input type="checkbox" id="fin-tax-chk" ${s.enableTax ? 'checked' : ''}> Desglosar IGV automáticamente en pasarela y boletas PDF
          </label>
          <button class="btn btn-primary" id="btn-fin-save"><i class="ti ti-device-floppy"></i> Guardar Parámetros Financieros</button>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i class="ti ti-ticket"></i> Cupones de Descuento</h3>
          </div>
          <div style="display:flex;gap:0.45rem;margin-bottom:0.85rem;flex-wrap:wrap">
            <input type="text" class="form-control" id="cp-code" placeholder="CÓDIGO (Ej: MASTER40)" style="text-transform:uppercase;flex:1 1 155px;min-width:140px">
            <input type="number" class="form-control" id="cp-val" placeholder="%" min="1" max="100" value="30" style="width:76px;flex-shrink:0">
            <button class="btn btn-primary" id="btn-cp-add" style="flex-shrink:0">+ Crear</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:0.45rem">
            ${(db.coupons || []).map(cp => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:0.55rem 0.8rem;background:var(--bg-subtle);border-radius:8px">
                <span><code style="font-weight:900;color:var(--primary)">${escapeHTML(cp.code)}</code> — <strong>${cp.value}% OFF</strong> <small style="color:var(--text-muted)">(${cp.usos || 0}/${cp.maxUsos || '∞'})</small></span>
                <button class="btn-icon" data-del-cp="${escapeHTML(cp.code)}"><i class="ti ti-trash" style="color:var(--danger)"></i></button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:1.25rem">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i class="ti ti-sparkles"></i> Motor de Inteligencia Artificial (LLM) Global</h3>
            <p style="font-size:0.8rem;color:var(--text-muted)">Impulsa el generador de cursos/preguntas con IA, calificación de casos por rúbrica y el Tutor IA del Aula Virtual.</p>
          </div>
          <span class="badge-pill ${llm.provider === 'expert-local' || !llm.apiKey ? 'badge-ok' : 'badge-info'}">${llm.provider === 'expert-local' || !llm.apiKey ? 'Motor Experto Activo (Cero Costo)' : `Live: ${escapeHTML(llm.provider.toUpperCase())}`}</span>
        </div>
        <label style="display:flex;align-items:center;gap:0.55rem;margin-bottom:0.9rem;font-weight:700;font-size:0.84rem;padding:0.65rem 0.85rem;border-radius:8px;background:var(--bg-subtle)">
          <input type="checkbox" id="llm-enable-b2c" ${llm.enableAIForB2C ? 'checked' : ''}> Activar funciones de IA globalmente para clientes independientes (B2C) — Por defecto desactivado (modo regular sin IA)
        </label>
        <div class="form-grid-3">
          <div class="form-group"><label>Proveedor LLM</label>
            <select class="form-control" id="llm-provider">
              <option value="expert-local" ${llm.provider === 'expert-local' ? 'selected' : ''}>Motor Experto Local + Simulador LLM (Sin API Key)</option>
              <option value="gemini" ${llm.provider === 'gemini' ? 'selected' : ''}>Google Gemini API (Live)</option>
              <option value="openai" ${llm.provider === 'openai' ? 'selected' : ''}>OpenAI API (Live)</option>
              <option value="deepseek" ${llm.provider === 'deepseek' ? 'selected' : ''}>DeepSeek API (Live)</option>
              <option value="openrouter" ${llm.provider === 'openrouter' ? 'selected' : ''}>OpenRouter Multi-Model (Live)</option>
            </select>
          </div>
          <div class="form-group"><label>Modelo</label>
            <input type="text" class="form-control" id="llm-model" value="${escapeHTML(llm.model || 'gemini-2.5-flash')}" placeholder="gemini-2.5-flash / gpt-4o-mini">
          </div>
          <div class="form-group"><label>API Key (Opcional si usas Motor Experto)</label>
            <div style="position:relative">
              <input type="password" class="form-control" id="llm-key" value="${escapeHTML(llm.apiKey || '')}" placeholder="Solo requerido para proveedores Live" style="padding-right:2.4rem">
              <button type="button" id="btn-llm-eye" aria-label="Mostrar API Key" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);border:none;background:none;color:var(--text-muted);cursor:pointer"><i class="ti ti-eye"></i></button>
            </div>
          </div>
        </div>
        <button class="btn btn-primary btn-sm" id="btn-llm-save"><i class="ti ti-device-floppy"></i> Guardar Configuración de Motor IA</button>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i class="ti ti-receipt"></i> Conciliación Global de Pedidos B2C (${orders.length})</h3>
          <div class="search-input-wrap" style="max-width:260px">
            <i class="ti ti-search"></i>
            <input type="text" class="form-control" id="m-orders-q" placeholder="Buscar pedido o cliente...">
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Pedido</th><th>Cliente</th><th>Programa(s)</th><th>Importe</th><th>Método</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody id="m-orders-tbody">
              ${orders.length === 0 ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1.5rem">Sin pedidos registrados.</td></tr>` : orders.map(o => `
                <tr data-search-row="${escapeHTML(`${o.id} ${o.cliente} ${o.email} ${o.estado}`.toLowerCase())}">
                  <td><strong>${escapeHTML(o.id)}</strong></td>
                  <td>${escapeHTML(o.cliente)}<div style="font-size:0.72rem;color:var(--text-muted)">${escapeHTML(o.email)}</div></td>
                  <td>${escapeHTML((o.cursos || []).join(', '))}</td>
                  <td><strong>${escapeHTML(o.moneda)} ${Number(o.total || 0).toFixed(2)}</strong></td>
                  <td>${escapeHTML(o.metodo)}</td>
                  <td><span class="badge-pill ${o.estado === 'COMPLETADO' ? 'badge-ok' : 'badge-warn'}">${escapeHTML(o.estado)}</span></td>
                  <td>
                    <div style="display:flex;gap:0.35rem;align-items:center">
                      ${o.estado === 'PENDIENTE' ? `<button class="btn btn-sm btn-primary" data-app-ord="${escapeHTML(o.id)}">Aprobar Pago</button>` : ''}
                      <button class="btn-icon" data-dl-ord="${escapeHTML(o.id)}" title="Comprobante PDF"><i class="ti ti-file-download"></i></button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const llmEyeBtn = document.getElementById('btn-llm-eye');
    const llmKeyInp = document.getElementById('llm-key');
    if (llmEyeBtn && llmKeyInp) {
      llmEyeBtn.onclick = () => {
        const show = llmKeyInp.type === 'password';
        llmKeyInp.type = show ? 'text' : 'password';
        llmEyeBtn.querySelector('i').className = show ? 'ti ti-eye-off' : 'ti ti-eye';
      };
    }
    document.getElementById('m-orders-q')?.addEventListener('input', e => {
      const q = e.target.value.toLowerCase();
      document.querySelectorAll('#m-orders-tbody tr[data-search-row]').forEach(tr => {
        tr.style.display = tr.getAttribute('data-search-row').includes(q) ? '' : 'none';
      });
    });

    document.getElementById('btn-llm-save').onclick = async () => {
      try {
        await apiAction('master.saveSettings', {
          llm: {
            provider: document.getElementById('llm-provider').value,
            model: document.getElementById('llm-model').value.trim() || 'gemini-2.5-flash',
            apiKey: document.getElementById('llm-key').value.trim(),
            enableAIForB2C: document.getElementById('llm-enable-b2c').checked
          }
        });
        showToast('Motor de Inteligencia Artificial actualizado.');
        renderMasterConsoleView(root);
      } catch (_) {}
    };

    document.getElementById('btn-fin-save').onclick = async () => {
      try {
        await apiAction('master.saveSettings', {
          currency: document.getElementById('fin-curr').value,
          taxRate: Number(document.getElementById('fin-tax').value),
          globalDiscount: Math.max(0, Math.min(90, Number(document.getElementById('fin-cyber').value) || 0)),
          enableTax: document.getElementById('fin-tax-chk').checked
        });
        showToast('Configuración financiera global actualizada.');
        renderMasterConsoleView(root);
      } catch (_) {}
    };
    document.getElementById('btn-cp-add').onclick = async () => {
      try {
        await apiAction('master.saveCoupon', {
          action: 'add',
          code: document.getElementById('cp-code').value,
          value: document.getElementById('cp-val').value
        });
        showToast('Cupón creado.');
        renderMasterConsoleView(root);
      } catch (_) {}
    };
    body.querySelectorAll('[data-del-cp]').forEach(b => {
      b.onclick = async () => {
        const code = b.getAttribute('data-del-cp');
        const ok = await confirmModal({
          title: `Eliminar cupón ${code}`,
          message: 'El código promocional dejará de funcionar inmediatamente en el checkout.',
          confirmLabel: 'Eliminar Cupón',
          danger: true
        });
        if (!ok) return;
        try {
          await apiAction('master.saveCoupon', { action: 'delete', code });
          showToast(`Cupón ${code} eliminado.`);
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });
    body.querySelectorAll('[data-app-ord]').forEach(b => {
      b.onclick = async () => {
        try {
          await apiAction('master.handleOrder', { id: b.getAttribute('data-app-ord'), estado: 'COMPLETADO' });
          showToast('Pago conciliado y cursos habilitados al alumno.');
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });
    body.querySelectorAll('[data-dl-ord]').forEach(b => {
      b.onclick = () => generateOrderInvoicePDF(orders.find(x => x.id === b.getAttribute('data-dl-ord')));
    });
    return;
  }

  if (appState.masterTab === 'quotes') {
    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i class="ti ti-file-analytics"></i> Bandeja de Aprobación de Lotes de Licencias B2B</h3>
            <p style="font-size:0.8rem;color:var(--text-muted)">Al aprobar una cotización, los cupos solicitados se suman automáticamente al límite de clientes (<code>maxClients</code>) de la empresa.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Código</th><th>Empresa</th><th>Detalle</th><th>Cupos</th><th>Total</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              ${quotes.length === 0 ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1.5rem">Sin solicitudes de ampliación de licencias.</td></tr>` : quotes.map(q => `
                <tr>
                  <td><strong>${escapeHTML(q.id)}</strong><div style="font-size:0.72rem;color:var(--text-muted)">${escapeHTML(q.fecha)}</div></td>
                  <td><strong>${escapeHTML(q.empresa)}</strong><div style="font-size:0.72rem;color:var(--text-muted);word-break:break-all">${escapeHTML(q.contacto)}</div></td>
                  <td style="max-width:220px">${escapeHTML(q.curso)}</td>
                  <td><span class="badge-pill badge-info" style="white-space:nowrap">+${q.licencias}</span></td>
                  <td style="white-space:nowrap"><strong>${formatMoney(q.total)}</strong></td>
                  <td><span class="badge-pill ${q.estado === 'aprobada' ? 'badge-ok' : 'badge-warn'}">${escapeHTML((q.estado || 'pendiente').toUpperCase())}</span></td>
                  <td>
                    <div style="display:flex;gap:0.35rem;align-items:center;white-space:nowrap">
                      ${q.estado === 'pendiente' ? `<button class="btn btn-sm btn-primary" data-m-app-q="${escapeHTML(q.id)}"><i class="ti ti-check"></i> Aprobar +${q.licencias}</button>` : ''}
                      <button class="btn-icon" data-m-dl-q="${escapeHTML(q.id)}" title="Propuesta PDF"><i class="ti ti-file-download"></i></button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelectorAll('[data-m-app-q]').forEach(b => {
      b.onclick = async () => {
        try {
          await apiAction('master.handleQuote', { id: b.getAttribute('data-m-app-q'), action: 'approve' });
          showToast('Cotización aprobada y cupos de clientes incrementados automáticamente.');
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });
    body.querySelectorAll('[data-m-dl-q]').forEach(b => {
      b.onclick = () => generateQuotePDF(quotes.find(x => x.id === b.getAttribute('data-m-dl-q')), db.settings);
    });
    return;
  }

  if (appState.masterTab === 'certs') {
    const auth = db.settings?.authorities || {};
    body.innerHTML = `
      <div class="card" style="margin-bottom:1.25rem">
        <h3 class="card-title" style="margin-bottom:0.85rem"><i class="ti ti-signature"></i> Autoridades Firmantes Oficiales (Certificados Institucionales y Convenio CIP)</h3>
        <div class="form-grid-3">
          <div class="form-group"><label>Gerente General</label><input type="text" class="form-control" id="au-ger" value="${escapeHTML(auth.gerente || '')}"></div>
          <div class="form-group"><label>Directora Académica</label><input type="text" class="form-control" id="au-dir" value="${escapeHTML(auth.directora || '')}"></div>
          <div class="form-group"><label>Decano Colegio de Ingenieros (CIP)</label><input type="text" class="form-control" id="au-dec" value="${escapeHTML(auth.decano || '')}"></div>
        </div>
        <button class="btn btn-primary btn-sm" id="btn-au-save"><i class="ti ti-device-floppy"></i> Actualizar Firmas</button>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i class="ti ti-certificate"></i> Registro Maestro y Auditoría de Certificados Emitidos (${certs.length})</h3>
          <div class="search-input-wrap" style="max-width:260px">
            <i class="ti ti-search"></i>
            <input type="text" class="form-control" id="m-certs-q" placeholder="Buscar por código, DNI o titular...">
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Código Oficial</th><th>Titular / DNI</th><th>Programa</th><th>Horas / Nota</th><th>Estado & Vigencia</th><th>Gobierno Master</th></tr></thead>
            <tbody id="m-certs-tbody">
              ${certs.length === 0 ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.5rem">Sin certificados emitidos.</td></tr>` : certs.map(ct => {
                const val = getCertValidity(ct);
                return `
                  <tr data-search-row="${escapeHTML(`${ct.code} ${ct.estudiante} ${ct.dni} ${ct.curso}`.toLowerCase())}">
                    <td><code style="font-size:0.74rem;font-weight:800;color:var(--primary)">${escapeHTML(ct.code)}</code></td>
                    <td><strong>${escapeHTML(ct.estudiante)}</strong><div style="font-size:0.72rem;color:var(--text-muted)">DNI: ${escapeHTML(ct.dni)}</div></td>
                    <td>${escapeHTML(ct.curso)}</td>
                    <td>${ct.horas || 150}h • <strong>${ct.nota}/20</strong></td>
                    <td>
                      <span class="badge-pill ${val.badgeClass}">${escapeHTML(val.label)}</span>
                      ${ct.fechaVencimiento ? `<div style="font-size:0.7rem;color:var(--text-muted);margin-top:0.2rem">Vence: ${escapeHTML(ct.fechaVencimiento)}</div>` : ''}
                    </td>
                    <td>
                      <div style="display:flex;gap:0.4rem;align-items:center">
                        <button class="btn btn-sm ${ct.estado === 'vigente' ? 'btn-danger' : 'btn-primary'}" data-rev-cert="${escapeHTML(ct.code)}" data-rev-state="${escapeHTML(ct.estado)}">
                          ${ct.estado === 'vigente' ? 'Revocar' : 'Reactivar'}
                        </button>
                        <button class="btn-icon" data-share-mcert="${escapeHTML(ct.code)}" title="Copiar enlace de verificación"><i class="ti ti-link"></i></button>
                        <button class="btn-icon" data-dl-mcert="${escapeHTML(ct.code)}" title="Descargar PDF"><i class="ti ti-download"></i></button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.getElementById('m-certs-q')?.addEventListener('input', e => {
      const q = e.target.value.toLowerCase();
      document.querySelectorAll('#m-certs-tbody tr[data-search-row]').forEach(tr => {
        tr.style.display = tr.getAttribute('data-search-row').includes(q) ? '' : 'none';
      });
    });
    document.getElementById('btn-au-save').onclick = async () => {
      try {
        await apiAction('master.saveSettings', {
          authorities: {
            gerente: document.getElementById('au-ger').value,
            directora: document.getElementById('au-dir').value,
            decano: document.getElementById('au-dec').value
          }
        });
        showToast('Autoridades firmantes actualizadas.');
      } catch (_) {}
    };
    body.querySelectorAll('[data-rev-cert]').forEach(b => {
      b.onclick = async () => {
        const code = b.getAttribute('data-rev-cert');
        const isCurrentlyValid = b.getAttribute('data-rev-state') === 'vigente';
        const ok = await confirmModal({
          title: isCurrentlyValid ? `Revocar certificado ${code}` : `Reactivar certificado ${code}`,
          message: isCurrentlyValid
            ? 'El certificado aparecerá como REVOCADO en el validador público y bloqueará la descarga PDF hasta reactivarlo.'
            : 'El certificado volverá a mostrarse como válido según su fecha de vencimiento.',
          confirmLabel: isCurrentlyValid ? 'Revocar Certificado' : 'Reactivar',
          danger: isCurrentlyValid
        });
        if (!ok) return;
        try {
          await apiAction('master.toggleCertificateStatus', { code });
          showToast('Estado del certificado actualizado.');
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });
    body.querySelectorAll('[data-share-mcert]').forEach(b => {
      b.onclick = () => copyShareLink(`?verify=${encodeURIComponent(b.getAttribute('data-share-mcert'))}`, 'Enlace de verificación');
    });
    body.querySelectorAll('[data-dl-mcert]').forEach(b => {
      b.onclick = () => generateCertificatePDF(db.certificates[b.getAttribute('data-dl-mcert')]);
    });
    return;
  }

  if (appState.masterTab === 'users') {
    body.innerHTML = `
      <div class="card" style="margin-bottom:1.25rem">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i class="ti ti-users"></i> Directorio Global de Cuentas y Modo Supervisión en Vivo (${users.length})</h3>
            <p style="font-size:0.8rem;color:var(--text-muted)">Inspecciona en tiempo real el portal exacto de cualquier empresa, colaborador o estudiante sin perder tu sesión Master.</p>
          </div>
          <div class="search-input-wrap" style="max-width:260px">
            <i class="ti ti-search"></i>
            <input type="text" class="form-control" id="m-users-q" placeholder="Filtrar usuario o correo..." value="${escapeHTML(appState.masterUserQuery || '')}">
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Usuario / Correo</th><th>Rol / Empresa</th><th>Estado & IA</th><th>Acciones Master</th></tr></thead>
            <tbody id="m-users-tbody">
              ${users.map(u => {
                const compIA = u.b2bId ? Boolean(db.b2b[u.b2bId]?.habilitarIA) : Boolean(db.settings?.llm?.enableAIForB2C);
                const effIA = u.rol === 'master' || Boolean(u.habilitarIA) || compIA;
                const iaLabel = u.rol === 'master' ? 'Master' : (u.habilitarIA ? 'IA Propia' : (compIA ? (u.b2bId ? 'IA Empresa' : 'IA B2C') : 'Sin IA'));
                return `
                <tr data-search-row="${escapeHTML(`${u.nombre} ${u.apellido} ${u.email} ${u.dni || ''} ${u.rol}`.toLowerCase())}">
                  <td>
                    <strong>${escapeHTML(u.nombre)} ${escapeHTML(u.apellido)}</strong>
                    <div style="font-size:0.72rem;color:var(--text-muted);word-break:break-all"><code>${escapeHTML(u.email)}</code> • DNI: ${escapeHTML(u.dni || '-')}</div>
                  </td>
                  <td>
                    <span class="badge-pill ${u.rol === 'master' ? 'badge-warn' : (u.rol === 'empresa' ? 'badge-info' : 'badge-ok')}">${escapeHTML((u.rol || '').toUpperCase())}</span>
                    <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.2rem">${u.b2bId ? escapeHTML(db.b2b[u.b2bId]?.siglas || u.b2bId) : 'B2C Global'}</div>
                  </td>
                  <td>
                    <div style="display:flex;gap:0.3rem;flex-wrap:wrap">
                      <span class="badge-pill ${u.activo !== false ? 'badge-ok' : 'badge-err'}">${u.activo !== false ? 'ACTIVO' : 'BLOQUEADO'}</span>
                      <span class="badge-pill ${effIA ? 'badge-ok' : 'badge-info'}" style="${effIA ? '' : 'background:var(--bg-subtle);color:var(--text-muted)'}">${iaLabel}</span>
                    </div>
                  </td>
                  <td>
                    <div style="display:flex;gap:0.35rem;align-items:center;flex-wrap:wrap">
                      ${u.rol !== 'master' ? `
                        <button class="btn btn-xs ${u.habilitarIA ? 'btn-secondary' : 'btn-primary'}" data-toggle-u-ia="${escapeHTML(u.email)}" title="Activar o desactivar funciones de IA para este cliente"><i class="ti ti-sparkles"></i> ${u.habilitarIA ? 'Desactivar IA' : 'Activar IA'}</button>
                        <button class="btn btn-xs btn-primary" data-enroll-u="${escapeHTML(u.email)}"><i class="ti ti-school"></i> Matricular</button>
                        <button class="btn btn-xs btn-secondary" data-imp-user="${escapeHTML(u.email)}"><i class="ti ti-eye"></i> Supervisar</button>
                        <button class="btn btn-xs ${u.activo !== false ? 'btn-danger' : 'btn-primary'}" data-toggle-u="${escapeHTML(u.email)}" data-u-active="${u.activo !== false ? '1' : '0'}">${u.activo !== false ? 'Bloquear' : 'Activar'}</button>
                      ` : `<span style="font-size:0.75rem;color:var(--text-muted);font-weight:700">Titular Master Protegido</span>`}
                    </div>
                  </td>
                </tr>
              `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title"><i class="ti ti-shield-search"></i> Bitácora Completa de Auditoría (${(db.auditLogs || []).length} registros)</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Fecha / Hora</th><th>Actor</th><th>Rol</th><th>Acción</th><th>Detalle</th></tr></thead>
            <tbody>
              ${(db.auditLogs || []).length === 0 ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.5rem">Sin registros de auditoría aún.</td></tr>` : (db.auditLogs || []).map(l => `
                <tr>
                  <td style="white-space:nowrap;font-family:monospace;font-size:0.76rem">${escapeHTML(l.fecha)}</td>
                  <td><code>${escapeHTML(l.actor)}</code></td>
                  <td><span class="badge-pill badge-info">${escapeHTML(l.rol)}</span></td>
                  <td><strong>${escapeHTML(l.accion)}</strong></td>
                  <td>${escapeHTML(l.detalle)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-toggle-u-ia]').forEach(b => {
      b.onclick = async () => {
        try {
          const email = b.getAttribute('data-toggle-u-ia');
          const res = await apiAction('master.toggleUserAI', { email });
          showToast(`Funciones de IA ${res.habilitarIA ? 'ACTIVADAS' : 'DESACTIVADAS'} para ${email}.`);
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });
    body.querySelectorAll('[data-enroll-u]').forEach(b => {
      b.onclick = () => {
        const email = b.getAttribute('data-enroll-u');
        const target = users.find(u => u.email === email);
        openModal(`
          <h3 style="font-size:1.15rem;font-weight:900;margin-bottom:0.35rem"><i class="ti ti-school"></i> Matrícula Manual Master</h3>
          <p style="font-size:0.82rem;color:var(--text-muted);margin-bottom:0.85rem">Cuenta destino: <strong>${escapeHTML(target?.nombre || '')} ${escapeHTML(target?.apellido || '')}</strong> (<code>${escapeHTML(email)}</code>)</p>
          <div class="form-group">
            <label>Programa a Habilitar *</label>
            <select class="form-control" id="me-course">
              ${(db.courses || []).map(c => `<option value="${escapeHTML(c.id)}">${escapeHTML(c.titulo)} (${c.horas || 120}h)</option>`).join('')}
            </select>
          </div>
          <button class="btn btn-primary" id="btn-me-confirm" style="width:100%"><i class="ti ti-check"></i> Confirmar Matrícula Gratuita / Corporativa</button>
        `);
        document.getElementById('btn-me-confirm').onclick = async () => {
          try {
            await apiAction('master.manualEnroll', { targetEmail: email, courseId: document.getElementById('me-course').value });
            closeModal();
            showToast(`Matrícula habilitada para ${email}.`);
            renderMasterConsoleView(root);
          } catch (_) {}
        };
      };
    });
    body.querySelectorAll('[data-imp-user]').forEach(b => {
      b.onclick = async () => {
        try {
          const res = await apiAction('auth.impersonate', { targetEmail: b.getAttribute('data-imp-user') });
          showToast(`Modo supervisión activado: ${res.user.email}`);
          routeAfterLogin(res.user);
        } catch (_) {}
      };
    });
    const applyMasterUserFilter = (rawQ) => {
      const q = String(rawQ || '').toLowerCase();
      document.querySelectorAll('#m-users-tbody tr[data-search-row]').forEach(tr => {
        tr.style.display = tr.getAttribute('data-search-row').includes(q) ? '' : 'none';
      });
    };
    applyMasterUserFilter(appState.masterUserQuery);
    document.getElementById('m-users-q')?.addEventListener('input', e => {
      appState.masterUserQuery = e.target.value;
      applyMasterUserFilter(appState.masterUserQuery);
    });

    body.querySelectorAll('[data-toggle-u]').forEach(b => {
      b.onclick = async () => {
        const email = b.getAttribute('data-toggle-u');
        const currentlyActive = b.getAttribute('data-u-active') === '1';
        const ok = await confirmModal({
          title: currentlyActive ? `Bloquear usuario ${email}` : `Reactivar usuario ${email}`,
          message: currentlyActive
            ? 'El usuario no podrá iniciar sesión hasta que lo reactives desde esta consola.'
            : 'Se rehabilitará el acceso del usuario a la plataforma.',
          confirmLabel: currentlyActive ? 'Bloquear' : 'Reactivar',
          danger: currentlyActive
        });
        if (!ok) return;
        try {
          await apiAction('master.toggleUserActive', { email });
          showToast('Estado de cuenta actualizado.');
          renderMasterConsoleView(root);
        } catch (_) {}
      };
    });
  }
}
