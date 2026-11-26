// EduForge V5 — Nivel 2: Portal Cuentas Empresas (RR.HH. / Administración Corporativa B2B + Colaboradores / Instructores)
import {
  appState, apiAction, formatMoney, getCourseProgress, openModal, closeModal, showToast, escapeHTML
} from './state.js';
import { generateCertificatePDF, generateQuotePDF, generateCompanyAuditPDF } from './pdf-generators.js';

export function renderCompanyPortalView(root) {
  const user = appState.user;
  const b2bId = user.b2bId || 'volcan';
  const company = appState.db?.b2b?.[b2bId];
  if (!company) {
    root.innerHTML = `<div class="card"><h3>No tienes una empresa vinculada.</h3></div>`;
    return;
  }

  const isColabOnly = user.rol === 'colaborador';
  if (isColabOnly && !['courses', 'overview'].includes(appState.companyTab)) {
    appState.companyTab = 'courses';
  }

  const clients = (appState.db?.users || []).filter(u => u.b2bId === b2bId && u.rol === 'estudiante');
  const staff = (appState.db?.users || []).filter(u => u.b2bId === b2bId && u.rol === 'colaborador');
  const allowedCourses = (appState.db?.courses || []).filter(c => (company.allowedCourses || []).includes(c.id) || c.ownerB2B === b2bId);
  const companyCerts = Object.values(appState.db?.certificates || {}).filter(cert => clients.some(cl => cl.email === cert.email));
  const seatPct = Math.min(100, Math.round((clients.length / Math.max(1, company.maxClients)) * 100));
  const atLimit = clients.length >= company.maxClients;

  const clientMetrics = clients.map(cl => {
    const enrMap = appState.db?.enrollments?.[cl.email] || {};
    const cIds = Object.keys(enrMap);
    const pcts = cIds.map(cid => {
      const cObj = appState.db.courses.find(x => x.id === cid);
      return cObj ? getCourseProgress(cl.email, cObj).pct : 0;
    });
    const avgPct = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
    const certsCount = companyCerts.filter(ct => ct.email === cl.email && ct.estado === 'vigente').length;
    return { ...cl, coursesCount: cIds.length, avgPct, certsCount };
  });

  const avgCompanyProgress = clientMetrics.length
    ? Math.round(clientMetrics.reduce((s, x) => s + x.avgPct, 0) / clientMetrics.length)
    : 0;

  const tabs = isColabOnly
    ? [
        { id: 'courses', icon: 'ti ti-book-upload', label: 'Gestor de Cursos y Clases' },
        { id: 'overview', icon: 'ti ti-chart-bar', label: 'Vista Académica' }
      ]
    : [
        { id: 'overview', icon: 'ti ti-chart-bar', label: '1. Cumplimiento & Cupos' },
        { id: 'clients', icon: 'ti ti-users-group', label: `2. Clientes / Personal (${clients.length}/${company.maxClients})` },
        { id: 'courses', icon: 'ti ti-books', label: '3. Cursos & Clases' },
        { id: 'staff', icon: 'ti ti-chalkboard', label: `4. Instructores (${staff.length}/${company.maxStaff})` },
        { id: 'quotes', icon: 'ti ti-license', label: '5. Ampliar Licencias B2B' },
        { id: 'audit', icon: 'ti ti-palette', label: '6. Certificados & Marca' }
      ];

  root.innerHTML = `
    <div class="hero-banner" style="padding:1.55rem 2rem">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:1.25rem;flex-wrap:wrap">
        <div>
          <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.35rem">
            <span class="badge-pill" style="background:rgba(163,230,53,0.22);color:#d9f99d">${escapeHTML(company.plan)}</span>
            <span class="badge-pill ${company.status === 'activa' ? 'badge-ok' : 'badge-warn'}" style="background:rgba(255,255,255,0.16);color:#fff">Licencia ${escapeHTML((company.status || 'activa').toUpperCase())} • Vence ${escapeHTML(company.licenseEnd)}</span>
          </div>
          <h2 style="font-size:1.55rem;font-weight:900">${escapeHTML(company.nombre)} <span style="font-weight:500;font-size:0.95rem;opacity:0.8">(RUC: ${escapeHTML(company.ruc)})</span></h2>
          <p style="font-size:0.84rem;color:rgba(255,255,255,0.82)">${escapeHTML(company.acreditacion)}</p>
        </div>

        <div style="min-width:250px;background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.18);padding:0.9rem 1.1rem;border-radius:12px">
          <div style="display:flex;justify-content:space-between;font-size:0.76rem;font-weight:800;margin-bottom:0.35rem">
            <span>CUPOS HABILITADOS POR MASTER</span>
            <span style="color:${atLimit ? '#fca5a5' : '#a3e635'}">${clients.length} / ${company.maxClients} clientes</span>
          </div>
          <div class="progress-track" style="background:rgba(255,255,255,0.2)">
            <div class="progress-fill" style="width:${seatPct}%;background:${atLimit ? '#ef4444' : '#a3e635'}"></div>
          </div>
          <div style="font-size:0.7rem;color:rgba(255,255,255,0.78);margin-top:0.35rem">
            ${atLimit ? '⚠ Has alcanzado el 100% de tu cuota de clientes.' : `Disponibles: ${company.maxClients - clients.length} licencias activas`}
          </div>
        </div>
      </div>
    </div>

    ${atLimit && !isColabOnly ? `
      <div class="card" style="margin-bottom:1.25rem;border-left:4px solid var(--danger);background:var(--danger-soft);display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
        <div>
          <strong style="color:var(--danger)"><i class="ti ti-lock"></i> Límite de Clientes Alcanzado (${clients.length}/${company.maxClients})</strong>
          <div style="font-size:0.82rem;color:var(--text-secondary)">El Administrador Master ha fijado un tope de ${company.maxClients} clientes para tu cuenta. Solicita un lote adicional para habilitar más accesos.</div>
        </div>
        <button class="btn btn-sm btn-danger" id="btn-jump-buy-seats"><i class="ti ti-bolt"></i> Solicitar Más Licencias</button>
      </div>
    ` : ''}

    <div class="pills-nav">
      ${tabs.map(t => `<button class="pill-tab ${appState.companyTab === t.id ? 'active' : ''}" data-comp-tab="${t.id}"><i class="${t.icon}"></i> ${escapeHTML(t.label)}</button>`).join('')}
    </div>

    <div id="company-tab-body"></div>
  `;

  const btnJumpSeats = document.getElementById('btn-jump-buy-seats');
  if (btnJumpSeats) btnJumpSeats.onclick = () => { appState.companyTab = 'quotes'; renderCompanyPortalView(root); };
  root.querySelectorAll('[data-comp-tab]').forEach(b => {
    b.onclick = () => { appState.companyTab = b.getAttribute('data-comp-tab'); renderCompanyPortalView(root); };
  });

  const body = document.getElementById('company-tab-body');

  if (appState.companyTab === 'overview') {
    body.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-icon green"><i class="ti ti-users"></i></div><div><div class="kpi-val">${clients.length} / ${company.maxClients}</div><div class="kpi-lbl">Clientes / Personal Activo</div></div></div>
        <div class="kpi-card"><div class="kpi-icon blue"><i class="ti ti-chart-pie"></i></div><div><div class="kpi-val">${avgCompanyProgress}%</div><div class="kpi-lbl">Avance Promedio Global</div></div></div>
        <div class="kpi-card"><div class="kpi-icon amber"><i class="ti ti-books"></i></div><div><div class="kpi-val">${allowedCourses.length}</div><div class="kpi-lbl">Programas Habilitados</div></div></div>
        <div class="kpi-card"><div class="kpi-icon green"><i class="ti ti-certificate"></i></div><div><div class="kpi-val">${companyCerts.length}</div><div class="kpi-lbl">Certificados Emitidos</div></div></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i class="ti ti-shield-check"></i> Matriz de Cumplimiento de Capacitación (SUNAFIL / ISO)</h3>
          <button class="btn btn-sm btn-primary" id="btn-export-audit-pdf"><i class="ti ti-file-download"></i> Exportar Auditoría PDF</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Cliente / Colaborador</th><th>DNI</th><th>Unidad / Área</th><th>Cursos</th><th>Avance</th><th>Certificados</th></tr></thead>
            <tbody>
              ${clientMetrics.map(m => `
                <tr>
                  <td><strong>${escapeHTML(m.nombre)} ${escapeHTML(m.apellido)}</strong><div style="font-size:0.74rem;color:var(--text-muted)">${escapeHTML(m.email)}</div></td>
                  <td>${escapeHTML(m.dni || '-')}</td>
                  <td>${escapeHTML(m.area || '-')}</td>
                  <td>${m.coursesCount} curso(s)</td>
                  <td>
                    <div style="display:flex;align-items:center;gap:0.5rem">
                      <div class="progress-track" style="width:90px"><div class="progress-fill" style="width:${m.avgPct}%"></div></div>
                      <strong>${m.avgPct}%</strong>
                    </div>
                  </td>
                  <td><span class="badge-pill ${m.certsCount > 0 ? 'badge-ok' : 'badge-warn'}">${m.certsCount} vigente(s)</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.getElementById('btn-export-audit-pdf').onclick = () => generateCompanyAuditPDF(company, clientMetrics);
    return;
  }

  if (appState.companyTab === 'clients') {
    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i class="ti ti-users-group"></i> Nómina de Clientes / Estudiantes de la Empresa</h3>
            <p style="font-size:0.78rem;color:var(--text-muted)">Cupos autorizados por el Administrador Master: <strong>${clients.length} ocupados de ${company.maxClients} disponibles</strong>.</p>
          </div>
          <button class="btn btn-primary" id="btn-comp-new-client"><i class="ti ti-user-plus"></i> Registrar Nuevo Cliente</button>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Nombre Completo</th><th>DNI</th><th>Cargo / Área</th><th>Cursos Matriculados</th><th>Acción</th></tr></thead>
            <tbody>
              ${clientMetrics.map(cl => {
                const enrIds = Object.keys(appState.db?.enrollments?.[cl.email] || {});
                return `
                  <tr>
                    <td><strong>${escapeHTML(cl.nombre)} ${escapeHTML(cl.apellido)}</strong><div style="font-size:0.74rem;color:var(--text-muted)">${escapeHTML(cl.email)}</div></td>
                    <td>${escapeHTML(cl.dni || '-')}</td>
                    <td>${escapeHTML(cl.cargo || '-')} • <span style="color:var(--primary)">${escapeHTML(cl.area || '')}</span></td>
                    <td>${enrIds.length} programa(s)</td>
                    <td><button class="btn btn-sm btn-secondary" data-assign-course="${escapeHTML(cl.email)}"><i class="ti ti-book-2"></i> Asignar Curso</button></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('btn-comp-new-client').onclick = () => {
      openModal(`
        <h3 style="font-size:1.2rem;font-weight:900;margin-bottom:0.35rem"><i class="ti ti-user-plus"></i> Alta de Cliente / Trabajador (${clients.length}/${company.maxClients})</h3>
        <p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:1rem">Ocupará 1 licencia de tu bolsa corporativa autorizada por el Master.</p>
        <div class="form-grid-2">
          <div class="form-group"><label>Nombres *</label><input type="text" class="form-control" id="nc-nom" placeholder="Ej: Pedro"></div>
          <div class="form-group"><label>Apellidos *</label><input type="text" class="form-control" id="nc-ape" placeholder="Ej: Castillo Solís"></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label>DNI *</label><input type="text" class="form-control" id="nc-dni" placeholder="8 dígitos"></div>
          <div class="form-group"><label>Área / Unidad Operativa</label><input type="text" class="form-control" id="nc-area" placeholder="Ej: Planta Concentradora"></div>
        </div>
        <div class="form-group"><label>Correo Corporativo o Personal *</label><input type="email" class="form-control" id="nc-email" placeholder="colaborador@empresa.pe"></div>
        <div class="form-group">
          <label>Matricular inmediatamente en curso</label>
          <select class="form-control" id="nc-course">
            ${allowedCourses.map(c => `<option value="${escapeHTML(c.id)}">${escapeHTML(c.titulo)}</option>`).join('')}
          </select>
        </div>
        <button class="btn btn-primary" id="btn-nc-submit" style="width:100%"><i class="ti ti-check"></i> Crear Cuenta y Asignar Licencia</button>
      `);
      document.getElementById('btn-nc-submit').onclick = async () => {
        try {
          await apiAction('company.addClient', {
            b2bId,
            nombre: document.getElementById('nc-nom').value,
            apellido: document.getElementById('nc-ape').value,
            dni: document.getElementById('nc-dni').value,
            area: document.getElementById('nc-area').value,
            email: document.getElementById('nc-email').value,
            courseId: document.getElementById('nc-course').value
          });
          closeModal();
          showToast('Cliente registrado y matriculado con éxito.');
          renderCompanyPortalView(root);
        } catch (_) {}
      };
    };

    body.querySelectorAll('[data-assign-course]').forEach(b => {
      b.onclick = () => {
        const targetEmail = b.getAttribute('data-assign-course');
        openModal(`
          <h3 style="font-size:1.15rem;font-weight:900;margin-bottom:0.85rem">Asignar Programa a ${escapeHTML(targetEmail)}</h3>
          <div class="form-group">
            <label>Selecciona el programa habilitado</label>
            <select class="form-control" id="asg-course-id">
              ${allowedCourses.map(c => `<option value="${escapeHTML(c.id)}">${escapeHTML(c.titulo)} (${c.horas || 120}h)</option>`).join('')}
            </select>
          </div>
          <button class="btn btn-primary" id="btn-asg-confirm" style="width:100%">Asignar Curso</button>
        `);
        document.getElementById('btn-asg-confirm').onclick = async () => {
          try {
            await apiAction('company.assignCourse', { targetEmail, courseId: document.getElementById('asg-course-id').value });
            closeModal();
            showToast('Curso asignado correctamente.');
            renderCompanyPortalView(root);
          } catch (_) {}
        };
      };
    });
    return;
  }

  if (appState.companyTab === 'courses') {
    openCourseBuilderSection(body, allowedCourses, Boolean(company.habilitarCursosPropios), () => renderCompanyPortalView(root));
    return;
  }

  if (appState.companyTab === 'staff') {
    body.innerHTML = `
      <div class="form-grid-2" style="align-items:start">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.9rem"><i class="ti ti-chalkboard"></i> Instructores / Colaboradores (${staff.length}/${company.maxStaff})</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Colaborador</th><th>Correo</th><th>Permiso</th></tr></thead>
              <tbody>
                ${staff.length === 0 ? `<tr><td colspan="3" style="color:var(--text-muted)">Sin colaboradores adicionales.</td></tr>` : staff.map(s => `
                  <tr><td><strong>${escapeHTML(s.nombre)} ${escapeHTML(s.apellido)}</strong></td><td>${escapeHTML(s.email)}</td><td><span class="badge-pill badge-info">Docente / Loader</span></td></tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.85rem"><i class="ti ti-user-plus"></i> Designar Nuevo Colaborador Académico</h3>
          <p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.9rem">Los colaboradores pueden subir clases, videos, enlaces Zoom y materiales a tus cursos propios sin acceder a finanzas corporativas.</p>
          <div class="form-grid-2">
            <div class="form-group"><label>Nombre *</label><input type="text" class="form-control" id="stf-nom" placeholder="Ing. Elena"></div>
            <div class="form-group"><label>Apellido *</label><input type="text" class="form-control" id="stf-ape" placeholder="Ramos"></div>
          </div>
          <div class="form-group"><label>Correo Institucional *</label><input type="email" class="form-control" id="stf-email" placeholder="instructor2@empresa.pe"></div>
          <button class="btn btn-primary" id="btn-stf-save" style="width:100%"><i class="ti ti-check"></i> Habilitar Colaborador</button>
        </div>
      </div>
    `;
    document.getElementById('btn-stf-save').onclick = async () => {
      try {
        await apiAction('company.addStaff', {
          b2bId,
          nombre: document.getElementById('stf-nom').value,
          apellido: document.getElementById('stf-ape').value,
          email: document.getElementById('stf-email').value,
          rol: 'colaborador'
        });
        showToast('Colaborador habilitado.');
        renderCompanyPortalView(root);
      } catch (_) {}
    };
    return;
  }

  if (appState.companyTab === 'quotes') {
    const myQuotes = (appState.db?.quotes || []).filter(q => q.b2bId === b2bId);
    body.innerHTML = `
      <div class="form-grid-2" style="align-items:start">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.8rem"><i class="ti ti-bolt"></i> Cotizador de Ampliación de Cupos de Clientes</h3>
          <p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem">Descuento corporativo escalonado automático: <strong>-20% desde 10 cupos</strong> y <strong>-40% desde 50 cupos</strong>. Cuando el Master apruebe la solicitud, tus cupos se incrementan al instante.</p>
          <div class="form-group">
            <label>Programa / Bolsa Solicitada</label>
            <select class="form-control" id="qt-course">
              <option value="Ampliación Bolsa Corporativa de Clientes + Catálogo">Ampliación Bolsa Corporativa de Clientes + Catálogo</option>
              ${allowedCourses.map(c => `<option value="Lote Corporativo: ${escapeHTML(c.titulo)}">Lote Corporativo: ${escapeHTML(c.titulo)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Cantidad Adicional de Clientes a Habilitar</label>
            <input type="number" class="form-control" id="qt-qty" min="1" value="25">
          </div>
          <div id="qt-calc-preview" style="padding:0.85rem;background:var(--bg-subtle);border-radius:10px;margin-bottom:1rem;font-size:0.84rem"></div>
          <button class="btn btn-primary" id="btn-qt-send" style="width:100%"><i class="ti ti-send"></i> Enviar Solicitud al Administrador Master</button>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.85rem"><i class="ti ti-files"></i> Mis Cotizaciones Enviadas</h3>
          <div style="display:flex;flex-direction:column;gap:0.65rem">
            ${myQuotes.length === 0 ? `<p style="color:var(--text-muted)">Sin solicitudes previas.</p>` : myQuotes.map(q => `
              <div style="padding:0.85rem;border:1px solid var(--border);border-radius:10px;display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap">
                <div>
                  <div style="font-weight:800;font-size:0.86rem">${escapeHTML(q.id)} — +${q.licencias} cupos</div>
                  <div style="font-size:0.76rem;color:var(--text-muted)">${escapeHTML(q.curso)} • ${formatMoney(q.total)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:0.45rem">
                  <span class="badge-pill ${q.estado === 'aprobada' ? 'badge-ok' : 'badge-warn'}">${escapeHTML(q.estado)}</span>
                  <button class="btn-icon" data-dl-q="${escapeHTML(q.id)}" title="Descargar Propuesta PDF"><i class="ti ti-file-download"></i></button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    const calcQuote = () => {
      const rawVal = Number(document.getElementById('qt-qty').value);
      const qty = isNaN(rawVal) || rawVal < 1 ? 1 : Math.floor(rawVal);
      const baseUnit = 190;
      const factor = qty >= 50 ? 0.6 : (qty >= 10 ? 0.8 : 1);
      const unit = baseUnit * factor;
      const tot = unit * qty;
      document.getElementById('qt-calc-preview').innerHTML = `
        <div style="display:flex;justify-content:space-between"><span>Tarifa por licencia (${factor < 1 ? `-${Math.round((1 - factor) * 100)}% vol.` : 'Estándar'}):</span><strong>${formatMoney(unit)}</strong></div>
        <div style="display:flex;justify-content:space-between;color:var(--primary);font-weight:900;margin-top:0.25rem"><span>Total Lote (+${qty} clientes):</span><span>${formatMoney(tot)}</span></div>
      `;
      return { qty, unit, tot };
    };
    calcQuote();
    document.getElementById('qt-qty').oninput = calcQuote;
    document.getElementById('btn-qt-send').onclick = async () => {
      try {
        const { qty, unit, tot } = calcQuote();
        await apiAction('company.requestQuote', {
          b2bId,
          curso: document.getElementById('qt-course').value,
          licencias: qty,
          precioUnitario: unit,
          total: tot
        });
        showToast('Cotización enviada al Administrador Master.');
        renderCompanyPortalView(root);
      } catch (_) {}
    };
    body.querySelectorAll('[data-dl-q]').forEach(b => {
      b.onclick = () => {
        const q = myQuotes.find(x => x.id === b.getAttribute('data-dl-q'));
        if (q) generateQuotePDF(q, appState.db.settings);
      };
    });
    return;
  }

  if (appState.companyTab === 'audit') {
    body.innerHTML = `
      <div class="form-grid-2" style="align-items:start">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.85rem"><i class="ti ti-certificate"></i> Certificados Emitidos al Personal (${companyCerts.length})</h3>
          <div style="display:flex;flex-direction:column;gap:0.55rem">
            ${companyCerts.length === 0 ? `<p style="color:var(--text-muted)">Aún no hay certificados emitidos.</p>` : companyCerts.map(ct => `
              <div style="padding:0.75rem;border:1px solid var(--border);border-radius:10px;display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
                <div>
                  <div style="font-weight:800;font-size:0.85rem">${escapeHTML(ct.estudiante)} (DNI ${escapeHTML(ct.dni)})</div>
                  <div style="font-size:0.75rem;color:var(--text-muted)">${escapeHTML(ct.curso)} • <code>${escapeHTML(ct.code)}</code></div>
                </div>
                <button class="btn btn-sm btn-secondary" data-comp-dl-cert="${escapeHTML(ct.code)}"><i class="ti ti-download"></i> PDF</button>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.85rem"><i class="ti ti-palette"></i> Personalización White-Label de Empresa</h3>
          ${!company.habilitarWhiteLabel ? `<p style="color:var(--warning);font-weight:700">Tu plan actual (${escapeHTML(company.plan)}) no tiene habilitado el módulo White-Label. Solicítalo al Administrador Master.</p>` : `
            <div class="form-grid-2">
              <div class="form-group"><label>Siglas en Certificado</label><input type="text" class="form-control" id="wl-siglas" value="${escapeHTML(company.siglas)}"></div>
              <div class="form-group"><label>Color Primario Institucional</label><input type="color" class="form-control" id="wl-color" value="${escapeHTML(company.themeColor)}" style="height:40px;padding:4px"></div>
            </div>
            <div class="form-group"><label>Leyenda Oficial de Acreditación</label><input type="text" class="form-control" id="wl-acred" value="${escapeHTML(company.acreditacion)}"></div>
            <button class="btn btn-primary" id="btn-wl-save"><i class="ti ti-device-floppy"></i> Guardar Identidad Corporativa</button>
          `}
        </div>
      </div>
    `;
    body.querySelectorAll('[data-comp-dl-cert]').forEach(b => {
      b.onclick = () => generateCertificatePDF(appState.db.certificates[b.getAttribute('data-comp-dl-cert')]);
    });
    const btnWl = document.getElementById('btn-wl-save');
    if (btnWl) {
      btnWl.onclick = async () => {
        try {
          await apiAction('company.updateBranding', {
            b2bId,
            themeColor: document.getElementById('wl-color').value,
            siglas: document.getElementById('wl-siglas').value,
            acreditacion: document.getElementById('wl-acred').value
          });
          showToast('Identidad corporativa actualizada en vivo.');
          renderCompanyPortalView(root);
        } catch (_) {}
      };
    }
  }
}

export function openCourseBuilderSection(container, courses, canCreateNew, refreshFn) {
  const selectedCourse = courses.find(c => c.id === appState.selectedCourseId) || courses[0] || null;
  if (selectedCourse) appState.selectedCourseId = selectedCourse.id;
  const isMaster = appState.user?.rol === 'master';
  const canEditSelected = Boolean(selectedCourse && (isMaster || selectedCourse.ownerB2B === appState.user?.b2bId));

  container.innerHTML = `
    <div class="card" style="margin-bottom:1.25rem">
      <div class="card-header">
        <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap">
          <h3 class="card-title"><i class="ti ti-books"></i> Seleccionar Programa a Gestionar:</h3>
          <select class="form-control" id="cb-select-course" style="width:auto;min-width:280px;font-weight:700">
            ${courses.map(c => `<option value="${escapeHTML(c.id)}" ${selectedCourse?.id === c.id ? 'selected' : ''}>${escapeHTML(c.titulo)} (${c.ownerB2B ? 'In-House' : formatMoney(c.precio)})</option>`).join('')}
          </select>
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
          ${canEditSelected ? `<button class="btn btn-sm btn-secondary" id="btn-cb-edit-meta"><i class="ti ti-pencil"></i> Editar Datos / Precio</button>` : ''}
          ${canCreateNew ? `<button class="btn btn-sm btn-primary" id="btn-cb-new-course"><i class="ti ti-plus"></i> Nuevo Curso ${isMaster ? 'Maestro' : 'In-House'}</button>` : ''}
        </div>
      </div>

      ${selectedCourse ? `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.85rem;flex-wrap:wrap;gap:0.5rem">
          <div style="font-size:0.82rem;color:var(--text-muted)">
            <strong>${selectedCourse.horas || 120} horas</strong> • Modalidad: ${escapeHTML(selectedCourse.modalidad)} • Docente: ${escapeHTML(selectedCourse.profesor?.nombre || '')} ${escapeHTML(selectedCourse.profesor?.apellido || '')}
            ${!canEditSelected ? `<span class="badge-pill badge-info" style="margin-left:0.4rem">Solo lectura (Catálogo Master)</span>` : ''}
          </div>
          ${canEditSelected ? `
            <div style="display:flex;gap:0.45rem">
              <button class="btn btn-sm btn-secondary" id="btn-cb-add-mod"><i class="ti ti-folder-plus"></i> + Nueva Semana</button>
              <button class="btn btn-sm btn-primary" id="btn-cb-add-lec"><i class="ti ti-video-plus"></i> + Agregar Clase / Recurso</button>
            </div>
          ` : ''}
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Módulo / Semana</th><th>Lección</th><th>Tipo</th><th>Duración</th><th>Materiales</th>${canEditSelected ? '<th>Acciones</th>' : ''}</tr></thead>
            <tbody>
              ${(selectedCourse.modulos || []).flatMap(m => {
                if (!m.lecciones || m.lecciones.length === 0) {
                  return [`<tr><td><strong>${escapeHTML(m.titulo)}</strong></td><td colspan="${canEditSelected ? 5 : 4}" style="color:var(--text-muted)">Sin clases aún en esta semana.</td></tr>`];
                }
                return m.lecciones.map((l, i) => `
                  <tr>
                    <td>${i === 0 ? `<strong>${escapeHTML(m.titulo)}</strong>` : ''}</td>
                    <td>${escapeHTML(l.titulo)}</td>
                    <td><span class="badge-pill ${l.esEnVivo ? 'badge-warn' : 'badge-ok'}">${l.esEnVivo ? 'Zoom Vivo' : 'Video HD'}</span></td>
                    <td>${escapeHTML(l.duracion || '2h 00m')}</td>
                    <td>${(l.recursos || []).length} archivo(s)</td>
                    ${canEditSelected ? `
                      <td>
                        <div style="display:flex;gap:0.35rem">
                          <button class="btn-icon" data-edit-lec="${escapeHTML(l.id)}" data-mod="${escapeHTML(m.id)}" title="Editar"><i class="ti ti-pencil"></i></button>
                          <button class="btn-icon" data-del-lec="${escapeHTML(l.id)}" title="Eliminar"><i class="ti ti-trash" style="color:var(--danger)"></i></button>
                        </div>
                      </td>
                    ` : ''}
                  </tr>
                `);
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : `<p style="color:var(--text-muted)">No hay cursos disponibles.</p>`}
    </div>
  `;

  const sel = document.getElementById('cb-select-course');
  if (sel) sel.onchange = () => { appState.selectedCourseId = sel.value; refreshFn(); };

  const openCourseMetaModal = (courseToEdit = null) => {
    openModal(`
      <h3 style="font-size:1.2rem;font-weight:900;margin-bottom:1rem">${courseToEdit ? 'Editar Curso y Precios' : 'Crear Nuevo Programa'}</h3>
      <div class="form-group"><label>Título del Programa *</label><input type="text" class="form-control" id="cm-titulo" value="${escapeHTML(courseToEdit?.titulo || '')}"></div>
      <div class="form-grid-3">
        <div class="form-group"><label>Categoría</label><input type="text" class="form-control" id="cm-cat" value="${escapeHTML(courseToEdit?.categoria || 'Seguridad')}"></div>
        <div class="form-group"><label>Nivel</label>
          <select class="form-control" id="cm-niv">
            ${['Básico', 'Intermedio', 'Especialización'].map(n => `<option value="${n}" ${courseToEdit?.nivel === n ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Modalidad</label>
          <select class="form-control" id="cm-mod">
            ${['En Vivo', 'Asíncrono', 'Híbrido'].map(m => `<option value="${m}" ${courseToEdit?.modalidad === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-grid-3">
        <div class="form-group"><label>Precio Base (0 = Gratis)</label><input type="number" step="0.01" class="form-control" id="cm-precio" value="${courseToEdit?.precio ?? 199}"></div>
        <div class="form-group"><label>Horas Académicas</label><input type="number" class="form-control" id="cm-horas" value="${courseToEdit?.horas || 120}"></div>
        <div class="form-group"><label>Código Corto (3 letras)</label><input type="text" class="form-control" id="cm-cod" value="${escapeHTML(courseToEdit?.codigo || 'CUR')}"></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>Docente Nombre</label><input type="text" class="form-control" id="cm-pnom" value="${escapeHTML(courseToEdit?.profesor?.nombre || 'Ing. José')}"></div>
        <div class="form-group"><label>Docente Apellido</label><input type="text" class="form-control" id="cm-pape" value="${escapeHTML(courseToEdit?.profesor?.apellido || 'Saucedo')}"></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>Enlace Grupo WhatsApp</label><input type="text" class="form-control" id="cm-wa" value="${escapeHTML(courseToEdit?.whatsappGroup || 'https://rebrand.ly/ssomacipg')}"></div>
        <div class="form-group"><label>URL Miniatura (Imagen)</label><input type="text" class="form-control" id="cm-img" value="${escapeHTML(courseToEdit?.miniatura || '')}"></div>
      </div>
      <label style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.85rem;font-weight:700;font-size:0.84rem">
        <input type="checkbox" id="cm-cip" ${courseToEdit?.acreditacionCIP !== false ? 'checked' : ''}> Incluir Acreditación Convenio CIP en el Certificado
      </label>
      <div class="form-group"><label>Descripción</label><textarea class="form-control" id="cm-desc" rows="3">${escapeHTML(courseToEdit?.descripcion || '')}</textarea></div>
      <button class="btn btn-primary" id="btn-cm-save" style="width:100%"><i class="ti ti-device-floppy"></i> Guardar Programa</button>
    `, true);

    document.getElementById('btn-cm-save').onclick = async () => {
      try {
        await apiAction('course.save', {
          id: courseToEdit?.id || null,
          titulo: document.getElementById('cm-titulo').value,
          categoria: document.getElementById('cm-cat').value,
          nivel: document.getElementById('cm-niv').value,
          modalidad: document.getElementById('cm-mod').value,
          precio: document.getElementById('cm-precio').value,
          horas: document.getElementById('cm-horas').value,
          codigo: document.getElementById('cm-cod').value,
          profesorNombre: document.getElementById('cm-pnom').value,
          profesorApellido: document.getElementById('cm-pape').value,
          whatsappGroup: document.getElementById('cm-wa').value,
          miniatura: document.getElementById('cm-img').value,
          acreditacionCIP: document.getElementById('cm-cip').checked,
          descripcion: document.getElementById('cm-desc').value
        });
        closeModal();
        showToast('Programa guardado correctamente.');
        refreshFn();
      } catch (_) {}
    };
  };

  const btnEditMeta = document.getElementById('btn-cb-edit-meta');
  if (btnEditMeta && selectedCourse) btnEditMeta.onclick = () => openCourseMetaModal(selectedCourse);
  const btnNewCourse = document.getElementById('btn-cb-new-course');
  if (btnNewCourse) btnNewCourse.onclick = () => openCourseMetaModal(null);

  const btnAddMod = document.getElementById('btn-cb-add-mod');
  if (btnAddMod && selectedCourse) {
    btnAddMod.onclick = async () => {
      const nextN = (selectedCourse.modulos?.length || 0) + 1;
      const titulo = prompt('Título del nuevo módulo / semana:', `SEMANA 0${nextN}: Nuevo Módulo Técnico`);
      if (titulo) {
        try {
          await apiAction('course.addModule', { courseId: selectedCourse.id, titulo });
          showToast('Semana añadida.');
          refreshFn();
        } catch (_) {}
      }
    };
  }

  const openLecModal = (lec = null, modId = null) => {
    const modulos = selectedCourse.modulos || [];
    if (modulos.length === 0) {
      showToast('Agrega primero una semana/módulo antes de crear una lección.', 'error');
      return;
    }
    openModal(`
      <h3 style="font-size:1.15rem;font-weight:900;margin-bottom:1rem">${lec ? 'Editar Lección' : 'Agregar Nueva Clase'}</h3>
      <div class="form-group">
        <label>Semana Destino</label>
        <select class="form-control" id="lm-mod">
          ${modulos.map(m => `<option value="${escapeHTML(m.id)}" ${m.id === modId ? 'selected' : ''}>${escapeHTML(m.titulo)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group"><label>Título de la Clase *</label><input type="text" class="form-control" id="lm-titulo" value="${escapeHTML(lec?.titulo || '')}" placeholder="LECCIÓN 09: Auditoría de Campo"></div>
      <div class="form-grid-2">
        <div class="form-group"><label>Modalidad de Clase</label>
          <select class="form-control" id="lm-live">
            <option value="no" ${!lec?.esEnVivo ? 'selected' : ''}>Video Grabado (YouTube Embed)</option>
            <option value="yes" ${lec?.esEnVivo ? 'selected' : ''}>Sesión en Vivo (Zoom)</option>
          </select>
        </div>
        <div class="form-group"><label>Duración</label><input type="text" class="form-control" id="lm-dur" value="${escapeHTML(lec?.duracion || '2h 00m')}"></div>
      </div>
      <div class="form-group"><label>URL Video Embed o Enlace Sala Zoom</label><input type="text" class="form-control" id="lm-url" value="${escapeHTML(lec?.esEnVivo ? (lec?.zoomUrl || '') : (lec?.video_url || 'https://www.youtube.com/embed/uPCbjEoV2Jc'))}"></div>
      <div class="form-grid-2">
        <div class="form-group"><label>Material Descargable (Nombre)</label><input type="text" class="form-control" id="lm-rec-name" value="${escapeHTML(lec?.recursos?.[0]?.nombre || '')}" placeholder="Ej: Matriz_Control.xlsx"></div>
        <div class="form-group"><label>URL del Material (Drive/PDF)</label><input type="text" class="form-control" id="lm-rec-url" value="${escapeHTML(lec?.recursos?.[0]?.url || '')}" placeholder="https://drive.google.com/..."></div>
      </div>
      <div class="form-group"><label>Resumen Académico</label><textarea class="form-control" id="lm-cont" rows="3">${escapeHTML(lec?.contenido || '')}</textarea></div>
      <button class="btn btn-primary" id="btn-lm-save" style="width:100%">Guardar Lección</button>
    `);

    document.getElementById('btn-lm-save').onclick = async () => {
      try {
        const isLive = document.getElementById('lm-live').value === 'yes';
        const urlVal = document.getElementById('lm-url').value.trim();
        await apiAction('course.saveLesson', {
          courseId: selectedCourse.id,
          moduloId: document.getElementById('lm-mod').value,
          lessonId: lec?.id,
          action: lec ? 'edit' : 'add',
          titulo: document.getElementById('lm-titulo').value,
          duracion: document.getElementById('lm-dur').value,
          esEnVivo: isLive,
          video_url: isLive ? '' : urlVal,
          zoomUrl: isLive ? urlVal : '',
          recursoNombre: document.getElementById('lm-rec-name').value.trim(),
          recursoUrl: document.getElementById('lm-rec-url').value.trim(),
          contenido: document.getElementById('lm-cont').value
        });
        closeModal();
        showToast('Lección actualizada.');
        refreshFn();
      } catch (_) {}
    };
  };

  const btnAddLec = document.getElementById('btn-cb-add-lec');
  if (btnAddLec && selectedCourse) btnAddLec.onclick = () => openLecModal(null, selectedCourse.modulos?.[0]?.id);

  container.querySelectorAll('[data-edit-lec]').forEach(b => {
    b.onclick = () => {
      const modId = b.getAttribute('data-mod');
      const lecId = b.getAttribute('data-edit-lec');
      const mod = selectedCourse.modulos.find(m => m.id === modId);
      const lec = mod?.lecciones?.find(l => l.id === lecId);
      if (lec) openLecModal(lec, modId);
    };
  });
  container.querySelectorAll('[data-del-lec]').forEach(b => {
    b.onclick = async () => {
      if (confirm('¿Eliminar esta clase permanentemente?')) {
        try {
          await apiAction('course.saveLesson', { courseId: selectedCourse.id, lessonId: b.getAttribute('data-del-lec'), action: 'delete' });
          showToast('Clase eliminada.');
          refreshFn();
        } catch (_) {}
      }
    };
  });
}
