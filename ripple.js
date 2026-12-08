// ===== Pond ripples =====
// 1. The top of the page is a pond: moving, tapping and scrolling make ripples.
// 2. Each section opens like a ripple spreading from its heading as it scrolls into view.
// 3. A soft ring spreads wherever you tap, and buttons ripple when pressed.
// Everything is switched off for visitors who ask their device for less motion.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const printing = matchMedia('print');

  // ---------- 1. Pond in the hero ----------
  const heroSection = document.querySelector('.hero');
  const hero = document.querySelector('.hero-water');     // the pond itself (only if the page has one)
  if (hero && heroSection && document.createElement('canvas').getContext) {
    const cv = document.createElement('canvas');
    cv.className = 'pond'; cv.setAttribute('aria-hidden', 'true');
    hero.prepend(cv);
    const ctx = cv.getContext('2d');
    const S = 4;                         // one water cell = 4×4 screen pixels (light on old phones)
    let W, H, cur, prev, img, running = false, visible = true;

    const size = () => {
      const w = Math.ceil(hero.clientWidth / S) + 2, h = Math.ceil(hero.clientHeight / S) + 2;
      if (w === W && h === H) return;
      W = w; H = h; cv.width = W; cv.height = H;
      cur = new Float32Array(W * H); prev = new Float32Array(W * H);
      img = ctx.createImageData(W, H);
    };
    size();
    new ResizeObserver(size).observe(hero);

    const drop = (px, py, r = 3, strength = 420) => {
      const cx = Math.round(px / S) + 1, cy = Math.round(py / S) + 1;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        const X = cx + x, Y = cy + y, d = Math.hypot(x, y);
        if (d > r || X < 1 || Y < 1 || X >= W - 1 || Y >= H - 1) continue;
        cur[Y * W + X] += strength * Math.cos((d / r) * Math.PI / 2);
      }
      start();
    };

    const step = () => {
      let max = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
        const v = ((cur[i - 1] + cur[i + 1] + cur[i - W] + cur[i + W]) / 2 - prev[i]) * 0.972;
        prev[i] = v;
        if (v > max) max = v; else if (-v > max) max = -v;
      }
      [cur, prev] = [prev, cur];
      return max;
    };

    const draw = () => {
      const d = img.data;
      for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
        const light = (cur[i - 1] - cur[i + 1]) + (cur[i - W] - cur[i + W]);   // light from the top left
        const p = i * 4;
        if (light > 0) { d[p] = 255; d[p + 1] = 214; d[p + 2] = 150; d[p + 3] = Math.min(150, light * 2.4); }
        else { d[p] = 18; d[p + 1] = 0; d[p + 2] = 12; d[p + 3] = Math.min(90, -light * 1.3); }
      }
      ctx.putImageData(img, 0, 0);
    };

    const frame = () => {
      if (!visible || document.hidden) { running = false; return; }
      const m = step();
      draw();
      if (m < 0.6) { cur.fill(0); prev.fill(0); ctx.clearRect(0, 0, W, H); running = false; return; }
      requestAnimationFrame(frame);
    };
    function start() { if (!running && visible && !document.hidden) { running = true; requestAnimationFrame(frame); } }

    new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(heroSection);
    document.addEventListener('visibilitychange', start);

    // The pointer anywhere over the hero stirs the pond below the same spot.
    const local = e => {
      const r = hero.getBoundingClientRect();
      const y = e.clientY - r.top;
      return [e.clientX - r.left, y >= 0 ? y : hero.clientHeight * (0.25 + Math.random() * 0.3)];
    };
    let lastMove = 0;
    heroSection.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || e.timeStamp - lastMove < 70) return;
      lastMove = e.timeStamp; drop(...local(e), 2, 70);
    });
    heroSection.addEventListener('pointerdown', e => { if (!e.target.closest('a, button')) drop(...local(e), 4, 700); });

    // Scrolling stirs the water: drops along the bottom edge, stronger when scrolling faster.
    let lastY = scrollY, lastDrop = 0;
    addEventListener('scroll', e => {
      const dy = Math.abs(scrollY - lastY);
      if (!visible || dy < 4 || e.timeStamp - lastDrop < 140) return;
      lastY = scrollY; lastDrop = e.timeStamp;
      drop(Math.random() * hero.clientWidth, hero.clientHeight * (0.2 + Math.random() * 0.6), 3, Math.min(380, 80 + dy * 4));
    }, { passive: true });

    // Now and then a leaf or raindrop falls on the pond.
    const rain = () => {
      if (visible && !document.hidden) drop(Math.random() * hero.clientWidth, Math.random() * hero.clientHeight, 3, 300 + Math.random() * 250);
      setTimeout(rain, 1800 + Math.random() * 2600);
    };
    setTimeout(rain, 600);
  }

  // ---------- 2. Sections open like a ripple ----------
  const sections = [...document.querySelectorAll('main > section:not(.hero)')];
  const below = sections.filter(s => s.getBoundingClientRect().top > innerHeight * 0.9);
  below.forEach(s => s.classList.add('rp-wait'));

  const rings = (host, x, y, cls = 'rp-rings') => {
    const r = document.createElement('span');
    r.className = cls; r.setAttribute('aria-hidden', 'true');
    r.style.left = x + 'px'; r.style.top = y + 'px';
    r.innerHTML = '<i></i><i></i><i></i>';
    host.append(r);
    setTimeout(() => r.remove(), 2600);
  };

  const open = s => {
    const h = s.querySelector('h2') || s.querySelector('.container');
    const sr = s.getBoundingClientRect(), hr = h.getBoundingClientRect();
    const x = hr.left - sr.left + Math.min(hr.width, 60), y = hr.top - sr.top + hr.height / 2;
    const R = Math.hypot(Math.max(x, sr.width - x), Math.max(y, sr.height - y)) + 120;   // wide enough to include the wave edges
    s.classList.remove('rp-wait');
    if (printing.matches) return;
    s.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${R}px at ${x}px ${y}px)` }],
      { duration: 1150, easing: 'cubic-bezier(.22,.7,.25,1)' });
    rings(s, x, y);
  };
  // (A fully clipped section counts as invisible to IntersectionObserver, so check positions directly.)
  let waiting = below, queued = false;
  const check = () => {
    queued = false;
    waiting = waiting.filter(s => {
      const r = s.getBoundingClientRect();
      if (r.top < innerHeight * 0.88 && r.bottom > 0) { open(s); return false; }
      return true;
    });
    if (!waiting.length) removeEventListener('scroll', onScroll);
  };
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  // Printing shows everything at once.
  addEventListener('beforeprint', () => { waiting.forEach(s => s.classList.remove('rp-wait')); waiting = []; });

  // ---------- 3. A ring wherever you tap; buttons ripple ----------
  document.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('input, textarea, select, .hero, dialog')) return;
    const b = e.target.closest('.btn');
    if (b) {
      const r = b.getBoundingClientRect();
      const s = document.createElement('span');
      s.className = 'btn-ripple';
      s.style.left = e.clientX - r.left + 'px'; s.style.top = e.clientY - r.top + 'px';
      b.append(s); setTimeout(() => s.remove(), 700);
      return;
    }
    rings(document.body, e.clientX + scrollX, e.clientY + scrollY, 'tap-rings');
  });
})();
