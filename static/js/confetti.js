/* Конфетти: ~90 частиц, 3,5 с. Запускается на /magic у авторизованного пользователя
   и по флагу celebrate после редиректа от провайдера.
   Ручной запуск из консоли: burstConfetti() */
(function () {
  'use strict';

  const body = document.body;
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLORS = ['#ff2d55', '#ff9500', '#ffd60a', '#34c759', '#00c7be', '#0a84ff', '#bf5af2'];
  const COUNT = REDUCED ? 42 : 90;
  const DURATION = REDUCED ? 2800 : 3500;
  const FADE = 500;

  let canvas = null, ctx = null, raf = 0, parts = [];
  let started = 0, last = 0, running = false;

  function resize() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawn() {
    const w = window.innerWidth, h = window.innerHeight;
    parts = [];
    for (let i = 0; i < COUNT; i++) {
      parts.push({
        x: Math.random() * w,
        y: -20 - Math.random() * h * 0.5,
        w: 5 + Math.random() * 5,
        h: 8 + Math.random() * 7,
        vx: (Math.random() - 0.5) * (REDUCED ? 24 : 60),
        vy: 130 + Math.random() * 150,
        g: 90 + Math.random() * 90,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * (REDUCED ? 1.5 : 6),
        phase: Math.random() * Math.PI * 2,
        flutter: (REDUCED ? 4 : 12) + Math.random() * (REDUCED ? 8 : 26),
        color: COLORS[(Math.random() * COLORS.length) | 0]
      });
    }
  }

  function frame(now) {
    const t = now - started;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const p of parts) {
      p.vy += p.g * dt;
      p.x += (p.vx + Math.cos(p.phase + t / 380) * p.flutter) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.max(0.25, Math.abs(Math.cos(p.phase + t / 260))));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }

    if (t > DURATION - FADE) canvas.style.opacity = String(Math.max(0, (DURATION - t) / FADE));
    if (t >= DURATION) { stop(); return; }
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    if (canvas) { canvas.remove(); canvas = null; ctx = null; }
    parts = [];
  }

  function burst() {
    if (running) return;
    canvas = document.createElement('canvas');
    canvas.className = 'confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    if (!ctx) { stop(); return; }
    resize();
    spawn();
    window.addEventListener('resize', resize);
    running = true;
    started = last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  window.burstConfetti = burst;

  document.addEventListener('click', e => {
    const btn = e.target instanceof Element ? e.target.closest('[data-confetti-replay]') : null;
    if (btn) { e.preventDefault(); burst(); }
  });

  const onMagicPage = body.dataset.page === 'magic';
  const authorized = body.dataset.magic === '1';
  const afterLogin = body.dataset.celebrate === '1';

  if (afterLogin || (onMagicPage && authorized)) setTimeout(burst, 400);
})();
