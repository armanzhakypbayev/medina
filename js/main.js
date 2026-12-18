// Настройки сбора — в js/config.js
const isKz = document.documentElement.lang === 'kk';

function formatMln(value) {
  return (Math.round(value * 10) / 10).toLocaleString('ru-RU') + ' млн ₸';
}

function animateFill(fill, pct) {
  fill.style.width = '0%';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    fill.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + '%';
  }));
}

function updateProgress() {
  const raised = CONFIG.raised || 0;
  document.querySelectorAll('[data-raised]').forEach(el => el.textContent = formatMln(raised));
  document.querySelectorAll('[data-left]').forEach(el => el.textContent = formatMln(Math.max(0, CONFIG.goal - raised)));
  document.querySelectorAll('.raise .progress-fill').forEach(fill => animateFill(fill, (raised / CONFIG.goal) * 100));
}

// ─── Пиксель Meta ───
function track(event, params, options) {
  if (window.fbq) fbq('track', event, params, options);
}

// Копирование реквизитов — тоже намерение помочь: одно событие на каждый реквизит
const COPY_NAMES = {
  kaspiNum: 'copy_kaspi', halykNum: 'copy_halyk', freedomNum: 'copy_freedom',
  forteNum: 'copy_forte', rbkNum: 'copy_rbk', phoneNum: 'copy_phone',
};
const copyTracked = {};
function trackCopy(id) {
  const name = COPY_NAMES[id];
  if (!name || copyTracked[name]) return;
  copyTracked[name] = true;
  track('InitiateCheckout', { content_name: name, content_category: 'requisites', currency: 'KZT' });
}
// Номер выделили и скопировали вручную, без кнопки
document.addEventListener('copy', () => {
  const node = window.getSelection && window.getSelection().anchorNode;
  const el = node && (node.nodeType === 1 ? node : node.parentElement);
  const card = el && el.closest('.payment-card');
  const value = card && card.querySelector('.value[id]');
  if (value) trackCopy(value.id);
});

function copyText(id, btn) {
  trackCopy(id);
  const text = document.getElementById(id).innerText.replace(/\s/g, '');
  navigator.clipboard.writeText(text).then(() => {
    const orig = btn.innerText;
    btn.innerText = isKz ? 'Көшірілді!' : 'Скопировано!';
    setTimeout(() => btn.innerText = orig, 2000);
  });
}

// Плавная прокрутка к якорям
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const target = document.querySelector(a.getAttribute('href'));
  if (!target) return;
  e.preventDefault();
  target.scrollIntoView({ behavior: 'smooth' });
});

// ─── Оплата через Kaspi ───
// Кнопка суммы просит у сервера ссылку Kaspi с уже введённой суммой.
// Если сервер не задан или не ответил, открываем общую ссылку Kaspi — сумму человек введёт сам.
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));

function donateClientId() {
  try {
    let id = sessionStorage.getItem('donate-client');
    if (!id) {
      id = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('donate-client', id);
    }
    return id;
  } catch (e) {
    return '';
  }
}

async function requestKaspiLink(amount) {
  if (!CONFIG.donateApi) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const resp = await fetch(CONFIG.donateApi, {
      method: 'POST',
      body: JSON.stringify({ amount, client: donateClientId() }),
      signal: ctrl.signal,
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    return /^https:\/\/pay\.kaspi\.kz\//.test(data.url) ? data : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Ожидание оплаты: Kaspi сам на сайт не возвращает, поэтому спрашиваем сервер
// и после оплаты ведём на страницу «Спасибо». Платёж помним в localStorage,
// чтобы продолжить проверку, когда человек вернётся из приложения Kaspi.
const PENDING_KEY = 'donate-pending';
const PENDING_TTL = 20 * 60 * 1000;
let pollTimer = null;

function getPending() {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
    return p && Date.now() - p.t < PENDING_TTL ? p : null;
  } catch (e) {
    return null;
  }
}

function setPending(p) {
  try {
    if (p) localStorage.setItem(PENDING_KEY, JSON.stringify(p));
    else localStorage.removeItem(PENDING_KEY);
  } catch (e) {}
}

function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = null;
}

async function checkPending() {
  const p = getPending();
  if (!p || !CONFIG.donateApi) return stopPolling();
  try {
    const resp = await fetch(CONFIG.donateApi + '/status?id=' + encodeURIComponent(p.id), { cache: 'no-store' });
    const data = await resp.json();
    if (data.status === 'paid') {
      setPending(null);
      stopPolling();
      window.location.href = 'thanks.html?id=' + encodeURIComponent(p.id);
    } else if (data.status !== 'wait') {
      setPending(null);
      stopPolling();
    }
  } catch (e) {}
}

function startPolling() {
  if (pollTimer || !getPending()) return;
  checkPending();
  pollTimer = setInterval(checkPending, 2500);
}

window.addEventListener('pageshow', startPolling);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') startPolling();
});

async function payWithKaspi(amount, el) {
  if (el.classList.contains('loading')) return;
  track('InitiateCheckout', { value: amount, currency: 'KZT', content_name: 'kaspi_button', content_category: 'kaspi' });
  // На компьютере вкладку открываем сразу, иначе браузер заблокирует её как всплывающее окно
  const tab = isMobile ? null : window.open('', '_blank');
  if (tab) tab.opener = null;
  el.classList.add('loading');
  const link = await requestKaspiLink(amount);
  el.classList.remove('loading');
  if (link) {
    setPending({ id: link.id, amount, t: Date.now() });
    startPolling();
  }
  const url = link ? link.url : CONFIG.kaspiPayUrl;
  if (tab) tab.location.href = url;
  else window.location.href = url;
}

document.querySelectorAll('.donate-amount[data-amount]').forEach(btn => {
  btn.href = CONFIG.kaspiPayUrl;
  btn.addEventListener('click', e => {
    e.preventDefault();
    payWithKaspi(Number(btn.dataset.amount), btn);
  });
});

// «Другая сумма»: с сервером показываем поле для суммы, без сервера — просто открываем Kaspi
document.querySelectorAll('.donate-other').forEach(link => {
  link.href = CONFIG.kaspiPayUrl;
  const form = link.nextElementSibling;
  if (!CONFIG.donateApi || !form || !form.classList.contains('donate-custom')) return;
  link.addEventListener('click', e => {
    e.preventDefault();
    link.hidden = true;
    form.hidden = false;
    form.querySelector('input').focus();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const amount = Math.round(Number(form.querySelector('input').value));
    if (!(amount >= 100 && amount <= 1000000)) return;
    payWithKaspi(amount, form);
  });
});

updateProgress();
