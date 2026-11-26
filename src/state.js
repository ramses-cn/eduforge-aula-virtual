// EduForge V5 — Shared Reactive State, API Dispatcher & UI Utilities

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
  classroomTab: 'about', // about | evals | materials | cert | comments | notes
  masterTab: 'companies', // dashboard | companies | plans | courses | finance | quotes | certs | users
  companyTab: 'overview', // overview | clients | courses | staff | quotes | audit
  cart: JSON.parse(localStorage.getItem('eduforge_v5_cart') || '[]'),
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
  certQuery: ''
};

let renderCallback = null;
export function onStateChange(fn) {
  renderCallback = fn;
}

export async function refreshBootstrap() {
  const res = await fetch('/api/bootstrap');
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

  const b2b = appState.user && appState.user.b2b;
  if (b2b && b2b.habilitarWhiteLabel && b2b.themeColor) {
    document.documentElement.style.setProperty('--primary', b2b.themeColor);
    document.documentElement.style.setProperty('--primary-dark', b2b.themeColor);
    document.documentElement.style.setProperty('--secondary', b2b.secondaryColor || '#10b981');
  } else {
    document.documentElement.style.setProperty('--primary', appState.theme === 'dark' ? '#10b981' : '#059669');
    document.documentElement.style.setProperty('--primary-dark', '#047857');
    document.documentElement.style.setProperty('--secondary', '#65a30d');
  }
}

export function toggleTheme() {
  appState.theme = appState.theme === 'light' ? 'dark' : 'light';
  localStorage.setItem('eduforge_v5_theme', appState.theme);
  applyBrandingAndTheme();
  if (renderCallback) renderCallback();
}

export function formatMoney(amount, overrideCurrency = null) {
  const settings = (appState.db && appState.db.settings) || { currency: 'PEN' };
  const curr = overrideCurrency || settings.currency || 'PEN';
  const num = Number(amount);
  if (isNaN(num)) return String(amount);
  if (num === 0) return 'Gratis';
  const factor = curr === 'USD' ? 0.27 : (curr === 'EUR' ? 0.25 : 1);
  const converted = overrideCurrency ? num : num * factor;
  const sym = curr === 'PEN' ? 'PEN ' : (curr === 'EUR' ? 'EUR €' : 'USD $');
  return `${sym}${converted.toFixed(2)}`;
}

export function getEffectiveCoursePrice(course) {
  const user = appState.user;
  if (user && user.b2b && user.b2b.habilitarPrecios === false) {
    return { isB2BIncluded: true, raw: 0, label: 'Incluido Plan Empresa' };
  }
  const disc = (appState.db && appState.db.settings && appState.db.settings.globalDiscount) || 0;
  const base = Number(course.precio) || 0;
  if (base === 0) return { isB2BIncluded: false, raw: 0, label: 'Gratis' };
  const finalRaw = base * (1 - disc / 100);
  return { isB2BIncluded: false, raw: finalRaw, base, disc, label: formatMoney(finalRaw) };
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
    if (renderCallback) renderCallback();
  } else {
    showToast('Este curso ya está en tu carrito.');
  }
}

export function removeFromCart(courseId) {
  appState.cart = appState.cart.filter(id => id !== courseId);
  localStorage.setItem('eduforge_v5_cart', JSON.stringify(appState.cart));
  if (renderCallback) renderCallback();
}

export function clearCart() {
  appState.cart = [];
  localStorage.setItem('eduforge_v5_cart', '[]');
}

export function openModal(html, wide = false) {
  const overlay = document.getElementById('modal-overlay');
  const card = document.getElementById('modal-card');
  const body = document.getElementById('modal-body');
  card.classList.toggle('wide', wide);
  body.innerHTML = html;
  overlay.classList.add('open');
}

export function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
}

export function showToast(message, type = 'success') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'error' : ''}`;
  el.innerHTML = `<i class="${type === 'error' ? 'tabler-alert-triangle' : 'tabler-circle-check'}" style="font-size:1.15rem;color:${type === 'error' ? 'var(--danger)' : 'var(--primary)'}"></i><span>${message}</span>`;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}
