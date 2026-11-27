// EduForge V6 — Shared Reactive State, API Dispatcher, Currency & Escaping Utilities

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
  cart: loadSafeCart(),
  theme: localStorage.getItem('eduforge_v5_theme') || 'light',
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
  myCertQuery: ''
};

function loadSafeCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem('eduforge_v5_cart') || '[]');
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
  const res = await fetch('/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, payload })
  });
  const data = await res.json();
  if (!res.ok) {
    showToast(data.error || 'Ocurrió un error al procesar la solicitud.', 'error');
    throw new Error(data.error || 'API Error');
  }
  await refreshBootstrap();
  if (chromeCallback) chromeCallback();
  return data;
}

export function navigateTo(view, extra = {}) {
  Object.assign(appState, extra);
  appState.view = view;
  const sb = document.getElementById('app-sidebar');
  if (sb) sb.classList.remove('mobile-open');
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
  localStorage.setItem('eduforge_v5_theme', appState.theme);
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
  const sym = curr === 'PEN' ? 'PEN ' : (curr === 'EUR' ? 'EUR €' : 'USD $');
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
    localStorage.setItem('eduforge_v5_cart', JSON.stringify(appState.cart));
    showToast('Curso añadido al carrito.');
    if (chromeCallback) chromeCallback();
  } else {
    showToast('Este curso ya está en tu carrito.');
  }
}

export function removeFromCart(courseId) {
  appState.cart = appState.cart.filter(id => id !== courseId);
  localStorage.setItem('eduforge_v5_cart', JSON.stringify(appState.cart));
  if (chromeCallback) chromeCallback();
}

export function clearCart() {
  appState.cart = [];
  localStorage.setItem('eduforge_v5_cart', '[]');
  if (chromeCallback) chromeCallback();
}

export function openModal(html, wide = false) {
  const overlay = document.getElementById('modal-overlay');
  const card = document.getElementById('modal-card');
  const body = document.getElementById('modal-body');
  card.classList.toggle('wide', wide);
  body.innerHTML = html;
  overlay.classList.add('open');
  document.body.classList.add('has-modal-open');
}

export function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  document.body.classList.remove('has-modal-open');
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
