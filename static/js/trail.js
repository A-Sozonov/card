(function () {
  'use strict';

  const body = document.body;
  if (body.dataset.magic !== '1') return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LIFE = REDUCED ? 0.34 : 0.62;          // время жизни точки, с
  const MAX = REDUCED ? 60 : 170;
  const STEP = 10;                            // px между точками

  let canvas = null, ctx = null, dots = [];
  let raf = 0, last = 0, running = false;
  let px = null, py = null;

  function resize() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function ensure() {
    if (canvas) return true;
    canvas = document.createElement('canvas');
    canvas.className = 'trail-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); canvas = null; return false; }
    resize();
    window.addEventListener('resize', resize);
    return true;
  }

  function add(x, y, hue) {
    if (dots.length >= MAX) dots.shift();
    dots.push({
      x, y,
      r: 2.5 + Math.random() * 4,
      vx: (Math.random() - 0.5) * 26,
      vy: -6 - Math.random() * 22,
      hue: hue + Math.random() * 14,
      square: Math.random() < 0.32,
      rot: Math.random() * Math.PI,
      age: 0
    });
  }

  function onMove(e) {
    if (!ensure()) return;
    const x = e.clientX, y = e.clientY;
    const hue = (performance.now() / 12) % 360;

    if (px === null) {
      add(x, y, hue);
    } else {
      const dist = Math.hypot(x - px, y - py);
      if (dist < 4) return;
      const steps = Math.min(6, Math.max(1, Math.round(dist / STEP)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        add(px + (x - px) * t, py + (y - py) * t, hue);
      }
    }
    px = x; py = y;

    if (!running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    for (let i = dots.length - 1; i >= 0; i--) {
      const d = dots[i];
      d.age += dt;
      const k = 1 - d.age / LIFE;
      if (k <= 0) { dots.splice(i, 1); continue; }

      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 26 * dt;
      d.rot += dt * 2.2;

      const size = d.r * k;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.15);
      ctx.fillStyle = `hsl(${d.hue.toFixed(0)} 95% 58%)`;
      if (!REDUCED) {
        ctx.shadowBlur = 8 * k;
        ctx.shadowColor = ctx.fillStyle;
      }
      ctx.translate(d.x, d.y);
      if (d.square) {
        ctx.rotate(d.rot);
        ctx.fillRect(-size, -size, size * 2, size * 2);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!dots.length) {
      running = false;
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function reset() { px = py = null; }

  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', reset);
  window.addEventListener('blur', reset);
})();
