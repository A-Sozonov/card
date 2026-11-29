'use strict';

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

/* ---- 1. Fallback изображений ---- */
$$('img[data-fallback]').forEach(img => {
  const swap = () => {
    if (img.dataset.fbDone) return;
    img.dataset.fbDone = '1';
    img.src = img.dataset.fallback;
  };
  img.addEventListener('error', swap, { once: true });
  if (img.complete && img.naturalWidth === 0) swap();
});

/* ---- 2. Часы в шапке ---- */
(function clock() {
  const el = document.getElementById('clock');
  if (!el) return;
  const days = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
  const p = n => String(n).padStart(2, '0');
  const tick = () => {
    const d = new Date();
    el.textContent = `${days[d.getDay()]} · ${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} · ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  tick();
  setInterval(tick, 30000);
})();

/* ---- 3. Эффект «расшифровки» имени ---- */
(function scramble() {
  const CHARS = 'АБВГДЕЗИКЛМНОПРСТУФХЦЧШЫЭЯ#01*';
  const run = (el, delay) => {
    const text = el.dataset.text, len = text.length, total = len * 3 + 10;
    let frame = 0;
    setTimeout(function step() {
      const done = Math.floor(frame / 2.4);
      let out = '';
      for (let i = 0; i < len; i++) {
        out += i < done ? text[i] : (text[i] === ' ' ? ' ' : CHARS[Math.random() * CHARS.length | 0]);
      }
      el.textContent = out;
      frame++;
      if (frame <= total) requestAnimationFrame(step);
      else { el.textContent = text; fitName(); }
    }, delay);
  };
  $$('[data-scramble]').forEach((el, i) => {
    el.dataset.text = el.textContent.trim();
    if (REDUCED) { el.textContent = el.dataset.text; return; }
    el.textContent = '';
    run(el, 250 + i * 230);
  });
})();

/* ---- 4. Авто-подгонка кегля: имя никогда не обрезается ---- */
function fitName() {
  const stack = document.querySelector('.name-stack');
  if (!stack) return;
  const masks = [...stack.querySelectorAll('.mask')];
  if (!masks.length) return;
  stack.style.setProperty('--name-scale', '1');
  const avail = masks[0].clientWidth;
  const widest = Math.max(...masks.map(m => m.scrollWidth));
  if (avail > 0 && widest > avail) {
    stack.style.setProperty('--name-scale', ((avail / widest) * 0.985).toFixed(4));
  }
}
(function nameFitInit() {
  fitName();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitName).catch(() => {});
  let queued = false;
  window.addEventListener('resize', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fitName(); });
  });
})();

/* ---- 5. Появление блоков при прокрутке ---- */
(function reveal() {
  const els = $$('.io');
  if (REDUCED || !('IntersectionObserver' in window)) {
    els.forEach(el => el.classList.add('in-view'));
    return;
  }
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in-view'); io.unobserve(e.target); }
  }), { threshold: .12 });
  els.forEach(el => io.observe(el));
})();

/* ---- 6. Подсветка активного пункта меню ---- */
(function navSpy() {
  if (!('IntersectionObserver' in window)) return;
  const links = $$('.site-nav a');
  const spy = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    links.forEach(a => {
      const active = a.getAttribute('href') === '#' + e.target.id;
      a.classList.toggle('active', active);
      if (active) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }), { rootMargin: '-45% 0px -50% 0px' });
  ['about', 'contacts'].forEach(id => {
    const s = document.getElementById(id);
    if (s) spy.observe(s);
  });
})();

/* ---- 7. Копирование почты + актуальный год ---- */
$$('[data-copy]').forEach(row => {
  row.addEventListener('click', async e => {
    e.preventDefault();
    const txt = row.getAttribute('data-copy');
    const val = row.querySelector('.val');
    const old = val.textContent;
    try {
      await navigator.clipboard.writeText(txt);
    } catch (_) {
      const t = document.createElement('textarea');
      t.value = txt;
      document.body.appendChild(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    val.textContent = 'Скопировано ✓';
    setTimeout(() => { val.textContent = old; }, 1800);
  });
});

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

/* ---- 8. Прогресс программы: курс считается от даты поступления ---- */
(function studyProgress() {
  const prog = document.querySelector('.prog');
  const cap = document.getElementById('progCap');
  if (!prog) return;
  const start = parseInt(prog.dataset.start, 10);
  const years = parseInt(prog.dataset.years, 10);
  if (!start || !years) return;

  const now = new Date();
  const raw = now.getFullYear() - start + (now.getMonth() >= 8 ? 1 : 0); // учебный год с сентября
  const course = Math.max(1, Math.min(years + 1, raw));
  const segs = [...prog.querySelectorAll('.prog-seg')];

  segs.forEach((seg, i) => {
    seg.classList.toggle('is-done', i < course - 1 || course > years);
    seg.classList.toggle('is-current', i === course - 1 && course <= years);
  });

  if (course > years) {
    prog.setAttribute('aria-label', `Программа завершена, выпуск ${start + years}`);
    if (cap) cap.textContent = `Программа завершена · выпуск ${start + years}`;
  } else {
    const ay = start + course - 1;
    prog.setAttribute('aria-label', `Прогресс программы: ${course} курс из ${years}`);
    if (cap) cap.textContent = `${course} / ${years} курс · ${ay}/${String(ay + 1).slice(2)} учебный год`;
  }
})();
