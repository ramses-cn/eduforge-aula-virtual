// EduForge Enterprise V8 — Nivel 0: Portal Público Abierto, Detalle de Curso, Validador, Auth & Checkout
import {
  appState, apiAction, navigateTo, formatMoney, getEffectiveCoursePrice,
  getCourseProgress, getCertValidity, getCourseRatingStats, addToCart, removeFromCart, openModal, closeModal, showToast,
  escapeHTML, getCurrencyFactor, sanitizeUrl, copyShareLink
} from './state.js';
import { generateCertificatePDF, generateOrderInvoicePDF } from './pdf-generators.js';

function isDemoEnvironment() {
  return ['localhost', '127.0.0.1'].includes(window.location.hostname)
    || window.location.search.includes('demo=1')
    || Boolean(window.__EDUFORGE_CONFIG__?.enableDemoLogin);
}

export function getEffectiveHomeView(user) {
  if (!user) return 'public-catalog';
  if (user.rol === 'master') return 'master-console';
  if (user.rol === 'empresa') return 'company-portal';
  if (user.rol === 'colaborador') return 'company-portal';
  return 'student-dashboard';
}

function getVisibleCatalogCourses() {
  const all = appState.db?.courses || [];
  const userB2B = appState.user?.b2bId || null;
  const master = appState.user?.rol === 'master';
  return all.filter(c => {
    if (master) return true;
    if (c.ownerB2B && c.ownerB2B !== userB2B) return false;
    if (userB2B && appState.db.b2b[userB2B]?.allowedCourses) {
      return appState.db.b2b[userB2B].allowedCourses.includes(c.id) || c.ownerB2B === userB2B;
    }
    return !c.ownerB2B;
  });
}

export function renderPublicCatalogView(root) {
  const courses = getVisibleCatalogCourses();
  const categories = [...new Set(courses.map(c => c.categoria))];
  const allowCIPBadge = !appState.user?.b2b || appState.user.b2b.habilitarCertificadosCIP !== false;

  const computeFiltered = () => {
    const f = appState.filters;
    return courses.filter(c => {
      if (f.q && !(`${c.titulo} ${c.descripcion} ${c.categoria}`.toLowerCase().includes(f.q.toLowerCase()))) return false;
      if (f.categoria !== 'ALL' && c.categoria !== f.categoria) return false;
      if (f.nivel !== 'ALL' && c.nivel !== f.nivel) return false;
      if (f.modalidad !== 'ALL' && c.modalidad !== f.modalidad) return false;
      if (f.precio === 'FREE' && Number(c.precio) > 0) return false;
      if (f.precio === 'PAID' && Number(c.precio) === 0) return false;
      return true;
    }).sort((a, b) => {
      if (f.sort === 'price-asc') return Number(a.precio) - Number(b.precio);
      if (f.sort === 'hours-desc') return (b.horas || 0) - (a.horas || 0);
      return 0;
    });
  };

  const renderGridPart = (filteredList) => {
    if (filteredList.length === 0) {
      return `
        <div class="empty-state">
          <i class="ti ti-search-off" style="font-size:2.4rem;color:var(--text-muted)"></i>
          <h3 style="font-size:1.05rem;font-weight:800;color:var(--text-main);margin:0.5rem 0 0.25rem">No encontramos programas con esos filtros</h3>
          <p style="font-size:0.84rem;margin-bottom:1rem">Prueba con otra palabra clave o restablece todos los filtros activos.</p>
          <button class="btn btn-primary btn-sm" id="btn-cat-empty-reset"><i class="ti ti-refresh"></i> Mostrar todos los programas</button>
        </div>
      `;
    }
    return `
      <div class="courses-grid">
        ${filteredList.map(c => {
          const priceObj = getEffectiveCoursePrice(c);
          const prog = appState.user ? getCourseProgress(appState.user.email, c) : { enrolled: false };
          const profNom = escapeHTML(c.profesor?.nombre || 'Docente');
          const profApe = escapeHTML(c.profesor?.apellido || '');
          const safeThumb = sanitizeUrl(c.miniatura);
          return `
            <article class="course-card">
              <div class="course-thumb" style="${safeThumb ? `background-image:url('${escapeHTML(safeThumb)}');` : ''}cursor:pointer" data-open-detail="${escapeHTML(c.id)}">
                <div style="position:absolute;top:0.75rem;left:0.75rem;display:flex;gap:0.4rem">
                  <span class="badge-pill ${c.modalidad === 'En Vivo' ? 'badge-live' : 'badge-async'}">${c.modalidad === 'En Vivo' ? '● Vivo' : escapeHTML(c.modalidad)}</span>
                  ${c.ownerB2B ? `<span class="badge-pill" style="background:#0f172a;color:#fff">In-House</span>` : ''}
                </div>
                <div style="position:absolute;top:0.75rem;right:0.75rem">
                  <span class="badge-pill badge-level">${escapeHTML(c.nivel)}</span>
                </div>
              </div>

              <div class="course-card-body">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap">
                  <span class="course-cat-tag">${escapeHTML(c.categoria)}</span>
                  <div style="display:flex;gap:0.35rem;align-items:center;flex-wrap:wrap">
                    ${(() => { const rt = getCourseRatingStats(c.id); return rt.count > 0 ? `<span class="badge-pill badge-warn"><i class="ti ti-star-filled"></i> ${rt.avg} (${rt.count})</span>` : ''; })()}
                    ${c.acreditacionCIP && allowCIPBadge ? `<span class="badge-pill badge-cip"><i class="ti ti-award"></i> Convenio CIP</span>` : ''}
                  </div>
                </div>

                <h3 class="course-card-title" data-open-detail="${escapeHTML(c.id)}">${escapeHTML(c.titulo)}</h3>

                <div class="course-card-meta">
                  <span><i class="ti ti-user-check"></i> ${profNom} ${profApe}</span>
                </div>
                <div class="course-card-meta">
                  <span><i class="ti ti-calendar-event"></i> ${escapeHTML(c.fechaInicio)}</span>
                  <span><i class="ti ti-clock"></i> ${c.horas || 120} horas</span>
                </div>

                <div class="course-card-footer">
                  <div>
                    ${priceObj.disc > 0 && !priceObj.isB2BIncluded && priceObj.base > 0
                      ? `<div style="font-size:0.72rem;text-decoration:line-through;color:var(--text-muted)">${formatMoney(priceObj.base)}</div>`
                      : ''}
                    <span class="price-tag">${priceObj.label}</span>
                  </div>
                  <div style="display:flex;gap:0.4rem">
                    ${prog.enrolled
                      ? `<button class="btn btn-sm btn-primary" data-enter-course="${escapeHTML(c.id)}"><i class="ti ti-player-play"></i> Ir al Aula</button>`
                      : c.convocatoria === 'cerrada'
                        ? `
                          <button class="btn btn-sm btn-secondary" data-open-detail="${escapeHTML(c.id)}">Ver Detalle</button>
                          <button class="btn btn-sm btn-secondary" disabled title="Convocatoria cerrada"><i class="ti ti-lock"></i> Cerrada</button>
                        `
                        : `
                          <button class="btn btn-sm btn-secondary" data-open-detail="${escapeHTML(c.id)}">Ver Detalle</button>
                          <button class="btn btn-sm btn-primary" data-buy-now="${escapeHTML(c.id)}"><i class="ti ti-shopping-cart-plus"></i> Matricularme</button>
                        `
                    }
                  </div>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  };

  const f = appState.filters;
  const filtered = computeFiltered();
  const hasActiveFilters = Boolean(
    f.q || f.categoria !== 'ALL' || f.nivel !== 'ALL' || f.modalidad !== 'ALL' || f.precio !== 'ALL' || f.sort !== 'recent'
  );

  root.innerHTML = `
    <div class="hero-banner">
      <div style="max-width:760px">
        <h2 style="font-size:2rem;font-weight:900;margin-bottom:0.45rem">Catálogo de Cursos & Programas Corporativos</h2>
        <p style="color:rgba(255,255,255,0.84);font-size:0.95rem;margin-bottom:1.1rem">
          Formación especializada en Seguridad SSOMAC, Calidad ISO, Inocuidad y Medio Ambiente con acreditación institucional, convenio CIP y plataforma B2B multi-empresa.
        </p>
        <div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-bottom:1rem">
          <button class="btn btn-sm btn-lime" id="btn-hero-b2b"><i class="ti ti-building-community"></i> Planes Empresas B2B</button>
          <button class="btn btn-sm btn-secondary" id="btn-hero-validator" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.28)"><i class="ti ti-shield-check"></i> Validar Certificado</button>
        </div>
        <div style="display:flex;gap:0.65rem;flex-wrap:wrap">
          <span class="badge-pill" style="background:rgba(255,255,255,0.14);color:#fff"><i class="ti ti-books"></i> ${courses.length} programas activos</span>
          <span class="badge-pill" style="background:rgba(255,255,255,0.14);color:#fff"><i class="ti ti-category"></i> ${categories.length} áreas técnicas</span>
          <span class="badge-pill" style="background:rgba(163,230,53,0.22);color:#d9f99d"><i class="ti ti-certificate"></i> Verificación QR + SHA-256</span>
        </div>
      </div>
    </div>

    <div class="filter-bar">
      <div class="search-input-wrap">
        <i class="ti ti-search"></i>
        <input type="text" class="form-control" id="cat-search-q" placeholder="Buscar por título, norma ISO, IPERC..." value="${escapeHTML(f.q)}">
      </div>
      <select class="form-control filter-select" id="cat-f-categoria">
        <option value="ALL">Categorías</option>
        ${categories.map(cat => `<option value="${escapeHTML(cat)}" ${f.categoria === cat ? 'selected' : ''}>${escapeHTML(cat)}</option>`).join('')}
      </select>
      <select class="form-control filter-select" id="cat-f-nivel">
        <option value="ALL">Niveles</option>
        ${['Básico', 'Intermedio', 'Especialización'].map(niv => `<option value="${niv}" ${f.nivel === niv ? 'selected' : ''}>${niv}</option>`).join('')}
      </select>
      <select class="form-control filter-select" id="cat-f-precio">
        <option value="ALL" ${f.precio === 'ALL' ? 'selected' : ''}>Precio</option>
        <option value="FREE" ${f.precio === 'FREE' ? 'selected' : ''}>Gratis</option>
        <option value="PAID" ${f.precio === 'PAID' ? 'selected' : ''}>De Pago</option>
      </select>
      <select class="form-control filter-select" id="cat-f-modalidad">
        <option value="ALL">Modalidad</option>
        ${['En Vivo', 'Asíncrono', 'Híbrido'].map(m => `<option value="${m}" ${f.modalidad === m ? 'selected' : ''}>${m}</option>`).join('')}
      </select>
      <select class="form-control filter-select" id="cat-f-sort">
        <option value="recent" ${f.sort === 'recent' ? 'selected' : ''}>Recientes</option>
        <option value="price-asc" ${f.sort === 'price-asc' ? 'selected' : ''}>Menor precio</option>
        <option value="hours-desc" ${f.sort === 'hours-desc' ? 'selected' : ''}>Mayor carga</option>
      </select>
    </div>

    <div id="cat-results-meta" style="display:flex;justify-content:space-between;align-items:center;gap:0.65rem;flex-wrap:wrap;margin-bottom:0.9rem;font-size:0.8rem;color:var(--text-muted);font-weight:700">
      <span>Mostrando ${filtered.length} programa(s) disponible(s)</span>
      ${hasActiveFilters ? `<button class="btn btn-sm btn-ghost" id="btn-cat-reset"><i class="ti ti-rotate-2"></i> Limpiar filtros</button>` : ''}
    </div>

    <div id="cat-results-wrap">${renderGridPart(filtered)}</div>
  `;

  const resetAllFilters = () => {
    appState.filters = { q: '', categoria: 'ALL', nivel: 'ALL', modalidad: 'ALL', precio: 'ALL', sort: 'recent' };
    renderPublicCatalogView(root);
  };

  const bindResultActions = () => {
    document.getElementById('btn-cat-reset')?.addEventListener('click', resetAllFilters);
    document.getElementById('btn-cat-empty-reset')?.addEventListener('click', resetAllFilters);
    root.querySelectorAll('[data-open-detail]').forEach(el => {
      el.addEventListener('click', () => navigateTo('course-detail', { selectedCourseId: el.getAttribute('data-open-detail') }));
    });
    root.querySelectorAll('[data-enter-course]').forEach(el => {
      el.addEventListener('click', () => {
        const cid = el.getAttribute('data-enter-course');
        const course = appState.db.courses.find(x => x.id === cid);
        const firstLec = course?.modulos?.[0]?.lecciones?.[0]?.id || null;
        navigateTo('classroom', { selectedCourseId: cid, activeLessonId: firstLec, classroomTab: 'about' });
      });
    });
    root.querySelectorAll('[data-buy-now]').forEach(el => {
      el.addEventListener('click', () => {
        const cid = el.getAttribute('data-buy-now');
        if (!appState.user) {
          addToCart(cid);
          openAuthModal('login', 'Inicia sesión o regístrate en 15 segundos para completar tu matrícula.');
        } else {
          openCheckoutModal([cid]);
        }
      });
    });
  };

  const refreshGridOnly = () => {
    const flt = appState.filters;
    const list = computeFiltered();
    const activeF = Boolean(
      flt.q || flt.categoria !== 'ALL' || flt.nivel !== 'ALL' || flt.modalidad !== 'ALL' || flt.precio !== 'ALL' || flt.sort !== 'recent'
    );
    const meta = document.getElementById('cat-results-meta');
    const wrap = document.getElementById('cat-results-wrap');
    if (meta) {
      meta.innerHTML = `
        <span>Mostrando ${list.length} programa(s) disponible(s)</span>
        ${activeF ? `<button class="btn btn-sm btn-ghost" id="btn-cat-reset"><i class="ti ti-rotate-2"></i> Limpiar filtros</button>` : ''}
      `;
    }
    if (wrap) wrap.innerHTML = renderGridPart(list);
    bindResultActions();
  };

  document.getElementById('btn-hero-b2b')?.addEventListener('click', () => navigateTo('about'));
  document.getElementById('btn-hero-validator')?.addEventListener('click', () => navigateTo('validator'));

  const bindFilter = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => {
      appState.filters[key] = el.value;
      refreshGridOnly();
    });
  };
  bindFilter('cat-search-q', 'q');
  bindFilter('cat-f-categoria', 'categoria');
  bindFilter('cat-f-nivel', 'nivel');
  bindFilter('cat-f-precio', 'precio');
  bindFilter('cat-f-modalidad', 'modalidad');
  bindFilter('cat-f-sort', 'sort');

  bindResultActions();
}

export function renderCourseDetailView(root) {
  const course = (appState.db?.courses || []).find(c => c.id === appState.selectedCourseId) || appState.db.courses[0];
  if (!course) return;
  const priceObj = getEffectiveCoursePrice(course);
  const prog = appState.user ? getCourseProgress(appState.user.email, course) : { enrolled: false };
  const totalLessons = (course.modulos || []).reduce((s, m) => s + (m.lecciones?.length || 0), 0);
  const totalEvals = (course.modulos || []).filter(m => m.evaluacion).length;

  const safeDetailThumb = sanitizeUrl(course.miniatura);
  const safeBrochure = sanitizeUrl(course.brochure);

  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:1rem">
      <button class="btn btn-sm btn-secondary" id="btn-back-catalog"><i class="ti ti-arrow-left"></i> Volver al Catálogo</button>
      <button class="btn btn-sm btn-secondary" id="btn-detail-share"><i class="ti ti-share"></i> Copiar enlace del curso</button>
    </div>

    <div class="hero-banner" style="padding:2rem">
      <div style="font-size:0.76rem;color:#a7f3d0;margin-bottom:0.85rem">
        Inicio / Cursos / ${escapeHTML(course.categoria)} / <strong>${escapeHTML(course.titulo)}</strong>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:1.75rem;align-items:center">
        <div style="border-radius:14px;overflow:hidden;box-shadow:var(--shadow-lg);aspect-ratio:16/10;background:${safeDetailThumb ? `url('${escapeHTML(safeDetailThumb)}') center/cover` : '#064e3b'}"></div>

        <div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.75rem">
            <span class="badge-pill" style="${course.convocatoria === 'cerrada' ? 'background:rgba(239,68,68,0.28);color:#fecaca' : 'background:rgba(16,185,129,0.28);color:#a7f3d0'}">● ${course.convocatoria === 'cerrada' ? 'INSCRIPCIONES CERRADAS' : 'Convocatoria ABIERTA'}</span>
            <span class="badge-pill" style="background:rgba(255,255,255,0.14);color:#fff">${escapeHTML(course.modalidad)}</span>
            ${(() => { const rt = getCourseRatingStats(course.id); return rt.count > 0 ? `<span class="badge-pill" style="background:rgba(250,204,21,0.22);color:#fef08a"><i class="ti ti-star-filled"></i> ${rt.avg} (${rt.count})</span>` : ''; })()}
            ${course.acreditacionCIP && (!appState.user?.b2b || appState.user.b2b.habilitarCertificadosCIP !== false) ? `<span class="badge-pill" style="background:#dc2626;color:#fff">Acreditación CIP</span>` : ''}
          </div>
          <h2 style="font-size:1.75rem;font-weight:900;line-height:1.22;margin-bottom:1rem">${escapeHTML(course.titulo)}</h2>

          <div class="form-grid-3" style="margin-bottom:1.25rem">
            <div style="background:rgba(255,255,255,0.08);padding:0.7rem 0.9rem;border-radius:10px;border:1px solid rgba(255,255,255,0.12)">
              <div style="font-size:0.66rem;color:#a7f3d0;font-weight:700">INICIO</div>
              <div style="font-weight:800;font-size:0.9rem">${escapeHTML(course.fechaInicio)}</div>
            </div>
            <div style="background:rgba(255,255,255,0.08);padding:0.7rem 0.9rem;border-radius:10px;border:1px solid rgba(255,255,255,0.12)">
              <div style="font-size:0.66rem;color:#a7f3d0;font-weight:700">FIN</div>
              <div style="font-weight:800;font-size:0.9rem">${escapeHTML(course.fechaFin)}</div>
            </div>
            <div style="background:rgba(255,255,255,0.08);padding:0.7rem 0.9rem;border-radius:10px;border:1px solid rgba(255,255,255,0.12)">
              <div style="font-size:0.66rem;color:#a7f3d0;font-weight:700">CERTIFICACIÓN</div>
              <div style="font-weight:800;font-size:0.9rem">${course.horas || 120} Horas</div>
            </div>
          </div>

          <div style="display:flex;gap:0.75rem;flex-wrap:wrap">
            ${prog.enrolled
              ? `<button class="btn btn-lg btn-lime" id="btn-detail-enter"><i class="ti ti-player-play"></i> Continuar en el Aula Virtual (${prog.pct}%)</button>`
              : course.convocatoria === 'cerrada'
                ? `<button class="btn btn-lg btn-secondary" disabled style="opacity:0.75;color:#fff;border-color:rgba(255,255,255,0.25)"><i class="ti ti-lock"></i> Inscripciones Cerradas</button>`
                : `
                  <button class="btn btn-lg btn-lime" id="btn-detail-enroll"><i class="ti ti-bolt"></i> Matricularme Ahora (${priceObj.label})</button>
                  <button class="btn btn-lg btn-secondary" id="btn-detail-cart" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.25)"><i class="ti ti-shopping-cart"></i> Añadir al Carrito</button>
                `
            }
            ${safeBrochure ? `<a href="${escapeHTML(safeBrochure)}" target="_blank" rel="noopener noreferrer" class="btn btn-lg btn-secondary" style="background:transparent;color:#fff;border-color:rgba(255,255,255,0.25)"><i class="ti ti-file-type-pdf"></i> Brochure PDF</a>` : ''}
          </div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0.85rem;margin-top:1.65rem">
        <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:0.95rem;text-align:center">
          <i class="ti ti-video" style="font-size:1.4rem;color:#a3e635"></i>
          <div style="font-weight:800;font-size:0.85rem;margin-top:0.25rem">Clases en Vivo & HD</div>
          <div style="font-size:0.74rem;color:rgba(255,255,255,0.72)">Sesiones Zoom + Grabaciones 24/7</div>
        </div>
        <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:0.95rem;text-align:center">
          <i class="ti ti-headset" style="font-size:1.4rem;color:#a3e635"></i>
          <div style="font-weight:800;font-size:0.85rem;margin-top:0.25rem">Seguimiento Académico</div>
          <div style="font-size:0.74rem;color:rgba(255,255,255,0.72)">Grupo WhatsApp + Asesor directo</div>
        </div>
        <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:0.95rem;text-align:center">
          <i class="ti ti-clipboard-check" style="font-size:1.4rem;color:#a3e635"></i>
          <div style="font-weight:800;font-size:0.85rem;margin-top:0.25rem">${totalEvals} Evaluaciones Prácticas</div>
          <div style="font-size:0.74rem;color:rgba(255,255,255,0.72)">Calificación inmediata en línea</div>
        </div>
        <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:0.95rem;text-align:center">
          <i class="ti ti-certificate" style="font-size:1.4rem;color:#a3e635"></i>
          <div style="font-weight:800;font-size:0.85rem;margin-top:0.25rem">Certificado Verificable</div>
          <div style="font-size:0.74rem;color:rgba(255,255,255,0.72)">Código DNI + Firma CIP + SHA-256</div>
        </div>
      </div>
    </div>

    <div class="detail-split">
      <div class="card">
        <h3 class="card-title" style="margin-bottom:0.75rem"><i class="ti ti-info-circle"></i> Acerca del Programa</h3>
        <p style="color:var(--text-secondary);margin-bottom:1.5rem;line-height:1.7">${escapeHTML(course.descripcion)}</p>

        <h3 class="card-title" style="margin-bottom:0.9rem"><i class="ti ti-list-details"></i> Plan de Estudios (${(course.modulos || []).length} Semanas • ${totalLessons} Clases)</h3>
        ${(course.modulos || []).map(m => `
          <div class="week-box">
            <div class="week-header" style="cursor:default">
              <span>${escapeHTML(m.titulo)}</span>
              <span style="color:var(--primary);font-size:0.72rem">${(m.lecciones || []).length} lecciones ${m.evaluacion ? '+ 1 Evaluación' : ''}</span>
            </div>
            ${(m.lecciones || []).map(l => `
              <div class="week-item" style="cursor:default">
                <i class="ti ${l.esEnVivo ? 'ti-brand-zoom' : 'ti-player-play'}" style="color:var(--primary);margin-top:2px"></i>
                <div style="flex:1">
                  <div style="font-weight:700">${escapeHTML(l.titulo)}</div>
                  <div style="font-size:0.74rem;color:var(--text-muted)">${escapeHTML(l.duracion || '2h 00m')} • ${(l.recursos || []).length} material(es) descargable(s)</div>
                </div>
              </div>
            `).join('')}
            ${m.evaluacion ? `
              <div class="week-item" style="cursor:default;background:var(--bg-subtle)">
                <i class="ti ti-clipboard-check" style="color:var(--warning);margin-top:2px"></i>
                <div>
                  <div style="font-weight:700">${escapeHTML(m.evaluacion.titulo)}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">Plazo: ${escapeHTML(m.evaluacion.apertura)} — ${escapeHTML(m.evaluacion.cierre)}</div>
                </div>
              </div>
            ` : ''}
          </div>
        `).join('')}

        ${(() => {
          const rt = getCourseRatingStats(course.id);
          if (rt.count === 0) return '';
          return `
            <div style="margin-top:1.5rem;padding-top:1.25rem;border-top:1px solid var(--border)">
              <h3 class="card-title" style="margin-bottom:0.85rem"><i class="ti ti-star-filled" style="color:#d97706"></i> Opiniones Verificadas de Egresados (${rt.avg}/5 ★ • ${rt.count})</h3>
              <div style="display:flex;flex-direction:column;gap:0.6rem">
                ${rt.reviews.map(rv => `
                  <div style="padding:0.85rem;border:1px solid var(--border);border-radius:10px;background:var(--bg-page)">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.25rem">
                      <strong style="font-size:0.85rem">${escapeHTML(rv.author)}</strong>
                      <span class="badge-pill badge-warn">${rv.rating}/5 ★</span>
                    </div>
                    <p style="font-size:0.82rem;color:var(--text-secondary)">"${escapeHTML(rv.comment)}"</p>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        })()}
      </div>

      <div class="card">
        <div style="background:var(--primary-soft);border:1px solid rgba(5,150,105,0.25);padding:1.1rem;border-radius:12px;text-align:center;margin-bottom:1.1rem">
          <div style="font-size:0.72rem;font-weight:800;text-transform:uppercase;color:var(--primary)">Inversión del Programa</div>
          <div style="font-size:1.9rem;font-weight:900;color:var(--primary);font-family:'Outfit',sans-serif">${priceObj.label}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">Incluye acceso completo, materiales editables y derecho a evaluación</div>
        </div>

        <h4 style="font-size:0.88rem;font-weight:800;margin-bottom:0.65rem">Docente Especialista</h4>
        <div style="display:flex;align-items:center;gap:0.75rem;padding:0.75rem;background:var(--bg-subtle);border-radius:10px;margin-bottom:1.1rem">
          <div class="avatar-circle">${escapeHTML(course.profesor?.avatar || 'DC')}</div>
          <div>
            <div style="font-weight:800;font-size:0.88rem">${escapeHTML(course.profesor?.nombre || '')} ${escapeHTML(course.profesor?.apellido || '')}</div>
            <div style="font-size:0.74rem;color:var(--text-muted)">${escapeHTML(course.profesor?.especialidad || 'Especialista Senior')}</div>
          </div>
        </div>

        <div style="font-size:0.82rem;color:var(--text-secondary);display:flex;flex-direction:column;gap:0.5rem">
          <div><i class="ti ti-check" style="color:var(--primary)"></i> ${course.horas || 120} horas académicas acreditadas</div>
          <div><i class="ti ti-check" style="color:var(--primary)"></i> Matrices y plantillas Excel/Word descargables</div>
          <div><i class="ti ti-check" style="color:var(--primary)"></i> Certificado con código único DNI + Verificación QR</div>
          <div><i class="ti ti-check" style="color:var(--primary)"></i> Disponible también para licencias corporativas B2B</div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-back-catalog').onclick = () => navigateTo('public-catalog');
  document.getElementById('btn-detail-share')?.addEventListener('click', () => copyShareLink(`?course=${encodeURIComponent(course.id)}`, 'Enlace del curso'));
  const btnEnter = document.getElementById('btn-detail-enter');
  if (btnEnter) {
    btnEnter.onclick = () => navigateTo('classroom', {
      selectedCourseId: course.id,
      activeLessonId: course.modulos?.[0]?.lecciones?.[0]?.id || null
    });
  }
  const btnEnroll = document.getElementById('btn-detail-enroll');
  if (btnEnroll) {
    btnEnroll.onclick = () => {
      if (!appState.user) {
        addToCart(course.id);
        openAuthModal('login', 'Inicia sesión o crea tu cuenta para finalizar tu inscripción.');
      } else {
        openCheckoutModal([course.id]);
      }
    };
  }
  const btnCart = document.getElementById('btn-detail-cart');
  if (btnCart) btnCart.onclick = () => addToCart(course.id);
}

export function renderAboutAndB2BView(root) {
  const plans = appState.db?.plans || [];
  root.innerHTML = `
    <div class="hero-banner">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:2rem;align-items:center">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.85rem">
          <div style="grid-column:1/-1;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);padding:1rem;border-radius:12px">
            <div style="font-size:0.7rem;color:#a3e635;font-weight:800">PLATAFORMA EDUCATIVA & B2B SAAS</div>
            <div style="font-weight:800;font-size:1rem">Formación industrial especializada y auditable</div>
          </div>
          <div style="background:rgba(255,255,255,0.08);padding:1rem;border-radius:12px">
            <div style="font-size:1.5rem;font-weight:900;color:#a3e635">+1,200</div>
            <div style="font-size:0.75rem;color:rgba(255,255,255,0.78)">Profesionales certificados</div>
          </div>
          <div style="background:rgba(255,255,255,0.08);padding:1rem;border-radius:12px">
            <div style="font-size:1.5rem;font-weight:900;color:#a3e635">+80</div>
            <div style="font-size:0.75rem;color:rgba(255,255,255,0.78)">Programas técnicos e ISO</div>
          </div>
          <div style="background:rgba(255,255,255,0.08);padding:1rem;border-radius:12px">
            <div style="font-size:1.5rem;font-weight:900;color:#a3e635">+30</div>
            <div style="font-size:0.75rem;color:rgba(255,255,255,0.78)">Auditores y docentes</div>
          </div>
          <div style="background:rgba(255,255,255,0.08);padding:1rem;border-radius:12px">
            <div style="font-size:1.5rem;font-weight:900;color:#a3e635">98%</div>
            <div style="font-size:0.75rem;color:rgba(255,255,255,0.78)">Satisfacción corporativa</div>
          </div>
        </div>

        <div>
          <span class="badge-pill" style="background:rgba(163,230,53,0.2);color:#d9f99d;margin-bottom:0.75rem">Sobre Nosotros & Ecosistema B2B</span>
          <h2 style="font-size:2.1rem;font-weight:900;line-height:1.15;margin-bottom:0.85rem">
            Somos calidad y <span style="color:#a3e635">responsabilidad</span> al servicio de tu empresa
          </h2>
          <p style="color:rgba(255,255,255,0.85);margin-bottom:1.35rem">
            Combinamos formación técnica de alto impacto con una arquitectura multi-empresa (SaaS) que permite a mineras, constructoras e industrias controlar licencias, auditar el cumplimiento legal (Ley 29783 / SUNAFIL / ISO) y emitir certificados acreditados.
          </p>
          <div style="display:flex;gap:0.75rem;flex-wrap:wrap">
            <button class="btn btn-lg btn-lime" id="btn-about-courses">Explorar Cursos →</button>
            <button class="btn btn-lg btn-secondary" id="btn-about-demo" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.25)">Acceder al Portal</button>
          </div>
        </div>
      </div>
    </div>

    <div class="form-grid-2" style="margin-bottom:1.75rem">
      <div class="card">
        <span class="badge-pill badge-ok" style="margin-bottom:0.6rem"><i class="ti ti-target-arrow"></i> Nuestra Misión</span>
        <h3 style="font-size:1.18rem;font-weight:800;margin-bottom:0.5rem">Formación aplicable en campo desde el primer día</h3>
        <p style="color:var(--text-secondary)">Brindar capacitación profesional rigurosa, accesible y orientada al sector industrial, minero y empresarial, desarrollando competencias reales que previenen riesgos y elevan la productividad.</p>
      </div>
      <div class="card">
        <span class="badge-pill badge-info" style="margin-bottom:0.6rem"><i class="ti ti-telescope"></i> Nuestra Visión</span>
        <h3 style="font-size:1.18rem;font-weight:800;margin-bottom:0.5rem">Liderazgo EdTech Corporativo en Latinoamérica</h3>
        <p style="color:var(--text-secondary)">Ser el ecosistema SaaS de referencia para universidades corporativas, institutos técnicos y contratistas mineros, reconocido por la trazabilidad criptográfica de sus certificaciones.</p>
      </div>
    </div>

    <h3 style="font-size:1.3rem;font-weight:900;margin-bottom:1rem;text-align:center">Planes Corporativos Habilitados por el Administrador Master</h3>
    <div class="form-grid-3">
      ${plans.map(p => `
        <div class="card" style="display:flex;flex-direction:column;gap:0.75rem">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h4 style="font-size:1.1rem;font-weight:800">${escapeHTML(p.nombre)}</h4>
            <span class="badge-pill badge-ok">Hasta ${p.maxClientsDefault} clientes</span>
          </div>
          <div style="font-size:1.75rem;font-weight:900;color:var(--primary);font-family:'Outfit',sans-serif">${formatMoney(p.precioMensual)} <span style="font-size:0.75rem;color:var(--text-muted);font-weight:600">/ mes</span></div>
          <p style="font-size:0.83rem;color:var(--text-secondary)">${escapeHTML(p.descripcion)}</p>
          <div style="font-size:0.8rem;color:var(--text-secondary);display:flex;flex-direction:column;gap:0.35rem;margin-top:0.25rem">
            <div>✓ Hasta <strong>${p.maxClientsDefault} cuentas de clientes/alumnos</strong></div>
            <div>✓ Hasta <strong>${p.maxStaffDefault} instructores / colaboradores</strong></div>
            <div>✓ Hasta <strong>${p.maxCoursesDefault} cursos propios In-House</strong></div>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  document.getElementById('btn-about-courses').onclick = () => navigateTo('public-catalog');
  document.getElementById('btn-about-demo').onclick = () => openAuthModal('login');
}

export function renderCertificateValidatorView(root) {
  const showDemoSamples = isDemoEnvironment();
  const sampleCodes = showDemoSamples ? Object.keys(appState.db?.certificates || {}).slice(0, 3) : [];
  const prefill = appState.certQuery || '';
  root.innerHTML = `
    <div class="hero-banner" style="max-width:780px;margin:1rem auto 1.5rem;text-align:center;padding:2.3rem 1.5rem">
      <div style="width:54px;height:54px;border-radius:14px;background:rgba(163,230,53,0.2);color:#a3e635;display:inline-flex;align-items:center;justify-content:center;font-size:1.7rem;margin-bottom:0.85rem">
        <i class="ti ti-shield-check"></i>
      </div>
      <h2 style="font-size:1.75rem;font-weight:900;margin-bottom:0.4rem">Verificar Autenticidad de Certificado</h2>
      <p style="color:rgba(255,255,255,0.82);max-width:520px;margin:0 auto 1.35rem;font-size:0.9rem">
        Ingresa el código único ubicado en el certificado para comprobar en tiempo real su vigencia oficial, horas académicas, DNI del titular y huella SHA-256.
      </p>

      <div style="display:flex;gap:0.55rem;max-width:540px;margin:0 auto;flex-wrap:wrap">
        <input type="text" class="form-control" id="val-code-input" placeholder="Ej: JL-01SSO-20260827-72458910-01-CIP" value="${escapeHTML(prefill)}" style="font-family:monospace;flex:1 1 240px">
        <button class="btn btn-lime" id="btn-val-search"><i class="ti ti-search"></i> Verificar</button>
      </div>

      ${sampleCodes.length > 0 ? `
        <details style="margin-top:1rem;font-size:0.75rem;color:rgba(255,255,255,0.8)">
          <summary style="cursor:pointer;font-weight:700">Códigos de prueba (Entorno QA / Local)</summary>
          <div style="display:flex;gap:0.45rem;justify-content:center;flex-wrap:wrap;margin-top:0.5rem">
            ${sampleCodes.map(code => `<button class="btn btn-sm" data-sample-code="${escapeHTML(code)}" style="background:rgba(255,255,255,0.12);color:#fff;font-family:monospace;font-size:0.7rem">${escapeHTML(code)}</button>`).join('')}
          </div>
        </details>
      ` : ''}
    </div>

    <div id="val-result-box" style="max-width:780px;margin:0 auto"></div>
  `;

  const runSearch = async (codeRaw) => {
    const code = (codeRaw || document.getElementById('val-code-input').value || '').trim().toUpperCase();
    if (!code) return;
    appState.certQuery = code;
    document.getElementById('val-code-input').value = code;
    const res = await fetch(`/api/certificates/validate?code=${encodeURIComponent(code)}`);
    const box = document.getElementById('val-result-box');

    if (!res.ok) {
      box.innerHTML = `
        <div class="card" style="border-left:4px solid var(--danger)">
          <h3 style="color:var(--danger);font-size:1.05rem;font-weight:800"><i class="ti ti-circle-x"></i> Certificado No Encontrado</h3>
          <p style="color:var(--text-secondary);font-size:0.86rem;margin-top:0.25rem">El código <code>${escapeHTML(code)}</code> no consta en el registro oficial de EduForge. Verifica los caracteres e inténtalo nuevamente.</p>
        </div>
      `;
      return;
    }

    const cert = await res.json();
    const isRevoked = cert.estado === 'revocado';
    const val = getCertValidity(cert);
    box.innerHTML = `
      <div class="card" style="border-left:5px solid ${isRevoked || val.status === 'vencido' ? 'var(--danger)' : (val.status === 'por_vencer' ? 'var(--warning)' : 'var(--primary)')}">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;margin-bottom:1rem">
          <div>
            <span class="badge-pill ${val.badgeClass}">
              ${isRevoked ? '⚠ CERTIFICADO REVOCADO POR MASTER' : val.status === 'vencido' ? `⚠ CERTIFICADO VENCIDO (${cert.fechaVencimiento})` : val.status === 'por_vencer' ? `⚠ VIGENTE — POR VENCER (${cert.fechaVencimiento})` : '✓ CERTIFICADO OFICIAL AUTÉNTICO Y VIGENTE'}
            </span>
            <h3 style="font-size:1.2rem;font-weight:900;margin-top:0.45rem">${escapeHTML(cert.estudiante)}</h3>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
            <button class="btn btn-secondary btn-sm" id="btn-val-share"><i class="ti ti-link"></i> Copiar enlace</button>
            ${!isRevoked ? `<button class="btn btn-primary btn-sm" id="btn-val-dl"><i class="ti ti-download"></i> Descargar PDF</button>` : ''}
          </div>
        </div>

        <div class="form-grid-3" style="background:var(--bg-subtle);padding:1rem;border-radius:10px;margin-bottom:0.9rem">
          <div><div style="font-size:0.7rem;color:var(--text-muted);font-weight:700">PROGRAMA</div><div style="font-weight:800;font-size:0.85rem">${escapeHTML(cert.curso)}</div></div>
          <div><div style="font-size:0.7rem;color:var(--text-muted);font-weight:700">DOCUMENTO (DNI) / NOTA</div><div style="font-weight:800;font-size:0.85rem">DNI ${escapeHTML(cert.dni || '-')} • Nota: ${cert.nota}/20</div></div>
          <div><div style="font-size:0.7rem;color:var(--text-muted);font-weight:700">HORAS, EMISIÓN & VIGENCIA</div><div style="font-weight:800;font-size:0.85rem">${cert.horas || 150}h • ${escapeHTML(cert.fecha)}${cert.fechaVencimiento ? ` (Válido hasta: ${escapeHTML(cert.fechaVencimiento)})` : ''}</div></div>
        </div>

        <div style="font-size:0.78rem;color:var(--text-secondary);margin-bottom:0.6rem">
          <strong>Acreditación:</strong> ${escapeHTML(cert.acreditacion)}
        </div>
        <div style="font-family:monospace;font-size:0.72rem;background:var(--bg-page);padding:0.6rem;border-radius:8px;border:1px solid var(--border);word-break:break-all">
          ${escapeHTML(cert.hash)}
        </div>
      </div>
    `;
    const btnDl = document.getElementById('btn-val-dl');
    if (btnDl) btnDl.onclick = () => generateCertificatePDF(cert);
    document.getElementById('btn-val-share')?.addEventListener('click', () => copyShareLink(`?verify=${encodeURIComponent(cert.code)}`, 'Enlace de verificación'));
  };

  document.getElementById('btn-val-search').onclick = () => runSearch();
  document.getElementById('val-code-input').addEventListener('keypress', e => { if (e.key === 'Enter') runSearch(); });
  root.querySelectorAll('[data-sample-code]').forEach(btn => {
    btn.onclick = () => runSearch(btn.getAttribute('data-sample-code'));
  });
  if (prefill) runSearch(prefill);
}

export function openAuthModal(initialMode = 'login', notice = '') {
  const showDemoDrawer = isDemoEnvironment();
  const users = appState.db?.users || [];
  const volcanComp = appState.db?.b2b?.volcan;
  const aesaComp = appState.db?.b2b?.aesa;
  const volcanUsed = users.filter(u => u.b2bId === 'volcan' && u.rol === 'estudiante').length;
  const aesaUsed = users.filter(u => u.b2bId === 'aesa' && u.rol === 'estudiante').length;

  const renderModalContent = (mode) => {
    openModal(`
      <div style="text-align:center;margin-bottom:1.15rem">
        <div style="display:inline-flex;align-items:center;gap:0.6rem;margin-bottom:0.6rem">
          <div class="brand-logo">EF</div>
          <div style="text-align:left">
            <div style="font-weight:900;font-size:1.05rem;line-height:1.1">EduForge Enterprise</div>
            <div style="font-size:0.7rem;color:var(--text-muted)">Plataforma SaaS, Empresas & Estudiantes</div>
          </div>
        </div>
        <h3 style="font-size:1.3rem;font-weight:900">${mode === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta de Cliente / Estudiante'}</h3>
        <p style="font-size:0.82rem;color:var(--text-muted)">${escapeHTML(notice || (mode === 'login' ? 'Ingresa tus credenciales institucionales o personales' : 'Regístrate en segundos para matricularte y emitir certificados'))}</p>
      </div>

      ${mode === 'login' ? `
        <div class="form-group">
          <label>Correo electrónico</label>
          <input type="email" class="form-control" id="auth-email" autocomplete="off" placeholder="nombre@empresa.com" value="">
        </div>
        <div class="form-group">
          <label>Contraseña</label>
          <div style="position:relative">
            <input type="password" class="form-control" id="auth-pass" autocomplete="new-password" placeholder="••••••••" value="">
            <button type="button" id="btn-toggle-eye" aria-label="Mostrar contraseña" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);border:none;background:none;color:var(--text-muted);cursor:pointer"><i class="ti ti-eye" id="auth-eye-icon"></i></button>
          </div>
        </div>
        <button class="btn btn-primary" id="btn-do-login" style="width:100%;padding:0.75rem"><i class="ti ti-login"></i> Iniciar Sesión</button>

        ${showDemoDrawer ? `
          <details class="demo-access-drawer">
            <summary><span><i class="ti ti-sparkles"></i> Accesos rápidos de demostración (Local / QA)</span></summary>
            <div style="display:flex;flex-direction:column;gap:0.45rem;margin-top:0.65rem">
              <button class="btn btn-sm btn-secondary" data-quick-login="cesar.nieto.ore@gmail.com" style="justify-content:space-between">
                <span><i class="ti ti-crown" style="color:#d97706"></i> <strong>1. Admin Master:</strong> cesar.nieto.ore@gmail.com</span>
                <span class="badge-pill badge-warn">Master</span>
              </button>
              <button class="btn btn-sm btn-secondary" data-quick-login="empresa@volcan.pe" style="justify-content:space-between">
                <span><i class="ti ti-building-skyscraper" style="color:var(--primary)"></i> <strong>2. Empresa Volcan:</strong> empresa@volcan.pe</span>
                <span class="badge-pill badge-ok">${volcanUsed}/${volcanComp?.maxClients || 50} Cupos</span>
              </button>
              <button class="btn btn-sm btn-secondary" data-quick-login="empresa@aesa.pe" style="justify-content:space-between">
                <span><i class="ti ti-building" style="color:#0284c7"></i> <strong>2. Empresa AESA:</strong> empresa@aesa.pe</span>
                <span class="badge-pill ${aesaUsed >= (aesaComp?.maxClients || 2) ? 'badge-err' : 'badge-ok'}">${aesaUsed}/${aesaComp?.maxClients || 2} ${aesaUsed >= (aesaComp?.maxClients || 2) ? 'Tope' : 'Cupos'}</span>
              </button>
              <button class="btn btn-sm btn-secondary" data-quick-login="instructor@volcan.pe" style="justify-content:space-between">
                <span><i class="ti ti-chalkboard" style="color:#6366f1"></i> <strong>Colaborador Docente:</strong> instructor@volcan.pe</span>
                <span class="badge-pill badge-info">Docente</span>
              </button>
              <button class="btn btn-sm btn-secondary" data-quick-login="estudiante@demo.pe" style="justify-content:space-between">
                <span><i class="ti ti-school" style="color:var(--primary)"></i> <strong>3. Cliente / Estudiante:</strong> estudiante@demo.pe</span>
                <span class="badge-pill badge-ok">B2C</span>
              </button>
              <button class="btn btn-sm btn-secondary" data-quick-login="cliente@volcan.pe" style="justify-content:space-between">
                <span><i class="ti ti-helmet" style="color:var(--primary)"></i> <strong>3. Trabajador Volcan:</strong> cliente@volcan.pe</span>
                <span class="badge-pill badge-ok">B2B</span>
              </button>
            </div>
          </details>
        ` : ''}

        <div style="text-align:center;margin-top:1rem;font-size:0.82rem">
          ¿No tienes cuenta? <a href="#" id="link-go-register" style="color:var(--primary);font-weight:800">Regístrate aquí</a>
        </div>
      ` : `
        <div class="form-grid-2">
          <div class="form-group"><label>Nombres *</label><input type="text" class="form-control" id="reg-nombre" placeholder="Ej: Juan Carlos"></div>
          <div class="form-group"><label>Apellidos *</label><input type="text" class="form-control" id="reg-apellido" placeholder="Ej: Pérez Gómez"></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label>Documento Identidad (DNI) *</label><input type="text" class="form-control" id="reg-dni" placeholder="8 dígitos para tu certificado"></div>
          <div class="form-group"><label>Celular WhatsApp</label><input type="text" class="form-control" id="reg-cel" value="+51 "></div>
        </div>
        <div class="form-group"><label>Correo Electrónico *</label><input type="email" class="form-control" id="reg-email" placeholder="tucorreo@dominio.com"></div>
        <div class="form-group">
          <label>Contraseña *</label>
          <div style="position:relative">
            <input type="password" class="form-control" id="reg-pass" placeholder="Mínimo 4 caracteres">
            <button type="button" id="btn-toggle-reg-eye" aria-label="Mostrar contraseña" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);border:none;background:none;color:var(--text-muted);cursor:pointer"><i class="ti ti-eye" id="reg-eye-icon"></i></button>
          </div>
        </div>
        <button class="btn btn-primary" id="btn-do-register" style="width:100%;padding:0.75rem"><i class="ti ti-user-plus"></i> Crear Cuenta e Ingresar</button>
        <div style="text-align:center;margin-top:0.9rem;font-size:0.82rem">
          ¿Ya tienes cuenta? <a href="#" id="link-go-login" style="color:var(--primary);font-weight:800">Iniciar Sesión</a>
        </div>
      `}
    `);

    if (mode === 'login') {
      const passInput = document.getElementById('auth-pass');
      const emailInput = document.getElementById('auth-email');
      if (emailInput) emailInput.value = '';
      if (passInput) passInput.value = '';
      const eyeIcon = document.getElementById('auth-eye-icon');
      const loginBtn = document.getElementById('btn-do-login');
      document.getElementById('btn-toggle-eye').onclick = () => {
        const show = passInput.type === 'password';
        passInput.type = show ? 'text' : 'password';
        eyeIcon.className = show ? 'ti ti-eye-off' : 'ti ti-eye';
      };
      const execLogin = async (emailVal, isQuick = false) => {
        loginBtn.disabled = true;
        try {
          const res = await apiAction('auth.login', {
            email: emailVal,
            password: passInput.value,
            quickLogin: isQuick
          });
          closeModal();
          showToast(`Bienvenido(a), ${res.user.nombre}`);
          routeAfterLogin(res.user);
        } catch (_) {
          loginBtn.disabled = false;
        }
      };
      loginBtn.onclick = () => execLogin(document.getElementById('auth-email').value, false);
      passInput.addEventListener('keypress', e => { if (e.key === 'Enter') execLogin(document.getElementById('auth-email').value, false); });
      document.querySelectorAll('[data-quick-login]').forEach(b => {
        b.onclick = () => execLogin(b.getAttribute('data-quick-login'), true);
      });
      document.getElementById('link-go-register').onclick = (e) => { e.preventDefault(); renderModalContent('register'); };
    } else {
      const regPass = document.getElementById('reg-pass');
      const regEye = document.getElementById('reg-eye-icon');
      document.getElementById('btn-toggle-reg-eye').onclick = () => {
        const show = regPass.type === 'password';
        regPass.type = show ? 'text' : 'password';
        regEye.className = show ? 'ti ti-eye-off' : 'ti ti-eye';
      };
      const submitReg = async () => {
        const regBtn = document.getElementById('btn-do-register');
        regBtn.disabled = true;
        try {
          const res = await apiAction('auth.register', {
            nombre: document.getElementById('reg-nombre').value,
            apellido: document.getElementById('reg-apellido').value,
            dni: document.getElementById('reg-dni').value,
            celular: document.getElementById('reg-cel').value,
            email: document.getElementById('reg-email').value,
            password: regPass.value
          });
          closeModal();
          showToast('Cuenta creada exitosamente.');
          routeAfterLogin(res.user);
        } catch (_) {
          regBtn.disabled = false;
        }
      };
      document.getElementById('btn-do-register').onclick = submitReg;
      regPass.addEventListener('keypress', e => { if (e.key === 'Enter') submitReg(); });
      document.getElementById('link-go-login').onclick = (e) => { e.preventDefault(); renderModalContent('login'); };
    }
  };

  renderModalContent(initialMode);
}

export function routeAfterLogin(user) {
  appState.companyTab = 'overview';
  appState.masterTab = 'dashboard';
  appState.classroomTab = 'about';
  appState.masterUserQuery = '';
  if (appState.cart.length > 0 && user.rol === 'estudiante') {
    navigateTo('student-dashboard');
    openCheckoutModal(null);
    return;
  }
  navigateTo(getEffectiveHomeView(user));
}

export function openCheckoutModal(courseIds = null) {
  const isCartCheckout = courseIds === null;
  const rawTargetIds = isCartCheckout ? [...appState.cart] : [...courseIds];
  if (!rawTargetIds.length) {
    showToast('Tu carrito está vacío.', 'error');
    return;
  }
  if (!appState.user) {
    openAuthModal('login', 'Inicia sesión o regístrate para completar tu compra.');
    return;
  }

  const targetIds = rawTargetIds.filter(cid => !appState.db?.enrollments?.[appState.user.email]?.[cid]);
  if (!targetIds.length) {
    showToast('Ya te encuentras matriculado en este(os) curso(s).');
    if (isCartCheckout) appState.cart.forEach(removeFromCart);
    navigateTo('my-courses');
    return;
  }

  let appliedCoupon = null;
  let paymentMethod = 'Tarjeta Visa / Mastercard';
  const settings = appState.db.settings;
  const curr = settings.currency || 'PEN';
  const factor = getCurrencyFactor(curr);

  const renderCheckout = () => {
    const items = appState.db.courses.filter(c => targetIds.includes(c.id));
    const cyberDisc = settings.globalDiscount || 0;
    const baseSumPEN = items.reduce((s, c) => {
      const p = getEffectiveCoursePrice(c);
      return s + (p.isB2BIncluded ? 0 : Number(c.precio) || 0);
    }, 0);

    let afterCyberPEN = items.reduce((s, c) => {
      const p = getEffectiveCoursePrice(c);
      return s + (p.isB2BIncluded ? 0 : (Number(c.precio) || 0) * (1 - cyberDisc / 100));
    }, 0);
    let finalTotalPEN = afterCyberPEN;
    if (appliedCoupon && afterCyberPEN > 0) {
      if (appliedCoupon.type === 'fixed') finalTotalPEN = Math.max(0, afterCyberPEN - (Number(appliedCoupon.value) || 0));
      else finalTotalPEN = afterCyberPEN * (1 - (Number(appliedCoupon.value) || 0) / 100);
    }
    const subtotalPEN = settings.enableTax && finalTotalPEN > 0 ? finalTotalPEN / (1 + settings.taxRate / 100) : finalTotalPEN;
    const igvPEN = finalTotalPEN - subtotalPEN;

    const finalInCurr = Number((finalTotalPEN * factor).toFixed(2));
    const subtotalInCurr = Number((subtotalPEN * factor).toFixed(2));
    const igvInCurr = Number((finalInCurr - subtotalInCurr).toFixed(2));

    openModal(`
      <h3 style="font-size:1.25rem;font-weight:900;margin-bottom:0.35rem"><i class="ti ti-shopping-bag-check"></i> Resumen de Matrícula y Pago</h3>
      <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:1rem">Titular del certificado: <strong>${escapeHTML(appState.user.nombre)} ${escapeHTML(appState.user.apellido)}</strong> (DNI: ${escapeHTML(appState.user.dni || 'Pendiente en Mi Perfil')})</p>

      <div style="display:flex;flex-direction:column;gap:0.45rem;margin-bottom:1rem">
        ${items.map(c => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.8rem;background:var(--bg-subtle);border-radius:8px;font-size:0.84rem">
            <span style="font-weight:700">${escapeHTML(c.titulo)}</span>
            <span style="font-weight:800;color:var(--primary)">${getEffectiveCoursePrice(c).label}</span>
          </div>
        `).join('')}
      </div>

      ${baseSumPEN > 0 ? `
        <div style="display:flex;gap:0.5rem;margin-bottom:1rem">
          <input type="text" class="form-control" id="chk-coupon" placeholder="Ingresa tu código promocional" value="${escapeHTML(appliedCoupon ? appliedCoupon.code : '')}" style="text-transform:uppercase">
          <button class="btn btn-secondary" id="btn-chk-coupon">Aplicar</button>
        </div>
      ` : ''}

      <div style="background:var(--bg-page);border:1px solid var(--border);padding:0.95rem;border-radius:10px;margin-bottom:1rem;font-size:0.84rem;display:flex;flex-direction:column;gap:0.35rem">
        <div style="display:flex;justify-content:space-between"><span>Importe Lista:</span><span>${formatMoney(baseSumPEN)}</span></div>
        ${(baseSumPEN - finalTotalPEN) > 0.009 ? `<div style="display:flex;justify-content:space-between;color:var(--danger);font-weight:700"><span>Descuentos aplicados${appliedCoupon ? ` (${appliedCoupon.code})` : ''}:</span><span>- ${formatMoney(baseSumPEN - finalTotalPEN)}</span></div>` : ''}
        ${settings.enableTax ? `
          <div style="display:flex;justify-content:space-between;color:var(--text-muted)"><span>Subtotal Neto:</span><span>${formatMoney(subtotalPEN)}</span></div>
          <div style="display:flex;justify-content:space-between;color:var(--text-muted)"><span>IGV (${settings.taxRate}%):</span><span>${formatMoney(igvPEN)}</span></div>
        ` : ''}
        <div style="display:flex;justify-content:space-between;font-size:1.08rem;font-weight:900;border-top:1px solid var(--border);padding-top:0.5rem;color:var(--primary)">
          <span>Total a Pagar:</span><span>${formatMoney(finalTotalPEN)}</span>
        </div>
      </div>

      ${finalTotalPEN > 0 ? `
        <div class="form-group">
          <label>Método de Pago</label>
          <select class="form-control" id="chk-method">
            <option value="Tarjeta Visa / Mastercard" ${paymentMethod.includes('Tarjeta') ? 'selected' : ''}>💳 Tarjeta de Crédito / Débito (Activación inmediata)</option>
            <option value="Yape / Plin" ${paymentMethod === 'Yape / Plin' ? 'selected' : ''}>📱 Yape / Plin QR Empresarial</option>
            <option value="Transferencia Bancaria" ${paymentMethod.includes('Transferencia') ? 'selected' : ''}>🏦 Transferencia Bancaria BCP / Interbank</option>
          </select>
        </div>
      ` : ''}

      <button class="btn btn-primary btn-lg" id="btn-chk-confirm" style="width:100%">
        <i class="ti ti-lock-check"></i> ${finalTotalPEN === 0 ? 'Confirmar Matrícula Gratuita' : `Pagar ${formatMoney(finalTotalPEN)} y Acceder al Aula`}
      </button>
    `);

    const btnCoup = document.getElementById('btn-chk-coupon');
    if (btnCoup) {
      btnCoup.onclick = async () => {
        const code = document.getElementById('chk-coupon').value.trim().toUpperCase();
        if (!code) return;
        const r = await fetch(`/api/coupons/validate?code=${encodeURIComponent(code)}`);
        if (r.ok) {
          appliedCoupon = await r.json();
          const labelDesc = appliedCoupon.type === 'fixed' ? `-${formatMoney(appliedCoupon.value)}` : `-${appliedCoupon.value}%`;
          showToast(`Cupón ${appliedCoupon.code} (${labelDesc}) aplicado.`);
          renderCheckout();
        } else {
          const err = await r.json().catch(() => ({}));
          showToast(err.error || 'Cupón inválido.', 'error');
        }
      };
    }

    const selMethod = document.getElementById('chk-method');
    if (selMethod) selMethod.onchange = () => { paymentMethod = selMethod.value; };

    document.getElementById('btn-chk-confirm').onclick = async () => {
      try {
        const res = await apiAction('checkout.createOrder', {
          courseIds: targetIds,
          metodo: finalTotalPEN === 0 ? 'Acceso Gratuito / B2B' : paymentMethod,
          cupon: appliedCoupon ? `${appliedCoupon.code} (-${appliedCoupon.value}%)` : '-',
          couponCode: appliedCoupon ? appliedCoupon.code : null,
          subtotal: subtotalInCurr,
          igv: igvInCurr,
          total: finalInCurr,
          moneda: curr,
          autoApprove: true
        });
        targetIds.forEach(cid => removeFromCart(cid));
        openModal(`
          <div style="text-align:center;padding:1rem 0">
            <i class="ti ti-circle-check-filled" style="font-size:3.5rem;color:var(--primary)"></i>
            <h3 style="font-size:1.35rem;font-weight:900;margin:0.6rem 0 0.3rem">¡Matrícula Confirmada (${escapeHTML(res.order.id)})!</h3>
            <p style="color:var(--text-secondary);font-size:0.88rem;margin-bottom:1.25rem">Tus cursos ya están habilitados en <strong>Mis Cursos</strong> y tu comprobante está registrado en <strong>Mis Pedidos</strong>.</p>
            <div style="display:flex;gap:0.65rem;justify-content:center;flex-wrap:wrap">
              <button class="btn btn-secondary" id="btn-dl-order-pdf"><i class="ti ti-file-invoice"></i> Descargar Comprobante PDF</button>
              <button class="btn btn-primary" id="btn-go-my-courses"><i class="ti ti-school"></i> Ir a Mis Cursos</button>
            </div>
          </div>
        `);
        document.getElementById('btn-dl-order-pdf').onclick = () => generateOrderInvoicePDF(res.order);
        document.getElementById('btn-go-my-courses').onclick = () => {
          closeModal();
          navigateTo('my-courses');
        };
      } catch (_) {}
    };
  };

  renderCheckout();
}
