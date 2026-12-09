// ─── НАСТРОЙКИ СБОРА: меняйте здесь ───
// kaspiPayUrl — ссылка Kaspi Pay (https://pay.kaspi.kz/pay/...). Пока пусто, кнопки сумм ведут к реквизитам.
// raised / goal — собрано и цель сбора в млн ₸. Пока goal = null, вместо сумм видно «уточняется».
const CONFIG = {
  kaspiPayUrl: '',
  raised: null,
  goal: null,
};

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
  const known = CONFIG.goal > 0;
  const raised = CONFIG.raised || 0;
  const todo = '<span class="todo">уточняется</span>';
  document.querySelectorAll('[data-raised]').forEach(el => {
    if (known) el.textContent = formatMln(raised); else el.innerHTML = todo;
  });
  document.querySelectorAll('[data-left]').forEach(el => {
    if (known) el.textContent = formatMln(Math.max(0, CONFIG.goal - raised)); else el.innerHTML = todo;
  });
  document.querySelectorAll('.raise .progress-fill').forEach(fill => {
    animateFill(fill, known ? (raised / CONFIG.goal) * 100 : 0);
  });
}

// Кнопки сумм: открываем Kaspi Pay, если ссылка задана, иначе ведём к реквизитам
function setupDonateButtons() {
  if (!CONFIG.kaspiPayUrl) return;
  document.querySelectorAll('.donate-amount, .donate-other').forEach(a => {
    a.href = CONFIG.kaspiPayUrl;
    a.target = '_blank';
    a.rel = 'noopener';
  });
}

function copyText(id, btn) {
  const text = document.getElementById(id).innerText.replace(/\s/g, '');
  navigator.clipboard.writeText(text).then(() => {
    const orig = btn.innerText;
    btn.innerText = 'Скопировано!';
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

setupDonateButtons();
updateProgress();
