// EduForge V5 — Nivel 0: Portal Público Abierto, Detalle de Curso, Validador, Login/Registro & Checkout
import {
  appState, apiAction, navigateTo, formatMoney, getEffectiveCoursePrice,
  getCourseProgress, addToCart, removeFromCart, clearCart, openModal, closeModal, showToast
} from './state.js';
import { generateCertificatePDF, generateOrderInvoicePDF } from './pdf-generators.js';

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
  const f = appState.filters;

  const filtered = courses.filter(c => {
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

  root.innerHTML = `
    <div class="hero-banner">
      <div style="max-width:740px">
        <div style="font-size:0.76rem;color:#a7f3d0;font-weight:700;margin-bottom:0.4rem">Inicio / Cursos de Especialización</div>
        <h2 style="font-size:2rem;font-weight:900;margin-bottom:0.45rem">Catálogo de Cursos & Programas Corporativos</h2>
        <p style="color:rgba(255,255,255,0.84);font-size:0.95rem;margin-bottom:1.1rem">
          Formación especializada en Seguridad SSOMAC, Calidad ISO, Inocuidad y Medio Ambiente con acreditación institucional, convenio CIP y plataforma B2B multi-empresa.
        </p>
        <div style="display:flex;gap:0.65rem;flex-wrap:wrap">
          <span class="badge-pill" style="background:rgba(255,255,255,0.14);color:#fff"><i class="tabler-books"></i> ${courses.length} programas activos</span>
          <span class="badge-pill" style="background:rgba(255,255,255,0.14);color:#fff"><i class="tabler-category"></i> ${categories.length} áreas técnicas</span>
          <span class="badge-pill" style="background:rgba(163,230,53,0.22);color:#d9f99d"><i class="tabler-certificate"></i> Verificación QR + SHA-256</span>
        </div>
      </div>
    </div>

    <!-- 5-Filter Bar -->
    <div class="filter-bar">
      <div class="search-input-wrap">
        <i class="tabler-search"></i>
        <input type="text" class="form-control" id="cat-search-q" placeholder="Buscar por título, norma ISO, IPERC o descripción..." value="${f.q}">
      </div>
      <select class="form-control" id="cat-f-categoria" style="width:auto">
        <option value="ALL">Todas las Categorías</option>
        ${categories.map(cat => `<option value="${cat}" ${f.categoria === cat ? 'selected' : ''}>${cat}</option>`).join('')}
      </select>
      <select class="form-control" id="cat-f-nivel" style="width:auto">
        <option value="ALL">Todos los Niveles</option>
        ${['Básico', 'Intermedio', 'Especialización'].map(niv => `<option value="${niv}" ${f.nivel === niv ? 'selected' : ''}>${niv}</option>`).join('')}
      </select>
      <select class="form-control" id="cat-f-precio" style="width:auto">
        <option value="ALL" ${f.precio === 'ALL' ? 'selected' : ''}>Tipo / Precio</option>
        <option value="FREE" ${f.precio === 'FREE' ? 'selected' : ''}>Gratis</option>
        <option value="PAID" ${f.precio === 'PAID' ? 'selected' : ''}>De Pago</option>
      </select>
      <select class="form-control" id="cat-f-modalidad" style="width:auto">
        <option value="ALL">Cualquier Modalidad</option>
        ${['En Vivo', 'Asíncrono', 'Híbrido'].map(m => `<option value="${m}" ${f.modalidad === m ? 'selected' : ''}>${m}</option>`).join('')}
      </select>
      <select class="form-control" id="cat-f-sort" style="width:auto">
        <option value="recent" ${f.sort === 'recent' ? 'selected' : ''}>Recientes primero</option>
        <option value="price-asc" ${f.sort === 'price-asc' ? 'selected' : ''}>Menor precio</option>
        <option value="hours-desc" ${f.sort === 'hours-desc' ? 'selected' : ''}>Mayor carga horaria</option>
      </select>
    </div>

    <div style="margin-bottom:0.9rem;font-size:0.8rem;color:var(--text-muted);font-weight:700">
      Mostrando ${filtered.length} programa(s) disponible(s)
    </div>

    <div class="courses-grid">
      ${filtered.map(c => {
        const priceObj = getEffectiveCoursePrice(c);
        const prog = appState.user ? getCourseProgress(appState.user.email, c) : { enrolled: false };
        return `
          <article class="course-card">
            <div class="course-thumb" style="background-image:url('${c.miniatura}');cursor:pointer" data-open-detail="${c.id}">
              <div style="position:absolute;top:0.75rem;left:0.75rem;display:flex;gap:0.4rem">
                <span class="badge-pill ${c.modalidad === 'En Vivo' ? 'badge-live' : 'badge-async'}">${c.modalidad === 'En Vivo' ? '● Vivo' : c.modalidad}</span>
                ${c.ownerB2B ? `<span class="badge-pill" style="background:#0f172a;color:#fff">In-House</span>` : ''}
              </div>
              <div style="position:absolute;top:0.75rem;right:0.75rem">
                <span class="badge-pill badge-level">${c.nivel}</span>
              </div>
            </div>

            <div class="course-card-body">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap">
                <span class="course-cat-tag">${c.categoria}</span>
                ${c.acreditacionCIP ? `<span class="badge-pill badge-cip"><i class="tabler-award"></i> Convenio CIP</span>` : ''}
              </div>

              <h3 class="course-card-title" data-open-detail="${c.id}">${c.titulo}</h3>

              <div class="course-card-meta">
                <span><i class="tabler-user-check"></i> ${c.profesor.nombre} ${c.profesor.apellido}</span>
              </div>
              <div class="course-card-meta">
                <span><i class="tabler-calendar-event"></i> ${c.fechaInicio}</span>
                <span><i class="tabler-clock"></i> ${c.horas} horas</span>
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
                    ? `<button class="btn btn-sm btn-primary" data-enter-course="${c.id}"><i class="tabler-player-play"></i> Ir al Aula</button>`
                    : `
                      <button class="btn btn-sm btn-secondary" data-open-detail="${c.id}">Ver Detalle</button>
                      <button class="btn btn-sm btn-primary" data-buy-now="${c.id}"><i class="tabler-shopping-cart-plus"></i> Matricularme</button>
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

  const bindFilter = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => {
      appState.filters[key] = el.value;
      renderPublicCatalogView(root);
      if (id === 'cat-search-q') {
        const inputAgain = document.getElementById('cat-search-q');
        inputAgain.focus();
        inputAgain.setSelectionRange(inputAgain.value.length, inputAgain.value.length);
      }
    });
  };
  bindFilter('cat-search-q', 'q');
  bindFilter('cat-f-categoria', 'categoria');
  bindFilter('cat-f-nivel', 'nivel');
  bindFilter('cat-f-precio', 'precio');
  bindFilter('cat-f-modalidad', 'modalidad');
  bindFilter('cat-f-sort', 'sort');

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
}

export function renderCourseDetailView(root) {
  const course = (appState.db?.courses || []).find(c => c.id === appState.selectedCourseId) || appState.db.courses[0];
  if (!course) return;
  const priceObj = getEffectiveCoursePrice(course);
  const prog = appState.user ? getCourseProgress(appState.user.email, course) : { enrolled: false };
  const totalLessons = (course.modulos || []).reduce((s, m) => s + (m.lecciones?.length || 0), 0);
  const totalEvals = (course.modulos || []).filter(m => m.evaluacion).length;

  root.innerHTML = `
    <div style="margin-bottom:1rem">
      <button class="btn btn-sm btn-secondary" id="btn-back-catalog"><i class="tabler-arrow-left"></i> Volver al Catálogo</button>
    </div>

    <!-- Hero Course Detail (Matches Capture 1) -->
    <div class="hero-banner" style="padding:2rem">
      <div style="font-size:0.76rem;color:#a7f3d0;margin-bottom:0.85rem">
        Inicio / Cursos / ${course.categoria} / <strong>${course.titulo}</strong>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:1.75rem;align-items:center">
        <div style="border-radius:14px;overflow:hidden;box-shadow:var(--shadow-lg);aspect-ratio:16/10;background:url('${course.miniatura}') center/cover"></div>

        <div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.75rem">
            <span class="badge-pill" style="background:rgba(16,185,129,0.28);color:#a7f3d0">● Convocatoria ${course.convocatoria.toUpperCase()}</span>
            <span class="badge-pill" style="background:rgba(255,255,255,0.14);color:#fff">${course.modalidad}</span>
            ${course.acreditacionCIP ? `<span class="badge-pill" style="background:#dc2626;color:#fff">Acreditación CIP</span>` : ''}
          </div>
          <h2 style="font-size:1.75rem;font-weight:900;line-height:1.22;margin-bottom:1rem">${course.titulo}</h2>

          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:0.75rem;margin-bottom:1.25rem">
            <div style="background:rgba(255,255,255,0.08);padding:0.7rem 0.9rem;border-radius:10px;border:1px solid rgba(255,255,255,0.12)">
              <div style="font-size:0.66rem;color:#a7f3d0;font-weight:700">INICIO</div>
              <div style="font-weight:800;font-size:0.9rem">${course.fechaInicio}</div>
            </div>
            <div style="background:rgba(255,255,255,0.08);padding:0.7rem 0.9rem;border-radius:10px;border:1px solid rgba(255,255,255,0.12)">
              <div style="font-size:0.66rem;color:#a7f3d0;font-weight:700">FIN</div>
              <div style="font-weight:800;font-size:0.9rem">${course.fechaFin}</div>
            </div>
            <div style="background:rgba(255,255,255,0.08);padding:0.7rem 0.9rem;border-radius:10px;border:1px solid rgba(255,255,255,0.12)">
              <div style="font-size:0.66rem;color:#a7f3d0;font-weight:700">CERTIFICACIÓN</div>
              <div style="font-weight:800;font-size:0.9rem">${course.horas} Horas</div>
            </div>
          </div>

          <div style="display:flex;gap:0.75rem;flex-wrap:wrap">
            ${prog.enrolled
              ? `<button class="btn btn-lg btn-lime" id="btn-detail-enter"><i class="tabler-player-play"></i> Continuar en el Aula Virtual (${prog.pct}%)</button>`
              : `
                <button class="btn btn-lg btn-lime" id="btn-detail-enroll"><i class="tabler-bolt"></i> Matricularme Ahora (${priceObj.label})</button>
                <button class="btn btn-lg btn-secondary" id="btn-detail-cart" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.25)"><i class="tabler-shopping-cart"></i> Añadir al Carrito</button>
              `
            }
            ${course.brochure && course.brochure !== '#' ? `<a href="${course.brochure}" target="_blank" class="btn btn-lg btn-secondary" style="background:transparent;color:#fff;border-color:rgba(255,255,255,0.25)"><i class="tabler-file-type-pdf"></i> Brochure PDF</a>` : ''}
          </div>
        </div>
      </div>

      <!-- 4 Benefit Highlights -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0.85rem;margin-top:1.65rem">
        <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:0.95rem;text-align:center">
          <i class="tabler-video" style="font-size:1.4rem;color:#a3e635"></i>
          <div style="font-weight:800;font-size:0.85rem;margin-top:0.25rem">Clases en Vivo & HD</div>
          <div style="font-size:0.74rem;color:rgba(255,255,255,0.72)">Sesiones Zoom + Grabaciones 24/7</div>
        </div>
        <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:0.95rem;text-align:center">
          <i class="tabler-headset" style="font-size:1.4rem;color:#a3e635"></i>
          <div style="font-weight:800;font-size:0.85rem;margin-top:0.25rem">Seguimiento Académico</div>
          <div style="font-size:0.74rem;color:rgba(255,255,255,0.72)">Grupo WhatsApp + Asesor directo</div>
        </div>
        <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:0.95rem;text-align:center">
          <i class="tabler-clipboard-check" style="font-size:1.4rem;color:#a3e635"></i>
          <div style="font-weight:800;font-size:0.85rem;margin-top:0.25rem">${totalEvals} Evaluaciones Prácticas</div>
          <div style="font-size:0.74rem;color:rgba(255,255,255,0.72)">Calificación inmediata en línea</div>
        </div>
        <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:0.95rem;text-align:center">
          <i class="tabler-certificate" style="font-size:1.4rem;color:#a3e635"></i>
          <div style="font-weight:800;font-size:0.85rem;margin-top:0.25rem">Certificado Verificable</div>
          <div style="font-size:0.74rem;color:rgba(255,255,255,0.72)">Código DNI + Firma CIP + SHA-256</div>
        </div>
      </div>
    </div>

    <!-- Course Details & Syllabus -->
    <div style="display:grid;grid-template-columns:2fr 1fr;gap:1.4rem;align-items:start">
      <div class="card">
        <h3 class="card-title" style="margin-bottom:0.75rem"><i class="tabler-info-circle"></i> Acerca del Programa</h3>
        <p style="color:var(--text-secondary);margin-bottom:1.5rem;line-height:1.7">${course.descripcion}</p>

        <h3 class="card-title" style="margin-bottom:0.9rem"><i class="tabler-list-Details"></i> Plan de Estudios (${course.modulos.length} Semanas • ${totalLessons} Clases)</h3>
        ${course.modulos.map(m => `
          <div class="week-box">
            <div class="week-header">
              <span>${m.titulo}</span>
              <span style="color:var(--primary);font-size:0.72rem">${(m.lecciones || []).length} lecciones ${m.evaluacion ? '+ 1 Evaluación' : ''}</span>
            </div>
            ${(m.lecciones || []).map(l => `
              <div class="week-item" style="cursor:default">
                <i class="${l.esEnVivo ? 'tabler-brand-zoom' : 'tabler-player-play'}" style="color:var(--primary);margin-top:2px"></i>
                <div style="flex:1">
                  <div style="font-weight:700">${l.titulo}</div>
                  <div style="font-size:0.74rem;color:var(--text-muted)">${l.duracion || '2h 00m'} • ${(l.recursos || []).length} material(es) descargable(s)</div>
                </div>
              </div>
            `).join('')}
            ${m.evaluacion ? `
              <div class="week-item" style="cursor:default;background:var(--bg-subtle)">
                <i class="tabler-clipboard-check" style="color:var(--warning);margin-top:2px"></i>
                <div>
                  <div style="font-weight:700">${m.evaluacion.titulo}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">Plazo: ${m.evaluacion.apertura} — ${m.evaluacion.cierre}</div>
                </div>
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>

      <div class="card">
        <div style="background:var(--primary-soft);border:1px solid rgba(5,150,105,0.25);padding:1.1rem;border-radius:12px;text-align:center;margin-bottom:1.1rem">
          <div style="font-size:0.72rem;font-weight:800;text-transform:uppercase;color:var(--primary)">Inversión del Programa</div>
          <div style="font-size:1.9rem;font-weight:900;color:var(--primary);font-family:'Outfit',sans-serif">${priceObj.label}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">Incluye acceso completo, materiales editables y derecho a evaluación</div>
        </div>

        <h4 style="font-size:0.88rem;font-weight:800;margin-bottom:0.65rem">Docente Especialista</h4>
        <div style="display:flex;align-items:center;gap:0.75rem;padding:0.75rem;background:var(--bg-subtle);border-radius:10px;margin-bottom:1.1rem">
          <div class="avatar-circle">${course.profesor.avatar}</div>
          <div>
            <div style="font-weight:800;font-size:0.88rem">${course.profesor.nombre} ${course.profesor.apellido}</div>
            <div style="font-size:0.74rem;color:var(--text-muted)">${course.profesor.especialidad || 'Especialista Senior'}</div>
          </div>
        </div>

        <div style="font-size:0.82rem;color:var(--text-secondary);display:flex;flex-direction:column;gap:0.5rem">
          <div><i class="tabler-check" style="color:var(--primary)"></i> ${course.horas} horas académicas acreditadas</div>
          <div><i class="tabler-check" style="color:var(--primary)"></i> Matrices y plantillas Excel/Word descargables</div>
          <div><i class="tabler-check" style="color:var(--primary)"></i> Certificado con código único DNI + Verificación QR</div>
          <div><i class="tabler-check" style="color:var(--primary)"></i> Disponible también para licencias corporativas B2B</div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-back-catalog').onclick = () => navigateTo('public-catalog');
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
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:2rem;align-items:center">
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
            <button class="btn btn-lg btn-secondary" id="btn-about-demo" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.25)">Probar Cuentas Empresa / Master</button>
          </div>
        </div>
      </div>
    </div>

    <div class="form-grid-2" style="margin-bottom:1.75rem">
      <div class="card">
        <span class="badge-pill badge-ok" style="margin-bottom:0.6rem"><i class="tabler-target-arrow"></i> Nuestra Misión</span>
        <h3 style="font-size:1.18rem;font-weight:800;margin-bottom:0.5rem">Formación aplicable en campo desde el primer día</h3>
        <p style="color:var(--text-secondary)">Brindar capacitación profesional rigurosa, accesible y orientada al sector industrial, minero y empresarial, desarrollando competencias reales que previenen riesgos y elevan la productividad.</p>
      </div>
      <div class="card">
        <span class="badge-pill badge-info" style="margin-bottom:0.6rem"><i class="tabler-telescope"></i> Nuestra Visión</span>
        <h3 style="font-size:1.18rem;font-weight:800;margin-bottom:0.5rem">Liderazgo EdTech Corporativo en Latinoamérica</h3>
        <p style="color:var(--text-secondary)">Ser el ecosistema SaaS de referencia para universidades corporativas, institutos técnicos y contratistas mineros, reconocido por la trazabilidad criptográfica de sus certificaciones.</p>
      </div>
    </div>

    <h3 style="font-size:1.3rem;font-weight:900;margin-bottom:1rem;text-align:center">Planes Corporativos Habilitados por el Administrador Master</h3>
    <div class="form-grid-3">
      ${plans.map(p => `
        <div class="card" style="display:flex;flex-direction:column;gap:0.75rem">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h4 style="font-size:1.1rem;font-weight:800">${p.nombre}</h4>
            <span class="badge-pill badge-ok">Hasta ${p.maxClientsDefault} clientes</span>
          </div>
          <div style="font-size:1.75rem;font-weight:900;color:var(--primary);font-family:'Outfit',sans-serif">${formatMoney(p.precioMensual)} <span style="font-size:0.75rem;color:var(--text-muted);font-weight:600">/ mes</span></div>
          <p style="font-size:0.83rem;color:var(--text-secondary)">${p.descripcion}</p>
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
  const sampleCodes = Object.keys(appState.db?.certificates || {}).slice(0, 3);
  root.innerHTML = `
    <div class="hero-banner" style="max-width:780px;margin:1rem auto 1.5rem;text-align:center;padding:2.6rem 2rem">
      <div style="width:54px;height:54px;border-radius:14px;background:rgba(163,230,53,0.2);color:#a3e635;display:inline-flex;align-items:center;justify-content:center;font-size:1.7rem;margin-bottom:0.85rem">
        <i class="tabler-shield-check"></i>
      </div>
      <h2 style="font-size:1.75rem;font-weight:900;margin-bottom:0.4rem">Verificar Autenticidad de Certificado</h2>
      <p style="color:rgba(255,255,255,0.82);max-width:520px;margin:0 auto 1.35rem;font-size:0.9rem">
        Ingresa el código único ubicado en el certificado para comprobar en tiempo real su vigencia oficial, horas académicas, DNI del titular y huella SHA-256.
      </p>

      <div style="display:flex;gap:0.55rem;max-width:540px;margin:0 auto">
        <input type="text" class="form-control" id="val-code-input" placeholder="Ej: JL-01SSO-20260827-72458910-01-CIP" style="font-family:monospace">
        <button class="btn btn-lime" id="btn-val-search"><i class="tabler-search"></i> Verificar</button>
      </div>

      ${sampleCodes.length > 0 ? `
        <div style="margin-top:1rem;font-size:0.75rem;color:rgba(255,255,255,0.75)">
          Códigos reales de prueba (clic para validar):
          <div style="display:flex;gap:0.45rem;justify-content:center;flex-wrap:wrap;margin-top:0.4rem">
            ${sampleCodes.map(code => `<button class="btn btn-sm" data-sample-code="${code}" style="background:rgba(255,255,255,0.12);color:#fff;font-family:monospace;font-size:0.7rem">${code}</button>`).join('')}
          </div>
        </div>
      ` : ''}
    </div>

    <div id="val-result-box" style="max-width:780px;margin:0 auto"></div>
  `;

  const runSearch = async (codeRaw) => {
    const code = (codeRaw || document.getElementById('val-code-input').value || '').trim().toUpperCase();
    if (!code) return;
    document.getElementById('val-code-input').value = code;
    const res = await fetch(`/api/certificates/validate?code=${encodeURIComponent(code)}`);
    const box = document.getElementById('val-result-box');

    if (!res.ok) {
      box.innerHTML = `
        <div class="card" style="border-left:4px solid var(--danger)">
          <h3 style="color:var(--danger);font-size:1.05rem;font-weight:800"><i class="tabler-circle-x"></i> Certificado No Encontrado</h3>
          <p style="color:var(--text-secondary);font-size:0.86rem;margin-top:0.25rem">El código <code>${code}</code> no consta en el registro oficial de EduForge. Verifica los caracteres e inténtalo nuevamente.</p>
        </div>
      `;
      return;
    }

    const cert = await res.json();
    const isRevoked = cert.estado === 'revocado';
    box.innerHTML = `
      <div class="card" style="border-left:5px solid ${isRevoked ? 'var(--danger)' : 'var(--primary)'}">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;margin-bottom:1rem">
          <div>
            <span class="badge-pill ${isRevoked ? 'badge-err' : 'badge-ok'}">
              ${isRevoked ? '⚠ CERTIFICADO REVOCADO POR MASTER' : '✓ CERTIFICADO OFICIAL AUTÉNTICO Y VIGENTE'}
            </span>
            <h3 style="font-size:1.2rem;font-weight:900;margin-top:0.45rem">${cert.estudiante}</h3>
          </div>
          ${!isRevoked ? `<button class="btn btn-primary btn-sm" id="btn-val-dl"><i class="tabler-download"></i> Descargar Original PDF</button>` : ''}
        </div>

        <div class="form-grid-3" style="background:var(--bg-subtle);padding:1rem;border-radius:10px;margin-bottom:0.9rem">
          <div><div style="font-size:0.7rem;color:var(--text-muted);font-weight:700">PROGRAMA</div><div style="font-weight:800;font-size:0.85rem">${cert.curso}</div></div>
          <div><div style="font-size:0.7rem;color:var(--text-muted);font-weight:700">DOCUMENTO (DNI) / NOTA</div><div style="font-weight:800;font-size:0.85rem">DNI ${cert.dni || '-'} • Nota: ${cert.nota}/20</div></div>
          <div><div style="font-size:0.7rem;color:var(--text-muted);font-weight:700">HORAS & EMISIÓN</div><div style="font-weight:800;font-size:0.85rem">${cert.horas || 150} horas • ${cert.fecha}</div></div>
        </div>

        <div style="font-size:0.78rem;color:var(--text-secondary);margin-bottom:0.6rem">
          <strong>Acreditación:</strong> ${cert.acreditacion}
        </div>
        <div style="font-family:monospace;font-size:0.72rem;background:var(--bg-page);padding:0.6rem;border-radius:8px;border:1px solid var(--border);word-break:break-all">
          ${cert.hash}
        </div>
      </div>
    `;
    const btnDl = document.getElementById('btn-val-dl');
    if (btnDl) btnDl.onclick = () => generateCertificatePDF(cert);
  };

  document.getElementById('btn-val-search').onclick = () => runSearch();
  document.getElementById('val-code-input').addEventListener('keypress', e => { if (e.key === 'Enter') runSearch(); });
  root.querySelectorAll('[data-sample-code]').forEach(btn => {
    btn.onclick = () => runSearch(btn.getAttribute('data-sample-code'));
  });
}

/* ==========================================================================
   FLOATING LOGIN / REGISTER MODAL (Matches Capture 1 + 3-Tier Quick Demo)
   ========================================================================== */
export function openAuthModal(initialMode = 'login', notice = '') {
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
        <p style="font-size:0.82rem;color:var(--text-muted)">${notice || 'Ingresa tus credenciales o selecciona un perfil demostrativo en 1 clic'}</p>
      </div>

      ${mode === 'login' ? `
        <div class="form-group">
          <label>Correo electrónico</label>
          <input type="email" class="form-control" id="auth-email" placeholder="correo@ejemplo.com" value="cesar.nieto.ore@gmail.com">
        </div>
        <div class="form-group">
          <label>Contraseña</label>
          <div style="position:relative">
            <input type="password" class="form-control" id="auth-pass" placeholder="••••••••" value="master2026">
            <button type="button" id="btn-toggle-eye" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);border:none;background:none;color:var(--text-muted);cursor:pointer"><i class="tabler-eye"></i></button>
          </div>
        </div>
        <button class="btn btn-primary" id="btn-do-login" style="width:100%;padding:0.75rem"><i class="tabler-login"></i> Iniciar Sesión</button>

        <div style="margin:1rem 0;text-align:center;font-size:0.75rem;color:var(--text-muted);font-weight:700">— ACCESO RÁPIDO POR NIVEL DE CUENTA —</div>

        <div style="display:flex;flex-direction:column;gap:0.45rem;background:var(--bg-subtle);padding:0.85rem;border-radius:12px;border:1px solid var(--border)">
          <button class="btn btn-sm btn-secondary" data-quick-login="cesar.nieto.ore@gmail.com" style="justify-content:space-between">
            <span><i class="tabler-crown" style="color:#d97706"></i> <strong>1. Admin Master:</strong> cesar.nieto.ore@gmail.com</span>
            <span class="badge-pill badge-warn">Master</span>
          </button>
          <button class="btn btn-sm btn-secondary" data-quick-login="empresa@volcan.pe" style="justify-content:space-between">
            <span><i class="tabler-building-Skyscraper" style="color:var(--primary)"></i> <strong>2. Empresa Volcan:</strong> empresa@volcan.pe</span>
            <span class="badge-pill badge-ok">2/50 Cupos</span>
          </button>
          <button class="btn btn-sm btn-secondary" data-quick-login="empresa@aesa.pe" style="justify-content:space-between">
            <span><i class="tabler-building" style="color:#0284c7"></i> <strong>2. Empresa AESA (Tope):</strong> empresa@aesa.pe</span>
            <span class="badge-pill badge-err">2/2 Tope</span>
          </button>
          <button class="btn btn-sm btn-secondary" data-quick-login="instructor@volcan.pe" style="justify-content:space-between">
            <span><i class="tabler-chalkboard" style="color:#6366f1"></i> <strong>Colaborador Docente:</strong> instructor@volcan.pe</span>
            <span class="badge-pill badge-info">Loader</span>
          </button>
          <button class="btn btn-sm btn-secondary" data-quick-login="estudiante@demo.pe" style="justify-content:space-between">
            <span><i class="tabler-school" style="color:var(--primary)"></i> <strong>3. Cliente / Estudiante:</strong> estudiante@demo.pe</span>
            <span class="badge-pill badge-ok">B2C</span>
          </button>
          <button class="btn btn-sm btn-secondary" data-quick-login="cliente@volcan.pe" style="justify-content:space-between">
            <span><i class="tabler-helmet" style="color:var(--primary)"></i> <strong>3. Trabajador Volcan:</strong> cliente@volcan.pe</span>
            <span class="badge-pill badge-ok">B2B</span>
          </button>
        </div>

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
        <div class="form-group"><label>Contraseña *</label><input type="password" class="form-control" id="reg-pass" placeholder="Mínimo 6 caracteres"></div>
        <button class="btn btn-primary" id="btn-do-register" style="width:100%;padding:0.75rem"><i class="tabler-user-plus"></i> Crear Cuenta e Ingresar</button>
        <div style="text-align:center;margin-top:0.9rem;font-size:0.82rem">
          ¿Ya tienes cuenta? <a href="#" id="link-go-login" style="color:var(--primary);font-weight:800">Iniciar Sesión</a>
        </div>
      `}
    `);

    if (mode === 'login') {
      const passInput = document.getElementById('auth-pass');
      document.getElementById('btn-toggle-eye').onclick = () => {
        passInput.type = passInput.type === 'password' ? 'text' : 'password';
      };
      const execLogin = async (emailVal) => {
        const res = await apiAction('auth.login', { email: emailVal });
        closeModal();
        showToast(`Bienvenido(a), ${res.user.nombre}`);
        routeAfterLogin(res.user);
      };
      document.getElementById('btn-do-login').onclick = () => execLogin(document.getElementById('auth-email').value);
      document.querySelectorAll('[data-quick-login]').forEach(b => {
        b.onclick = () => execLogin(b.getAttribute('data-quick-login'));
      });
      document.getElementById('link-go-register').onclick = (e) => { e.preventDefault(); renderModalContent('register'); };
    } else {
      document.getElementById('btn-do-register').onclick = async () => {
        const res = await apiAction('auth.register', {
          nombre: document.getElementById('reg-nombre').value,
          apellido: document.getElementById('reg-apellido').value,
          dni: document.getElementById('reg-dni').value,
          celular: document.getElementById('reg-cel').value,
          email: document.getElementById('reg-email').value,
          password: document.getElementById('reg-pass').value
        });
        closeModal();
        showToast('Cuenta creada exitosamente.');
        routeAfterLogin(res.user);
      };
      document.getElementById('link-go-login').onclick = (e) => { e.preventDefault(); renderModalContent('login'); };
    }
  };

  renderModalContent(initialMode);
}

export function routeAfterLogin(user) {
  if (appState.cart.length > 0 && user.rol === 'estudiante') {
    navigateTo('student-dashboard');
    openCheckoutModal([...appState.cart]);
    return;
  }
  if (user.rol === 'master') navigateTo('master-console', { masterTab: 'dashboard' });
  else if (user.rol === 'empresa') navigateTo('company-portal', { companyTab: 'overview' });
  else if (user.rol === 'colaborador') navigateTo('company-portal', { companyTab: 'courses' });
  else navigateTo('student-dashboard');
}

/* ==========================================================================
   CHECKOUT & MULTI-PAYMENT MODAL (Tarjeta, Yape/Plin, Transferencia + IGV + Cupones)
   ========================================================================== */
export function openCheckoutModal(courseIds = null) {
  const targetIds = courseIds || [...appState.cart];
  if (!targetIds.length) {
    showToast('Tu carrito está vacío.', 'error');
    return;
  }
  if (!appState.user) {
    openAuthModal('login', 'Inicia sesión o regístrate para completar tu compra.');
    return;
  }

  let appliedCoupon = null;
  let paymentMethod = 'Tarjeta Visa / Mastercard';
  const settings = appState.db.settings;

  const renderCheckout = () => {
    const items = appState.db.courses.filter(c => targetIds.includes(c.id));
    const cyberDisc = settings.globalDiscount || 0;
    const baseSum = items.reduce((s, c) => {
      const p = getEffectiveCoursePrice(c);
      return s + (p.isB2BIncluded ? 0 : Number(c.precio) || 0);
    }, 0);

    const totalDiscPct = Math.min(100, cyberDisc + (appliedCoupon ? appliedCoupon.value : 0));
    const finalTotal = baseSum * (1 - totalDiscPct / 100);
    const subtotal = settings.enableTax && finalTotal > 0 ? finalTotal / (1 + settings.taxRate / 100) : finalTotal;
    const igv = finalTotal - subtotal;

    openModal(`
      <h3 style="font-size:1.25rem;font-weight:900;margin-bottom:0.35rem"><i class="tabler-shopping-bag-check"></i> Resumen de Matrícula y Pago</h3>
      <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:1rem">Titular del certificado: <strong>${appState.user.nombre} ${appState.user.apellido}</strong> (DNI: ${appState.user.dni || 'Pendiente en Mi Perfil'})</p>

      <div style="display:flex;flex-direction:column;gap:0.45rem;margin-bottom:1rem">
        ${items.map(c => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.8rem;background:var(--bg-subtle);border-radius:8px;font-size:0.84rem">
            <span style="font-weight:700">${c.titulo}</span>
            <span style="font-weight:800;color:var(--primary)">${getEffectiveCoursePrice(c).label}</span>
          </div>
        `).join('')}
      </div>

      ${baseSum > 0 ? `
        <div style="display:flex;gap:0.5rem;margin-bottom:1rem">
          <input type="text" class="form-control" id="chk-coupon" placeholder="Código de cupón (Ej: IPG50, CYBER25, IPGFREE)" value="${appliedCoupon ? appliedCoupon.code : ''}" style="text-transform:uppercase">
          <button class="btn btn-secondary" id="btn-chk-coupon">Aplicar</button>
        </div>
      ` : ''}

      <div style="background:var(--bg-page);border:1px solid var(--border);padding:0.95rem;border-radius:10px;margin-bottom:1rem;font-size:0.84rem;display:flex;flex-direction:column;gap:0.35rem">
        <div style="display:flex;justify-content:space-between"><span>Importe Lista:</span><span>${formatMoney(baseSum)}</span></div>
        ${totalDiscPct > 0 ? `<div style="display:flex;justify-content:space-between;color:var(--danger);font-weight:700"><span>Descuento Total (${totalDiscPct}%):</span><span>- ${formatMoney(baseSum - finalTotal)}</span></div>` : ''}
        ${settings.enableTax ? `
          <div style="display:flex;justify-content:space-between;color:var(--text-muted)"><span>Subtotal Neto:</span><span>${formatMoney(subtotal)}</span></div>
          <div style="display:flex;justify-content:space-between;color:var(--text-muted)"><span>IGV (${settings.taxRate}%):</span><span>${formatMoney(igv)}</span></div>
        ` : ''}
        <div style="display:flex;justify-content:space-between;font-size:1.08rem;font-weight:900;border-top:1px solid var(--border);padding-top:0.5rem;color:var(--primary)">
          <span>Total a Pagar:</span><span>${formatMoney(finalTotal)}</span>
        </div>
      </div>

      ${finalTotal > 0 ? `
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
        <i class="tabler-lock-check"></i> ${finalTotal === 0 ? 'Confirmar Matrícula Gratuita' : `Pagar ${formatMoney(finalTotal)} y Acceder al Aula`}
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
          showToast(`Cupón ${appliedCoupon.code} (-${appliedCoupon.value}%) aplicado.`);
          renderCheckout();
        } else {
          showToast('Cupón inválido.', 'error');
        }
      };
    }

    const selMethod = document.getElementById('chk-method');
    if (selMethod) selMethod.onchange = () => { paymentMethod = selMethod.value; };

    document.getElementById('btn-chk-confirm').onclick = async () => {
      const res = await apiAction('checkout.createOrder', {
        courseIds: targetIds,
        metodo: finalTotal === 0 ? 'Acceso Gratuito / B2B' : paymentMethod,
        cupon: appliedCoupon ? `${appliedCoupon.code} (-${appliedCoupon.value}%)` : '-',
        subtotal,
        igv,
        total: finalTotal,
        moneda: settings.currency,
        autoApprove: true
      });
      clearCart();
      openModal(`
        <div style="text-align:center;padding:1rem 0">
          <i class="tabler-circle-check-filled" style="font-size:3.5rem;color:var(--primary)"></i>
          <h3 style="font-size:1.35rem;font-weight:900;margin:0.6rem 0 0.3rem">¡Matrícula Confirmada (${res.order.id})!</h3>
          <p style="color:var(--text-secondary);font-size:0.88rem;margin-bottom:1.25rem">Tus cursos ya están habilitados en <strong>Mis Cursos</strong> y tu comprobante está registrado en <strong>Mis Pedidos</strong>.</p>
          <div style="display:flex;gap:0.65rem;justify-content:center;flex-wrap:wrap">
            <button class="btn btn-secondary" id="btn-dl-order-pdf"><i class="tabler-file-invoice"></i> Descargar Comprobante PDF</button>
            <button class="btn btn-primary" id="btn-go-my-courses"><i class="tabler-school"></i> Ir a Mis Cursos</button>
          </div>
        </div>
      `);
      document.getElementById('btn-dl-order-pdf').onclick = () => generateOrderInvoicePDF(res.order);
      document.getElementById('btn-go-my-courses').onclick = () => {
        closeModal();
        navigateTo('my-courses');
      };
    };
  };

  renderCheckout();
}
