// EduForge Enterprise V8 — Nivel 2: Portal Cuentas Empresas (RR.HH. / Administración Corporativa B2B + Colaboradores / Instructores)
import {
  appState, apiAction, navigateTo, formatMoney, getCourseProgress, hasAIAccess,
  getCertValidity, exportRowsToCSV, getCourseRatingStats, openModal, closeModal, confirmModal, sanitizeUrl, showToast, escapeHTML
} from './state.js';
import { generateCertificatePDF, generateQuotePDF, generateCompanyAuditPDF } from './pdf-generators.js';
import {
  generateCourseOutlineAI, generateQuestionsAI, generateLessonStudyKitAI
} from './llm-engine.js';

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
    const myCerts = companyCerts.filter(ct => ct.email === cl.email && ct.estado === 'vigente');
    let worstCertState = null;
    for (const ct of myCerts) {
      const val = getCertValidity(ct);
      if (val.status === 'vencido') { worstCertState = val; break; }
      if (val.status === 'por_vencer') worstCertState = val;
      else if (!worstCertState) worstCertState = val;
    }
    return { ...cl, coursesCount: cIds.length, avgPct, certsCount: myCerts.length, certValidity: worstCertState };
  });
  const expiringCertsCount = companyCerts.filter(ct => ['por_vencer', 'vencido'].includes(getCertValidity(ct).status)).length;

  const avgCompanyProgress = clientMetrics.length
    ? Math.round(clientMetrics.reduce((s, x) => s + x.avgPct, 0) / clientMetrics.length)
    : 0;

  const tabs = isColabOnly
    ? [
        { id: 'courses', icon: 'ti ti-book-upload', label: 'Gestor de Cursos y Clases' },
        { id: 'overview', icon: 'ti ti-chart-bar', label: 'Vista Académica' }
      ]
    : [
        { id: 'overview', icon: 'ti ti-chart-bar', label: 'Cumplimiento' },
        { id: 'clients', icon: 'ti ti-users-group', label: `Clientes (${clients.length}/${company.maxClients})` },
        { id: 'courses', icon: 'ti ti-books', label: 'Cursos & Clases' },
        { id: 'staff', icon: 'ti ti-chalkboard', label: `Instructores (${staff.length}/${company.maxStaff})` },
        { id: 'quotes', icon: 'ti ti-license', label: 'Ampliar Licencias' },
        { id: 'audit', icon: 'ti ti-palette', label: 'Certificados & Marca' }
      ];

  root.innerHTML = `
    ${appState.companyTab === 'overview' ? `
      <div class="hero-banner" style="padding:1.55rem 2rem">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1.25rem;flex-wrap:wrap">
          <div>
            <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.35rem">
              <span class="badge-pill" style="background:rgba(163,230,53,0.22);color:#d9f99d">${escapeHTML(company.plan)}</span>
              <span class="badge-pill ${company.status === 'activa' ? 'badge-ok' : 'badge-warn'}" style="background:rgba(255,255,255,0.16);color:#fff">Licencia ${escapeHTML((company.status || 'activa').toUpperCase())} • Vence ${escapeHTML(company.licenseEnd)}</span>
            </div>
            <h2 style="font-size:1.55rem;font-weight:900">${isColabOnly ? `Portal Docente / Colaborador — ${escapeHTML(company.nombre)}` : `${escapeHTML(company.nombre)} <span style="font-weight:500;font-size:0.95rem;opacity:0.8">(RUC: ${escapeHTML(company.ruc)})</span>`}</h2>
            <p style="font-size:0.84rem;color:rgba(255,255,255,0.82)">${escapeHTML(company.acreditacion)}</p>
          </div>

          <div style="min-width:265px;background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.18);padding:0.9rem 1.1rem;border-radius:12px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;font-size:0.76rem;font-weight:800;margin-bottom:0.35rem">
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
    ` : ''}

    ${atLimit && !isColabOnly ? `
      <div class="card" style="margin-bottom:1.25rem;border-left:4px solid var(--danger);background:var(--danger-soft);display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
        <div>
          <strong style="color:var(--danger)"><i class="ti ti-lock"></i> Límite de Clientes Alcanzado (${clients.length}/${company.maxClients})</strong>
          <div style="font-size:0.82rem;color:var(--text-secondary)">El Administrador Master ha fijado un tope de ${company.maxClients} clientes para tu cuenta. Solicita un lote adicional para habilitar más accesos.</div>
        </div>
        <button class="btn btn-sm btn-danger" id="btn-jump-buy-seats"><i class="ti ti-bolt"></i> Ver / Ampliar</button>
      </div>
    ` : ''}

    <div class="pills-nav">
      ${tabs.map(t => `<button class="pill-tab ${appState.companyTab === t.id ? 'active' : ''}" data-comp-tab="${t.id}"><i class="${t.icon}"></i> ${escapeHTML(t.label)}</button>`).join('')}
    </div>

    <div id="company-tab-body"></div>
  `;

  const btnJumpSeats = document.getElementById('btn-jump-buy-seats');
  if (btnJumpSeats) btnJumpSeats.onclick = () => navigateTo('company-portal', { companyTab: 'quotes' });
  root.querySelectorAll('[data-comp-tab]').forEach(b => {
    b.onclick = () => navigateTo('company-portal', { companyTab: b.getAttribute('data-comp-tab') });
  });

  const body = document.getElementById('company-tab-body');

  if (appState.companyTab === 'overview') {
    body.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-icon green"><i class="ti ti-users"></i></div><div><div class="kpi-val">${clients.length} / ${company.maxClients}</div><div class="kpi-lbl">Clientes / Personal Activo</div></div></div>
        <div class="kpi-card"><div class="kpi-icon blue"><i class="ti ti-chart-pie"></i></div><div><div class="kpi-val">${avgCompanyProgress}%</div><div class="kpi-lbl">Avance Promedio Global</div></div></div>
        <div class="kpi-card"><div class="kpi-icon green"><i class="ti ti-certificate"></i></div><div><div class="kpi-val">${companyCerts.length}</div><div class="kpi-lbl">Certificados Emitidos</div></div></div>
        <div class="kpi-card"><div class="kpi-icon ${expiringCertsCount > 0 ? 'amber' : 'green'}"><i class="ti ti-alert-triangle"></i></div><div><div class="kpi-val">${expiringCertsCount}</div><div class="kpi-lbl">Alertas Recertificación</div></div></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i class="ti ti-shield-check"></i> Matriz de Cumplimiento de Capacitación (SUNAFIL / ISO)</h3>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center">
            <div class="search-input-wrap" style="max-width:220px"><i class="ti ti-search"></i><input type="text" class="form-control" id="comp-audit-q" placeholder="Buscar personal o DNI..."></div>
            <button class="btn btn-sm btn-secondary" id="btn-export-audit-csv"><i class="ti ti-table-export"></i> Exportar Excel / CSV</button>
            <button class="btn btn-sm btn-primary" id="btn-export-audit-pdf"><i class="ti ti-file-download"></i> Exportar Auditoría PDF</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Cliente / Colaborador</th><th>DNI</th><th>Unidad / Área</th><th>Cursos</th><th>Avance</th><th>Certificados</th><th>Vigencia / Recertificación</th></tr></thead>
            <tbody id="comp-audit-tbody">
              ${clientMetrics.length === 0 ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1.5rem">Sin personal registrado en la empresa.</td></tr>` : clientMetrics.map(m => `
                <tr data-search-row="${escapeHTML(`${m.nombre} ${m.apellido} ${m.email} ${m.dni || ''} ${m.area || ''}`.toLowerCase())}">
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
                  <td>${m.certValidity ? `<span class="badge-pill ${m.certValidity.badgeClass}">${escapeHTML(m.certValidity.label)}</span>` : `<span style="font-size:0.76rem;color:var(--text-muted)">Sin emitir</span>`}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.getElementById('comp-audit-q')?.addEventListener('input', e => {
      const q = e.target.value.toLowerCase();
      document.querySelectorAll('#comp-audit-tbody tr[data-search-row]').forEach(tr => {
        tr.style.display = tr.getAttribute('data-search-row').includes(q) ? '' : 'none';
      });
    });
    document.getElementById('btn-export-audit-pdf').onclick = () => generateCompanyAuditPDF(company, clientMetrics);
    document.getElementById('btn-export-audit-csv').onclick = () => {
      exportRowsToCSV(
        `Matriz_Cumplimiento_${company.siglas || company.id}.csv`,
        ['Nombre Completo', 'Correo', 'DNI', 'Area', 'Cursos', 'Avance (%)', 'Certificados', 'Vigencia / Recertificacion'],
        clientMetrics.map(m => [
          `${m.nombre} ${m.apellido}`,
          m.email,
          m.dni || '-',
          m.area || '-',
          m.coursesCount,
          m.avgPct,
          m.certsCount,
          m.certValidity ? `${m.certValidity.label} (${m.certValidity.expiresAt})` : 'Sin emitir'
        ])
      );
      showToast('Matriz exportada en formato CSV.');
    };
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
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center">
            <div class="search-input-wrap" style="max-width:210px"><i class="ti ti-search"></i><input type="text" class="form-control" id="comp-clients-q" placeholder="Buscar cliente..."></div>
            <button class="btn btn-sm btn-secondary" id="btn-comp-csv-tpl"><i class="ti ti-file-spreadsheet"></i> Plantilla CSV</button>
            <button class="btn btn-sm btn-secondary" id="btn-comp-bulk-csv"><i class="ti ti-upload"></i> Importar CSV Masivo</button>
            ${atLimit ? `<button class="btn btn-sm btn-danger" id="btn-comp-ampliar"><i class="ti ti-bolt"></i> Ver / Ampliar</button>` : ''}
            <button class="btn btn-primary" id="btn-comp-new-client"><i class="ti ti-user-plus"></i> Registrar Nuevo Cliente</button>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Nombre Completo</th><th>DNI</th><th>Cargo / Área</th><th>Cursos Matriculados</th><th>Acción</th></tr></thead>
            <tbody id="comp-clients-tbody">
              ${clientMetrics.length === 0 ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.5rem">Sin trabajadores matriculados aún.</td></tr>` : clientMetrics.map(cl => {
                const enrIds = Object.keys(appState.db?.enrollments?.[cl.email] || {});
                return `
                  <tr data-search-row="${escapeHTML(`${cl.nombre} ${cl.apellido} ${cl.email} ${cl.dni || ''} ${cl.area || ''}`.toLowerCase())}">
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

    document.getElementById('btn-comp-ampliar')?.addEventListener('click', () => {
      navigateTo('company-portal', { companyTab: 'quotes' });
    });

    document.getElementById('comp-clients-q')?.addEventListener('input', e => {
      const q = e.target.value.toLowerCase();
      document.querySelectorAll('#comp-clients-tbody tr[data-search-row]').forEach(tr => {
        tr.style.display = tr.getAttribute('data-search-row').includes(q) ? '' : 'none';
      });
    });

    document.getElementById('btn-comp-csv-tpl').onclick = () => {
      exportRowsToCSV(
        `Plantilla_Importacion_${company.siglas || 'B2B'}.csv`,
        ['nombre', 'apellido', 'dni', 'area', 'email', 'courseId'],
        [
          ['Marco', 'Rojas Vega', '45128963', 'Seguridad Mina', 'marco.rojas@empresa.pe', allowedCourses[0]?.id || 'c-ssomac'],
          ['Lucía', 'Salazar Pineda', '70991234', 'Calidad Planta', 'lucia.salazar@empresa.pe', allowedCourses[0]?.id || 'c-ssomac']
        ]
      );
      showToast('Plantilla CSV descargada.');
    };

    document.getElementById('btn-comp-bulk-csv').onclick = () => {
      const remaining = Math.max(0, company.maxClients - clients.length);
      openModal(`
        <h3 style="font-size:1.18rem;font-weight:900;margin-bottom:0.35rem"><i class="ti ti-upload"></i> Importación Masiva de Trabajadores (CSV)</h3>
        <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.85rem">Cupos disponibles actualmente: <strong>${remaining} licencia(s)</strong> (de ${company.maxClients}). Formato: <code>nombre,apellido,dni,area,email[,courseId]</code>.</p>
        <div class="form-grid-2">
          <div class="form-group">
            <label>Cargar archivo .CSV desde tu equipo</label>
            <input type="file" class="form-control" id="bulk-csv-file" accept=".csv,.txt">
          </div>
          <div class="form-group">
            <label>Curso por defecto si no figura en la fila</label>
            <select class="form-control" id="bulk-default-course">
              ${allowedCourses.map(c => `<option value="${escapeHTML(c.id)}">${escapeHTML(c.titulo)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Contenido CSV (puedes pegar filas directamente aquí)</label>
          <textarea class="form-control" id="bulk-csv-text" rows="5" placeholder="nombre,apellido,dni,area,email&#10;Marco,Rojas,45128963,Seguridad,marco.rojas@empresa.pe&#10;Lucía,Salazar,70991234,Calidad,lucia.salazar@empresa.pe"></textarea>
        </div>
        <div id="bulk-csv-preview" style="font-size:0.78rem;color:var(--primary);font-weight:700;margin-bottom:0.85rem">0 fila(s) listas para importar</div>
        <button class="btn btn-primary" id="btn-bulk-submit" style="width:100%"><i class="ti ti-users-plus"></i> Importar Trabajadores</button>
      `, true);

      const parseCSVText = (raw) => {
        const cleanRaw = String(raw || '').replace(/^\uFEFF/, '');
        if (!cleanRaw.trim()) return [];
        const headerLine = cleanRaw.split(/\r?\n/)[0] || '';
        const delim = (headerLine.split(';').length > headerLine.split(',').length) ? ';' : ',';
        const parsedLines = [];
        let row = [];
        let cell = '';
        let inQuotes = false;
        for (let i = 0; i < cleanRaw.length; i++) {
          const ch = cleanRaw[i];
          if (inQuotes) {
            if (ch === '"') {
              if (cleanRaw[i + 1] === '"') { cell += '"'; i++; }
              else inQuotes = false;
            } else {
              cell += ch;
            }
          } else if (ch === '"') {
            inQuotes = true;
          } else if (ch === delim) {
            row.push(cell.trim());
            cell = '';
          } else if (ch === '\r' || ch === '\n') {
            if (ch === '\r' && cleanRaw[i + 1] === '\n') i++;
            row.push(cell.trim());
            if (row.some(Boolean)) parsedLines.push(row);
            row = [];
            cell = '';
          } else {
            cell += ch;
          }
        }
        row.push(cell.trim());
        if (row.some(Boolean)) parsedLines.push(row);

        const rows = [];
        for (const cols of parsedLines) {
          const first = (cols[0] || '').replace(/^\uFEFF/, '').toLowerCase();
          if (first === 'nombre' || first === 'nombres') continue;
          rows.push({
            nombre: cols[0] || '',
            apellido: cols[1] || '',
            dni: cols[2] || '',
            area: cols[3] || '',
            email: cols[4] || '',
            courseId: cols[5] || ''
          });
        }
        return rows;
      };

      const existingEmails = new Set((appState.db?.users || []).map(u => u.email.toLowerCase()));
      const txtEl = document.getElementById('bulk-csv-text');
      const prevEl = document.getElementById('bulk-csv-preview');
      const refreshCount = () => {
        const parsed = parseCSVText(txtEl.value);
        let validNew = 0;
        let dupes = 0;
        let invalid = 0;
        const seen = new Set();
        for (const r of parsed) {
          const em = (r.email || '').toLowerCase();
          if (!r.nombre || !r.apellido || !em.includes('@')) { invalid++; continue; }
          if (existingEmails.has(em) || seen.has(em)) { dupes++; continue; }
          seen.add(em);
          validNew++;
        }
        const fitCount = Math.min(validNew, remaining);
        const overQuota = Math.max(0, validNew - remaining);
        prevEl.innerHTML = `${parsed.length} fila(s): <strong>${fitCount} lista(s)</strong>${dupes ? ` • ${dupes} duplicada(s)` : ''}${invalid ? ` • <span style="color:var(--danger)">${invalid} inválida(s)</span>` : ''}${overQuota ? ` • <span style="color:var(--warning)">${overQuota} sin cupo</span>` : ''} (Cupos disponibles: ${remaining})`;
      };
      txtEl.oninput = refreshCount;
      document.getElementById('bulk-csv-file').onchange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => { txtEl.value = String(reader.result || ''); refreshCount(); };
        reader.readAsText(file, 'UTF-8');
      };

      document.getElementById('btn-bulk-submit').onclick = async () => {
        try {
          const rows = parseCSVText(txtEl.value);
          const res = await apiAction('company.bulkAddClients', {
            b2bId,
            defaultCourseId: document.getElementById('bulk-default-course').value,
            rows
          });
          closeModal();
          const msg = `Importados: ${res.added}. Omitidos -> duplicados: ${res.skippedDuplicate}, sin cupo: ${res.skippedQuota}, inválidos: ${res.skippedInvalid}.`;
          showToast(msg, res.added === 0 && res.quotaReached ? 'error' : 'success');
          renderCompanyPortalView(root);
        } catch (_) {}
      };
    };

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
      const unit = company.plan === 'Corporativo Enterprise' ? 40 : (company.plan === 'Empresarial Pro' ? 45 : 50);
      const tot = unit * qty;
      document.getElementById('qt-calc-preview').innerHTML = `
        <div style="display:flex;justify-content:space-between"><span>Tarifa corporativa (${escapeHTML(company.plan)}):</span><strong>${formatMoney(unit)} / cupo</strong></div>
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
      <div style="display:flex;flex-direction:column;gap:1.25rem">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.85rem"><i class="ti ti-palette"></i> Personalización White-Label de Empresa</h3>
          ${!company.habilitarWhiteLabel ? `<p style="color:var(--warning);font-weight:700">Tu plan actual (${escapeHTML(company.plan)}) no tiene habilitado el módulo White-Label. Solicítalo al Administrador Master.</p>` : `
            <div class="form-grid-2">
              <div class="form-group"><label>Siglas en Certificado</label><input type="text" class="form-control" id="wl-siglas" value="${escapeHTML(company.siglas)}"></div>
              <div class="form-group"><label>Color Primario Institucional</label><input type="color" class="form-control" id="wl-color" value="${escapeHTML(company.themeColor)}" style="height:40px;padding:4px"></div>
            </div>
            <div class="form-group"><label>Leyenda Oficial de Acreditación (ancho completo)</label><input type="text" class="form-control" id="wl-acred" value="${escapeHTML(company.acreditacion)}"></div>
            <button class="btn btn-primary" id="btn-wl-save"><i class="ti ti-device-floppy"></i> Guardar Identidad Corporativa</button>
          `}
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.85rem"><i class="ti ti-certificate"></i> Certificados Emitidos al Personal (${companyCerts.length})</h3>
          <div style="display:flex;flex-direction:column;gap:0.55rem">
            ${companyCerts.length === 0 ? `<p style="color:var(--text-muted)">Aún no hay certificados emitidos.</p>` : companyCerts.map(ct => {
              const val = getCertValidity(ct);
              return `
                <div style="padding:0.75rem;border:1px solid var(--border);border-radius:10px;display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap">
                  <div>
                    <div style="font-weight:800;font-size:0.85rem">${escapeHTML(ct.estudiante)} (DNI ${escapeHTML(ct.dni)}) <span class="badge-pill ${val.badgeClass}" style="margin-left:0.35rem">${escapeHTML(val.label)}</span></div>
                    <div style="font-size:0.75rem;color:var(--text-muted)">${escapeHTML(ct.curso)} • <code>${escapeHTML(ct.code)}</code>${ct.fechaVencimiento ? ` • Vence: ${escapeHTML(ct.fechaVencimiento)}` : ''}</div>
                  </div>
                  <button class="btn btn-sm btn-secondary" data-comp-dl-cert="${escapeHTML(ct.code)}"><i class="ti ti-download"></i> PDF</button>
                </div>
              `;
            }).join('')}
          </div>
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
  const isColab = appState.user?.rol === 'colaborador';
  const allowAI = hasAIAccess();
  const canEditSelected = Boolean(selectedCourse && (isMaster || selectedCourse.ownerB2B === appState.user?.b2bId));
  const companies = Object.values(appState.db?.b2b || {});
  const isSubInScope = (s) => {
    if (isMaster) return true;
    const stu = (appState.db?.users || []).find(u => u.email === (s.studentEmail || s.email));
    return stu?.b2bId === appState.user?.b2bId;
  };
  const courseSubmissions = selectedCourse
    ? (appState.db?.submissions || []).filter(s => s.courseId === selectedCourse.id && isSubInScope(s))
    : [];
  const pendingSubs = courseSubmissions.filter(s => s.status !== 'calificado' && s.status !== 'graded').length;

  container.innerHTML = `
    <div class="card" style="margin-bottom:1.25rem">
      <div class="card-header">
        <div>
          <h3 class="card-title"><i class="ti ti-books"></i> ${allowAI ? 'Studio Académico, Materiales y Evaluaciones LLM' : 'Studio Académico, Materiales y Evaluaciones'}</h3>
          <p style="font-size:0.8rem;color:var(--text-muted)">${allowAI ? 'Crea cursos globales o in-house, gestiona múltiples materiales por sesión y diseña evaluaciones con rúbrica IA.' : 'Crea cursos, organiza semanas y carga múltiples materiales y evaluaciones por sesión.'}</p>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
          ${canEditSelected ? `<button class="btn btn-sm btn-secondary" id="btn-cb-edit-meta"><i class="ti ti-pencil"></i> Editar Datos / Precio</button>` : ''}
          ${canEditSelected && canCreateNew && !isColab ? `<button class="btn btn-sm btn-secondary" id="btn-cb-duplicate"><i class="ti ti-copy"></i> Duplicar</button>` : ''}
          ${canEditSelected && !isColab ? `<button class="btn btn-sm btn-danger" id="btn-cb-delete-course" title="Eliminar curso"><i class="ti ti-trash"></i></button>` : ''}
          ${canCreateNew && !isColab ? `<button class="btn btn-sm btn-primary" id="btn-cb-new-course"><i class="ti ti-plus"></i> Nuevo Curso ${isMaster ? 'Maestro' : 'In-House'}</button>` : ''}
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:1.15rem">
        <label style="font-weight:800;font-size:0.84rem">Programa a gestionar:</label>
        <select class="form-control" id="cb-select-course" style="flex:1 1 260px;min-width:0;width:100%;max-width:520px;font-weight:700">
          ${courses.map(c => {
            const ownerTag = c.ownerB2B ? `In-House ${appState.db?.b2b?.[c.ownerB2B]?.siglas || c.ownerB2B}` : formatMoney(c.precio);
            return `<option value="${escapeHTML(c.id)}" ${selectedCourse?.id === c.id ? 'selected' : ''}>${escapeHTML(c.titulo)} (${escapeHTML(ownerTag)})</option>`;
          }).join('')}
        </select>
      </div>

      ${selectedCourse ? `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:0.65rem;padding:0.8rem 1rem;background:var(--bg-subtle);border-radius:10px">
          <div style="font-size:0.81rem;color:var(--text-secondary);display:flex;flex-wrap:wrap;gap:0.45rem;align-items:center">
            <span><strong>${selectedCourse.horas || 120}h</strong> • Modalidad: ${escapeHTML(selectedCourse.modalidad)} • Docente: ${escapeHTML(selectedCourse.profesor?.nombre || '')} ${escapeHTML(selectedCourse.profesor?.apellido || '')}</span>
            <span>• Vigencia: ${escapeHTML(selectedCourse.fechaInicio || '-')} al ${escapeHTML(selectedCourse.fechaFin || '-')}</span>
            <span class="badge-pill ${selectedCourse.convocatoria === 'cerrada' ? 'badge-warn' : 'badge-ok'}">${selectedCourse.convocatoria === 'cerrada' ? 'Convocatoria Cerrada' : 'Convocatoria Abierta'}</span>
            <span class="badge-pill badge-info">${selectedCourse.ownerB2B ? `In-House ${escapeHTML(appState.db?.b2b?.[selectedCourse.ownerB2B]?.siglas || selectedCourse.ownerB2B)}` : 'Catálogo Global'}</span>
            ${!canEditSelected ? `<span class="badge-pill badge-warn">Solo lectura (Catálogo Master)</span>` : ''}
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
            <button class="btn btn-sm btn-secondary" id="btn-cb-analytics"><i class="ti ti-chart-bar"></i> Analítica & Acta CSV</button>
            ${canEditSelected ? `
              <button class="btn btn-sm ${pendingSubs > 0 ? 'btn-warn' : 'btn-secondary'}" id="btn-cb-submissions"><i class="ti ti-inbox"></i> Entregas (${pendingSubs} pend.)</button>
              <button class="btn btn-sm btn-secondary" id="btn-cb-add-mod"><i class="ti ti-folder-plus"></i> + Nueva Semana</button>
              <button class="btn btn-sm btn-primary" id="btn-cb-add-lec"><i class="ti ti-video-plus"></i> + Agregar Clase / Material</button>
            ` : ''}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:0.9rem">
          ${(selectedCourse.modulos || []).length === 0 ? `<p style="color:var(--text-muted)">Este programa aún no tiene módulos. Crea una semana para agregar clases y evaluaciones.</p>` : ''}
          ${(selectedCourse.modulos || []).map(m => {
            const ev = m.evaluacion;
            const qCount = ev?.preguntas?.length || 0;
            const llmCount = (ev?.preguntas || []).filter(q => q.tipo === 'abierta_llm').length;
            return `
              <div style="border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--bg-surface)">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:0.65rem;flex-wrap:wrap;padding:0.75rem 1rem;background:var(--bg-page);border-bottom:1px solid var(--border)">
                  <div>
                    <div style="font-weight:900;font-size:0.9rem">${escapeHTML(m.titulo)}</div>
                    <div style="font-size:0.75rem;color:var(--text-muted)">
                      ${(m.lecciones || []).length} clase(s) •
                      ${ev
                        ? `<strong style="color:var(--primary)">${escapeHTML(ev.titulo)}</strong> (${qCount} preg.${allowAI && llmCount ? `, ${llmCount} abierta LLM` : ''} • ${ev.duracionMinutos || 25} min • Mín ${ev.puntajeAprobacion || 12}/20)`
                        : 'Sin evaluación configurada'}
                    </div>
                  </div>
                  ${canEditSelected ? `
                    <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
                      <button class="btn btn-sm btn-secondary" data-add-lec-mod="${escapeHTML(m.id)}"><i class="ti ti-plus"></i> Clase</button>
                      <button class="btn btn-sm ${ev ? 'btn-secondary' : 'btn-primary'}" data-cfg-eval="${escapeHTML(m.id)}"><i class="ti ${allowAI ? 'ti-sparkles' : 'ti-clipboard-check'}"></i> ${allowAI ? (ev ? 'Evaluación / Preguntas LLM' : '+ Crear Evaluación LLM') : (ev ? 'Configurar Evaluación' : '+ Crear Evaluación')}</button>
                      <button class="btn-icon" data-ren-mod="${escapeHTML(m.id)}" title="Renombrar semana"><i class="ti ti-pencil"></i></button>
                      <button class="btn-icon" data-del-mod="${escapeHTML(m.id)}" title="Eliminar semana"><i class="ti ti-trash" style="color:var(--danger)"></i></button>
                    </div>
                  ` : ''}
                </div>
                <div class="table-wrap">
                  <table class="data-table">
                    <thead><tr><th>Lección</th><th>Tipo</th><th>Duración</th><th>${allowAI ? 'Materiales & IA' : 'Materiales'}</th>${canEditSelected ? '<th style="width:95px">Acciones</th>' : ''}</tr></thead>
                    <tbody>
                      ${(!m.lecciones || m.lecciones.length === 0)
                        ? `<tr><td colspan="${canEditSelected ? 5 : 4}" style="color:var(--text-muted)">Sin clases en esta semana. Usa "+ Agregar Clase / Material".</td></tr>`
                        : m.lecciones.map(l => `
                          <tr>
                            <td>
                              <strong>${escapeHTML(l.titulo)}</strong>
                              ${l.esEnVivo && l.fechaProgramada ? `<div style="font-size:0.72rem;color:var(--text-muted)">En vivo: ${escapeHTML(l.fechaProgramada)}</div>` : ''}
                            </td>
                            <td><span class="badge-pill ${l.esEnVivo ? 'badge-warn' : 'badge-ok'}">${l.esEnVivo ? 'Zoom Vivo' : 'Video HD'}</span></td>
                            <td>${escapeHTML(l.duracion || '2h 00m')}</td>
                            <td>
                              <span class="badge-pill badge-info">${(l.recursos || []).length} archivo(s)</span>
                              ${allowAI && (l.flashcards || []).length > 0 ? `<span class="badge-pill badge-ok">${l.flashcards.length} flashcards</span>` : ''}
                            </td>
                            ${canEditSelected ? `
                              <td>
                                <div style="display:flex;gap:0.35rem">
                                  <button class="btn-icon" data-edit-lec="${escapeHTML(l.id)}" data-mod="${escapeHTML(m.id)}" title="Editar clase y materiales"><i class="ti ti-pencil"></i></button>
                                  <button class="btn-icon" data-del-lec="${escapeHTML(l.id)}" title="Eliminar clase"><i class="ti ti-trash" style="color:var(--danger)"></i></button>
                                </div>
                              </td>
                            ` : ''}
                          </tr>
                        `).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `<p style="color:var(--text-muted)">No hay cursos disponibles.</p>`}
    </div>
  `;

  const sel = document.getElementById('cb-select-course');
  if (sel) sel.onchange = () => { appState.selectedCourseId = sel.value; refreshFn(); };

  const openSubmissionsModal = () => {
    if (!selectedCourse) return;
    const list = (appState.db?.submissions || [])
      .filter(s => s.courseId === selectedCourse.id && isSubInScope(s))
      .slice()
      .reverse();
    const pending = list.filter(s => s.status !== 'calificado' && s.status !== 'graded').length;
    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.85rem">
        <div>
          <h3 style="font-size:1.18rem;font-weight:900">Revisión de Entregas Prácticas</h3>
          <p style="font-size:0.8rem;color:var(--text-muted)">${escapeHTML(selectedCourse.titulo)} • ${list.length} entrega(s), ${pending} pendiente(s)</p>
        </div>
      </div>
      ${list.length === 0 ? `
        <div class="empty-state" style="padding:2rem 1rem">
          <i class="ti ti-inbox" style="font-size:2rem;color:var(--text-muted)"></i>
          <p style="margin-top:0.5rem;color:var(--text-muted)">No hay entregas prácticas registradas en este curso aún.</p>
        </div>
      ` : `
        <div style="display:flex;flex-direction:column;gap:0.8rem;max-height:62vh;overflow:auto;padding-right:0.2rem">
          ${list.map(s => {
            const isGraded = s.status === 'calificado' || s.status === 'graded';
            const stuEmail = s.studentEmail || s.email || '';
            const safeUrl = s.fileUrl && (s.fileUrl.startsWith('http://') || s.fileUrl.startsWith('https://') || s.fileUrl.startsWith('data:')) ? s.fileUrl : '';
            return `
              <div style="border:1px solid var(--border);border-radius:12px;padding:0.9rem;background:var(--bg-page)">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.45rem">
                  <div>
                    <div style="font-weight:800;font-size:0.9rem">${escapeHTML(s.studentName || stuEmail)} <span style="font-weight:500;color:var(--text-muted);font-size:0.78rem">(${escapeHTML(stuEmail)})</span></div>
                    <div style="font-size:0.77rem;color:var(--text-muted)">Clase: <strong>${escapeHTML(s.lessonTitle || s.lessonId || 'Actividad Práctica')}</strong> • Enviado: ${escapeHTML(s.submittedAt || '-')}</div>
                  </div>
                  <span class="badge-pill ${isGraded ? 'badge-ok' : 'badge-warn'}">${isGraded ? `Calificado: ${s.grade}/20` : 'Pendiente de revisión'}</span>
                </div>
                <div style="font-size:0.8rem;margin-bottom:0.5rem;display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap">
                  <span><i class="ti ti-paperclip"></i> Archivo: <strong>${escapeHTML(s.fileName || 'Evidencia adjunta')}</strong></span>
                  ${safeUrl ? `<a class="btn btn-xs btn-secondary" href="${escapeHTML(safeUrl)}" target="_blank" rel="noopener" ${safeUrl.startsWith('data:') ? `download="${escapeHTML(s.fileName || 'entrega')}"` : ''}><i class="ti ti-external-link"></i> Ver / Descargar Evidencia</a>` : ''}
                </div>
                ${s.notes ? `<div style="font-size:0.78rem;color:var(--text-secondary);background:var(--bg-surface);padding:0.45rem 0.65rem;border-radius:8px;border:1px solid var(--border);margin-bottom:0.55rem">${escapeHTML(s.notes)}</div>` : ''}
                <div style="display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap">
                  <div style="width:110px">
                    <input type="number" min="0" max="20" step="0.5" class="form-control" id="sub-grade-${escapeHTML(s.id)}" value="${s.grade ?? 16}" placeholder="Nota /20">
                  </div>
                  <div style="flex:1;min-width:190px">
                    <input type="text" class="form-control" id="sub-fb-${escapeHTML(s.id)}" value="${escapeHTML(s.teacherFeedback || '')}" placeholder="Retroalimentación docente...">
                  </div>
                  <button type="button" class="btn btn-sm btn-primary" data-grade-sub="${escapeHTML(s.id)}"><i class="ti ti-check"></i> Calificar</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
      <div style="display:flex;justify-content:flex-end;margin-top:0.9rem">
        <button type="button" class="btn btn-secondary" id="btn-close-subs-modal">Cerrar</button>
      </div>
    `, true);

    const btnCloseSubs = document.getElementById('btn-close-subs-modal');
    if (btnCloseSubs) btnCloseSubs.onclick = closeModal;

    document.querySelectorAll('[data-grade-sub]').forEach(btn => {
      btn.onclick = async () => {
        const submissionId = btn.getAttribute('data-grade-sub');
        const gradeVal = Number(document.getElementById(`sub-grade-${submissionId}`)?.value);
        const teacherFeedback = (document.getElementById(`sub-fb-${submissionId}`)?.value || '').trim();
        if (Number.isNaN(gradeVal) || gradeVal < 0 || gradeVal > 20) {
          showToast('La nota debe estar entre 0 y 20.', 'error');
          return;
        }
        try {
          await apiAction('course.gradeSubmission', { submissionId, grade: gradeVal, teacherFeedback });
          showToast(`Entrega calificada con ${gradeVal}/20.`);
          refreshFn();
          openSubmissionsModal();
        } catch (_) {}
      };
    });
  };

  const openAnalyticsModal = () => {
    if (!selectedCourse) return;
    const allUsers = appState.db?.users || [];
    const cohortUsers = allUsers.filter(u => appState.db?.enrollments?.[u.email]?.[selectedCourse.id] && (isMaster || u.b2bId === appState.user?.b2bId));
    const certs = Object.values(appState.db?.certificates || {});
    const qTextMap = {};
    (selectedCourse.modulos || []).forEach(m => {
      (m.evaluacion?.preguntas || []).forEach(pq => {
        if (pq?.id) qTextMap[pq.id] = pq.texto || 'Pregunta evaluada';
      });
    });
    const qStatsMap = {};
    const cohortRows = cohortUsers.map(u => {
      const enr = appState.db.enrollments[u.email][selectedCourse.id];
      const prog = getCourseProgress(u.email, selectedCourse);
      const cert = certs.find(c => c.email === u.email && c.cursoId === selectedCourse.id);
      const rawEvalEntries = Object.values(enr?.evals || {});
      const evalScores = rawEvalEntries
        .map(e => (typeof e?.bestScore === 'number' ? e.bestScore : (typeof e?.score === 'number' ? e.score : (typeof e?.nota === 'number' ? e.nota : null))))
        .filter(n => n !== null);
      const avgStudentGrade = evalScores.length
        ? Number((evalScores.reduce((s, n) => s + n, 0) / evalScores.length).toFixed(1))
        : (typeof cert?.nota === 'number' ? cert.nota : 0);
      rawEvalEntries.forEach(evRec => {
        (evRec?.lastFeedback || []).forEach(fb => {
          const label = qTextMap[fb.id] || qTextMap[fb.questionId] || fb.pregunta || fb.question || fb.enunciado || fb.texto || 'Pregunta evaluada';
          if (!qStatsMap[label]) qStatsMap[label] = { label, attempts: 0, misses: 0 };
          qStatsMap[label].attempts += 1;
          const missed = fb.passed === false || fb.correct === false || fb.ok === false || fb.esCorrecta === false ||
            (typeof fb.score === 'number' && typeof fb.maxScore === 'number' && fb.score < fb.maxScore) ||
            (typeof fb.score === 'number' && fb.maxScore === undefined && fb.score < 12) ||
            (typeof fb.puntaje === 'number' && fb.puntaje <= 0);
          if (missed) qStatsMap[label].misses += 1;
        });
      });
      const b2bSiglas = u.b2bId ? (appState.db?.b2b?.[u.b2bId]?.siglas || u.b2bId) : 'B2C Particular';
      const evalPassed = Boolean(prog.passed || cert || rawEvalEntries.some(e => e?.passed) || avgStudentGrade >= 12);
      const estado = cert ? getCertValidity(cert).label : (evalPassed ? 'Aprobado (Pend. Emisión)' : 'En curso');
      return {
        nombre: `${u.nombre} ${u.apellido}`,
        email: u.email,
        dni: u.dni || '-',
        origen: b2bSiglas,
        pct: prog.pct,
        nota: avgStudentGrade,
        passed: evalPassed,
        estado,
        certCode: cert?.code || '-'
      };
    });

    const enrolledCount = cohortRows.length;
    const approvedCount = cohortRows.filter(r => r.passed).length;
    const passRate = enrolledCount ? Math.round((approvedCount / enrolledCount) * 100) : 0;
    const gradedRows = cohortRows.filter(r => r.nota > 0);
    const avgGrade = gradedRows.length ? (gradedRows.reduce((s, r) => s + r.nota, 0) / gradedRows.length).toFixed(1) : '0.0';
    const nps = getCourseRatingStats(selectedCourse.id);
    const missedQuestions = Object.values(qStatsMap)
      .filter(q => q.misses > 0)
      .sort((a, b) => (b.misses / b.attempts) - (a.misses / a.attempts))
      .slice(0, 5);

    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;padding-right:2.6rem;margin-bottom:0.9rem">
        <div>
          <h3 style="font-size:1.18rem;font-weight:900">Analítica de Cohorte & Acta CSV</h3>
          <p style="font-size:0.8rem;color:var(--text-muted)">${escapeHTML(selectedCourse.titulo)}${!isMaster ? ` • Vista filtrada a tu organización` : ''}</p>
        </div>
        <button type="button" class="btn btn-sm btn-primary" id="btn-dl-acta-csv"><i class="ti ti-file-spreadsheet"></i> Descargar Acta CSV</button>
      </div>

      <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:1rem">
        <div class="kpi-card" style="display:flex;flex-direction:column;align-items:flex-start;gap:0.2rem;padding:0.85rem;min-width:0"><div class="kpi-label">Inscritos</div><div class="kpi-val" style="font-size:1.35rem">${enrolledCount}</div></div>
        <div class="kpi-card" style="display:flex;flex-direction:column;align-items:flex-start;gap:0.2rem;padding:0.85rem;min-width:0"><div class="kpi-label">Tasa Aprobación</div><div class="kpi-val" style="font-size:1.35rem;color:var(--primary)">${passRate}%</div><div class="kpi-sub">${approvedCount} aprobado(s)</div></div>
        <div class="kpi-card" style="display:flex;flex-direction:column;align-items:flex-start;gap:0.2rem;padding:0.85rem;min-width:0"><div class="kpi-label">Nota Promedio</div><div class="kpi-val" style="font-size:1.35rem">${avgGrade}/20</div></div>
        <div class="kpi-card" style="display:flex;flex-direction:column;align-items:flex-start;gap:0.2rem;padding:0.85rem;min-width:0"><div class="kpi-label">Satisfacción NPS</div><div class="kpi-val" style="font-size:1.35rem;color:#d97706">★ ${nps.count ? nps.avg.toFixed(1) : '-'}</div><div class="kpi-sub">${nps.count} reseña(s)</div></div>
      </div>

      ${missedQuestions.length > 0 ? `
        <div style="margin-bottom:1rem;padding:0.85rem;border-radius:10px;border:1px solid var(--border);background:var(--bg-page)">
          <div style="font-weight:800;font-size:0.84rem;margin-bottom:0.5rem"><i class="ti ti-alert-triangle" style="color:#d97706"></i> Preguntas con Mayor Tasa de Error</div>
          <div style="display:flex;flex-direction:column;gap:0.4rem">
            ${missedQuestions.map(q => {
              const failPct = Math.round((q.misses / q.attempts) * 100);
              return `<div style="display:flex;justify-content:space-between;gap:0.5rem;font-size:0.78rem"><span>${escapeHTML(q.label)}</span><span class="badge-pill badge-warn">${q.misses}/${q.attempts} error (${failPct}%)</span></div>`;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <div class="table-wrap" style="max-height:42vh;overflow:auto">
        <table class="data-table" style="font-size:0.78rem">
          <thead><tr><th>Estudiante</th><th>DNI</th><th>Origen</th><th>Avance</th><th>Nota Prom.</th><th>Estado / Vigencia</th><th>Certificado</th></tr></thead>
          <tbody>
            ${cohortRows.length === 0 ? `<tr><td colspan="7" style="color:var(--text-muted)">Sin alumnos matriculados en esta cohorte.</td></tr>` : cohortRows.map(r => `
              <tr>
                <td><strong>${escapeHTML(r.nombre)}</strong><div style="font-size:0.71rem;color:var(--text-muted)">${escapeHTML(r.email)}</div></td>
                <td>${escapeHTML(r.dni)}</td>
                <td><span class="badge-pill badge-info">${escapeHTML(r.origen)}</span></td>
                <td>${r.pct}%</td>
                <td><strong>${r.nota}/20</strong></td>
                <td>${escapeHTML(r.estado)}</td>
                <td><code style="font-size:0.7rem;word-break:break-all">${escapeHTML(r.certCode)}</code></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div style="display:flex;justify-content:flex-end;margin-top:0.9rem">
        <button type="button" class="btn btn-secondary" id="btn-close-analytics-modal">Cerrar</button>
      </div>
    `, true);

    const btnCloseAnalytics = document.getElementById('btn-close-analytics-modal');
    if (btnCloseAnalytics) btnCloseAnalytics.onclick = closeModal;

    const btnCsv = document.getElementById('btn-dl-acta-csv');
    if (btnCsv) {
      btnCsv.onclick = () => {
        exportRowsToCSV(
          `acta_${selectedCourse.codigo || selectedCourse.id}.csv`,
          ['Estudiante', 'Email', 'DNI', 'Organizacion', 'Avance_%', 'Nota_Promedio', 'Estado', 'Codigo_Certificado'],
          cohortRows.map(r => [r.nombre, r.email, r.dni, r.origen, r.pct, r.nota, r.estado, r.certCode])
        );
        showToast('Acta de calificaciones CSV descargada.');
      };
    }
  };

  const btnSubs = document.getElementById('btn-cb-submissions');
  if (btnSubs) btnSubs.onclick = openSubmissionsModal;
  const btnAnalytics = document.getElementById('btn-cb-analytics');
  if (btnAnalytics) btnAnalytics.onclick = openAnalyticsModal;

  const openCourseMetaModal = (courseToEdit = null) => {
    let draftModulos = null;
    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultEndObj = new Date();
    defaultEndObj.setDate(defaultEndObj.getDate() + 45);
    const defaultEndStr = defaultEndObj.toISOString().slice(0, 10);
    const curUser = appState.user || {};
    openModal(`
      <h3 style="font-size:1.2rem;font-weight:900;margin-bottom:0.85rem">${courseToEdit ? 'Editar Programa, Vigencia y Precios' : 'Crear Nuevo Programa (Manual o Asistido por IA)'}</h3>
      <div class="form-group"><label>Título del Programa *</label><input type="text" class="form-control" id="cm-titulo" value="${escapeHTML(courseToEdit?.titulo || '')}" placeholder="Ej: Seguridad Basada en el Comportamiento y Normativa ISO"></div>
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
      <div class="form-grid-3">
        <div class="form-group"><label>Fecha Inicio</label><input type="date" class="form-control" id="cm-fini" value="${escapeHTML(courseToEdit?.fechaInicio || todayStr)}"></div>
        <div class="form-group"><label>Fecha Fin</label><input type="date" class="form-control" id="cm-ffin" value="${escapeHTML(courseToEdit?.fechaFin || defaultEndStr)}"></div>
        <div class="form-group"><label>Estado Convocatoria</label>
          <select class="form-control" id="cm-conv">
            <option value="abierta" ${courseToEdit?.convocatoria !== 'cerrada' ? 'selected' : ''}>Abierta (Matrícula Activa)</option>
            <option value="cerrada" ${courseToEdit?.convocatoria === 'cerrada' ? 'selected' : ''}>Cerrada / Próxima cohorte</option>
          </select>
        </div>
      </div>
      ${isMaster ? `
        <div class="form-group"><label>Alcance y Propiedad del Curso</label>
          <select class="form-control" id="cm-owner">
            <option value="" ${!courseToEdit?.ownerB2B ? 'selected' : ''}>Catálogo Maestro Global (B2C + Empresas Licenciadas)</option>
            ${companies.map(c => `<option value="${escapeHTML(c.id)}" ${courseToEdit?.ownerB2B === c.id ? 'selected' : ''}>Exclusivo In-House: ${escapeHTML(c.siglas)} — ${escapeHTML(c.nombre)}</option>`).join('')}
          </select>
        </div>
      ` : ''}
      <div class="form-grid-2">
        <div class="form-group"><label>Docente Nombre</label><input type="text" class="form-control" id="cm-pnom" value="${escapeHTML(courseToEdit?.profesor?.nombre || curUser.nombre || 'Docente')}"></div>
        <div class="form-group"><label>Docente Apellido</label><input type="text" class="form-control" id="cm-pape" value="${escapeHTML(courseToEdit?.profesor?.apellido || curUser.apellido || 'Especialista')}"></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>Enlace Grupo WhatsApp (Opcional)</label><input type="url" class="form-control" id="cm-wa" value="${escapeHTML(courseToEdit?.whatsappGroup && courseToEdit.whatsappGroup !== '#' ? courseToEdit.whatsappGroup : '')}" placeholder="https://chat.whatsapp.com/..."></div>
        <div class="form-group"><label>Enlace Asesor Académico (Opcional)</label><input type="url" class="form-control" id="cm-asesor" value="${escapeHTML(courseToEdit?.asesorUrl && courseToEdit.asesorUrl !== '#' ? courseToEdit.asesorUrl : '')}" placeholder="https://wa.me/51..."></div>
      </div>
      <div class="form-grid-2">
        <div class="form-group"><label>URL Brochure (PDF)</label><input type="text" class="form-control" id="cm-brochure" value="${escapeHTML(courseToEdit?.brochure || '')}" placeholder="https://..."></div>
        <div class="form-group"><label>URL Miniatura (Imagen)</label><input type="text" class="form-control" id="cm-img" value="${escapeHTML(courseToEdit?.miniatura || '')}"></div>
      </div>
      <label style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.85rem;font-weight:700;font-size:0.84rem">
        <input type="checkbox" id="cm-cip" ${courseToEdit?.acreditacionCIP !== false ? 'checked' : ''}> Incluir Acreditación Convenio CIP en el Certificado
      </label>
      ${!courseToEdit && allowAI ? `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.7rem 0.9rem;border-radius:10px;background:var(--primary-soft);margin-bottom:0.85rem;flex-wrap:wrap">
          <div style="font-size:0.8rem"><strong>¿Ahorrar tiempo?</strong> Genera sílabo de 3 semanas y 6 clases con IA según tu título.</div>
          <button type="button" class="btn btn-sm btn-primary" id="btn-cm-ai-outline"><i class="ti ti-sparkles"></i> Generar Estructura con IA</button>
        </div>
        <div id="cm-ai-preview" style="display:none;padding:0.75rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page);margin-bottom:0.85rem;font-size:0.8rem"></div>
      ` : ''}
      <div class="form-group"><label>Descripción</label><textarea class="form-control" id="cm-desc" rows="3">${escapeHTML(courseToEdit?.descripcion || '')}</textarea></div>
      <button class="btn btn-primary" id="btn-cm-save" style="width:100%"><i class="ti ti-device-floppy"></i> Guardar Programa</button>
    `, true);

    const btnAi = document.getElementById('btn-cm-ai-outline');
    if (btnAi) {
      btnAi.onclick = async () => {
        const topic = document.getElementById('cm-titulo').value.trim();
        if (!topic) { showToast('Escribe primero el Título del Programa para generar su sílabo.', 'error'); return; }
        btnAi.disabled = true;
        btnAi.innerHTML = `<i class="ti ti-loader"></i> Generando...`;
        try {
          const res = await generateCourseOutlineAI({
            topic,
            category: document.getElementById('cm-cat').value,
            level: document.getElementById('cm-niv').value,
            hours: Number(document.getElementById('cm-horas').value) || 120
          });
          draftModulos = res.modulos || [];
          const descEl = document.getElementById('cm-desc');
          if (!descEl.value.trim()) descEl.value = res.descripcion || '';
          const prev = document.getElementById('cm-ai-preview');
          prev.style.display = 'block';
          prev.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem">
              <strong>Sílabo generado (${draftModulos.length} semanas)</strong>
              <span class="badge-pill badge-ok">${String(res.source || '').endsWith('-live') ? `LLM Live (${res.source.replace('-live', '').toUpperCase()})` : 'Motor Experto IA'}</span>
            </div>
            ${draftModulos.map(m => `<div style="margin-bottom:0.25rem">• <strong>${escapeHTML(m.titulo)}</strong> (${(m.lecciones || []).length} clases)</div>`).join('')}
          `;
          showToast('Estructura académica generada con IA.');
        } finally {
          btnAi.disabled = false;
          btnAi.innerHTML = `<i class="ti ti-sparkles"></i> Generar Estructura con IA`;
        }
      };
    }

    document.getElementById('btn-cm-save').onclick = async () => {
      try {
        const ownerVal = document.getElementById('cm-owner')?.value;
        const r = await apiAction('course.save', {
          id: courseToEdit?.id || null,
          titulo: document.getElementById('cm-titulo').value,
          categoria: document.getElementById('cm-cat').value,
          nivel: document.getElementById('cm-niv').value,
          modalidad: document.getElementById('cm-mod').value,
          precio: document.getElementById('cm-precio').value,
          horas: document.getElementById('cm-horas').value,
          codigo: document.getElementById('cm-cod').value,
          fechaInicio: document.getElementById('cm-fini').value,
          fechaFin: document.getElementById('cm-ffin').value,
          convocatoria: document.getElementById('cm-conv').value,
          ownerB2B: isMaster ? (ownerVal || null) : undefined,
          profesorNombre: document.getElementById('cm-pnom').value,
          profesorApellido: document.getElementById('cm-pape').value,
          whatsappGroup: document.getElementById('cm-wa').value,
          asesorUrl: document.getElementById('cm-asesor').value,
          brochure: document.getElementById('cm-brochure').value,
          miniatura: document.getElementById('cm-img').value,
          acreditacionCIP: document.getElementById('cm-cip').checked,
          descripcion: document.getElementById('cm-desc').value,
          modulos: draftModulos || undefined
        });
        const newCid = r?.course?.id || r?.courseId;
        if (newCid) appState.selectedCourseId = newCid;
        closeModal();
        showToast('Programa guardado correctamente.');
        refreshFn();
      } catch (_) {}
    };
  };

  const openModuleModal = (mod = null) => {
    const nextN = (selectedCourse.modulos?.length || 0) + 1;
    openModal(`
      <h3 style="font-size:1.12rem;font-weight:900;margin-bottom:0.85rem">${mod ? 'Renombrar Semana / Módulo' : 'Crear Nueva Semana / Módulo'}</h3>
      <div class="form-group">
        <label>Título del Módulo *</label>
        <input type="text" class="form-control" id="mm-titulo" value="${escapeHTML(mod?.titulo || `SEMANA 0${nextN}: Nuevo Módulo Técnico`)}">
      </div>
      <button class="btn btn-primary" id="btn-mm-save" style="width:100%"><i class="ti ti-device-floppy"></i> Guardar Semana</button>
    `);
    document.getElementById('btn-mm-save').onclick = async () => {
      try {
        await apiAction('course.saveModule', {
          courseId: selectedCourse.id,
          moduloId: mod?.id,
          titulo: document.getElementById('mm-titulo').value
        });
        closeModal();
        showToast(mod ? 'Semana renombrada.' : 'Semana añadida.');
        refreshFn();
      } catch (_) {}
    };
  };

  const openLecModal = (lec = null, modId = null) => {
    const modulos = selectedCourse.modulos || [];
    if (modulos.length === 0) {
      showToast('Agrega primero una semana/módulo antes de crear una lección.', 'error');
      return;
    }
    let recursosDraft = (lec?.recursos || []).map((r, i) => ({
      id: r.id || `rec-${i + 1}`,
      nombre: r.nombre || '',
      url: r.url || '',
      tipo: (r.tipo || 'pdf').toLowerCase()
    }));
    let flashcardsDraft = (lec?.flashcards || []).map(f => ({ front: f.front || '', back: f.back || '' }));

    openModal(`
      <h3 style="font-size:1.15rem;font-weight:900;margin-bottom:0.85rem">${lec ? (allowAI ? 'Editar Lección, Materiales e IA' : 'Editar Lección y Materiales') : 'Agregar Nueva Clase y Materiales'}</h3>
      <div class="form-group">
        <label>Semana Destino</label>
        <select class="form-control" id="lm-mod">
          ${modulos.map(m => `<option value="${escapeHTML(m.id)}" ${m.id === modId ? 'selected' : ''}>${escapeHTML(m.titulo)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group"><label>Título de la Clase *</label><input type="text" class="form-control" id="lm-titulo" value="${escapeHTML(lec?.titulo || '')}" placeholder="LECCIÓN 09: Auditoría de Campo"></div>
      <div class="form-grid-3">
        <div class="form-group"><label>Modalidad</label>
          <select class="form-control" id="lm-live">
            <option value="no" ${!lec?.esEnVivo ? 'selected' : ''}>Video Grabado (Embed)</option>
            <option value="yes" ${lec?.esEnVivo ? 'selected' : ''}>Sesión en Vivo (Zoom)</option>
          </select>
        </div>
        <div class="form-group"><label>Duración</label><input type="text" class="form-control" id="lm-dur" value="${escapeHTML(lec?.duracion || '2h 00m')}"></div>
        <div class="form-group"><label>Fecha / Hora (En Vivo)</label><input type="text" class="form-control" id="lm-fecha" value="${escapeHTML(lec?.fechaProgramada || '')}" placeholder="Ej: 15/11 19:00"></div>
      </div>
      <div class="form-group">
        <label id="lm-url-label">${lec?.esEnVivo ? 'Enlace de Sala Zoom / Meet' : 'URL de Video (YouTube, Vimeo o Embed)'}</label>
        <input type="url" class="form-control" id="lm-url" value="${escapeHTML(lec?.esEnVivo ? (lec?.zoomUrl || '') : (lec?.video_url || ''))}" placeholder="${lec?.esEnVivo ? 'https://zoom.us/j/...' : 'https://www.youtube.com/watch?v=... o /embed/...'}">
      </div>
      <div class="form-group"><label>Resumen Académico</label><textarea class="form-control" id="lm-cont" rows="2">${escapeHTML(lec?.contenido || '')}</textarea></div>

      <div style="border:1px solid var(--border);border-radius:10px;padding:0.85rem;margin-bottom:0.85rem;background:var(--bg-page)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.65rem">
          <strong style="font-size:0.86rem"><i class="ti ti-files"></i> Materiales Descargables y Enlaces (<span id="lm-rec-count">${recursosDraft.length}</span>)</strong>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
            <label class="btn btn-sm btn-secondary" style="cursor:pointer;margin:0"><i class="ti ti-upload"></i> Subir Archivo<input type="file" id="lm-rec-file" style="display:none"></label>
            <button type="button" class="btn btn-sm btn-secondary" id="btn-lm-add-rec">+ Añadir Fila</button>
          </div>
        </div>
        <div id="lm-rec-list" style="display:flex;flex-direction:column;gap:0.45rem"></div>
      </div>

      ${allowAI ? `
        <div style="border:1px solid var(--border);border-radius:10px;padding:0.85rem;margin-bottom:0.9rem;background:var(--bg-page)">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.5rem">
            <strong style="font-size:0.86rem"><i class="ti ti-sparkles"></i> Guía de Estudio & Flashcards (<span id="lm-fc-count">${flashcardsDraft.length}</span> tarjetas)</strong>
            <button type="button" class="btn btn-sm btn-secondary" id="btn-lm-ai-kit"><i class="ti ti-sparkles"></i> Generar con IA</button>
          </div>
          <textarea class="form-control" id="lm-study-notes" rows="2" placeholder="Síntesis ejecutiva para estudio rápido del alumno...">${escapeHTML(lec?.studyNotes || '')}</textarea>
        </div>
      ` : ''}

      <button class="btn btn-primary" id="btn-lm-save" style="width:100%">Guardar Lección y Materiales</button>
    `, true);

    const lmLiveSel = document.getElementById('lm-live');
    const lmUrlInput = document.getElementById('lm-url');
    const lmUrlLabel = document.getElementById('lm-url-label');
    if (lmLiveSel && lmUrlInput && lmUrlLabel) {
      lmLiveSel.onchange = () => {
        const isLive = lmLiveSel.value === 'yes';
        lmUrlLabel.textContent = isLive ? 'Enlace de Sala Zoom / Meet' : 'URL de Video (YouTube, Vimeo o Embed)';
        lmUrlInput.placeholder = isLive ? 'https://zoom.us/j/...' : 'https://www.youtube.com/watch?v=... o /embed/...';
      };
    }

    const syncRecsFromDOM = () => {
      document.querySelectorAll('.lm-rec-row').forEach((row, idx) => {
        if (!recursosDraft[idx]) return;
        recursosDraft[idx].nombre = row.querySelector('.rec-name')?.value || '';
        recursosDraft[idx].tipo = row.querySelector('.rec-type')?.value || 'pdf';
        const urlInp = row.querySelector('.rec-url');
        if (urlInp) recursosDraft[idx].url = urlInp.value || '';
      });
    };

    const renderRecList = () => {
      const box = document.getElementById('lm-rec-list');
      const cnt = document.getElementById('lm-rec-count');
      if (cnt) cnt.textContent = String(recursosDraft.length);
      if (recursosDraft.length === 0) {
        box.innerHTML = `<div style="font-size:0.78rem;color:var(--text-muted)">Sin adjuntos aún. Agrega un PDF, Excel, Word, PPT, video o enlace externo.</div>`;
        return;
      }
      box.innerHTML = recursosDraft.map((r, idx) => {
        const isData = String(r.url || '').startsWith('data:');
        return `
        <div class="lm-rec-row" style="display:grid;grid-template-columns:1.2fr 0.7fr 1.4fr auto;gap:0.4rem;align-items:center">
          <input type="text" class="form-control rec-name" placeholder="Nombre del material" value="${escapeHTML(r.nombre)}">
          <select class="form-control rec-type">
            ${['pdf', 'excel', 'word', 'ppt', 'video', 'enlace'].map(t => `<option value="${t}" ${r.tipo === t ? 'selected' : ''}>${t.toUpperCase()}</option>`).join('')}
          </select>
          ${isData
            ? `<div class="file-chip"><i class="ti ti-paperclip"></i><span>Archivo adjunto local</span></div>`
            : `<input type="url" class="form-control rec-url" placeholder="https://..." value="${escapeHTML(r.url)}">`
          }
          <button type="button" class="btn-icon" data-rm-rec="${idx}" title="Quitar"><i class="ti ti-x" style="color:var(--danger)"></i></button>
        </div>
      `;
      }).join('');
      box.querySelectorAll('[data-rm-rec]').forEach(btn => {
        btn.onclick = () => {
          syncRecsFromDOM();
          recursosDraft.splice(Number(btn.getAttribute('data-rm-rec')), 1);
          renderRecList();
        };
      });
    };
    renderRecList();

    document.getElementById('btn-lm-add-rec').onclick = () => {
      syncRecsFromDOM();
      recursosDraft.push({ id: `rec-${Date.now().toString(36)}`, nombre: '', tipo: 'pdf', url: '' });
      renderRecList();
    };

    document.getElementById('lm-rec-file').onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 1.5 * 1024 * 1024) {
        showToast('El archivo excede 1.5 MB para almacenamiento local; usa enlace Drive/URL para archivos pesados.', 'error');
        return;
      }
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const tipo = ext.includes('xls') ? 'excel' : ext.includes('doc') ? 'word' : ext.includes('ppt') ? 'ppt' : ext === 'mp4' ? 'video' : 'pdf';
      const reader = new FileReader();
      reader.onload = () => {
        syncRecsFromDOM();
        recursosDraft.push({ id: `rec-${Date.now().toString(36)}`, nombre: file.name, tipo, url: String(reader.result || '#') });
        renderRecList();
        showToast(`Archivo "${file.name}" adjuntado.`);
      };
      reader.readAsDataURL(file);
    };

    const btnAiKit = document.getElementById('btn-lm-ai-kit');
    if (btnAiKit) {
      btnAiKit.onclick = async () => {
        const lTitle = document.getElementById('lm-titulo').value.trim() || selectedCourse.titulo;
        const lCont = document.getElementById('lm-cont').value.trim();
        const kit = await generateLessonStudyKitAI({ courseTitle: selectedCourse.titulo, lessonTitle: lTitle, lessonContent: lCont });
        document.getElementById('lm-study-notes').value = kit.studyNotes || '';
        flashcardsDraft = kit.flashcards || [];
        document.getElementById('lm-fc-count').textContent = String(flashcardsDraft.length);
        showToast(`${flashcardsDraft.length} flashcards y síntesis generadas.`);
      };
    }

    document.getElementById('btn-lm-save').onclick = async () => {
      try {
        syncRecsFromDOM();
        const isLive = document.getElementById('lm-live').value === 'yes';
        const rawUrlVal = document.getElementById('lm-url').value.trim();
        const urlVal = isLive ? sanitizeUrl(rawUrlVal) : (rawUrlVal ? sanitizeUrl(rawUrlVal, { embedOnly: true }) : '');
        if (!isLive && rawUrlVal && !urlVal) {
          showToast('Usa una URL válida de YouTube, Vimeo o Loom.', 'error');
          return;
        }
        const cleanedRecs = recursosDraft.filter(r => r.nombre.trim() && r.url.trim());
        await apiAction('course.saveLesson', {
          courseId: selectedCourse.id,
          moduloId: document.getElementById('lm-mod').value,
          lessonId: lec?.id,
          action: lec ? 'edit' : 'add',
          titulo: document.getElementById('lm-titulo').value,
          duracion: document.getElementById('lm-dur').value,
          esEnVivo: isLive,
          fechaProgramada: document.getElementById('lm-fecha').value.trim(),
          video_url: isLive ? '' : urlVal,
          zoomUrl: isLive ? urlVal : '',
          contenido: document.getElementById('lm-cont').value,
          recursos: cleanedRecs,
          studyNotes: document.getElementById('lm-study-notes')?.value?.trim() ?? (lec?.studyNotes || ''),
          flashcards: flashcardsDraft
        });
        closeModal();
        showToast('Lección y materiales actualizados.');
        refreshFn();
      } catch (_) {}
    };
  };

  const openEvaluationBuilderModal = (mod) => {
    const ev = mod.evaluacion || {};
    const preservedLLM = !allowAI ? (ev.preguntas || []).filter(q => q.tipo === 'abierta_llm') : [];
    let questionsDraft = (ev.preguntas || [])
      .filter(q => allowAI || q.tipo !== 'abierta_llm')
      .map(q => ({
      id: q.id || `q-${Date.now().toString(36)}`,
      tipo: q.tipo || 'opcion_multiple',
      bloom: q.bloom || 'Comprender',
      contextScenario: q.contextScenario || '',
      texto: q.texto || '',
      opciones: (q.opciones || [
        { id: 'a', texto: '' },
        { id: 'b', texto: '' },
        { id: 'c', texto: '' }
      ]).map(o => ({ ...o })),
      correctaId: q.correctaId || 'a',
      explicacion: q.explicacion || '',
      rubrica: Array.isArray(q.rubrica) ? [...q.rubrica] : [],
      palabrasClave: Array.isArray(q.palabrasClave) ? [...q.palabrasClave] : []
    }));

    const lessonCtx = (mod.lecciones || []).map(l => `${l.titulo}: ${l.contenido || ''}`).join(' | ');
    openModal(`
      <h3 style="font-size:1.18rem;font-weight:900;margin-bottom:0.35rem"><i class="ti ti-clipboard-check"></i> ${allowAI ? 'Constructor de Evaluación & Preguntas LLM' : 'Constructor de Evaluación'}</h3>
      <p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.85rem">Módulo: <strong>${escapeHTML(mod.titulo)}</strong></p>

      <div class="form-group"><label>Título de la Evaluación *</label><input type="text" class="form-control" id="evb-titulo" value="${escapeHTML(ev.titulo || `Evaluación — ${mod.titulo}`)}"></div>
      <div class="form-grid-3">
        <div class="form-group"><label>Apertura</label><input type="text" class="form-control" id="evb-ap" value="${escapeHTML(ev.apertura || 'Inmediata')}"></div>
        <div class="form-group"><label>Cierre</label><input type="text" class="form-control" id="evb-ci" value="${escapeHTML(ev.cierre || '30/12, 11:59 p.m.')}"></div>
        <div class="form-group"><label>Tiempo (Minutos)</label><input type="number" class="form-control" id="evb-dur" min="5" max="180" value="${ev.duracionMinutos || 25}"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-group"><label>Intentos Máximos</label><input type="number" class="form-control" id="evb-int" min="1" max="10" value="${ev.intentosMaximos || 3}"></div>
        <div class="form-group"><label>Nota Mínima (/20)</label><input type="number" class="form-control" id="evb-min" min="1" max="20" value="${ev.puntajeAprobacion || 12}"></div>
        <div class="form-group" style="display:flex;align-items:flex-end;padding-bottom:0.35rem">
          <label style="display:flex;align-items:center;gap:0.45rem;font-weight:700;font-size:0.8rem"><input type="checkbox" id="evb-mix" ${ev.mezclarPreguntas ? 'checked' : ''}> Mezclar orden de preguntas</label>
        </div>
      </div>

      ${allowAI ? `
        <div style="padding:0.8rem 0.95rem;border-radius:10px;background:var(--primary-soft);margin-bottom:0.85rem">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.45rem">
            <strong style="font-size:0.84rem"><i class="ti ti-sparkles"></i> Generador Automático de Preguntas (Bloom + Caso LLM)</strong>
            <span id="evb-ai-badge" class="badge-pill badge-info">Listo</span>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center">
            <input type="text" class="form-control" id="evb-ai-ctx" style="flex:1;min-width:220px" value="${escapeHTML(lessonCtx || selectedCourse.titulo)}" placeholder="Tema o contenido técnico base...">
            <label style="display:flex;align-items:center;gap:0.35rem;font-size:0.78rem;font-weight:700"><input type="checkbox" id="evb-ai-open" checked> Incluir caso LLM</label>
            <button type="button" class="btn btn-sm btn-primary" id="btn-evb-ai-gen"><i class="ti ti-sparkles"></i> Generar +4 Preguntas</button>
          </div>
        </div>
      ` : ''}

      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.65rem">
        <strong style="font-size:0.88rem">Banco de Preguntas (<span id="evb-q-count">${questionsDraft.length}</span>)</strong>
        <div style="display:flex;gap:0.4rem">
          <button type="button" class="btn btn-sm btn-secondary" id="btn-evb-add-mc">+ Opción Múltiple</button>
          ${allowAI ? `<button type="button" class="btn btn-sm btn-secondary" id="btn-evb-add-open">+ Abierta (Rúbrica LLM)</button>` : ''}
        </div>
      </div>

      <div id="evb-q-list" style="display:flex;flex-direction:column;gap:0.75rem;margin-bottom:1rem"></div>

      <div style="display:flex;gap:0.55rem;flex-wrap:wrap">
        <button type="button" class="btn btn-primary" id="btn-evb-save" style="flex:1"><i class="ti ti-device-floppy"></i> Guardar Evaluación</button>
        ${mod.evaluacion ? `<button type="button" class="btn btn-danger" id="btn-evb-del"><i class="ti ti-trash"></i> Quitar Evaluación</button>` : ''}
      </div>
      <div id="evb-del-confirm-bar" style="display:none;margin-top:0.65rem;padding:0.75rem 0.9rem;border:1px solid var(--danger);border-radius:10px;background:var(--danger-soft);justify-content:space-between;align-items:center;gap:0.6rem;flex-wrap:wrap">
        <span style="font-size:0.82rem;font-weight:700;color:var(--danger)">¿Eliminar permanentemente esta evaluación?</span>
        <div style="display:flex;gap:0.45rem">
          <button type="button" class="btn btn-sm btn-secondary" id="btn-evb-del-cancel">Cancelar</button>
          <button type="button" class="btn btn-sm btn-danger" id="btn-evb-del-confirm">Sí, Eliminar</button>
        </div>
      </div>
    `, true);

    const syncQuestionsFromDOM = () => {
      document.querySelectorAll('.evb-q-card').forEach((card, idx) => {
        const q = questionsDraft[idx];
        if (!q) return;
        q.bloom = card.querySelector('.q-bloom')?.value || q.bloom;
        q.contextScenario = card.querySelector('.q-ctx')?.value || '';
        q.texto = card.querySelector('.q-txt')?.value || '';
        if (q.tipo === 'abierta_llm') {
          q.rubrica = (card.querySelector('.q-rub')?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
          q.palabrasClave = (card.querySelector('.q-kw')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
        } else {
          const radios = card.querySelector(`.q-corr-${idx}:checked`);
          if (radios) q.correctaId = radios.value;
          card.querySelectorAll('.q-opt-inp').forEach((inp, oIdx) => {
            if (q.opciones[oIdx]) q.opciones[oIdx].texto = inp.value;
          });
          q.explicacion = card.querySelector('.q-exp')?.value || '';
        }
      });
    };

    const renderQuestions = () => {
      const box = document.getElementById('evb-q-list');
      document.getElementById('evb-q-count').textContent = String(questionsDraft.length);
      if (questionsDraft.length === 0) {
        box.innerHTML = `<div style="padding:1rem;border:1px dashed var(--border);border-radius:10px;text-align:center;color:var(--text-muted);font-size:0.82rem">No hay preguntas aún. Usa "Generar +4 Preguntas" o añade preguntas manualmente.</div>`;
        return;
      }
      box.innerHTML = questionsDraft.map((q, idx) => `
        <div class="evb-q-card" style="padding:0.85rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page)">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.5rem">
            <div style="display:flex;align-items:center;gap:0.45rem">
              <span class="badge-pill ${q.tipo === 'abierta_llm' ? 'badge-warn' : 'badge-info'}">#${idx + 1} ${q.tipo === 'abierta_llm' ? 'Abierta LLM (Rúbrica)' : 'Opción Múltiple'}</span>
              <select class="form-control q-bloom" style="width:auto;padding:0.2rem 0.5rem;font-size:0.76rem">
                ${['Recordar / Comprender', 'Aplicar', 'Analizar / Evaluar', 'Crear / Diseñar'].map(b => `<option value="${b}" ${q.bloom === b ? 'selected' : ''}>${b}</option>`).join('')}
              </select>
            </div>
            <button type="button" class="btn-icon" data-del-q="${idx}" title="Quitar pregunta"><i class="ti ti-trash" style="color:var(--danger)"></i></button>
          </div>
          <div class="form-group" style="margin-bottom:0.45rem">
            <input type="text" class="form-control q-ctx" placeholder="Caso / escenario situacional (opcional)..." value="${escapeHTML(q.contextScenario || '')}">
          </div>
          <div class="form-group" style="margin-bottom:0.5rem">
            <textarea class="form-control q-txt" rows="2" placeholder="Enunciado de la pregunta...">${escapeHTML(q.texto)}</textarea>
          </div>
          ${q.tipo === 'abierta_llm' ? `
            <div class="form-group" style="margin-bottom:0.45rem">
              <label style="font-size:0.75rem">Criterios de Rúbrica LLM (1 criterio por línea)</label>
              <textarea class="form-control q-rub" rows="3">${escapeHTML((q.rubrica || []).join('\n'))}</textarea>
            </div>
            <div class="form-group" style="margin-bottom:0">
              <label style="font-size:0.75rem">Palabras clave de respaldo (separadas por coma)</label>
              <input type="text" class="form-control q-kw" value="${escapeHTML((q.palabrasClave || []).join(', '))}">
            </div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:0.35rem;margin-bottom:0.5rem">
              ${(q.opciones || []).map((o, oIdx) => `
                <div style="display:flex;align-items:center;gap:0.45rem">
                  <input type="radio" class="q-corr-${idx}" name="qcorr_${idx}" value="${escapeHTML(o.id)}" ${q.correctaId === o.id ? 'checked' : ''} title="Respuesta correcta">
                  <span style="font-weight:800;font-size:0.78rem;width:18px">${escapeHTML(o.id.toUpperCase())})</span>
                  <input type="text" class="form-control q-opt-inp" value="${escapeHTML(o.texto)}" placeholder="Opción ${oIdx + 1}">
                </div>
              `).join('')}
            </div>
            <input type="text" class="form-control q-exp" placeholder="Explicación / retroalimentación tras entregar..." value="${escapeHTML(q.explicacion || '')}">
          `}
        </div>
      `).join('');

      box.querySelectorAll('[data-del-q]').forEach(b => {
        b.onclick = () => {
          syncQuestionsFromDOM();
          questionsDraft.splice(Number(b.getAttribute('data-del-q')), 1);
          renderQuestions();
        };
      });
    };
    renderQuestions();

    const btnAiGen = document.getElementById('btn-evb-ai-gen');
    if (btnAiGen) {
      btnAiGen.onclick = async () => {
        btnAiGen.disabled = true;
        btnAiGen.innerHTML = `<i class="ti ti-loader"></i> Generando...`;
        try {
          syncQuestionsFromDOM();
          const res = await generateQuestionsAI({
            courseTitle: selectedCourse.titulo,
            weekTitle: mod.titulo,
            lessonContext: document.getElementById('evb-ai-ctx').value,
            count: 4,
            includeOpenLLM: document.getElementById('evb-ai-open').checked
          });
          questionsDraft = [...questionsDraft, ...(res.preguntas || [])];
          document.getElementById('evb-ai-badge').textContent = String(res.source || '').endsWith('-live') ? `LLM Live (${res.source.replace('-live', '').toUpperCase()})` : 'Motor Experto IA';
          renderQuestions();
          showToast(`${(res.preguntas || []).length} preguntas generadas con IA.`);
        } finally {
          btnAiGen.disabled = false;
          btnAiGen.innerHTML = `<i class="ti ti-sparkles"></i> Generar +4 Preguntas`;
        }
      };
    }

    document.getElementById('btn-evb-add-mc').onclick = () => {
      syncQuestionsFromDOM();
      questionsDraft.push({
        id: `q-${Date.now().toString(36)}`,
        tipo: 'opcion_multiple',
        bloom: 'Aplicar',
        contextScenario: '',
        texto: '',
        opciones: [{ id: 'a', texto: '' }, { id: 'b', texto: '' }, { id: 'c', texto: '' }],
        correctaId: 'a',
        explicacion: ''
      });
      renderQuestions();
    };

    const btnAddOpen = document.getElementById('btn-evb-add-open');
    if (btnAddOpen) {
      btnAddOpen.onclick = () => {
        syncQuestionsFromDOM();
        questionsDraft.push({
          id: `q-${Date.now().toString(36)}`,
          tipo: 'abierta_llm',
          bloom: 'Analizar / Evaluar',
          contextScenario: '',
          texto: '',
          rubrica: ['Identifica causa raíz y riesgo principal', 'Propone acción correctiva o control jerárquico', 'Referencia normativa aplicable'],
          palabrasClave: ['control', 'riesgo', 'norma', 'accion']
        });
        renderQuestions();
      };
    }

    document.getElementById('btn-evb-save').onclick = async () => {
      try {
        syncQuestionsFromDOM();
        const validQ = [...questionsDraft.filter(q => q.texto.trim()), ...preservedLLM];
        await apiAction('course.saveEvaluation', {
          courseId: selectedCourse.id,
          moduloId: mod.id,
          titulo: document.getElementById('evb-titulo').value,
          apertura: document.getElementById('evb-ap').value,
          cierre: document.getElementById('evb-ci').value,
          duracionMinutos: Number(document.getElementById('evb-dur').value) || 25,
          intentosMaximos: Number(document.getElementById('evb-int').value) || 3,
          puntajeAprobacion: Number(document.getElementById('evb-min').value) || 12,
          mezclarPreguntas: document.getElementById('evb-mix').checked,
          preguntas: validQ
        });
        closeModal();
        showToast(allowAI ? 'Evaluación y preguntas LLM guardadas.' : 'Evaluación guardada.');
        refreshFn();
      } catch (_) {}
    };

    const btnDelEv = document.getElementById('btn-evb-del');
    const delConfirmBar = document.getElementById('evb-del-confirm-bar');
    if (btnDelEv && delConfirmBar) {
      btnDelEv.onclick = () => {
        delConfirmBar.style.display = 'flex';
      };
      document.getElementById('btn-evb-del-cancel')?.addEventListener('click', () => {
        delConfirmBar.style.display = 'none';
      });
      document.getElementById('btn-evb-del-confirm')?.addEventListener('click', async () => {
        try {
          await apiAction('course.saveEvaluation', { courseId: selectedCourse.id, moduloId: mod.id, action: 'delete' });
          closeModal();
          showToast('Evaluación eliminada.');
          refreshFn();
        } catch (_) {}
      });
    }
  };

  const btnEditMeta = document.getElementById('btn-cb-edit-meta');
  if (btnEditMeta && selectedCourse) btnEditMeta.onclick = () => openCourseMetaModal(selectedCourse);
  const btnNewCourse = document.getElementById('btn-cb-new-course');
  if (btnNewCourse) btnNewCourse.onclick = () => openCourseMetaModal(null);

  const btnDuplicate = document.getElementById('btn-cb-duplicate');
  if (btnDuplicate && selectedCourse) {
    btnDuplicate.onclick = async () => {
      try {
        const res = await apiAction('course.duplicate', { courseId: selectedCourse.id });
        const newCid = res?.course?.id || res?.courseId;
        if (newCid) appState.selectedCourseId = newCid;
        showToast('Curso duplicado correctamente.');
        refreshFn();
      } catch (_) {}
    };
  }

  const btnDeleteCourse = document.getElementById('btn-cb-delete-course');
  if (btnDeleteCourse && selectedCourse) {
    btnDeleteCourse.onclick = async () => {
      const ok = await confirmModal({
        title: 'Eliminar programa permanentemente',
        message: `Se eliminará "${selectedCourse.titulo}" junto con todas sus semanas, clases y evaluaciones.`,
        confirmLabel: 'Eliminar Programa',
        danger: true
      });
      if (!ok) return;
      try {
        await apiAction('course.delete', { courseId: selectedCourse.id });
        appState.selectedCourseId = null;
        showToast('Programa eliminado del catálogo.');
        refreshFn();
      } catch (_) {}
    };
  }

  const btnAddMod = document.getElementById('btn-cb-add-mod');
  if (btnAddMod && selectedCourse) btnAddMod.onclick = () => openModuleModal(null);

  container.querySelectorAll('[data-add-lec-mod]').forEach(b => {
    b.onclick = () => openLecModal(null, b.getAttribute('data-add-lec-mod'));
  });
  container.querySelectorAll('[data-ren-mod]').forEach(b => {
    b.onclick = () => {
      const m = selectedCourse.modulos.find(x => x.id === b.getAttribute('data-ren-mod'));
      if (m) openModuleModal(m);
    };
  });
  container.querySelectorAll('[data-del-mod]').forEach(b => {
    b.onclick = async () => {
      const ok = await confirmModal({
        title: 'Eliminar semana completa',
        message: '¿Eliminar esta semana junto con todas sus clases, materiales y evaluación?',
        confirmLabel: 'Eliminar Semana',
        danger: true
      });
      if (!ok) return;
      try {
        await apiAction('course.saveModule', { courseId: selectedCourse.id, moduloId: b.getAttribute('data-del-mod'), action: 'delete' });
        showToast('Semana eliminada.');
        refreshFn();
      } catch (_) {}
    };
  });
  container.querySelectorAll('[data-cfg-eval]').forEach(b => {
    b.onclick = () => {
      const m = selectedCourse.modulos.find(x => x.id === b.getAttribute('data-cfg-eval'));
      if (m) openEvaluationBuilderModal(m);
    };
  });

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
      const ok = await confirmModal({
        title: 'Eliminar clase',
        message: '¿Eliminar esta clase y sus adjuntos de forma permanente?',
        confirmLabel: 'Eliminar Clase',
        danger: true
      });
      if (!ok) return;
      try {
        await apiAction('course.saveLesson', { courseId: selectedCourse.id, lessonId: b.getAttribute('data-del-lec'), action: 'delete' });
        showToast('Clase eliminada.');
        refreshFn();
      } catch (_) {}
    };
  });
}
