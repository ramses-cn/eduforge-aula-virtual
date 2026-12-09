// EduForge Enterprise V8 — Shared Reactive State, Security/URL Helpers, API Dispatcher & Modals

function loadSafeStorage(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveSafeStorage(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch (err) {
    console.warn('No se pudo guardar en localStorage:', err);
  }
}

export const appState = {
  mode: 'disk',
  realUser: null,
  user: null,
  impersonating: false,
  db: null,
  view: 'public-catalog',
  selectedCourseId: 'c-ssomac',
  activeLessonId: null,
  activeEvalId: null,
  classroomTab: 'about',
  masterTab: 'dashboard',
  companyTab: 'overview',
  collapsedModules: {},
  cart: loadSafeCart(),
  theme: loadSafeStorage('eduforge_v5_theme', 'light'),
  filters: {
    q: '',
    categoria: 'ALL',
    nivel: 'ALL',
    modalidad: 'ALL',
    precio: 'ALL',
    sort: 'recent'
  },
  orderFilter: 'ALL',
  certQuery: '',
  myCertQuery: '',
  masterUserQuery: ''
};

function loadSafeCart() {
  try {
    const parsed = JSON.parse(loadSafeStorage('eduforge_v5_cart', '[]'));
    return Array.isArray(parsed) ? parsed.filter(x => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function escapeHTML(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SAFE_EMBED_PREFIXES = [
  'https://www.youtube.com/embed/',
  'https://www.youtube-nocookie.com/embed/',
  'https://player.vimeo.com/video/',
  'https://www.loom.com/embed/'
];

const SAFE_DATA_MIME_PREFIXES = [
  'data:application/pdf;',
  'data:image/png;',
  'data:image/jpeg;',
  'data:image/webp;',
  'data:text/csv;',
  'data:text/plain;',
  'data:application/vnd.openxmlformats-officedocument.',
  'data:application/vnd.ms-excel;',
  'data:application/msword;'
];

export function sanitizeUrl(raw, { allowData = false, embedOnly = false } = {}) {
  const s = String(raw || '').trim();
  if (!s || s === '#') return '';
  const lower = s.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html') || lower.startsWith('data:image/svg+xml')) {
    return '';
  }

  if (embedOnly) {
    let normalized = s;
    const ytWatch = s.match(/^https?:\/\/(?:www\.)?youtube\.com\/watch\?(?:.*&)?v=([A-Za-z0-9_-]{6,})/i);
    const ytShort = s.match(/^https?:\/\/youtu\.be\/([A-Za-z0-9_-]{6,})/i);
    const vimeo = s.match(/^https?:\/\/(?:www\.)?vimeo\.com\/(\d+)/i);
    if (ytWatch) normalized = `https://www.youtube.com/embed/${ytWatch[1]}`;
    else if (ytShort) normalized = `https://www.youtube.com/embed/${ytShort[1]}`;
    else if (vimeo) normalized = `https://player.vimeo.com/video/${vimeo[1]}`;
    return SAFE_EMBED_PREFIXES.some(pref => normalized.startsWith(pref)) ? normalized : '';
  }

  if (lower.startsWith('data:')) {
    if (!allowData) return '';
    return SAFE_DATA_MIME_PREFIXES.some(pref => lower.startsWith(pref)) ? s : '';
  }

  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return s;
  }
  return '';
}

export async function copyShareLink(relativeOrAbs, label = 'Enlace') {
  try {
    const abs = relativeOrAbs.startsWith('http')
      ? relativeOrAbs
      : new URL(relativeOrAbs, `${window.location.origin}${window.location.pathname}`).href;
    await navigator.clipboard.writeText(abs);
    showToast(`${label} copiado al portapapeles.`);
  } catch {
    showToast('No se pudo copiar automáticamente.', 'error');
  }
}

export function hasAIAccess(user = appState.user, db = appState.db) {
  if (!user) return false;
  if (user.rol === 'master') return true;
  if (user.aiEnabled !== undefined) return Boolean(user.aiEnabled);
  if (user.habilitarIA === true) return true;
  if (user.b2bId) return Boolean(db?.b2b?.[user.b2bId]?.habilitarIA === true);
  return Boolean(db?.settings?.llm?.enableAIForB2C === true);
}

export function getCurrencyFactor(curr) {
  if (curr === 'USD') return 0.27;
  if (curr === 'EUR') return 0.25;
  return 1;
}

let renderCallback = null;
let chromeCallback = null;
export function onStateChange(fn, chromeFn = null) {
  renderCallback = fn;
  chromeCallback = chromeFn;
}

let onLeaveViewHook = null;
export function registerViewLeaveHook(fn) {
  onLeaveViewHook = fn;
}

export function syncHashFromState() {
  try {
    const parts = [appState.view];
    if (appState.view === 'classroom' || appState.view === 'course-detail') {
      if (appState.selectedCourseId) parts.push(encodeURIComponent(appState.selectedCourseId));
      if (appState.view === 'classroom' && appState.activeLessonId) parts.push(encodeURIComponent(appState.activeLessonId));
    } else if (appState.view === 'master-console' && appState.masterTab) {
      parts.push(encodeURIComponent(appState.masterTab));
    } else if (appState.view === 'company-portal' && appState.companyTab) {
      parts.push(encodeURIComponent(appState.companyTab));
    }
    const nextHash = `#/${parts.join('/')}`;
    if (window.location.hash !== nextHash) {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  } catch {}
}

export function parseHashToRoute() {
  try {
    const h = (window.location.hash || '').replace(/^#\/?/, '');
    if (!h) return null;
    const segs = h.split('/').filter(Boolean).map(s => decodeURIComponent(s));
    if (!segs.length) return null;
    const [view, a, b] = segs;
    const validViews = new Set([
      'public-catalog', 'course-detail', 'about', 'validator',
      'student-dashboard', 'my-courses', 'classroom', 'my-orders', 'my-certificates', 'my-profile',
      'company-portal', 'master-console'
    ]);
    if (!validViews.has(view)) return null;
    const res = { view };
    if (view === 'classroom' || view === 'course-detail') {
      if (a) res.selectedCourseId = a;
      if (view === 'classroom' && b) res.activeLessonId = b;
    } else if (view === 'master-console' && a) {
      res.masterTab = a;
    } else if (view === 'company-portal' && a) {
      res.companyTab = a;
    }
    return res;
  } catch {
    return null;
  }
}

export async function refreshBootstrap() {
  const res = await fetch('/api/bootstrap');
  if (!res.ok) throw new Error(`HTTP ${res.status} al cargar /api/bootstrap`);
  const data = await res.json();
  appState.mode = data.mode;
  appState.realUser = data.realUser;
  appState.user = data.user;
  appState.impersonating = data.impersonating;
  appState.db = data.db;
  applyBrandingAndTheme();
  return data;
}

export async function apiAction(type, payload = {}) {
  let res;
  let data = {};
  try {
    res = await fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, payload })
    });
    const text = await res.text();
    try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
  } catch (netErr) {
    showToast('Error de conexión al procesar la solicitud.', 'error');
    throw netErr;
  }
  if (!res.ok) {
    showToast(data.error || 'Ocurrió un error al procesar la solicitud.', 'error');
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  await refreshBootstrap();
  if (chromeCallback) chromeCallback();
  return data;
}

export function navigateTo(view, extra = {}) {
  if (onLeaveViewHook) {
    try { onLeaveViewHook(appState.view, view); } catch {}
  }
  Object.assign(appState, extra);
  appState.view = view;
  const sb = document.getElementById('app-sidebar');
  if (sb) sb.classList.remove('mobile-open');
  const mb = document.getElementById('mobile-backdrop');
  if (mb) mb.classList.remove('open');
  document.body.classList.remove('sidebar-scroll-lock');
  syncHashFromState();
  if (renderCallback) renderCallback();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function applyBrandingAndTheme() {
  if (appState.theme === 'dark') {
    document.documentElement.classList.add('dark-theme');
  } else {
    document.documentElement.classList.remove('dark-theme');
  }

  const rootStyle = document.documentElement.style;
  const b2b = appState.user && appState.user.b2b;
  if (b2b && b2b.habilitarWhiteLabel && b2b.themeColor) {
    rootStyle.setProperty('--primary', b2b.themeColor);
    rootStyle.setProperty('--primary-dark', b2b.themeColor);
    if (b2b.secondaryColor) rootStyle.setProperty('--secondary', b2b.secondaryColor);
  } else {
    rootStyle.removeProperty('--primary');
    rootStyle.removeProperty('--primary-dark');
    rootStyle.removeProperty('--secondary');
  }
}

export function toggleTheme() {
  appState.theme = appState.theme === 'light' ? 'dark' : 'light';
  saveSafeStorage('eduforge_v5_theme', appState.theme);
  applyBrandingAndTheme();
  if (renderCallback) renderCallback();
}

export function formatMoney(amount, alreadyInCurrency = null) {
  const settings = (appState.db && appState.db.settings) || { currency: 'PEN' };
  const curr = alreadyInCurrency || settings.currency || 'PEN';
  const num = Number(amount);
  if (isNaN(num)) return escapeHTML(amount);
  if (num === 0) return 'Gratis';
  const converted = alreadyInCurrency ? num : num * getCurrencyFactor(curr);
  const sym = curr === 'PEN' ? 'S/ ' : (curr === 'EUR' ? 'EUR €' : 'USD $');
  return `${sym}${converted.toFixed(2)}`;
}

export function getEffectiveCoursePrice(course) {
  const user = appState.user;
  if (user && user.b2b && user.b2b.habilitarPrecios === false) {
    return { isB2BIncluded: true, raw: 0, base: 0, disc: 0, label: 'Incluido Plan Empresa' };
  }
  const disc = (appState.db && appState.db.settings && appState.db.settings.globalDiscount) || 0;
  const base = Number(course.precio) || 0;
  if (base === 0) return { isB2BIncluded: false, raw: 0, base: 0, disc: 0, label: 'Gratis' };
  const finalRaw = base * (1 - disc / 100);
  return { isB2BIncluded: false, raw: finalRaw, base, disc, label: formatMoney(finalRaw) };
}

export function getCourseRatingStats(courseId) {
  const list = (appState.db?.reviews || []).filter(r => r.courseId === courseId);
  if (list.length === 0) return { avg: 0, count: 0, reviews: [] };
  const sum = list.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
  return { avg: Number((sum / list.length).toFixed(1)), count: list.length, reviews: list };
}

export function formatHumanDate(iso) {
  if (!iso) return 'Reciente';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return escapeHTML(String(iso));
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function getCertValidity(cert) {
  if (!cert) return { status: 'vigente', label: 'Vigente', badgeClass: 'badge-ok', daysLeft: 365, expiresAt: '-' };
  if (cert.estado === 'revocado') {
    return { status: 'revocado', label: 'Revocado', badgeClass: 'badge-err', daysLeft: 0, expiresAt: cert.fechaVencimiento || '-' };
  }
  const exp = cert.fechaVencimiento;
  if (!exp) return { status: 'vigente', label: 'Vigente', badgeClass: 'badge-ok', daysLeft: 365, expiresAt: 'Sin vencimiento' };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expDate = new Date(`${exp}T00:00:00`);
  if (Number.isNaN(expDate.getTime())) {
    return { status: 'vigente', label: 'Vigente', badgeClass: 'badge-ok', daysLeft: 365, expiresAt: exp };
  }
  const daysLeft = Math.ceil((expDate.getTime() - today.getTime()) / 86400000);
  if (daysLeft < 0) return { status: 'vencido', label: `Vencido (${Math.abs(daysLeft)}d)`, badgeClass: 'badge-err', daysLeft, expiresAt: exp };
  if (daysLeft <= 60) return { status: 'por_vencer', label: `Por vencer (${daysLeft}d)`, badgeClass: 'badge-warn', daysLeft, expiresAt: exp };
  return { status: 'vigente', label: 'Vigente', badgeClass: 'badge-ok', daysLeft, expiresAt: exp };
}

export function exportRowsToCSV(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getCourseProgress(email, course) {
  const enr = appState.db?.enrollments?.[email]?.[course.id];
  if (!enr) return { enrolled: false, pct: 0, completedLessons: 0, totalLessons: 0, passed: false, certificateCode: null, enr: null };
  const allLessons = (course.modulos || []).flatMap(m => m.lecciones || []);
  const totalLessons = allLessons.length;
  const completedLessons = allLessons.filter(l => enr.lecCompleted && enr.lecCompleted[l.id]).length;
  const pct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  return {
    enrolled: true,
    pct,
    completedLessons,
    totalLessons,
    passed: Boolean(enr.passed),
    certificateCode: enr.certificateCode || null,
    enr
  };
}

export function addToCart(courseId) {
  if (!appState.cart.includes(courseId)) {
    appState.cart.push(courseId);
    saveSafeStorage('eduforge_v5_cart', JSON.stringify(appState.cart));
    showToast('Curso añadido al carrito.');
    if (chromeCallback) chromeCallback();
  } else {
    showToast('Este curso ya está en tu carrito.');
  }
}

export function removeFromCart(courseId) {
  appState.cart = appState.cart.filter(id => id !== courseId);
  saveSafeStorage('eduforge_v5_cart', JSON.stringify(appState.cart));
  if (chromeCallback) chromeCallback();
}

export function clearCart() {
  appState.cart = [];
  saveSafeStorage('eduforge_v5_cart', '[]');
  if (chromeCallback) chromeCallback();
}

let pendingConfirmResolve = null;

export function openModal(html, wide = false) {
  if (pendingConfirmResolve) {
    const fn = pendingConfirmResolve;
    pendingConfirmResolve = null;
    fn(false);
  }
  const overlay = document.getElementById('modal-overlay');
  const card = document.getElementById('modal-card');
  const body = document.getElementById('modal-body');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.classList.toggle('wide', wide);
  body.innerHTML = html;
  card.scrollTop = 0;
  overlay.classList.add('open');
  document.body.classList.add('has-modal-open');
  setTimeout(() => {
    const first = body.querySelector('input:not([type="hidden"]), select, textarea, button.btn-primary, button');
    if (first && typeof first.focus === 'function') first.focus();
  }, 30);
}

export function closeModal() {
  document.getElementById('modal-overlay')?.classList.remove('open');
  document.body.classList.remove('has-modal-open');
  if (pendingConfirmResolve) {
    const fn = pendingConfirmResolve;
    pendingConfirmResolve = null;
    fn(false);
  }
}

export function confirmModal({ title = 'Confirmar acción', message = '', confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false } = {}) {
  return new Promise((resolve) => {
    openModal(`
      <div style="display:flex;align-items:flex-start;gap:0.75rem;margin-bottom:0.85rem;padding-right:2rem">
        <div style="width:40px;height:40px;border-radius:10px;background:${danger ? 'var(--danger-soft)' : 'var(--primary-soft)'};color:${danger ? 'var(--danger)' : 'var(--primary)'};display:flex;align-items:center;justify-content:center;font-size:1.25rem;flex-shrink:0">
          <i class="ti ${danger ? 'ti-alert-triangle' : 'ti-help'}"></i>
        </div>
        <div>
          <h3 style="font-size:1.12rem;font-weight:900;margin-bottom:0.25rem">${escapeHTML(title)}</h3>
          <p style="font-size:0.86rem;color:var(--text-secondary);line-height:1.45">${escapeHTML(message)}</p>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.55rem;margin-top:1.15rem">
        <button type="button" class="btn btn-secondary" id="btn-confirm-cancel">${escapeHTML(cancelLabel)}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="btn-confirm-ok">${escapeHTML(confirmLabel)}</button>
      </div>
    `);
    pendingConfirmResolve = resolve;
    const finish = (val) => {
      if (pendingConfirmResolve === resolve) pendingConfirmResolve = null;
      closeModal();
      resolve(val);
    };
    const okBtn = document.getElementById('btn-confirm-ok');
    const cancelBtn = document.getElementById('btn-confirm-cancel');
    if (okBtn) okBtn.onclick = () => finish(true);
    if (cancelBtn) cancelBtn.onclick = () => finish(false);
  });
}

export function showToast(message, type = 'success') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'error' : ''}`;
  el.innerHTML = `<i class="ti ${type === 'error' ? 'ti-alert-triangle' : 'ti-circle-check'}" style="font-size:1.15rem;color:${type === 'error' ? 'var(--danger)' : 'var(--primary)'}"></i><span>${escapeHTML(message)}</span>`;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}
