/* Withy live scenes.
 * Twelve miniature desktops that play the Windows app's real behaviours, plus the
 * interactive SnowBuddy snowman. Every scene can be played with the mouse; when you
 * leave it alone, a ghost cursor shows the moves the way you'd do them in the app.
 */
(() => {
  'use strict';

  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeIO = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  const backOut = (t) => { const c = 1.9, p = clamp(t, 0, 1) - 1; return 1 + (c + 1) * p * p * p + c * p * p; };
  const now = () => performance.now() / 1000;
  const AR = document.documentElement.lang === 'ar';
  const T = (en, ar) => (AR && ar ? ar : en);
  const DISPLAY = AR ? '"Lemonada", "Alexandria", sans-serif' : '"Playfair Display", Georgia, serif';
  const BODY = AR ? '"Alexandria", "Segoe UI", sans-serif' : '"Inter", "Segoe UI", system-ui, sans-serif';

  /* ───────────── images ───────────── */
  const IM = {};
  const img = (src) => { let i = IM[src]; if (!i) { i = new Image(); i.decoding = 'async'; i.src = src; IM[src] = i; } return i; };
  const ok = (i) => i && ((i.complete && i.naturalWidth > 0) || i instanceof HTMLCanvasElement);
  // SVGs with only a viewBox report a tiny default size, so draw each one once into a big canvas.
  const RASTER = {};
  const raster = (src, W, H) => {
    const key = `${src}@${W}x${H}`;
    if (RASTER[key]) return RASTER[key];
    const im = img(src);
    if (!(im.complete && im.naturalWidth > 0)) return null;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').drawImage(im, 0, 0, W, H);
    RASTER[key] = c;
    return c;
  };
  const SRC = {
    santa: '/img/art/santa-sprite.svg',
    tree: '/img/art/tree-sprite.svg',
    plow: '/img/art/extracted/plow.svg',
    gifts: ['/img/art/extracted/gift0.svg', '/img/art/extracted/gift1.svg', '/img/art/extracted/gift2.svg'],
  };
  const GIFT_AR = [36.6 / 50.6, 53.6 / 60.2, 36.9 / 54.5];
  const SANTA_BOX = [0.218, 0.291, 0.781, 0.707]; // visible part of the 1920×1080 sprite
  const TREE_BOX = [0.088, 0.072, 0.86, 0.898];
  const CAN_FILTER = (() => { try { const c = document.createElement('canvas').getContext('2d'); c.filter = 'blur(1px)'; return c.filter === 'blur(1px)'; } catch (e) { return false; } })();

  /* ───────────── noise ───────────── */
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vnoise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
  };
  const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15;

  /* ───────────── drawing helpers ───────────── */
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else { ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  }
  function sky(ctx, w, h, top = '#121c2d', bot = '#261422') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  function stars(ctx, w, h, seed = 1, n = 26, t = 0) {
    ctx.fillStyle = '#fff7f0';
    for (let i = 0; i < n; i++) {
      const x = hash(i, seed) * w, y = hash(seed, i * 3.1) * h * 0.55;
      ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.7 + i));
      ctx.fillRect(x, y, 1.2, 1.2);
    }
    ctx.globalAlpha = 1;
  }
  function win(ctx, x, y, w, h, seed = 0) {
    ctx.save();
    rr(ctx, x, y, w, h, 5);
    ctx.fillStyle = 'rgba(255,247,240,.12)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,247,240,.2)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,247,240,.2)'; ctx.fillRect(x, y, w, 11);
    ctx.fillStyle = 'rgba(255,247,240,.5)';
    for (let i = 0; i < 3; i++) ctx.fillRect(x + w - 9 - i * 8, y + 4.5, 4, 2);
    ctx.fillStyle = 'rgba(255,247,240,.1)';
    const rows = Math.max(1, Math.floor((h - 20) / 9));
    for (let i = 0; i < rows; i++) ctx.fillRect(x + 8, y + 19 + i * 9, (w - 16) * (0.35 + 0.55 * hash(i, seed + 3)), 3);
    ctx.restore();
  }
  function taskbar(ctx, w, h, tb = 16) {
    ctx.fillStyle = 'rgba(12,16,28,.95)';
    ctx.fillRect(0, h - tb, w, tb);
    ctx.fillStyle = 'rgba(255,255,255,.24)';
    for (let i = -2; i < 2; i++) ctx.fillRect(w / 2 + i * 12 + 2, h - tb / 2 - 3.5, 7, 7);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(w - 26, h - tb / 2 - 2, 18, 4);
  }
  // Snow pile: heights over [x0, x0+span] sitting on line y = base.
  const taper = (H, i) => H[i] * Math.min(1, (i + 0.7) / 3, (H.length - i - 0.3) / 3);
  function pile(ctx, x0, span, base, H) {
    const n = H.length, dx = span / (n - 1);
    ctx.beginPath();
    ctx.moveTo(x0, base + 0.5);
    ctx.lineTo(x0, base - taper(H, 0));
    for (let i = 1; i < n; i++) {
      const pxh = taper(H, i - 1), h2 = taper(H, i);
      ctx.quadraticCurveTo(x0 + (i - 1) * dx, base - pxh, x0 + (i - 0.5) * dx, base - (pxh + h2) / 2);
    }
    ctx.lineTo(x0 + span, base - taper(H, n - 1));
    ctx.lineTo(x0 + span, base + 0.5);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, base - 18, 0, base + 1);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d3dcea');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(110,130,168,.38)'; ctx.lineWidth = 0.8; ctx.stroke();
  }
  const pIdx = (H, x0, span, x) => ((x - x0) / span) * (H.length - 1);
  function hAt(H, x0, span, x) {
    const f = pIdx(H, x0, span, x);
    if (f < 0 || f > H.length - 1) return 0;
    const i = Math.floor(f), t = f - i;
    return lerp(taper(H, i), taper(H, Math.min(H.length - 1, i + 1)), t);
  }
  function addAt(H, x0, span, x, amt, spread = 2, cap = 99) {
    const f = pIdx(H, x0, span, x);
    for (let i = Math.floor(f - spread * 2); i <= Math.ceil(f + spread * 2); i++) {
      if (i < 0 || i >= H.length) continue;
      const d = (i - f) / spread;
      H[i] = Math.min(cap, H[i] + amt * Math.exp(-d * d));
    }
  }
  // Push the snow aside like a hand moving through it; returns how much was lifted.
  function dig(H, x0, span, x, r, floor = 1, push = 0) {
    const f = pIdx(H, x0, span, x), ri = (r / span) * (H.length - 1);
    let took = 0;
    for (let i = Math.floor(f - ri); i <= Math.ceil(f + ri); i++) {
      if (i < 0 || i >= H.length) continue;
      const d = Math.abs(i - f) / ri;
      const target = floor + d * d * (H[i] - floor);
      if (H[i] > target) { took += H[i] - target; H[i] = target; }
    }
    if (push && took > 0) {
      const side = Math.round(f + Math.sign(push) * (ri + 1));
      if (side >= 0 && side < H.length) addAt(H, x0, span, x0 + (side / (H.length - 1)) * span, took * 0.35, 1.5);
    }
    return took;
  }
  function star4(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
  }
  function star5(ctx, x, y, r, rot = -Math.PI / 2) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + (i * Math.PI) / 5, rr2 = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
    }
    ctx.closePath(); ctx.fill();
  }
  function cursor(ctx, x, y, down, a = 1) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    if (down) ctx.scale(0.88, 0.88);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 14); ctx.lineTo(3.6, 10.6); ctx.lineTo(6.2, 16); ctx.lineTo(8.6, 15);
    ctx.lineTo(6, 9.8); ctx.lineTo(10.6, 9.8); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.strokeStyle = '#141414'; ctx.lineWidth = 1.1; ctx.lineJoin = 'round'; ctx.stroke();
    if (down) { ctx.strokeStyle = 'rgba(232,189,114,.9)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  function drawGift(ctx, k, x, base, h, rot = 0, alpha = 1, filter) {
    const im = raster(SRC.gifts[k % 3], Math.round(GIFT_AR[k % 3] * 120), 120);
    if (!im) return;
    const w = h * GIFT_AR[k % 3];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, base - h / 2);
    ctx.rotate(rot);
    if (filter && CAN_FILTER) ctx.filter = filter;
    ctx.drawImage(im, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  function drawTree(ctx, x, base, h, rot = 0, sc = 1, filter, alpha = 1, slim = 1) {
    const im = raster(SRC.tree, 600, 600);
    if (!im) return;
    const [a, b, c, d] = TREE_BOX;
    const nw = 600, nh = 600;
    const sw = (c - a) * nw, sh = (d - b) * nh, w = (h * sw) / sh;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, base);
    ctx.rotate(rot);
    ctx.scale(sc * slim, sc);
    if (filter && CAN_FILTER) ctx.filter = filter;
    ctx.drawImage(im, a * nw, b * nh, sw, sh, -w / 2, -h, w, h);
    ctx.restore();
  }
  function drawSanta(ctx, x, y, w, rot = 0) {
    const im = raster(SRC.santa, 1280, 720);
    if (!im) return 0;
    const [a, b, c, d] = SANTA_BOX;
    const nw = 1280, nh = 720;
    const sw = (c - a) * nw, sh = (d - b) * nh, h = (w * sh) / sw;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.drawImage(im, a * nw, b * nh, sw, sh, 0, -h / 2, w, h);
    ctx.restore();
    return h;
  }
  function drawPlow(ctx, x, base, w, bounce = 0) {
    const im = raster(SRC.plow, 368, 152);
    if (!im) return;
    const h = (w * 76) / 184;
    ctx.drawImage(im, x, base - h + 2 + bounce, w, h);
  }
  function bubble(ctx, x, y, text, a = 1, size = 11) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `600 ${size}px ${BODY}`;
    const tw = ctx.measureText(text).width, pw = tw + 16, ph = size + 11;
    const bx = clamp(x - pw / 2, 4, ctx.canvas.width / (ctx.getTransform().a || 1) - pw - 4), by = y - ph - 7;
    rr(ctx, bx, by, pw, ph, ph / 2);
    ctx.fillStyle = '#FFF7F0'; ctx.fill();
    ctx.strokeStyle = '#E8BD72'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 4, by + ph - 0.5); ctx.lineTo(x + 1, by + ph + 6); ctx.lineTo(x + 5, by + ph - 0.5);
    ctx.fillStyle = '#FFF7F0'; ctx.fill();
    ctx.fillStyle = '#2A0D16'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(text, bx + 8, by + ph / 2 + 0.5);
    ctx.restore();
  }

  /* ───────────── snowballs and snowmen (drawn like the app's shader) ───────────── */
  const SCARVES = ['#D52D45', '#2F6B55', '#E8BD72', '#3B6FB6', '#E07A2E', '#8F1834', '#7B5BC4', '#EDEDED'];
  const newLook = () => ({
    face: Math.random() < 0.5 ? -1 : 1,
    scarf: pick(SCARVES),
    hat: pick(['top', 'brown', 'beanie', 'beanie', 'none']),
    arms: Math.random() < 0.7,
    buttons: Math.random() < 0.5 ? 2 : 3,
    carrot: rand(0.8, 1.3),
    seed: Math.random() * 10,
  });
  function snowball(ctx, x, y, r) {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#eef2f8'); g.addColorStop(1, '#c7d1e1');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(105,125,165,.45)'; ctx.lineWidth = 0.8; ctx.stroke();
  }
  function centers(rs, base) {
    const cs = [];
    let c = base - rs[0] * 0.9;
    for (let i = 0; i < rs.length; i++) {
      if (i) c -= (rs[i - 1] + rs[i]) * 0.8;
      cs.push(c);
    }
    return cs;
  }
  function snowman(ctx, x, base, rs, L, t = 0) {
    const cs = centers(rs, base);
    ctx.save();
    if (L && rs.length === 3) {
      ctx.translate(x, base); ctx.rotate(Math.sin(t * 1.6 + L.seed) * 0.035); ctx.translate(-x, -base);
      const r1 = rs[1], c1 = cs[1];
      if (L.arms) {
        ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = Math.max(1.1, r1 * 0.13); ctx.lineCap = 'round';
        for (const s of [-1, 1]) {
          const wave = s === L.face ? Math.sin(t * 3 + L.seed) * 0.15 : 0;
          const ex = x + s * r1 * 2.05, ey = c1 - r1 * (0.65 + wave);
          ctx.beginPath(); ctx.moveTo(x + s * r1 * 0.75, c1 - r1 * 0.05); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(lerp(x + s * r1 * 0.75, ex, 0.7), lerp(c1, ey, 0.7)); ctx.lineTo(ex - s * r1 * 0.05, ey - r1 * 0.42); ctx.stroke();
        }
      }
    }
    // shadow
    ctx.fillStyle = 'rgba(20,28,48,.22)';
    ctx.beginPath(); ctx.ellipse(x, base + 0.5, rs[0] * 1.05, rs[0] * 0.22, 0, 0, TAU); ctx.fill();
    for (let i = 0; i < rs.length; i++) snowball(ctx, x, cs[i], rs[i]);
    if (L && rs.length === 3) {
      const f = L.face, r1 = rs[1], c1 = cs[1], r2 = rs[2], c2 = cs[2];
      ctx.fillStyle = '#1b1b22';
      for (let b = 0; b < L.buttons; b++) { ctx.beginPath(); ctx.arc(x + f * r1 * 0.12, c1 - r1 * 0.3 + b * r1 * 0.36, Math.max(0.9, r1 * 0.1), 0, TAU); ctx.fill(); }
      // scarf with a tail on the far side
      ctx.fillStyle = L.scarf;
      ctx.beginPath(); ctx.ellipse(x, c2 + r2 * 0.78, r2 * 1.02, r2 * 0.3, 0, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(x - f * r2 * 0.45, c2 + r2 * 0.85); ctx.rotate(-f * 0.18 + Math.sin(t * 2.2 + L.seed) * 0.08);
      ctx.fillRect(-r2 * 0.18, 0, r2 * 0.36, r2 * 1.15);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-r2 * 0.18, r2 * 0.95, r2 * 0.36, r2 * 0.12);
      ctx.restore();
      // face
      ctx.fillStyle = '#1b1b22';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + f * r2 * 0.14 + s * r2 * 0.3, c2 - r2 * 0.18, Math.max(0.9, r2 * 0.11), 0, TAU); ctx.fill(); }
      for (let k = 0; k < 4; k++) { const a = Math.PI * (0.3 + k * 0.13); ctx.beginPath(); ctx.arc(x + f * r2 * 0.1 + Math.cos(a) * r2 * 0.42, c2 + r2 * 0.05 + Math.sin(a) * r2 * 0.32, Math.max(0.6, r2 * 0.06), 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#e8772e';
      ctx.beginPath(); ctx.moveTo(x + f * r2 * 0.12, c2 - r2 * 0.06); ctx.lineTo(x + f * r2 * (0.12 + 0.85 * L.carrot), c2 + r2 * 0.02); ctx.lineTo(x + f * r2 * 0.12, c2 + r2 * 0.16); ctx.closePath(); ctx.fill();
      // hat
      if (L.hat === 'top' || L.hat === 'brown') {
        ctx.save(); ctx.translate(x, c2 - r2 * 0.72); ctx.rotate(-f * 0.12);
        ctx.fillStyle = L.hat === 'top' ? '#1f1f26' : '#5a3b22';
        ctx.fillRect(-r2 * 0.8, -r2 * 0.12, r2 * 1.6, r2 * 0.2);
        ctx.fillRect(-r2 * 0.52, -r2 * 1.05, r2 * 1.04, r2 * 0.98);
        ctx.fillStyle = L.scarf; ctx.fillRect(-r2 * 0.52, -r2 * 0.33, r2 * 1.04, r2 * 0.2);
        ctx.restore();
      } else if (L.hat === 'beanie') {
        ctx.save(); ctx.translate(x, c2 - r2 * 0.55); ctx.rotate(-f * 0.08);
        ctx.fillStyle = L.scarf;
        ctx.beginPath(); ctx.ellipse(0, 0, r2 * 0.86, r2 * 0.75, 0, Math.PI, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(-r2 * 0.9, -r2 * 0.08, r2 * 1.8, r2 * 0.24);
        ctx.fillStyle = '#fbfbfb'; ctx.beginPath(); ctx.arc(0, -r2 * 0.82, r2 * 0.26, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
    return cs;
  }

  /* ───────────── particles ───────────── */
  class Flakes {
    constructor(n, w, h) { this.a = []; for (let i = 0; i < n; i++) this.a.push(this.mk(w, h, true)); }
    mk(w, h, any, f = {}) {
      const z = Math.random();
      f.x = Math.random() * w; f.y = any ? Math.random() * h : rand(-12, -2); f.py = f.y;
      f.z = z; f.r = 0.55 + z * 1.6; f.v = 16 + z * 30; f.ph = Math.random() * TAU;
      return f;
    }
    update(dt, w, h, wind = 12, count = this.a.length, speed = 1, t = 0, land) {
      const n = Math.min(count, this.a.length);
      for (let i = 0; i < n; i++) {
        const f = this.a[i];
        f.py = f.y; f.px = f.x;
        f.y += f.v * speed * dt;
        f.x += (wind * (0.45 + f.z * 0.8) + Math.sin(t * 1.3 + f.ph) * 7) * dt;
        if (f.x > w + 6) f.x -= w + 12; else if (f.x < -6) f.x += w + 12;
        if ((land && land(f)) || f.y > h + 4) this.mk(w, h, false, f);
      }
    }
    draw(ctx, count = this.a.length, streak = 0, wind = 0) {
      const n = Math.min(count, this.a.length);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < n; i++) {
        const f = this.a[i];
        ctx.globalAlpha = 0.45 + f.z * 0.5;
        if (streak > 0.05) {
          ctx.lineWidth = f.r * 0.9;
          ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - wind * 0.035 * streak * (0.5 + f.z), f.y - f.v * 0.05 * streak); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
  }
  class Bits {
    constructor() { this.a = []; }
    add(x, y, vx, vy, r = rand(1, 2.4), col = '#ffffff', life = 4) { if (this.a.length < 260) this.a.push({ x, y, vx, vy, r, col, life, age: 0 }); }
    burst(x, y, n, sp = 140, up = 80, r = 2) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(0.3, 1) * sp; this.add(x, y, Math.cos(a) * s, Math.sin(a) * s - up, rand(r * 0.5, r * 1.3)); } }
    update(dt, land, g = 650) {
      for (let i = this.a.length - 1; i >= 0; i--) {
        const b = this.a[i];
        b.age += dt; b.vy += g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.age > b.life || (land && land(b))) this.a.splice(i, 1);
      }
    }
    draw(ctx) {
      for (const b of this.a) {
        ctx.fillStyle = b.col; ctx.globalAlpha = clamp((b.life - b.age) * 2, 0, 1);
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
  class Sparks {
    constructor() { this.a = []; }
    add(x, y, n = 1, sp = 50, col = '#F7E2B5', size = 3) {
      for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(0.2, 1) * sp; this.a.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - sp * 0.2, life: rand(0.6, 1.3), age: 0, s: rand(size * 0.5, size), col }); }
      if (this.a.length > 300) this.a.splice(0, this.a.length - 300);
    }
    update(dt) {
      for (let i = this.a.length - 1; i >= 0; i--) {
        const p = this.a[i];
        p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; p.vx *= 0.98;
        if (p.age > p.life) this.a.splice(i, 1);
      }
    }
    draw(ctx) {
      for (const p of this.a) {
        const k = 1 - p.age / p.life;
        ctx.globalAlpha = k; ctx.fillStyle = p.col;
        star4(ctx, p.x, p.y, p.s * (0.6 + 0.4 * Math.sin(p.age * 18)));
      }
      ctx.globalAlpha = 1;
    }
  }

  /* ───────────── Stage: canvas, pointer, ghost-cursor demos ───────────── */
  class Stage {
    constructor(el, make) {
      this.el = el;
      this.cv = document.createElement('canvas');
      this.cv.className = 'wl-canvas';
      this.cv.setAttribute('aria-hidden', 'true');
      el.prepend(this.cv);
      this.ctx = this.cv.getContext('2d');
      this.w = 0; this.h = 0; this.t = 0;
      this.userT = -99;
      this.p = { x: -99, y: -99, px: -99, py: -99, vx: 0, vy: 0, down: false, ts: 0 };
      this.demo = null; this.ghost = null;
      this.visible = false; this.raf = 0; this.last = 0;
      this.resize();
      this.sc = make(this);
      this.sc.resize && this.sc.resize(this.w, this.h);
      this.bind();
      const io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible) {
          this.resize(true);
          if (RM) { this.warm(); }
          else if (!this.raf) { this.last = now(); this.raf = requestAnimationFrame((ts) => this.loop(ts)); }
        }
      }, { threshold: 0.04 });
      io.observe(el);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && this.visible && !this.raf && !RM) { this.last = now(); this.raf = requestAnimationFrame((ts) => this.loop(ts)); }
      });
      if (window.ResizeObserver) new ResizeObserver(() => this.resize(true)).observe(el);
    }
    warm() { for (let i = 0; i < 180; i++) this.step(1 / 60, false); this.draw(); }
    resize(notify) {
      const r = this.el.getBoundingClientRect();
      const w = Math.round(Math.max(200, r.width)), h = Math.round(Math.max(120, r.height));
      if (w === this.w && h === this.h) return;
      this.w = w; this.h = h;
      const d = Math.min(window.devicePixelRatio || 1, 2);
      this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d);
      this.ctx.setTransform(d, 0, 0, d, 0, 0);
      if (notify && this.sc && this.sc.resize) { this.stopDemo(); this.sc.resize(w, h); }
    }
    local(e) {
      const r = this.cv.getBoundingClientRect();
      return { x: ((e.clientX - r.left) * this.w) / r.width, y: ((e.clientY - r.top) * this.h) / r.height };
    }
    ptr(x, y, down) {
      const p = this.p, ts = now();
      const dt = Math.max(0.008, ts - (p.ts || ts - 0.016));
      if (p.x > -90) { p.vx = lerp(p.vx, (x - p.x) / dt, 0.55); p.vy = lerp(p.vy, (y - p.y) / dt, 0.55); }
      p.px = p.x; p.py = p.y; p.x = x; p.y = y; p.ts = ts;
      if (down !== undefined) p.down = down;
    }
    touched() { this.userT = this.t; if (this.demo) this.stopDemo(); }
    bind() {
      const el = this.el;
      el.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        const q = this.local(e);
        this.touched(); this.ptr(q.x, q.y, true);
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        this.sc.down && this.sc.down(this.p);
        if (RM) { this.step(1 / 60); this.draw(); }
      });
      el.addEventListener('pointermove', (e) => {
        const q = this.local(e);
        this.touched(); this.ptr(q.x, q.y);
        this.sc.move && this.sc.move(this.p);
        if (RM) { this.step(1 / 60); this.draw(); }
      });
      const up = () => { if (!this.p.down) return; this.p.down = false; this.sc.up && this.sc.up(this.p); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', () => { this.p.x = -99; this.p.y = -99; this.sc.leave && this.sc.leave(); });
      el.addEventListener('dblclick', () => { this.touched(); this.sc.dbl && this.sc.dbl(this.p); });
    }
    idle(sec = 4) { return !this.demo && this.t - this.userT > sec; }
    /* steps: functions returning keys [[dur, x, y, down, linear?]] or a wait in seconds */
    play(steps, done) {
      this.demo = { steps, i: -1, keys: null, k: 0, kt: 0, started: false, done };
      this.ghost = { x: this.w + 14, y: this.h * 0.45, down: false, a: 0 };
      this.next();
    }
    next() {
      const d = this.demo;
      if (!d) return;
      d.i++;
      if (d.i >= d.steps.length) { const done = d.done; this.stopDemo(true); done && done(); return; }
      const st = d.steps[d.i];
      let r = typeof st === 'function' ? st(this) : st;
      if (!this.demo) return;
      if (r == null || typeof r === 'number') r = [[r || 0.01, null, null, this.ghost.down]];
      d.keys = r; d.k = 0; d.kt = 0; d.started = false;
    }
    stopDemo(keepGhostFade) {
      if (!this.demo) return;
      if (this.ghost && this.ghost.down) { this.ghost.down = false; this.p.down = false; this.sc.up && this.sc.up(this.p); }
      this.demo = null;
      if (!keepGhostFade) this.ghost = null;
      this.sc.demoEnd && this.sc.demoEnd();
    }
    runDemo(dt) {
      const d = this.demo, g = this.ghost;
      if (!d) { if (g) { g.a -= dt * 2; if (g.a <= 0) this.ghost = null; } return; }
      g.a = Math.min(1, g.a + dt * 3);
      const key = d.keys[d.k];
      const tx = key[1] == null ? g.x : key[1], ty = key[2] == null ? g.y : key[2];
      if (!d.started) {
        d.started = true; d.fx = g.x; d.fy = g.y;
        const want = !!key[3];
        if (want !== g.down) {
          g.down = want;
          if (want) { this.ptr(g.x, g.y, true); this.sc.down && this.sc.down(this.p); }
          else { this.p.down = false; this.sc.up && this.sc.up(this.p); }
          if (!this.demo) return;
        }
      }
      d.kt += dt;
      const u = key[0] > 0 ? clamp(d.kt / key[0], 0, 1) : 1;
      const e = key[4] ? u : easeIO(u);
      g.x = lerp(d.fx, tx, e); g.y = lerp(d.fy, ty, e);
      this.ptr(g.x, g.y);
      this.sc.move && this.sc.move(this.p);
      if (u >= 1 && this.demo === d) { d.k++; d.kt = 0; d.started = false; if (d.k >= d.keys.length) this.next(); }
    }
    step(dt, demo = true) { this.t += dt; if (demo) this.runDemo(dt); this.sc.update(dt); }
    draw() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);
      this.sc.draw(ctx);
      if (this.ghost && this.ghost.a > 0) cursor(ctx, this.ghost.x, this.ghost.y, this.ghost.down, clamp(this.ghost.a, 0, 1));
    }
    loop() {
      this.raf = 0;
      if (!this.visible || document.hidden) return;
      const n = now();
      const dt = Math.min(0.05, n - this.last);
      this.last = n;
      this.step(dt);
      this.draw();
      this.raf = requestAnimationFrame((ts) => this.loop(ts));
    }
    ctrls(labels, cb, pos = 'tl') {
      const box = document.createElement('div');
      box.className = `wl-ctrls wl-${pos}`;
      const btns = labels.map((label, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'wl-chip'; b.textContent = label;
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', (e) => { e.stopPropagation(); this.touched(); cb(i, b); if (RM) { this.step(1 / 60); this.draw(); } });
        box.appendChild(b);
        return b;
      });
      this.el.appendChild(box);
      return { btns, set: (i) => btns.forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-pressed', String(j === i)); }) };
    }
    pill(text) {
      const p = document.createElement('span');
      p.className = 'feat-pill wl-pill'; p.textContent = text;
      this.el.appendChild(p);
      return p;
    }
  }

  const TB = 16;
  const SCENES = {};

  /* 1 ── Snow that settles (with your cursor in it) ───────────── */
  SCENES.settle = (s) => {
    let W, P, TP, fl, home;
    const bits = new Bits();
    let drag = null, lastX = 0, lastY = 0, next = 3;
    const wx = () => W.x - 1, ww = () => W.w + 2;
    return {
      resize(w, h) {
        W = { x: w * 0.22, y: h * 0.34, w: w * 0.46, h: h * 0.34 };
        home = { x: W.x, y: W.y }; lastX = W.x; lastY = W.y;
        P = new Float32Array(46).fill(3); TP = new Float32Array(90).fill(3.5);
        fl = new Flakes(80, w, h);
      },
      down(p) {
        if (p.x > W.x && p.x < W.x + W.w && p.y > W.y - 8 && p.y < W.y + W.h) drag = { ox: p.x - W.x, oy: p.y - W.y };
      },
      move(p) {
        const { w, h } = s;
        if (drag && p.down) {
          W.x = clamp(p.x - drag.ox, 4, w - W.w - 4);
          W.y = clamp(p.y - drag.oy, 24, h - TB - W.h - 8);
          return;
        }
        const speed = Math.abs(p.x - p.px);
        // your mouse in the snow: the cursor pushes through settled snow
        const tbTop = h - TB - hAt(TP, 0, w, p.x);
        if (p.y > tbTop - 6 && p.y < h) {
          const took = dig(TP, 0, w, p.x, 10, 0.8, p.vx);
          if (took > 0.3) for (let i = 0; i < 2; i++) bits.add(p.x + rand(-4, 4), tbTop, p.vx * 0.15 + rand(-20, 20), rand(-90, -40), rand(0.8, 1.6));
        }
        const wTop = W.y - hAt(P, wx(), ww(), p.x);
        if (p.x > W.x && p.x < W.x + W.w && p.y > wTop - 6 && p.y < W.y + 3 && speed > 0.5) {
          const took = dig(P, wx(), ww(), p.x, 8, 0.6, p.vx);
          if (took > 0.3) bits.add(p.x, wTop, p.vx * 0.15, rand(-70, -30), rand(0.8, 1.5));
        }
      },
      up() { drag = null; },
      update(dt) {
        const { w, h, t } = s;
        // moving a window shakes its snow off
        const vx = (W.x - lastX) / Math.max(dt, 1e-3), vy = (W.y - lastY) / Math.max(dt, 1e-3);
        const sp = Math.hypot(vx, vy);
        if (sp > 50) {
          const rate = Math.min(0.9, (sp / 420) * dt * 6);
          const dx = ww() / (P.length - 1);
          for (let i = 0; i < P.length; i++) {
            const take = P[i] * rate;
            P[i] -= take;
            if (take > 0.08 && Math.random() < 0.6) bits.add(wx() + i * dx, W.y - P[i] - 1, vx * 0.5 + rand(-25, 25), Math.min(vy, 0) * 0.3 + rand(-50, 10), 1 + take * 1.2);
          }
        }
        lastX = W.x; lastY = W.y;
        fl.update(dt, w, h, 10, 80, 1, t, (f) => {
          const top = W.y - hAt(P, wx(), ww(), f.x);
          if (f.x > W.x && f.x < W.x + W.w && f.py <= top && f.y >= top) { addAt(P, wx(), ww(), f.x, 0.45, 2, 13); return true; }
          const tb = h - TB - hAt(TP, 0, w, f.x);
          if (f.y >= tb) { addAt(TP, 0, w, f.x, 0.28, 2.5, 11); return true; }
          return false;
        });
        bits.update(dt, (b) => {
          if (b.vy > 0) {
            const top = W.y - hAt(P, wx(), ww(), b.x);
            if (b.x > W.x && b.x < W.x + W.w && b.y >= top && b.y < top + 6) { addAt(P, wx(), ww(), b.x, b.r * 0.35, 1.5, 13); return true; }
            if (b.y >= h - TB - hAt(TP, 0, w, b.x)) { addAt(TP, 0, w, b.x, b.r * 0.4, 2, 12); return true; }
          }
          return b.y > h + 10;
        });
        // slow melt keeps it alive
        for (let i = 0; i < P.length; i++) P[i] = Math.max(0.5, P[i] - 0.06 * dt);
        for (let i = 0; i < TP.length; i++) TP[i] = Math.max(0.8, TP[i] - 0.05 * dt);
        if (!drag && s.idle(3) && s.t > next) {
          s.play([
            () => [[0.7, W.x + W.w * 0.5, W.y + 5, false]],
            () => [[0.12, null, null, true], [0.35, W.x + W.w * 0.5 + 46, W.y - 4, true], [0.3, W.x + W.w * 0.5 - 26, W.y + 10, true], [0.35, home.x + W.w * 0.5, home.y + 5, true], [0.15, null, null, false]],
            0.6,
            () => [[0.6, 12, h - TB - 3, false], [1.8, w - 12, h - TB - 4, false, 1]],
            () => [[0.5, w + 16, h * 0.4, false]],
          ], () => { next = s.t + 7; });
        }
      },
      draw(ctx) {
        const { w, h } = s;
        sky(ctx, w, h);
        win(ctx, W.x, W.y, W.w, W.h, 1);
        pile(ctx, wx(), ww(), W.y + 0.5, P);
        taskbar(ctx, w, h);
        pile(ctx, 0, w, h - TB + 0.5, TP);
        bits.draw(ctx);
        fl.draw(ctx, 80);
      },
    };
  };

  /* 2 ── Blizzard ───────────── */
  SCENES.blizzard = (s) => {
    let W, P, TP, fl, k = 0, target = 0, gifts = [], next = 3;
    const ui = s.ctrls([T('Normal', 'عادي'), T('Blizzard', 'عاصفة')], (i) => { target = i; ui.set(i); next = s.t + 8; });
    ui.set(0);
    return {
      resize(w, h) {
        W = { x: w * 0.07, y: h * 0.44, w: w * 0.36, h: h * 0.3 };
        P = new Float32Array(40).fill(3); TP = new Float32Array(90).fill(3);
        fl = new Flakes(460, w, h);
        gifts = [{ x: w * 0.72, rot: 0, vx: 0, hop: 0, k: 0 }, { x: w * 0.86, rot: 0, vx: 0, hop: 0, k: 1 }];
      },
      update(dt) {
        const { w, h, t } = s;
        k = target ? Math.min(1, k + dt / 1.4) : Math.max(0, k - dt / 4.5);
        const wind = lerp(12, 240, k) + Math.sin(t * 1.4) * lerp(5, 70, k);
        this.wind = wind;
        fl.update(dt, w, h, wind, Math.round(lerp(70, 460, k)), lerp(1, 2.3, k), t);
        const rate = lerp(0.15, 4.2, k);
        for (let i = 0; i < P.length; i++) P[i] = Math.min(lerp(6, 21, k) + 0 * i, P[i] + rate * dt * (0.5 + (i / P.length) * 1.1) * rand(0.6, 1.4));
        for (let i = 0; i < TP.length; i++) TP[i] = Math.min(lerp(5, 16, Math.max(k, TP[i] / 16)), TP[i] + rate * 0.7 * dt * rand(0.6, 1.4));
        if (k < 0.05) { for (let i = 0; i < P.length; i++) P[i] = Math.max(3, P[i] - 0.25 * dt); for (let i = 0; i < TP.length; i++) TP[i] = Math.max(3, TP[i] - 0.2 * dt); }
        for (const g of gifts) {
          if (k > 0.55) { g.vx += (wind * 0.35 - g.vx) * dt * 1.5; g.hop = Math.abs(Math.sin(t * 9 + g.k)) * 3 * k; }
          else { g.vx *= Math.pow(0.05, dt); g.hop *= 0.9; g.rot = lerp(g.rot, Math.round(g.rot / (Math.PI / 2)) * (Math.PI / 2), Math.min(1, dt * 4)); }
          g.x += g.vx * dt; g.rot += g.vx * dt * 0.06;
          if (g.x > w + 16) g.x = -16;
        }
        if (s.idle(3) && s.t > next) { target = 1 - target; ui.set(target); next = s.t + (target ? 6.5 : 5); }
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h);
        win(ctx, W.x, W.y, W.w, W.h, 2);
        pile(ctx, W.x - 1, W.w + 2, W.y + 0.5, P);
        const tb = h - TB - hAt(TP, 0, w, w * 0.58) + 2;
        drawTree(ctx, w * 0.58, tb, h * 0.4, Math.sin(t * lerp(1.2, 7, k)) * lerp(0.02, 0.18, k) + lerp(0, 0.12, k));
        for (const g of gifts) drawGift(ctx, g.k, g.x, h - TB - hAt(TP, 0, w, g.x) + 2 - g.hop, h * 0.11, g.rot);
        taskbar(ctx, w, h);
        pile(ctx, 0, w, h - TB + 0.5, TP);
        if (k > 0.02) { ctx.fillStyle = `rgba(214,224,240,${0.1 * k})`; ctx.fillRect(0, 0, w, h); }
        fl.draw(ctx, Math.round(lerp(70, 460, k)), k, this.wind || 0);
      },
    };
  };

  /* 3 ── Snowballs and snowmen ───────────── */
  SCENES.snowman = (s) => {
    let W, P, fl, stacks = [], held = null, proj = [], next = 2;
    const bits = new Bits(), sparks = new Sparks();
    const scrub = { dir: 0, count: 0, last: -9, took: 0 };
    let R0 = 6, RMAX = 13;
    const surf = (x) => W.y - hAt(P, W.x, W.w, x);
    const onWin = (x) => x > W.x + 6 && x < W.x + W.w - 6;
    const hitStack = (p) => {
      for (let i = stacks.length - 1; i >= 0; i--) {
        const st = stacks[i];
        if (st.fall) continue;
        const cs = centers(st.balls, st.y);
        for (let j = 0; j < cs.length; j++) if (Math.hypot(p.x - st.x, p.y - cs[j]) < st.balls[j] + 5) return st;
      }
      return null;
    };
    const smash = (st, x, y) => {
      const cs = centers(st.balls, st.y);
      st.balls.forEach((r, j) => bits.burst(st.x, cs[j], Math.round(r * 2.4), 170, 120, 2));
      sparks.add(x ?? st.x, y ?? cs[cs.length - 1], 6, 50, '#ffffff', 2.4);
      stacks.splice(stacks.indexOf(st), 1);
    };
    const settle = (st) => {
      if (st.balls.length === 3) {
        st.balls.sort((a, b) => b - a);
        st.balls[1] = Math.min(st.balls[1], st.balls[0] * 0.82); st.balls[2] = Math.min(st.balls[2], st.balls[1] * 0.82);
        if (!st.look) { st.look = newLook(); const cs = centers(st.balls, st.y); sparks.add(st.x, cs[2], 16, 70); }
      }
    };
    const reset = () => { stacks = []; proj = []; held = null; P.fill(9); };
    const topOf = (st) => { const cs = centers(st.balls, st.y); return { x: st.x, y: cs[cs.length - 1] }; };
    const scrubKeys = (x, n, amp = 15) => {
      const y = surf(x) - 2;
      const k = [[0.5, x - amp, y - 34, false], [0.2, x - amp, y - 34, false], [0.15, x - amp, y, false]];
      for (let i = 0; i < n; i++) k.push([0.15, x + (i % 2 ? -amp : amp), y, false, 1]);
      return k;
    };
    const dragKeys = (a, b) => {
      if (!a || !b) return 0.2;
      const ta = topOf(a), tb = topOf(b);
      return [[0.5, ta.x, ta.y, false], [0.14, ta.x, ta.y, true], [0.7, tb.x, tb.y - 26, true], [0.2, null, null, false], [0.3, tb.x + 30, tb.y - 40, false]];
    };
    return {
      resize(w, h) {
        W = { x: w * 0.05, y: h * 0.6, w: w * 0.9, h: h * 0.5 };
        R0 = Math.max(5, h * 0.03); RMAX = Math.max(10, h * 0.066);
        P = new Float32Array(72).fill(9);
        fl = new Flakes(40, w, h);
        stacks = []; proj = []; held = null;
      },
      down(p) {
        const st = hitStack(p);
        if (!st) return;
        if (st.balls.length === 3) { held = { balls: st.balls, look: st.look }; stacks.splice(stacks.indexOf(st), 1); }
        else { held = { balls: [st.balls.pop()], look: null }; if (!st.balls.length) stacks.splice(stacks.indexOf(st), 1); }
        held.x = p.x; held.y = p.y;
      },
      move(p) {
        if (held) { held.x = p.x; held.y = p.y; return; }
        if (!onWin(p.x) || Math.abs(p.y - surf(p.x)) > 16) return;
        scrub.mv = s.t;
        if (scrub.count >= 1) dig(P, W.x, W.w, p.x, 8, 2.5, 0);
        if (Math.abs(p.vx) > 55) {
          const d = Math.sign(p.vx);
          if (scrub.dir && d !== scrub.dir) {
            scrub.count++; scrub.last = s.t;
            const prevTurn = scrub.turn == null ? p.x : scrub.turn;
            scrub.turn = p.x;
            // from the third change of direction the held snow becomes a ball, and scrubbing beside it grows it
            if (scrub.count >= 3) {
              const cx = clamp((prevTurn + p.x) / 2, W.x + 12, W.x + W.w - 12), span = Math.abs(p.x - prevTurn);
              const near = stacks.find((q) => !q.fall && q.balls.length === 1 && Math.abs(q.x - cx) < q.balls[0] + span / 2 + 8);
              if (near) {
                near.balls[0] = Math.min(RMAX, near.balls[0] + 1.05);
                near.x = lerp(near.x, cx, 0.25); // it rolls along under your hand
              } else if (stacks.length < 6 && !stacks.some((q) => Math.abs(q.x - cx) < q.balls[q.balls.length - 1] + R0 + 4)) {
                stacks.push({ x: cx, y: surf(cx), balls: [R0], look: null });
                sparks.add(cx, surf(cx) - R0, 5, 30, '#ffffff', 2);
              }
            }
          }
          scrub.dir = d;
        }
      },
      up(p) {
        if (!held) return;
        const sp = Math.hypot(p.vx, p.vy);
        if (held.balls.length === 1 && sp > 480) {
          let vx = p.vx * 0.9, vy = p.vy * 0.9;
          // aim helps a quick flick find the snowman it was meant for
          const tgt = stacks.filter((q) => !q.fall && Math.sign(q.x - held.x) === Math.sign(vx) && Math.abs(q.x - held.x) > 20).sort((a, b) => Math.abs(a.x - held.x) - Math.abs(b.x - held.x))[0];
          if (tgt) {
            const cs = centers(tgt.balls, tgt.y), ty = cs[Math.min(1, cs.length - 1)];
            const tt = Math.abs((tgt.x - held.x) / vx);
            if (tt < 1) vy = lerp(vy, (ty - held.y - 0.5 * 900 * tt * tt) / tt, 0.75);
          }
          proj.push({ x: held.x, y: held.y, vx, vy, r: held.balls[0] });
        } else {
          const st = { x: held.x, y: held.y + held.balls[0] * 0.9, balls: held.balls, look: held.look, fall: true, vy: Math.max(0, p.vy * 0.2) };
          st.into = stacks.find((q) => !q.fall && Math.abs(q.x - st.x) < q.balls[q.balls.length - 1] + st.balls[0] * 0.8 && q.balls.length + st.balls.length <= 3 && !q.look && !st.look);
          if (st.into) st.x = st.into.x;
          stacks.push(st);
        }
        held = null;
      },
      demoEnd() {},
      update(dt) {
        const { w, h, t } = s;
        if (t - (scrub.mv || -9) > 0.45 && (scrub.count || scrub.dir)) { scrub.count = 0; scrub.dir = 0; scrub.turn = null; }
        fl.update(dt, w, h, 8, 40, 1, t, (f) => {
          if (onWin(f.x) && f.py <= surf(f.x) && f.y >= surf(f.x)) { addAt(P, W.x, W.w, f.x, 0.35, 2, 12); return true; }
          return false;
        });
        for (let i = 0; i < P.length; i++) P[i] = Math.min(12, P[i] + 0.25 * dt);
        for (const st of stacks.slice()) {
          if (st.fall) {
            st.vy += 900 * dt; st.y += st.vy * dt;
            let land;
            if (st.into && stacks.includes(st.into)) {
              const q = st.into, rt = q.balls[q.balls.length - 1];
              land = topOf(q).y - (rt + st.balls[0]) * 0.8 + st.balls[0] * 0.9;
            } else { st.into = null; land = onWin(st.x) ? surf(st.x) : h + 40; }
            if (st.into && st.y >= land) {
              st.into.balls.push(...st.balls); stacks.splice(stacks.indexOf(st), 1); settle(st.into);
            } else if (!st.into && st.y >= land) {
              if (land > h) { stacks.splice(stacks.indexOf(st), 1); continue; }
              st.y = land; st.fall = false; st.vy = 0; settle(st);
            }
          } else st.y = surf(st.x) + 1;
        }
        for (let i = proj.length - 1; i >= 0; i--) {
          const b = proj[i];
          b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          let hit = null;
          for (const st of stacks) {
            if (st.fall) continue;
            const cs = centers(st.balls, st.y);
            for (let j = 0; j < cs.length; j++) if (Math.hypot(b.x - st.x, b.y - cs[j]) < st.balls[j] + b.r) { hit = st; break; }
            if (hit) break;
          }
          if (hit) { smash(hit, b.x, b.y); bits.burst(b.x, b.y, 8, 120, 60, 1.8); proj.splice(i, 1); continue; }
          if (onWin(b.x) && b.y >= surf(b.x) && b.vy > 0) { proj.splice(i, 1); bits.burst(b.x, b.y, 6, 70, 50, 1.6); stacks.length < 6 && stacks.push({ x: b.x, y: surf(b.x), balls: [b.r], look: null }); continue; }
          if (b.y > h + 20 || b.x < -30 || b.x > w + 30) proj.splice(i, 1);
        }
        bits.update(dt, (b) => {
          if (b.vy > 0 && onWin(b.x) && b.y >= surf(b.x)) { addAt(P, W.x, W.w, b.x, b.r * 0.3, 1.5, 13); return true; }
          return b.y > h + 10;
        });
        sparks.update(dt);
        if (s.idle(3.5) && t > next) {
          const X = (f) => W.x + W.w * f;
          s.play([
            () => { reset(); return 0.3; },
            () => scrubKeys(X(0.26), 9),
            () => scrubKeys(X(0.5), 8),
            () => scrubKeys(X(0.72), 7),
            0.3,
            () => dragKeys(stacks[1], stacks[0]),
            0.4,
            () => dragKeys(stacks.find((q) => q.balls.length === 1 && q !== stacks[0]), stacks[0]),
            1.6,
            () => scrubKeys(X(0.9), 7, 12),
            0.2,
            () => {
              const b = stacks.find((q) => q.balls.length === 1 && q.x > X(0.8));
              if (!b) return 0.2;
              const tp = topOf(b);
              return [[0.45, tp.x, tp.y, false], [0.14, null, null, true], [0.14, tp.x + 12, tp.y - 6, true], [0.09, tp.x - 80, tp.y - 26, true, 1], [0.01, null, null, false]];
            },
            1.4,
            () => [[0.5, w + 16, h * 0.3, false]],
          ], () => { next = s.t + 5; });
        }
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h);
        stars(ctx, w, h, 4, 18, t);
        win(ctx, W.x, W.y, W.w, W.h, 3);
        pile(ctx, W.x, W.w, W.y + 0.5, P);
        for (const st of stacks) snowman(ctx, st.x, st.y, st.balls, st.look, t);
        for (const b of proj) snowball(ctx, b.x, b.y, b.r);
        if (held) {
          const cs = centers(held.balls, held.y + held.balls[0] * 0.9);
          snowman(ctx, held.x, held.y + held.balls[0] * 0.9, held.balls, held.look, t);
          void cs;
        }
        bits.draw(ctx);
        sparks.draw(ctx);
        fl.draw(ctx, 40);
      },
    };
  };

  /* 4 ── Snowplow on patrol ───────────── */
  SCENES.plow = (s) => {
    let W, TP, WP, fl, truck, heap = 0, man, gift, lane = 0, next = 0, TW = 70;
    const bits = new Bits(), sparks = new Sparks();
    const ui = { set() {} };
    const setLane = (i) => {
      lane = i; ui.set(i);
      const x0 = i ? W.x : 0;
      sparks.add(truck.x + TW / 2, laneY() - 10, 8, 40);
      truck.x = x0 - TW * 0.6; truck.drop = 1; heap = 0;
      sparks.add(truck.x + TW / 2, laneY() - 10, 8, 40);
    };
    const laneY = () => (lane ? W.y : s.h - TB);
    const laneH = () => (lane ? WP : TP);
    const laneX = () => (lane ? W.x : 0);
    const laneS = () => (lane ? W.w : s.w);
    return {
      resize(w, h) {
        W = { x: w * 0.28, y: h * 0.4, w: w * 0.56, h: h * 0.3 };
        TW = Math.min(84, w * 0.25);
        TP = new Float32Array(100).fill(11); WP = new Float32Array(56).fill(8);
        fl = new Flakes(60, w, h);
        truck = { x: -TW, drop: 0 };
        man = { x: w * 0.66, alive: true, back: 0, look: newLook() };
        gift = { x: w * 0.4, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, state: 'rest', k: 2 };
        lane = 0; ui.set(0);
      },
      down() { setLane(1 - lane); },
      update(dt) {
        const { w, h, t } = s;
        fl.update(dt, w, h, 10, 60, 1, t);
        for (let i = 0; i < TP.length; i++) TP[i] = Math.min(12, TP[i] + 0.7 * dt);
        for (let i = 0; i < WP.length; i++) WP[i] = Math.min(9, WP[i] + 0.5 * dt);
        truck.drop = Math.max(0, truck.drop - dt * 3);
        truck.x += 48 * dt;
        const H = laneH(), x0 = laneX(), span = laneS(), blade = truck.x + TW;
        const n = H.length, dx = span / (n - 1);
        for (let i = 0; i < n; i++) {
          const x = x0 + i * dx;
          if (x > truck.x + TW * 0.15 && x < blade - 2 && H[i] > 1.2) { heap += (H[i] - 1.2) * 0.07; H[i] = 1.2; }
        }
        heap = Math.min(heap, 9);
        if (blade > x0 + span - 2 && heap > 0) {
          for (let i = 0; i < heap * 3; i++) bits.add(x0 + span, laneY() - rand(0, heap), rand(30, 90), rand(-40, 20), rand(1.4, 2.6));
          heap = 0;
        }
        if (!lane && man.alive && blade > man.x - 10) {
          // it crashes through snowmen
          const rs = [10, 7.5, 5.6].map((r) => (r * h) / 200);
          const cs = centers(rs, h - TB - hAt(TP, 0, w, man.x));
          rs.forEach((r, j) => { for (let q = 0; q < r * 2.5; q++) bits.add(man.x + rand(-r, r), cs[j] + rand(-r, r), rand(80, 260), rand(-260, -80), rand(1.2, 2.6)); });
          man.alive = false; man.back = t + 5;
        }
        if (!man.alive && t > man.back && truck.x > man.x + 40) { man.alive = true; man.look = newLook(); sparks.add(man.x, h - TB - 30, 10, 50); }
        if (!lane && gift.state === 'rest' && blade > gift.x - 6 && blade < gift.x + 20) { gift.state = 'fly'; gift.vx = rand(150, 220); gift.vy = rand(-260, -200); gift.vr = rand(6, 10); }
        if (gift.state === 'fly') {
          gift.vy += 700 * dt; gift.x += gift.vx * dt; gift.y += gift.vy * dt; gift.rot += gift.vr * dt;
          if (gift.y >= 0 && gift.vy > 0) { gift.y = 0; gift.state = 'rest'; gift.rot = Math.round(gift.rot / (Math.PI / 2)) * (Math.PI / 2); }
          if (gift.x > w + 20) { gift.x = w * 0.4; gift.y = 0; gift.rot = 0; gift.state = 'back'; gift.backT = t + 2; }
        }
        if (gift.state === 'back' && t > gift.backT && truck.x > w * 0.5) gift.state = 'rest';
        if (truck.x > x0 + span + 6) {
          if (lane) setLane(0);
          else { truck.x = -TW - 10; if (s.idle(4) && t > next) { setLane(1); next = t + 12; } }
        }
        bits.update(dt, (b) => b.y > h + 10 || (b.vy > 0 && b.y > h - TB - hAt(TP, 0, w, b.x) && (addAt(TP, 0, w, b.x, b.r * 0.25, 1.5, 13), true)));
        sparks.update(dt);
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h);
        win(ctx, W.x, W.y, W.w, W.h, 4);
        pile(ctx, W.x - 1, W.w + 2, W.y + 0.5, WP);
        taskbar(ctx, w, h);
        pile(ctx, 0, w, h - TB + 0.5, TP);
        if (man.alive) snowman(ctx, man.x, h - TB - hAt(TP, 0, w, man.x) + 1, [10, 7.5, 5.6].map((r) => (r * h) / 200), man.look, t);
        if (gift.state !== 'back') drawGift(ctx, gift.k, gift.x, h - TB - hAt(TP, 0, w, gift.x) + 2 + gift.y, h * 0.1, gift.rot);
        const base = laneY() - 0.8 - (truck.drop ? truck.drop * 14 : 0);
        if (heap > 0.2) {
          const r = 2 + Math.sqrt(heap) * 4;
          ctx.fillStyle = '#f4f7fc';
          ctx.beginPath(); ctx.ellipse(truck.x + TW + r * 0.55, base, r, r * 0.8, 0, Math.PI, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(110,130,168,.35)'; ctx.lineWidth = 0.8; ctx.stroke();
        }
        drawPlow(ctx, truck.x, base, TW, Math.sin(t * 22) * 0.4);
        bits.draw(ctx);
        sparks.draw(ctx);
        fl.draw(ctx, 60);
      },
    };
  };

  /* 5 ── Santa flies by ───────────── */
  SCENES.santa = (s) => {
    let TP, fl, fly = { u: -1 }, gifts = [], next = 1.2, turn = 0, SW = 150;
    const sparks = new Sparks();
    const send = () => {
      if (fly.u < 0) fly = { u: 0, dur: 6.8, off: false, said: false, drops: [0.3, 0.48, 0.66] };
      else fly.off = true; // pressing again calls him off
    };
    return {
      resize(w, h) { TP = new Float32Array(90).fill(5); fl = new Flakes(55, w, h); SW = Math.min(190, w * 0.52); gifts = []; },
      down() { send(); },
      update(dt) {
        const { w, h, t } = s;
        fl.update(dt, w, h, 8, 55, 1, t);
        if (fly.u >= 0) {
          fly.u += (dt / fly.dur) * (fly.off ? 1.6 : 1);
          const u = fly.u;
          fly.x = lerp(-SW * 1.05, w + 8, u);
          fly.y = h * 0.16 + Math.sin(u * Math.PI) * h * 0.13 - (fly.off ? Math.max(0, u - (fly.offU ?? (fly.offU = u))) * h * 2.4 : 0);
          fly.rot = Math.cos(u * Math.PI) * -0.12;
          if (!fly.off && u > 0.42 && !fly.said) { fly.said = true; fly.sayT = t; fly.text = turn++ % 2 ? T('Ho ho ho!', 'هو هو هو!') : T('Ho ho ho! Merry Christmas!', 'هو هو هو! ميري كريسماس!'); }
          while (!fly.off && fly.drops.length && u > fly.drops[0]) {
            fly.drops.shift();
            gifts.push({ x: fly.x + SW * 0.12, y: fly.y + 6, vx: 36, vy: 0, rot: 0, vr: rand(-7, 7), k: (Math.random() * 3) | 0, state: 'fall', bounced: false, face: pick([0, 0, Math.PI / 2, -Math.PI / 2, Math.PI]), age: 0 });
            if (gifts.length > 7) gifts.shift();
          }
          sparks.add(fly.x + SW * 0.05, fly.y + rand(-4, 6), 1, 14, pick(['#F7E2B5', '#E8BD72', '#ffffff']), 2.4);
          if (u >= 1 || fly.y < -60) { fly = { u: -1 }; next = t + 4.5; }
        }
        const gh = h * 0.11;
        for (const g of gifts) {
          g.age += dt;
          const ground = h - TB - hAt(TP, 0, w, g.x) + 2;
          if (g.state === 'fall') {
            g.vy += 520 * dt; g.y += g.vy * dt; g.x += g.vx * dt; g.rot += g.vr * dt;
            if (g.y >= ground) {
              g.y = ground;
              if (!g.bounced) { g.bounced = true; g.vy = -g.vy * 0.32; g.vr *= 0.5; g.vx *= 0.5; }
              else g.state = 'rest';
            }
          } else { g.rot = lerp(g.rot, g.face + Math.round((g.rot - g.face) / TAU) * TAU, Math.min(1, dt * 9)); g.y = ground; }
          void gh;
        }
        sparks.update(dt);
        if (fly.u < 0 && s.idle(2) && t > next) send();
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h);
        stars(ctx, w, h, 7, 30, t);
        ctx.fillStyle = 'rgba(247,226,181,.9)'; ctx.beginPath(); ctx.arc(w * 0.86, h * 0.18, h * 0.07, 0, TAU); ctx.fill();
        ctx.fillStyle = '#16203a'; ctx.beginPath(); ctx.arc(w * 0.86 + h * 0.03, h * 0.17, h * 0.065, 0, TAU); ctx.fill();
        win(ctx, w * 0.06, h * 0.5, w * 0.34, h * 0.28, 5);
        taskbar(ctx, w, h);
        pile(ctx, 0, w, h - TB + 0.5, TP);
        for (const g of gifts) drawGift(ctx, g.k, g.x, g.y, h * 0.11, g.rot, clamp(9 - g.age / 3, 0, 1));
        sparks.draw(ctx);
        if (fly.u >= 0) {
          drawSanta(ctx, fly.x, fly.y, SW, fly.rot);
          if (fly.said && t - fly.sayT < 3) bubble(ctx, fly.x + SW * 0.16, fly.y - SW * 0.1, fly.text, Math.min(1, (3 - (t - fly.sayT)) * 3), Math.max(9.5, h * 0.052));
        }
        fl.draw(ctx, 55);
      },
    };
  };

  /* 6 ── Five touching gifts become a Christmas tree ───────────── */
  SCENES.trees = (s) => {
    let TP, fl, gifts = [], trees = [], spiral = null, flash = 0, pill = s.pill('0 / 5'), nextDrop = 0, clearT = 0;
    const sparks = new Sparks();
    const TINTS = [
      { n: 'green' }, { n: 'emerald', f: 'hue-rotate(18deg) saturate(1.25)' }, { n: 'blue spruce', f: 'hue-rotate(55deg) saturate(.75) brightness(1.05)' },
      { n: 'frosted silver', f: 'saturate(.15) brightness(1.3)' }, { n: 'slim green', slim: 0.78 },
    ];
    const GW = () => s.h * 0.1 * 0.75;
    const drop = (x) => { if (gifts.length < 9) gifts.push({ x: clamp(x, 20, s.w - 20), y: -16, vy: 0, rot: rand(-1, 1), vr: rand(-6, 6), k: (Math.random() * 3) | 0, state: 'fall', bounced: false, face: pick([0, 0, Math.PI / 2, -Math.PI / 2, Math.PI]) }); };
    const groups = () => {
      const rest = gifts.filter((g) => g.state === 'rest').sort((a, b) => a.x - b.x);
      const out = []; let cur = [];
      for (const g of rest) { if (cur.length && g.x - cur[cur.length - 1].x > GW() + 2) { out.push(cur); cur = []; } cur.push(g); }
      if (cur.length) out.push(cur);
      return out;
    };
    return {
      resize(w, h) { TP = new Float32Array(90).fill(6); fl = new Flakes(50, w, h); gifts = []; trees = []; spiral = null; },
      down(p) { drop(p.x); },
      update(dt) {
        const { w, h, t } = s;
        fl.update(dt, w, h, 8, 50, 1, t);
        const gw = GW();
        for (const g of gifts) {
          const ground = h - TB - hAt(TP, 0, w, g.x) + 2;
          if (g.state === 'fall') {
            g.vy += 520 * dt; g.y += g.vy * dt; g.rot += g.vr * dt;
            if (g.y >= ground) { g.y = ground; if (!g.bounced) { g.bounced = true; g.vy = -g.vy * 0.3; g.vr *= 0.5; } else g.state = 'rest'; }
          } else {
            g.y = ground;
            g.rot = lerp(g.rot, g.face + Math.round((g.rot - g.face) / TAU) * TAU, Math.min(1, dt * 8));
          }
        }
        // gifts gather together
        const rest = gifts.filter((g) => g.state === 'rest');
        if (rest.length > 1) {
          const cx = rest.reduce((a, g) => a + g.x, 0) / rest.length;
          for (const g of rest) {
            const d = cx - g.x;
            if (Math.abs(d) > gw * 0.6) g.x += Math.sign(d) * Math.min(Math.abs(d), 22 * dt);
          }
          rest.sort((a, b) => a.x - b.x);
          for (let i = 1; i < rest.length; i++) { const o = rest[i - 1].x + gw - rest[i].x; if (o > 0) { rest[i - 1].x -= o / 2; rest[i].x += o / 2; } }
        }
        const gs = groups();
        const best = gs.reduce((m, g) => Math.max(m, g.length), 0);
        pill.textContent = `${Math.min(5, best)} / 5`;
        if (!spiral) {
          const g5 = gs.find((g) => g.length >= 5);
          if (g5 && trees.length < 3) spiral = { t: 0, gifts: g5.slice(0, 5), x: g5.slice(0, 5).reduce((a, g) => a + g.x, 0) / 5 };
        } else {
          spiral.t += dt;
          const a = spiral.t * 14, r = 26 * (1 - spiral.t / 1.1) + 6;
          sparks.add(spiral.x + Math.cos(a) * r, h - TB - 10 - spiral.t * 40 + Math.sin(a) * 4, 2, 10, '#F7E2B5', 3);
          if (spiral.t > 1.1) {
            gifts = gifts.filter((g) => !spiral.gifts.includes(g));
            const tint = TINTS[trees.length % TINTS.length];
            trees.push({ x: spiral.x, t: 0, tint, sway: rand(0, 6) });
            flash = 1;
            sparks.add(spiral.x, h - TB - h * 0.25, 40, 110);
            spiral = null;
            if (trees.length >= 2) clearT = t + 6;
          }
        }
        for (const tr of trees) tr.t += dt;
        flash = Math.max(0, flash - dt * 2.2);
        sparks.update(dt);
        if (clearT && t > clearT) { trees = []; clearT = 0; }
        if (s.idle(2.5) && t > nextDrop && !spiral && trees.length < 2) { drop(w * 0.5 + rand(-w * 0.3, w * 0.3)); nextDrop = t + 0.9; }
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h);
        stars(ctx, w, h, 9, 24, t);
        taskbar(ctx, w, h);
        pile(ctx, 0, w, h - TB + 0.5, TP);
        for (const tr of trees) {
          const sc = tr.t < 0.7 ? backOut(tr.t / 0.7) : 1;
          drawTree(ctx, tr.x, h - TB - hAt(TP, 0, w, tr.x) + 3, h * 0.5, Math.sin(t * 1.3 + tr.sway) * 0.025, Math.max(0.01, sc), tr.tint.f, clearT ? clamp((clearT - t) * 2, 0, 1) : 1, tr.tint.slim || 1);
        }
        for (const g of gifts) drawGift(ctx, g.k, g.x, g.y, h * 0.1, g.rot);
        if (flash > 0) {
          const g = ctx.createRadialGradient(w / 2, h * 0.6, 0, w / 2, h * 0.6, w * 0.6);
          g.addColorStop(0, `rgba(255,240,200,${0.8 * flash})`); g.addColorStop(1, 'rgba(255,240,200,0)');
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        }
        sparks.draw(ctx);
        fl.draw(ctx, 50);
      },
    };
  };

  /* 7 ── Ornaments ───────────── */
  const ORN = [
    { t: 'ball', c: '#D52D45' }, { t: 'ball', c: '#E8BD72' }, { t: 'ball', c: '#cfd6e0' }, { t: 'ball', c: '#2F6B55' }, { t: 'ball', c: '#3B6FB6' },
    { t: 'bell' }, { t: 'cane' }, { t: 'star' }, { t: 'flake' },
  ];
  function ornament(ctx, o, x, y, u, rot = 0, kind) {
    const K = kind || ORN[o.k];
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    if (K.t === 'ball') {
      const r = 4.3 * u;
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, K.c); g.addColorStop(1, K.c);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c9a15a'; ctx.fillRect(-1.3 * u, -r - 1.6 * u, 2.6 * u, 2 * u);
    } else if (K.t === 'bell') {
      ctx.fillStyle = '#E8BD72';
      ctx.beginPath(); ctx.moveTo(-4.5 * u, 3.5 * u); ctx.quadraticCurveTo(-4 * u, -4.5 * u, 0, -4.8 * u); ctx.quadraticCurveTo(4 * u, -4.5 * u, 4.5 * u, 3.5 * u); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a77b32'; ctx.beginPath(); ctx.arc(0, 4 * u, 1.3 * u, 0, TAU); ctx.fill();
    } else if (K.t === 'cane') {
      ctx.lineCap = 'round'; ctx.lineWidth = 2 * u;
      ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(1.6 * u, 5 * u); ctx.lineTo(1.6 * u, -2 * u); ctx.arc(-0.6 * u, -2 * u, 2.2 * u, 0, Math.PI, true); ctx.stroke();
      ctx.strokeStyle = '#D52D45'; ctx.setLineDash([1.6 * u, 1.6 * u]); ctx.stroke(); ctx.setLineDash([]);
    } else if (K.t === 'star') {
      ctx.fillStyle = '#F2C76A'; star5(ctx, 0, 0, 5 * u);
    } else {
      ctx.strokeStyle = '#e9f4ff'; ctx.lineWidth = 1.1 * u; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 4.8 * u, Math.sin(a) * 4.8 * u); ctx.lineTo(-Math.cos(a) * 4.8 * u, -Math.sin(a) * 4.8 * u); ctx.stroke(); }
    }
    ctx.restore();
  }
  SCENES.ornaments = (s) => {
    let TP, fl, orn = [], hung = [], held = null, spawnT = 0, next = 2, u = 1;
    const sparks = new Sparks();
    const T0 = () => ({ cx: s.w * 0.5, base: s.h - TB - 2, H: s.h * 0.74 });
    const inTree = (x, y) => {
      const { cx, base, H } = T0();
      const ty = (base - y) / H;
      if (ty < 0.2 || ty > 0.86) return false;
      return Math.abs(x - cx) < (0.92 - ty) * H * 0.46;
    };
    const slots = [[-0.14, 0.32], [0.12, 0.36], [-0.05, 0.5], [0.15, 0.55], [-0.18, 0.6], [0.04, 0.68], [-0.08, 0.38], [0.2, 0.44], [0.0, 0.42], [-0.1, 0.62]];
    return {
      resize(w, h) { TP = new Float32Array(90).fill(6); fl = new Flakes(40, w, h); u = h / 180; orn = []; hung = []; held = null; },
      down(p) {
        let best = null, bd = 14 * u;
        for (const o of orn) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bd) { bd = d; best = o; } }
        if (best) { held = best; best.state = 'held'; }
      },
      move(p) { if (held) { held.x = p.x; held.y = p.y; } },
      up(p) {
        if (!held) return;
        const { cx, base } = T0();
        if (inTree(p.x, p.y)) {
          hung.push({ dx: p.x - cx, dy: p.y - base, k: held.k });
          if (hung.length > 14) hung.shift();
          sparks.add(p.x, p.y, 8, 30);
          orn.splice(orn.indexOf(held), 1);
        } else { held.state = 'fall'; held.vy = 0; }
        held = null;
      },
      update(dt) {
        const { w, h, t } = s;
        fl.update(dt, w, h, 8, 40, 1, t);
        if (t > spawnT && orn.length < 5) { spawnT = t + 1.5; orn.push({ x: rand(16, w - 16), y: -10, vy: rand(14, 22), ph: rand(0, TAU), rot: 0, vx: 0, k: (Math.random() * ORN.length) | 0, state: 'fall', age: 0 }); }
        for (let i = orn.length - 1; i >= 0; i--) {
          const o = orn[i];
          o.age += dt;
          const ground = h - TB - hAt(TP, 0, w, o.x) - 4 * u;
          if (o.state === 'fall') {
            o.y += o.vy * dt * (o.lock ? 0 : 1); o.x += Math.sin(t * 1.3 + o.ph) * 12 * dt * (o.lock ? 0 : 1); o.rot = Math.sin(t * 2 + o.ph) * 0.3;
            if (o.y >= ground) {
              o.y = ground; const K = ORN[o.k];
              if (K.t === 'ball') { o.state = 'roll'; o.vx = rand(-34, 34); }
              else { o.state = 'rest'; o.rot = K.t === 'bell' ? 1.25 : K.t === 'cane' ? Math.PI / 2 : 0.4; }
              o.age = 0;
            }
          } else if (o.state === 'roll') {
            o.x += o.vx * dt; o.vx *= Math.pow(0.25, dt); o.rot += (o.vx * dt) / (4 * u); o.y = ground;
            if (Math.abs(o.vx) < 2) o.state = 'rest';
          } else if (o.state === 'rest' && o.age > 10 && !o.lock) orn.splice(i, 1);
        }
        sparks.update(dt);
        if (s.idle(3) && t > next) {
          s.play([
            () => {
              const o = orn.filter((q) => q.state !== 'held' && q.y > h * 0.25).sort((a, b) => b.y - a.y)[0];
              if (!o) return 0.4;
              o.lock = true;
              const { cx, base, H } = T0();
              const sl = slots[hung.length % slots.length];
              return [[0.7, o.x, o.y, false], [0.12, null, null, true], [0.8, cx + sl[0] * H, base - sl[1] * H, true], [0.12, null, null, false], [0.5, w + 14, h * 0.3, false]];
            },
          ], () => { next = s.t + 2.2; if (hung.length >= 10) hung = []; });
        }
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h);
        stars(ctx, w, h, 12, 22, t);
        taskbar(ctx, w, h);
        pile(ctx, 0, w, h - TB + 0.5, TP);
        const { cx, base, H } = T0();
        const sway = Math.sin(t * 1.1) * 0.018;
        drawTree(ctx, cx, base + 2, H, sway);
        ctx.save(); ctx.translate(cx, base); ctx.rotate(sway);
        for (const o of hung) ornament(ctx, o, o.dx, o.dy, u * 0.9, Math.sin(t * 2 + o.dx) * 0.15);
        ctx.restore();
        for (const o of orn) ornament(ctx, o, o.x, o.y, u, o.rot);
        if (held && inTree(held.x, held.y)) { ctx.strokeStyle = 'rgba(232,189,114,.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(held.x, held.y, 9 * u, 0, TAU); ctx.stroke(); }
        sparks.draw(ctx);
        fl.draw(ctx, 40);
      },
    };
  };

  /* 8 ── Santa's daily gift ───────────── */
  SCENES.daily = (s) => {
    const ITEMS = [
      { n: T('Silver bauble', 'كورة فضي'), t: 'ball', c: '#d7dde6' }, { n: T('Purple bauble', 'كورة بنفسجي'), t: 'ball', c: '#8a5bd6' },
      { n: T('Pink bauble', 'كورة بينك'), t: 'ball', c: '#f08fb5' }, { n: T('Ice bauble', 'كورة تلج'), t: 'ball', c: '#bfe6f5' },
      { n: T('Gold tree', 'شجرة دهبي'), t: 'tree', f: 'sepia(1) saturate(3.2) hue-rotate(-12deg) brightness(1.15)' },
      { n: T('Pink tree', 'شجرة بينك'), t: 'tree', f: 'hue-rotate(-130deg) saturate(1.2) brightness(1.25)' },
      { n: T('Midnight blue tree', 'شجرة كحلي'), t: 'tree', f: 'hue-rotate(100deg) saturate(.9) brightness(.85)' },
    ];
    let phase = 'wait', pt = 0, got = [], item = null, fl;
    const sparks = new Sparks();
    const pill = s.pill(`${T('Collection', 'المجموعة')} 0 / 7`);
    const open = () => {
      if (phase !== 'wait') return;
      const left = ITEMS.map((_, i) => i).filter((i) => !got.includes(i));
      item = pick(left);
      phase = 'flash'; pt = 0;
      sparks.add(s.w / 2, s.h * 0.55, 30, 120);
    };
    return {
      resize(w, h) { fl = new Flakes(36, w, h); },
      down() { open(); },
      update(dt) {
        const { w, h, t } = s;
        pt += dt;
        fl.update(dt, w, h, 6, 36, 1, t);
        if (phase === 'wait' && Math.random() < 0.25) sparks.add(w / 2 + rand(-14, 14), h * 0.5 + rand(-14, 6), 1, 12, '#F7E2B5', 2.2);
        if (phase === 'flash' && pt > 0.45) { phase = 'reveal'; pt = 0; got.push(item); sparks.add(w / 2, h * 0.36, 24, 80); }
        if (phase === 'reveal' && pt > 2.6) { phase = 'after'; pt = 0; }
        if (phase === 'after' && pt > 1.8) { phase = 'wait'; pt = 0; if (got.length >= ITEMS.length) got = []; }
        pill.textContent = `${T('Collection', 'المجموعة')} ${got.length} / 7`;
        sparks.update(dt);
        if (phase === 'wait' && pt > 2.2 && s.idle(2)) open();
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h, '#1a1626', '#2c1220');
        stars(ctx, w, h, 15, 26, t);
        // snow mound
        ctx.fillStyle = '#eef3fa';
        ctx.beginPath(); ctx.ellipse(w / 2, h * 0.7, w * 0.62, h * 0.16, 0, Math.PI, TAU); ctx.fill();
        ctx.fillRect(0, h * 0.7, w, h);
        // collection shelf
        const n = ITEMS.length, gap = Math.min(34, (w - 40) / n), sx = w / 2 - (gap * (n - 1)) / 2, sy = h - 44;
        rr(ctx, sx - gap / 2 - 4, sy - 13, gap * n + 8, 26, 13); ctx.fillStyle = 'rgba(42,13,22,.85)'; ctx.fill();
        for (let i = 0; i < n; i++) {
          const x = sx + i * gap, have = got.includes(i);
          ctx.strokeStyle = have ? '#E8BD72' : 'rgba(255,247,240,.22)'; ctx.lineWidth = have ? 1.4 : 1;
          ctx.beginPath(); ctx.arc(x, sy, 9, 0, TAU); ctx.stroke();
          if (have) {
            const it = ITEMS[i];
            if (it.t === 'ball') ornament(ctx, {}, x, sy + 1, 1.2, 0, { t: 'ball', c: it.c });
            else drawTree(ctx, x, sy + 7, 14, 0, 1, it.f);
          } else { ctx.fillStyle = 'rgba(255,247,240,.25)'; star4(ctx, x, sy, 3); }
        }
        if (phase === 'wait' || phase === 'flash') {
          const bob = Math.sin(t * 2.2) * 2, gx = w / 2, gy = h * 0.58 + bob;
          const pulse = 0.5 + 0.5 * Math.sin(t * 3);
          const g = ctx.createRadialGradient(gx, gy - 12, 0, gx, gy - 12, 46);
          g.addColorStop(0, `rgba(247,226,181,${0.35 + 0.25 * pulse})`); g.addColorStop(1, 'rgba(247,226,181,0)');
          ctx.fillStyle = g; ctx.fillRect(gx - 50, gy - 62, 100, 100);
          ctx.save(); ctx.translate(gx, gy - 14); ctx.rotate(t * 0.4);
          ctx.strokeStyle = `rgba(247,226,181,${0.18 + 0.15 * pulse})`; ctx.lineWidth = 1.5;
          for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18); ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 34); ctx.stroke(); }
          ctx.restore();
          drawGift(ctx, 1, gx, gy, h * 0.2, Math.sin(t * 1.6) * 0.05, 1, 'sepia(1) saturate(2.6) hue-rotate(-8deg) brightness(1.2)');
          if (!CAN_FILTER) { ctx.fillStyle = 'rgba(232,189,114,.55)'; ctx.fillRect(gx - h * 0.09, gy - h * 0.2, h * 0.18, h * 0.2); }
        }
        if (phase === 'flash') {
          const k = 1 - pt / 0.45;
          ctx.fillStyle = `rgba(255,244,214,${0.85 * (1 - k * k)})`; ctx.fillRect(0, 0, w, h);
        }
        if (phase === 'reveal' || phase === 'after') {
          const it = ITEMS[item];
          const a = phase === 'after' ? clamp(1 - pt / 0.6, 0, 1) : 1;
          const rise = easeOut(phase === 'reveal' ? pt / 0.7 : 1);
          const x = w / 2, y = lerp(h * 0.62, h * 0.4, rise);
          ctx.globalAlpha = a;
          const g = ctx.createRadialGradient(x, y, 0, x, y, 48); g.addColorStop(0, 'rgba(247,226,181,.55)'); g.addColorStop(1, 'rgba(247,226,181,0)');
          ctx.fillStyle = g; ctx.fillRect(x - 50, y - 50, 100, 100);
          if (it.t === 'ball') ornament(ctx, {}, x, y, 3.4 * rise + 0.5, Math.sin(t * 2) * 0.1, { t: 'ball', c: it.c });
          else drawTree(ctx, x, y + h * 0.16, h * 0.34 * rise + 1, 0, 1, it.f);
          ctx.fillStyle = '#F7E2B5'; ctx.textAlign = 'center';
          ctx.font = `italic 500 ${Math.round(h * 0.075)}px ${DISPLAY}`;
          ctx.fillText(it.n, x, h * 0.16);
          ctx.font = `600 ${Math.round(h * 0.048)}px ${BODY}`; ctx.fillStyle = 'rgba(255,247,240,.8)';
          ctx.fillText(T('A rare find from Santa', 'لقطة نادرة من سانتا'), x, h * 0.16 + h * 0.07);
          ctx.globalAlpha = 1;
        }
        if (phase === 'after') {
          ctx.globalAlpha = clamp(pt / 0.4, 0, 1) * clamp((1.8 - pt) * 3, 0, 1);
          ctx.fillStyle = '#F7E2B5'; ctx.textAlign = 'center'; ctx.font = `italic 500 ${Math.round(h * 0.07)}px ${DISPLAY}`;
          ctx.fillText(T('Come back tomorrow ✦', 'استنى بكرة ✦'), w / 2, h * 0.5);
          ctx.globalAlpha = 1;
        }
        sparks.draw(ctx);
        fl.draw(ctx, 36);
      },
    };
  };

  /* 9 ── Christmas light strings ───────────── */
  SCENES.lights = (s) => {
    const SETS = [
      ['#ff4d5e', '#3ddc84', '#ffd35c', '#4da3ff'], ['#ffcf7a', '#ffb35c', '#ffe7b0', '#ff9f4a'],
      ['#ff3b55', '#ffffff'], ['#bfe6ff', '#ffffff', '#8fd0ff', '#d9f3ff'],
    ];
    const SETN = [T('Classic', 'كلاسيك'), T('Warm', 'دافي'), T('Candy', 'كاندي'), T('Ice', 'تلجي')];
    let W1, W2, strings = [], drawing = null, mode = 2, cs = 0, next = 3, b1 = 0, b2 = 0;
    const um = { set() {} };
    const uc = null;
    void SETN;
    const wins = () => [W1, W2];
    const anchor = (p) => {
      const ws = wins();
      for (let i = 0; i < 2; i++) { const W = ws[i]; if (p.x > W.x - 4 && p.x < W.x + W.w + 4 && Math.abs(p.y - W.y) < 12) return { w: i, dx: clamp(p.x - W.x, 0, W.w) }; }
      return { x: p.x, y: p.y };
    };
    const pos = (a) => (a.w != null ? { x: wins()[a.w].x + a.dx, y: wins()[a.w].y } : a);
    const hsh = (i) => hash(i, 7.7);
    function drawString(ctx, A, B, t, preview) {
      const d = Math.hypot(B.x - A.x, B.y - A.y), sag = 6 + d * 0.16;
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 + sag * 2;
      ctx.strokeStyle = preview ? 'rgba(232,189,114,.7)' : '#24382d'; ctx.lineWidth = preview ? 1.2 : 1;
      if (preview) ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(mx, my, B.x, B.y); ctx.stroke();
      ctx.setLineDash([]);
      if (preview) return;
      const n = Math.max(2, Math.round(d / 10)), set = SETS[cs];
      for (let i = 1; i < n; i++) {
        const u = i / n, x = (1 - u) * (1 - u) * A.x + 2 * (1 - u) * u * mx + u * u * B.x, y = (1 - u) * (1 - u) * A.y + 2 * (1 - u) * u * my + u * u * B.y;
        let b = 1;
        if (mode === 1) b = 0.2 + 0.8 * smoothstep(0.2, 0.9, Math.sin(i * 0.9 - t * 6));
        else if (mode === 2) b = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * (1.6 + hsh(i) * 3) + hsh(i + 9) * 6));
        else if (mode === 3) b = (i + Math.floor(t * 1.6)) % 2 ? 1 : 0.18;
        const c = set[i % set.length];
        ctx.globalAlpha = 0.55 * b;
        const g = ctx.createRadialGradient(x, y + 2, 0, x, y + 2, 8);
        g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 8, y - 6, 16, 16);
        ctx.globalAlpha = 0.35 + 0.65 * b;
        ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y + 2.6, 1.9, 2.8, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = '#3a3a3a'; ctx.fillRect(x - 1, y - 0.6, 2, 1.6);
      }
    }
    const smoothstep = (a, b, x) => { const q = clamp((x - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); };
    return {
      resize(w, h) {
        W1 = { x: w * 0.06, y: h * 0.34, w: w * 0.36, h: h * 0.34 }; W2 = { x: w * 0.55, y: h * 0.48, w: w * 0.38, h: h * 0.26 };
        b1 = W1.y; b2 = W2.y;
        strings = [{ a: { w: 0, dx: W1.w * 0.55 }, b: { w: 1, dx: W2.w * 0.3 } }];
      },
      down(p) { drawing = { a: anchor(p), cur: { x: p.x, y: p.y } }; },
      move(p) { if (drawing) drawing.cur = { x: p.x, y: p.y }; },
      up(p) {
        if (!drawing) return;
        const b = anchor(p), A = pos(drawing.a), B = pos(b);
        if (Math.hypot(A.x - B.x, A.y - B.y) > 22) { strings.push({ a: drawing.a, b }); if (strings.length > 10) strings.shift(); }
        drawing = null;
      },
      dbl() { strings = []; }, // a double press takes them all down
      update() {
        const { w, h, t } = s;
        W1.y = b1 + Math.sin(t * 0.55) * 7; W2.y = b2 + Math.sin(t * 0.5 + 1.3) * 9;
        if (s.idle(3) && t > next) {
          const targets = [
            [{ x: W1.x + W1.w * 0.1, y: W1.y }, { x: W1.x + W1.w * 0.95, y: W1.y }],
            [{ x: W2.x + W2.w * 0.85, y: W2.y }, { x: w - 6, y: h - TB - 2 }],
            [{ x: 6, y: h * 0.12 }, { x: w * 0.5, y: h * 0.16 }],
            [{ x: W1.x + W1.w * 0.2, y: W1.y }, { x: 8, y: h - TB - 2 }],
          ];
          const tg = targets[(strings.length - 1 + 4) % 4];
          s.play([
            () => { if (strings.length >= 5) { strings = [{ a: { w: 0, dx: W1.w * 0.55 }, b: { w: 1, dx: W2.w * 0.3 } }]; mode = (mode + 1) % 4; cs = (cs + 1) % 4; um.set(mode); } return 0.2; },
            () => [[0.6, tg[0].x, tg[0].y, false], [0.1, null, null, true], [0.9, tg[1].x, tg[1].y, true], [0.1, null, null, false], [0.5, w + 14, h * 0.3, false]],
          ], () => { next = s.t + 3.5; });
        }
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h);
        stars(ctx, w, h, 21, 20, t);
        win(ctx, W1.x, W1.y, W1.w, W1.h, 6);
        win(ctx, W2.x, W2.y, W2.w, W2.h, 7);
        taskbar(ctx, w, h);
        for (const st of strings) drawString(ctx, pos(st.a), pos(st.b), t);
        if (drawing) drawString(ctx, pos(drawing.a), drawing.cur, t, true);
        void uc;
      },
    };
  };

  /* 10 ── Frozen screen ───────────── */
  SCENES.frost = (s) => {
    let fw, fh, ft, tex, wipe, off, octx, idata, p = 0, state = 'clear', idleT = 0, dirty = true, shards = [], icicles = [], next = 0;
    const shake = { dir: 0, n: 0, t: -9 };
    const ui = s.ctrls([T('Freeze it now', 'جمّدها دلوقتي')], () => { if (state === 'clear') { state = 'freezing'; } });
    const doBreak = () => {
      const { w, h } = s;
      for (let i = 0; i < 34; i++) {
        const edge = Math.random();
        const x = edge < 0.5 ? rand(0, w) : (Math.random() < 0.5 ? rand(0, w * 0.2) : rand(w * 0.8, w));
        const y = edge < 0.5 ? (Math.random() < 0.5 ? rand(0, h * 0.25) : rand(h * 0.75, h)) : rand(0, h);
        shards.push({ x, y, vx: rand(-60, 60), vy: rand(-140, -20), r: rand(4, 12), rot: rand(0, TAU), vr: rand(-8, 8), a: 1 });
      }
      p = 0; state = 'break'; wipe.fill(0); dirty = true;
    };
    ui.set(-1);
    return {
      resize(w, h) {
        fw = Math.ceil(w / 2); fh = Math.ceil(h / 2);
        ft = new Float32Array(fw * fh); tex = new Float32Array(fw * fh); wipe = new Float32Array(fw * fh);
        const half = Math.min(fw, fh) / 2;
        for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
          const i = y * fw + x;
          const e = Math.min(x, fw - 1 - x, y, fh - 1 - y) / half;
          ft[i] = e * 1.05 + fbm(x * 0.06, y * 0.06) * 0.35;
          // feathery ice: thin ridges over a soft haze
          tex[i] = Math.pow(1 - Math.abs(2 * fbm(x * 0.045 + 3, y * 0.045) - 1), 9) * 0.8 + Math.pow(1 - Math.abs(2 * vnoise(x * 0.16, y * 0.16 + 5) - 1), 14) * 0.45;
        }
        off = document.createElement('canvas'); off.width = fw; off.height = fh;
        octx = off.getContext('2d'); idata = octx.createImageData(fw, fh);
        icicles = []; for (let x = 6; x < w - 4; x += rand(9, 16)) icicles.push({ x, len: rand(6, 20), wd: rand(2.5, 5) });
        dirty = true;
      },
      move(q) {
        idleT = 0;
        if (Math.abs(q.vx) > 650) {
          const d = Math.sign(q.vx);
          if (d !== shake.dir) { if (s.t - shake.t > 0.45) shake.n = 0; shake.n++; shake.t = s.t; shake.dir = d; }
          if (shake.n >= 5 && (state === 'frozen' || state === 'freezing')) { shake.n = 0; doBreak(); return; }
        }
        if (state === 'freezing' || state === 'frozen') {
          const cx = q.x / 2, cy = q.y / 2, R = 7;
          const steps = Math.max(1, Math.ceil(Math.hypot(q.x - q.px, q.y - q.py) / 6));
          for (let k = 0; k <= steps; k++) {
            const ex = lerp(q.px / 2, cx, k / steps), ey = lerp(q.py / 2, cy, k / steps);
            if (!(ex > -50)) continue;
            for (let y = Math.max(0, Math.floor(ey - R)); y < Math.min(fh, ey + R); y++) for (let x = Math.max(0, Math.floor(ex - R)); x < Math.min(fw, ex + R); x++) {
              const d = Math.hypot(x - ex, y - ey) / R;
              if (d < 1) { const i = y * fw + x; wipe[i] = Math.max(wipe[i], 1 - d * d * 0.6); }
            }
          }
          dirty = true;
        }
      },
      update(dt) {
        const { w, h, t } = s;
        if (state === 'clear') { idleT += dt; if (idleT > 2.6) state = 'freezing'; }
        if (state === 'freezing') { p = Math.min(1, p + dt / 3.4); dirty = true; if (p >= 1) { state = 'frozen'; next = t + 1.2; } }
        if (state === 'break') {
          for (const sh of shards) { sh.vy += 600 * dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.rot += sh.vr * dt; sh.a -= dt * 0.7; }
          shards = shards.filter((sh) => sh.a > 0 && sh.y < h + 20);
          if (!shards.length) { state = 'clear'; idleT = 0; }
        }
        if (state === 'frozen' && s.idle(1.5) && t > next) {
          const y1 = h * 0.42, y2 = h * 0.62;
          s.play([
            () => [[0.6, w * 0.25, y1, false], [0.5, w * 0.55, y2, false, 1], [0.4, w * 0.75, y1, false, 1], [0.4, w * 0.5, h * 0.5, false, 1]],
            0.5,
            () => { const k = [[0.25, w * 0.35, h * 0.5, false]]; for (let i = 0; i < 7; i++) k.push([0.06, i % 2 ? w * 0.35 : w * 0.65, h * 0.5 + rand(-6, 6), false, 1]); return k; },
            () => [[0.5, w + 14, h * 0.3, false]],
          ], () => { next = s.t + 99; });
        }
        if (dirty && p > 0) {
          const d = idata.data, P = p * 0.98;
          for (let i = 0, n = fw * fh; i < n; i++) {
            const a = clamp((P - ft[i]) * 2.6, 0, 1) * (1 - wipe[i]);
            const tx = clamp(tex[i], 0, 1);
            d[i * 4] = 214 + 41 * tx; d[i * 4 + 1] = 232 + 23 * tx; d[i * 4 + 2] = 250 + 5 * tx;
            d[i * 4 + 3] = a * (0.66 + 0.3 * tx) * 255;
          }
          octx.putImageData(idata, 0, 0);
          dirty = false;
        }
      },
      draw(ctx) {
        const { w, h } = s;
        sky(ctx, w, h);
        win(ctx, w * 0.08, h * 0.16, w * 0.42, h * 0.42, 8);
        win(ctx, w * 0.46, h * 0.38, w * 0.44, h * 0.36, 9);
        taskbar(ctx, w, h);
        if (p > 0) {
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(off, 0, 0, w, h);
          const g = ctx.createLinearGradient(0, 0, 0, 14);
          g.addColorStop(0, `rgba(240,248,255,${0.9 * p})`); g.addColorStop(1, 'rgba(240,248,255,0)');
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, 14);
          const k = clamp((p - 0.35) / 0.65, 0, 1);
          for (const ic of icicles) {
            const L = ic.len * k;
            if (L < 1) continue;
            const gi = ctx.createLinearGradient(0, 0, 0, L);
            gi.addColorStop(0, 'rgba(235,246,255,.95)'); gi.addColorStop(1, 'rgba(200,228,255,.25)');
            ctx.fillStyle = gi;
            ctx.beginPath(); ctx.moveTo(ic.x - ic.wd / 2, 0); ctx.lineTo(ic.x + ic.wd / 2, 0); ctx.lineTo(ic.x, L); ctx.closePath(); ctx.fill();
          }
        }
        for (const sh of shards) {
          ctx.save(); ctx.globalAlpha = clamp(sh.a, 0, 1); ctx.translate(sh.x, sh.y); ctx.rotate(sh.rot);
          ctx.fillStyle = 'rgba(225,240,255,.85)'; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 0.6;
          ctx.beginPath(); ctx.moveTo(-sh.r, -sh.r * 0.3); ctx.lineTo(sh.r * 0.6, -sh.r * 0.6); ctx.lineTo(sh.r * 0.2, sh.r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      },
    };
  };

  /* 11 ── Reset (for your videos) ───────────── */
  SCENES.reset = (s) => {
    let phase = 'calm', pt = 0, greet = 0, strokes = [], cur = null, fl, TP, look, TW = 80, heapR = 0;
    const ui = s.ctrls([T('Reset', 'Reset')], () => { if (phase === 'calm' || phase === 'clean') start(); });
    const start = () => { phase = 'storm'; pt = 0; strokes = []; };
    const GREETS = [T('Merry Christmas', 'ميري كريسماس'), T('Happy New Year', 'سنة سعيدة')];
    const level = () => {
      const { h } = s;
      if (phase === 'storm') return lerp(h + 6, -8, easeOut(pt / 2.6));
      if (phase === 'carve' || phase === 'write' || phase === 'plow') return -8;
      return h + 20;
    };
    ui.set(-1);
    return {
      resize(w, h) { fl = new Flakes(360, w, h); TP = new Float32Array(80).fill(6); look = newLook(); TW = Math.min(96, w * 0.28); phase = 'calm'; pt = 0; },
      down(p) { if (phase === 'carve' || phase === 'write') { cur = [{ x: p.x, y: p.y }]; strokes.push(cur); } },
      move(p) { if (cur && p.down) { const l = cur[cur.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 2) cur.push({ x: p.x, y: p.y }); } },
      up() { cur = null; },
      update(dt) {
        const { w, h, t } = s;
        pt += dt;
        const storm = phase === 'storm' ? 1 : phase === 'carve' ? 0.4 : 0;
        fl.update(dt, w, h, lerp(10, 220, storm), Math.round(lerp(50, 360, storm)), lerp(1, 2.2, storm), t);
        if (phase === 'calm' && pt > 2.4 && s.idle(2)) start();
        if (phase === 'storm' && pt > 2.8) { phase = 'carve'; pt = 0; }
        if (phase === 'carve' && pt > 1.5) { phase = 'write'; pt = 0; }
        if (phase === 'write' && pt > 2.6 && t - s.userT > 1.4) {
          if (s.idle(0.5) && !strokes.length && !s.demo) {
            // the ghost writes a little heart into the snow
            const cx = w * 0.5, cy = h * 0.72, r = h * 0.12;
            const k = [[0.5, cx, cy + r, false], [0.05, null, null, true]];
            for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; k.push([0.05, cx + r * 16 * Math.pow(Math.sin(a), 3) / 16, cy - r * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16, true, 1]); }
            k.push([0.05, null, null, false], [0.4, w + 14, h * 0.4, false]);
            s.play([() => k]);
            pt = 2.0;
          } else if (!s.demo) { phase = 'plow'; pt = 0; heapR = 0; }
        }
        if (phase === 'plow') { heapR = Math.min(h * 0.4, heapR + dt * 40); if (pt > 3.4) { phase = 'clean'; pt = 0; greet = 1 - greet; look = newLook(); } }
        if (phase === 'clean' && pt > 2.6) { phase = 'calm'; pt = 0; }
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h);
        const plowX = phase === 'plow' ? lerp(-TW, w + TW * 0.2, pt / 3.4) : phase === 'clean' || phase === 'calm' ? w + 999 : -999;
        const bare = phase === 'clean' || (phase === 'calm' && false);
        // the desktop
        win(ctx, w * 0.07, h * 0.18, w * 0.4, h * 0.42, 10);
        win(ctx, w * 0.52, h * 0.3, w * 0.4, h * 0.36, 11);
        taskbar(ctx, w, h);
        const full = phase === 'calm' || phase === 'storm';
        if (full && !bare) {
          pile(ctx, 0, w, h - TB + 0.5, TP);
          snowman(ctx, w * 0.78, h - TB - hAt(TP, 0, w, w * 0.78) + 1, [9, 7, 5.3].map((r) => (r * h) / 200), look, t);
          drawGift(ctx, 0, w * 0.2, h - TB - 4, h * 0.1, 0); drawGift(ctx, 2, w * 0.27, h - TB - 4, h * 0.09, Math.PI / 2);
          ctx.strokeStyle = '#24382d'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(w * 0.07, h * 0.18); ctx.quadraticCurveTo(w * 0.3, h * 0.32, w * 0.52, h * 0.3); ctx.stroke();
          for (let i = 1; i < 9; i++) { const u = i / 9, x = (1 - u) * (1 - u) * w * 0.07 + 2 * (1 - u) * u * w * 0.3 + u * u * w * 0.52, y = (1 - u) * (1 - u) * h * 0.18 + 2 * (1 - u) * u * h * 0.32 + u * u * h * 0.3; ctx.fillStyle = ['#ff4d5e', '#3ddc84', '#ffd35c', '#4da3ff'][i % 4]; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + i); ctx.beginPath(); ctx.ellipse(x, y + 2.4, 1.8, 2.6, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
        }
        // the snow that buries it
        const L = level();
        if (L < h) {
          ctx.save();
          ctx.beginPath(); ctx.rect(Math.max(0, plowX + TW * 0.98), 0, w, h); ctx.clip();
          ctx.beginPath(); ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 6) ctx.lineTo(x, L + Math.sin(x * 0.05 + t * 2) * 3 + Math.sin(x * 0.13) * 2);
          ctx.lineTo(w, h); ctx.closePath();
          const g = ctx.createLinearGradient(0, L, 0, h); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dbe4f0');
          ctx.fillStyle = g; ctx.fill();
          if (phase === 'carve' || phase === 'write' || phase === 'plow') {
            const text = GREETS[greet];
            ctx.font = `italic 500 ${Math.round(Math.min(h * 0.17, w * 0.1))}px ${DISPLAY}`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            const tw = ctx.measureText(text).width;
            const k = phase === 'carve' ? easeOut(pt / 1.3) : 1;
            ctx.save(); ctx.beginPath(); ctx.rect(w / 2 - tw / 2 - 4, 0, (tw + 8) * k, h); ctx.clip();
            ctx.fillStyle = '#ffffff'; ctx.fillText(text, w / 2 + 0.9, h * 0.42 + 1.2);
            ctx.fillStyle = '#a9b8cf'; ctx.fillText(text, w / 2, h * 0.42);
            ctx.restore();
            for (const st of strokes) {
              if (st.length < 2) continue;
              ctx.lineCap = 'round'; ctx.lineJoin = 'round';
              ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4.2; ctx.beginPath(); st.forEach((q, i) => (i ? ctx.lineTo(q.x + 0.8, q.y + 1) : ctx.moveTo(q.x + 0.8, q.y + 1))); ctx.stroke();
              ctx.strokeStyle = '#aebdd3'; ctx.lineWidth = 3.4; ctx.beginPath(); st.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
            }
          }
          ctx.restore();
        }
        if (phase === 'plow') {
          ctx.fillStyle = '#f4f7fc';
          ctx.beginPath(); ctx.ellipse(plowX + TW * 1.02, h * 0.92, heapR * 0.4, heapR, 0, 0, TAU); ctx.fill();
          drawPlow(ctx, plowX, h - TB + 1, TW, Math.sin(t * 22) * 0.5);
        }
        if (phase === 'clean') { ctx.globalAlpha = clamp(1 - pt / 1.2, 0, 1); ctx.fillStyle = 'rgba(247,226,181,.9)'; ctx.font = `600 ${Math.round(h * 0.055)}px ${BODY}`; ctx.textAlign = 'center'; ctx.fillText(T('All clear. A fresh start.', 'كله اتمسح. بداية جديدة.'), w / 2, h * 0.1); ctx.globalAlpha = 1; }
        const storm = phase === 'storm' ? 1 : phase === 'carve' ? 0.4 : 0;
        fl.draw(ctx, Math.round(lerp(50, 360, storm)), storm, lerp(10, 220, storm));
      },
    };
  };

  /* 12 ── New Year's Eve ───────────── */
  SCENES.newyear = (s) => {
    let phase = 'idle', pt = 0, rockets = [], parts = [], spawn = 0;
    const d = new Date();
    const year = d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear();
    const COLS = ['#F7E2B5', '#E8BD72', '#ff5a6e', '#FFF7F0', '#6fd3a2', '#f08fb5'];
    const ui = s.ctrls([T('Try it', 'جرّبها')], () => start());
    const start = () => { phase = 'count'; pt = 0; rockets = []; parts = []; };
    ui.set(-1);
    return {
      resize() {},
      down() { if (phase === 'idle') start(); },
      update(dt) {
        const { w, h } = s;
        pt += dt;
        if (phase === 'idle' && pt > 2.2 && s.idle(2)) start();
        if (phase === 'count' && pt > 10 * 0.6) { phase = 'boom'; pt = 0; spawn = 0; }
        if (phase === 'boom') {
          spawn -= dt;
          if (pt < 7 && spawn <= 0) { spawn = rand(0.22, 0.45); rockets.push({ x: rand(0.12, 0.88) * w, y: h - TB, vy: -rand(h * 1.25, h * 1.6), age: 0, c: pick(COLS) }); }
          if (pt > 9) { phase = 'idle'; pt = 0; }
        }
        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i];
          r.age += dt; r.y += r.vy * dt; r.vy += h * 1.1 * dt;
          if (r.vy > -h * 0.15) {
            const n = 44;
            for (let k = 0; k < n; k++) { const a = (k / n) * TAU + rand(-0.05, 0.05), sp = rand(0.55, 1) * h * 0.42; parts.push({ x: r.x, y: r.y, px: r.x, py: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(1.1, 1.6), age: 0, c: Math.random() < 0.7 ? r.c : pick(COLS) }); }
            rockets.splice(i, 1);
          }
        }
        for (let i = parts.length - 1; i >= 0; i--) {
          const q = parts[i];
          q.age += dt; q.px = q.x; q.py = q.y; q.vx *= Math.pow(0.35, dt); q.vy *= Math.pow(0.35, dt); q.vy += h * 0.25 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
          if (q.age > q.life) parts.splice(i, 1);
        }
      },
      draw(ctx) {
        const { w, h, t } = s;
        sky(ctx, w, h, '#0c1222', '#1d0f1e');
        stars(ctx, w, h, 31, 40, t);
        win(ctx, w * 0.08, h * 0.52, w * 0.3, h * 0.24, 12);
        taskbar(ctx, w, h);
        ctx.fillStyle = 'rgba(255,247,240,.7)'; ctx.font = `600 9px ${BODY}`; ctx.textAlign = 'right';
        ctx.fillText(phase === 'boom' || phase === 'idle' ? '00:00' : `23:59:${String(50 + Math.min(9, Math.floor(pt / 0.6))).padStart(2, '0')}`, w - 8, h - TB / 2 + 3);
        for (const r of rockets) { ctx.fillStyle = r.c; ctx.fillRect(r.x - 1, r.y, 2, 6); ctx.globalAlpha = 0.4; ctx.fillRect(r.x - 0.5, r.y + 6, 1, 10); ctx.globalAlpha = 1; }
        ctx.lineCap = 'round';
        for (const q of parts) {
          const a = 1 - q.age / q.life;
          ctx.globalAlpha = a; ctx.strokeStyle = q.c; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(q.px, q.py); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (phase === 'count') {
          const n = 10 - Math.floor(pt / 0.6), f = (pt % 0.6) / 0.6;
          const sc = 1 + 0.45 * (1 - easeOut(f * 2.2));
          ctx.save(); ctx.translate(w / 2, h * 0.44); ctx.scale(sc, sc);
          ctx.globalAlpha = clamp((1 - f) * 2.4, 0, 1);
          const g = ctx.createLinearGradient(0, -h * 0.2, 0, h * 0.2); g.addColorStop(0, '#F7E2B5'); g.addColorStop(1, '#C99A4A');
          ctx.fillStyle = g; ctx.font = `600 ${Math.round(h * 0.42)}px ${DISPLAY}`;
          ctx.shadowColor = 'rgba(232,189,114,.6)'; ctx.shadowBlur = 18;
          ctx.fillText(String(n), 0, 0);
          ctx.restore();
        }
        if (phase === 'boom') {
          const a = clamp(pt / 0.5, 0, 1) * clamp((9 - pt) / 0.8, 0, 1);
          ctx.globalAlpha = a;
          ctx.save(); ctx.shadowColor = 'rgba(232,189,114,.7)'; ctx.shadowBlur = 20;
          const g = ctx.createLinearGradient(0, h * 0.3, 0, h * 0.55); g.addColorStop(0, '#F7E2B5'); g.addColorStop(1, '#C99A4A');
          ctx.fillStyle = g; ctx.font = `600 ${Math.round(h * 0.26)}px ${DISPLAY}`;
          ctx.fillText(String(year), w / 2, h * 0.44);
          ctx.restore();
          ctx.fillStyle = '#FFF7F0'; ctx.font = `italic 500 ${Math.round(h * 0.075)}px ${DISPLAY}`;
          ctx.fillText(T('Happy New Year', 'سنة سعيدة'), w / 2, h * 0.24);
          ctx.globalAlpha = 1;
        }
        if (phase === 'idle') {
          ctx.fillStyle = 'rgba(255,247,240,.55)'; ctx.font = `italic 500 ${Math.round(h * 0.075)}px ${DISPLAY}`;
          ctx.fillText(T('31 December, 23:59', '31 ديسمبر، 11:59 بالليل'), w / 2, h * 0.42);
        }
      },
    };
  };

  /* ───────────── category filter for the scene grid ───────────── */
  function initFilters() {
    document.querySelectorAll('[data-wl-filter]').forEach((bar) => {
      const grid = document.getElementById(bar.dataset.wlFilter);
      if (!grid) return;
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-cat]');
        if (!b) return;
        bar.querySelectorAll('button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
        grid.querySelectorAll('[data-cat]').forEach((card) => { card.hidden = !(b.dataset.cat === 'all' || card.dataset.cat === b.dataset.cat); });
      });
    });
  }

  /* ═════════════ SnowBuddy: the interactive snowman ═════════════ */
  const SPR = {
    idle: { cx: 138.5, bot: 337 }, wave: { cx: 199.0, bot: 327 }, happy: { cx: 141.5, bot: 321 }, music: { cx: 200.0, bot: 294 },
    break: { cx: 95.5, bot: 282 }, water: { cx: 106.0, bot: 286 }, thinking: { cx: 94.5, bot: 337 }, sleep: { cx: 188.0, bot: 309 },
    alert: { cx: 129.5, bot: 275 }, privacy: { cx: 135.0, bot: 285 }, color: { cx: 102.0, bot: 289 },
  };
  const spr = (k) => img(`/img/art/snowman/${k}.png`);

  const ICON = {
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    drop: '<path d="M12 2.7 17.7 8.4a8 8 0 1 1-11.3 0Z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    clip: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    film: '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    pipette: '<path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    star: '<path d="M12 2l2.9 6.9L22 9.3l-5.5 4.7L18.2 21 12 17.3 5.8 21l1.7-7L2 9.3l7.1-.4Z"/>',
    hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
    note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    play: '<circle cx="12" cy="12" r="10"/><path d="m10 8 6 4-6 4Z"/>',
  };
  const svgIcon = (k) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || ICON.star}</svg>`;

  // name, icon, what he does (bubble text), sprite sequence handled in run()
  const ACTS = {
    follow: { icon: 'eye', bubble: T('I follow your pointer around.', 'بتابع الماوس بتاعك في كل حتة.') },
    music: { icon: 'music', bubble: T('Now playing · Snowfall Lo-Fi', 'شغّال دلوقتي · Snowfall Lo-Fi'), eq: true },
    water: { icon: 'drop', bubble: T('45 minutes in. Time for a glass of water.', 'عدّى 45 دقيقة. اشرب كوباية مية.') },
    eyes: { icon: 'clock', bubble: T('Your eyes need a break.', 'عينك محتاجة بريك.') },
    copy: { icon: 'clip', bubble: T('Remembering: “Invoice #2041”', 'فاكرها: “Invoice #2041”') },
    password: { icon: 'lock', bubble: T('♪ Not looking… ♪', '♪ مش باصص… ♪') },
    render: { icon: 'film', bubble: T('Your render is done!', 'الرندر خلص!') },
    memory: { icon: 'alert', bubble: T('Memory is 92% full.', 'الرام مليانة 92%.') },
    color: { icon: 'pipette', bubble: T('#3B6FB6 copied', 'اتنسخ #3B6FB6'), swatch: '#3B6FB6' },
    notes: { icon: 'note', bubble: T('Note pinned: Call the studio at 4', 'نوتة: كلّم الاستوديو الساعة 4') },
    sleep: { icon: 'moon', bubble: '' },
    world: { icon: 'star', bubble: '' },
    play: { icon: 'play', bubble: '' },
    click: { icon: 'hand', bubble: '' },
  };

  function initBuddy(root) {
    const stage = root.querySelector('[data-buddy-stage]');
    const bub = root.querySelector('[data-buddy-bubble]');
    const hud = root.querySelector('[data-buddy-hud]');
    const btns = [...root.querySelectorAll('[data-act]')];
    if (!stage) return;
    const cv = document.createElement('canvas');
    cv.className = 'buddy-canvas';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', T('SnowBuddy, the snowman', 'SnowBuddy، السنومان'));
    stage.prepend(cv);
    const ctx = cv.getContext('2d');
    let w = 0, h = 0, t = 0, last = now(), raf = 0, visible = false, userT = -99;
    const ptr = { x: -1, y: -1, moved: -99 };
    const st = { cur: 'wave', prev: 'wave', fade: 1, hop: 0, lean: 0, tilt: 0, shift: 0, sx: 1, sy: 1, melt: 0, shiver: 0, spin: 0, grow: 1, slide: 0 };
    let act = null, at = 0, queue = 0, auto = 0;
    const marks = []; // floating notes, drops, zzz, sweat, sparkles
    const fl = [];
    for (let i = 0; i < 40; i++) fl.push({ x: Math.random(), y: Math.random(), z: Math.random(), ph: Math.random() * TAU });
    const fw = [];
    let santaX = -1, blizz = 0, frost = 0;

    function resize() {
      const r = stage.getBoundingClientRect();
      w = Math.max(220, r.width); h = Math.max(240, r.height);
      const d = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * d); cv.height = Math.round(h * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
    }
    function setSprite(k) { if (k !== st.cur) { st.prev = st.cur; st.cur = k; st.fade = 0; } }
    function say(text, opts = {}) {
      if (!bub) return;
      if (!text) { bub.classList.remove('show'); return; }
      const icon = opts.icon ? `<span class="buddy-bub-ico">${svgIcon(opts.icon)}</span>` : '';
      const eq = opts.eq ? '<span class="buddy-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : '';
      const sw = opts.swatch ? `<span class="buddy-swatch" style="background:${opts.swatch}"></span>` : '';
      bub.innerHTML = `${icon}<span class="buddy-bub-text">${text}</span>${sw}${eq}`;
      bub.classList.add('show');
    }
    function setHud(text) { if (hud) { hud.textContent = text || ''; hud.classList.toggle('show', !!text); } }
    function mark(kind, n = 1) {
      for (let i = 0; i < n; i++) marks.push({ kind, x: rand(-0.25, 0.25), y: rand(-0.05, 0.05), vx: rand(-14, 14), vy: rand(-36, -18), age: 0, life: kind === 'spark' ? rand(0.6, 1.2) : rand(1.4, 2.2), s: rand(0.8, 1.2), c: pick(['#F7E2B5', '#E8BD72', '#ffffff', '#ff8aa0']) });
    }
    function highlight(name) {
      btns.forEach((b) => { const on = b.dataset.act === name; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    }
    const WORLD = ['santa', 'blizzard', 'freeze', 'newyear'];
    let worldI = 0;
    const PLAYS = ['bigger', 'spin', 'slip', 'dance', 'snooze', 'wave'];
    let playI = 0;
    function run(name, fromUser) {
      if (fromUser) userT = t;
      act = name; at = 0; st.melt = 0; santaX = -1; blizz = 0; frost = 0;
      highlight(['click'].includes(name) ? null : name);
      say(''); setHud('');
      const A = ACTS[name] || {};
      if (name === 'follow') { setSprite('idle'); say(A.bubble, { icon: A.icon }); }
      else if (name === 'music') { setSprite('music'); say(A.bubble, { icon: A.icon, eq: true }); }
      else if (name === 'water') { setSprite('water'); say(A.bubble, { icon: A.icon }); mark('drop', 1); }
      else if (name === 'eyes') { setSprite('idle'); }
      else if (name === 'copy') { setSprite('thinking'); say(A.bubble, { icon: A.icon }); mark('cloud', 1); }
      else if (name === 'notes') { setSprite('wave'); say(A.bubble, { icon: A.icon }); }
      else if (name === 'password') { setSprite('privacy'); say(A.bubble, { icon: A.icon }); mark('note', 2); }
      else if (name === 'render') { setSprite('idle'); setHud(T('Rendering Final_v3.mp4 · 0%', 'بيرندر Final_v3.mp4 · 0%')); }
      else if (name === 'memory') { setSprite('alert'); say(A.bubble, { icon: A.icon }); mark('sweat', 3); }
      else if (name === 'color') { setSprite('color'); say(A.bubble, { icon: A.icon, swatch: A.swatch }); mark('spark', 10); }
      else if (name === 'sleep') { setSprite('sleep'); say(T('Dozing off while you’re away…', 'بينعس لما تسيب الجهاز…'), { icon: 'moon' }); }
      else if (name === 'world') { run.world = WORLD[worldI++ % WORLD.length]; startWorld(run.world); }
      else if (name === 'play') { run.play = PLAYS[playI++ % PLAYS.length]; startPlay(run.play); }
    }
    function startWorld(k) {
      highlight('world');
      if (k === 'santa') { setSprite('break'); santaX = 0; say(T('Santa’s coming!', 'سانتا جاي!'), { icon: 'star' }); }
      else if (k === 'blizzard') { setSprite('happy'); blizz = 1; say(T('A blizzard!', 'عاصفة تلج!'), { icon: 'star' }); }
      else if (k === 'freeze') { setSprite('alert'); frost = 0.01; say(T('Brrr! The screen froze.', 'بررر! الشاشة اتجمدت.'), { icon: 'star' }); }
      else { setSprite('music'); say(T('Happy New Year!', 'سنة سعيدة!'), { icon: 'star' }); }
    }
    function startPlay(k) {
      highlight('play');
      const L = { bigger: T('Getting bigger!', 'بكبر!'), spin: T('Wheee!', 'ويييي!'), slip: T('Whoa — ice!', 'أوبا — تلج!'), dance: T('Dance mode!', 'وضع الرقص!'), snooze: T('Just a quick snooze…', 'تعسيلة صغيرة…'), wave: T('Hi there!', 'أهلاً!') };
      setSprite(k === 'dance' ? 'music' : k === 'snooze' ? 'sleep' : k === 'wave' ? 'wave' : 'happy');
      say(L[k], { icon: 'play' });
    }
    function clickPart(x, y) {
      // head, nose, scarf or belly: each part reacts differently
      const base = h * 0.9, top = base - h * 0.72 * st.grow;
      const fy = (y - top) / (base - top);
      if (Math.abs(x - w / 2) > w * 0.3 || fy < -0.1 || fy > 1.05) return false;
      userT = t; act = 'click'; at = 0; highlight(null);
      let part = 'belly';
      if (fy < 0.42) part = Math.abs(x - (w / 2 + w * 0.03)) < w * 0.05 && fy > 0.28 ? 'nose' : 'head';
      else if (fy < 0.58) part = 'scarf';
      run.part = part;
      const L = { head: T('Pop!', 'بوب!'), nose: T('Achoo!', 'هاتشو!'), scarf: T('Scarf straight again.', 'الكوفية اتعدلت.'), belly: T('Hee hee, that tickles!', 'هيهي، بتزغزغني!') };
      setSprite(part === 'nose' ? 'break' : 'happy');
      say(L[part], { icon: 'hand' });
      mark('spark', part === 'head' ? 12 : 5);
      return true;
    }

    const DUR = { follow: 4.5, music: 5.5, water: 4.2, eyes: 10.5, copy: 4.2, notes: 4.2, password: 4.2, render: 6.5, memory: 4.2, color: 4.2, sleep: 4.6, world: 4.2, play: 3.6, click: 2.2 };
    const ORDER = btns.map((b) => b.dataset.act).filter((a) => a && a !== 'play');

    function update(dt) {
      t += dt; at += dt;
      if (st.fade < 1) st.fade = Math.min(1, st.fade + dt * 6);
      // autoplay when nobody is touching it
      if (act && at > (DUR[act] || 4)) {
        if (act === 'eyes' || act === 'render') { /* sequences end themselves */ }
        act = null; say(''); setHud(''); setSprite('idle'); highlight(null); queue = t + 1.2;
      }
      if (!act && t > queue && t - userT > 7 && ORDER.length) run(ORDER[auto++ % ORDER.length]);

      let hop = 0, lean = 0, tilt = 0, shift = 0;
      const pointerOn = now() - ptr.moved < 3;
      let look = Math.sin(t * 0.8) * 0.1;
      if (pointerOn) look = clamp((ptr.x - w / 2) / (w * 0.4), -1, 1);
      lean = look * 0.22; tilt = look * 0.045 + Math.sin(t * 1.4) * 0.012; shift = look * 4;
      if (act === 'follow') { lean = look * 0.32; tilt = look * 0.07; shift = look * 8; }
      if (act === 'music' || (act === 'world' && run.world === 'newyear') || (act === 'play' && run.play === 'dance')) {
        const beat = Math.sin(t * 6.2); hop = Math.abs(beat) * 0.09; lean = beat * 0.17; tilt = beat * 0.05;
        if (Math.random() < dt * 3) mark('note', 1);
      }
      if (act === 'click') {
        const p = clamp(at / 0.9, 0, 1);
        if (run.part === 'head') hop = p < 0.7 ? Math.sin((p / 0.7) * Math.PI) * 0.28 : 0;
        if (run.part === 'nose') { shift = Math.sin(at * 50) * 3 * (1 - p); if (at < 0.1) mark('puff', 1); }
        if (run.part === 'scarf') tilt = Math.sin(at * 14) * 0.08 * (1 - p);
        if (run.part === 'belly') st.sx = 1 + Math.sin(at * 22) * 0.05 * (1 - p);
      }
      if (act === 'water' && Math.random() < dt * 0.8) mark('drop', 1);
      if (act === 'memory' && Math.random() < dt * 2) mark('sweat', 1);
      if (act === 'sleep' && Math.random() < dt * 1.2) mark('zzz', 1);
      if (act === 'password' && Math.random() < dt * 1.5) mark('note', 1);
      if (act === 'eyes') {
        // melts while you work, refreezes after a break
        const work = Math.min(1, at / 4.5);
        if (at < 4.5) { st.melt = work; setSprite(at > 2.2 ? 'alert' : 'idle'); setHud(`${T('Working', 'شغّال')} ${String(20 + Math.floor(work * 12)).padStart(2, '0')}:${String(Math.floor((at * 37) % 60)).padStart(2, '0')} · ${work < 0.35 ? T('Fresh', 'صاحي') : work < 0.7 ? T('Tired', 'تعبان') : T('Very tired', 'تعبان جداً')}`); if (Math.random() < dt * 4 * work) mark('drip', 1); }
        else if (at < 5.6) { if (!run.saidBreak) { run.saidBreak = true; setSprite('break'); say(ACTS.eyes.bubble, { icon: 'clock' }); } st.melt = 1; setHud(T('Take a break now', 'خد بريك دلوقتي')); }
        else if (at < 8.4) { setSprite('sleep'); const left = 1 - (at - 5.6) / 2.8; st.melt = Math.max(0, left); setHud(`${T('Break', 'بريك')} ${Math.floor(left * 5)}:${String(Math.floor((left * 300) % 60)).padStart(2, '0')}`); if (Math.random() < dt) mark('zzz', 1); }
        else { if (!run.saidFresh) { run.saidFresh = true; setSprite('happy'); say(T('Frozen fresh again!', 'رجع اتجمد وصاحي!'), { icon: 'clock' }); mark('spark', 14); } st.melt = 0; setHud(''); hop = at < 9 ? Math.sin(((at - 8.4) / 0.6) * Math.PI) * 0.2 : 0; }
      } else { run.saidBreak = false; run.saidFresh = false; }
      if (act === 'render') {
        const p = clamp(at / 3.6, 0, 1);
        if (p < 1) setHud(`${T('Rendering Final_v3.mp4', 'بيرندر Final_v3.mp4')} · ${Math.floor(p * 100)}%`);
        else if (!run.done) { run.done = true; setHud(''); setSprite('happy'); say(ACTS.render.bubble, { icon: 'film' }); mark('spark', 18); }
        if (p >= 1) hop = at < 4.4 ? Math.abs(Math.sin((at - 3.6) * 7)) * 0.16 : 0;
      } else run.done = false;
      if (act === 'world') {
        if (run.world === 'santa' && santaX >= 0) santaX += dt / 3.2;
        if (run.world === 'blizzard') blizz = 1;
        if (run.world === 'freeze') { frost = Math.min(1, frost + dt * 1.2); shift = Math.sin(t * 70) * 1.8; if (at > 2.6 && !run.thawed) { run.thawed = true; setSprite('happy'); mark('spark', 8); } }
        else run.thawed = false;
        if (run.world === 'newyear' && Math.random() < dt * 2.2) firework();
      }
      if (act === 'play') {
        if (run.play === 'bigger') st.grow = 1 + 0.32 * Math.sin(clamp(at / 3, 0, 1) * Math.PI);
        if (run.play === 'spin') st.spin = easeIO(clamp(at / 1.2, 0, 1)) * TAU;
        if (run.play === 'slip') { tilt = Math.sin(clamp(at / 1.4, 0, 1) * Math.PI) * 0.5 * Math.sin(at * 3); st.slide = Math.sin(clamp(at / 1.4, 0, 1) * Math.PI) * w * 0.12; }
        if (run.play === 'snooze' && Math.random() < dt * 1.5) mark('zzz', 1);
      } else { st.grow = lerp(st.grow, 1, Math.min(1, dt * 6)); st.spin = 0; st.slide = lerp(st.slide, 0, Math.min(1, dt * 6)); }
      if (act !== 'eyes') st.melt = Math.max(0, st.melt - dt * 1.5);
      if (act !== 'world') { frost = Math.max(0, frost - dt); blizz = Math.max(0, blizz - dt); }

      const k = Math.min(1, dt * 8);
      st.hop = lerp(st.hop, hop, k); st.lean = lerp(st.lean, lean, k); st.tilt = lerp(st.tilt, tilt, k); st.shift = lerp(st.shift, shift, k);
      const breathe = Math.sin(t * 2.4) * 0.016;
      st.sy = (1 + breathe + st.hop * 0.18) * (1 - st.melt * 0.36);
      if (!(act === 'click' && run.part === 'belly')) st.sx = (1 - breathe * 0.7 - st.hop * 0.12) * (1 + st.melt * 0.16);

      for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i]; m.age += dt; m.x += (m.vx * dt) / w; m.y += (m.vy * dt) / h; if (m.kind === 'drip' || m.kind === 'sweat') m.vy += 160 * dt; if (m.age > m.life) marks.splice(i, 1); }
      for (let i = fw.length - 1; i >= 0; i--) { const q = fw[i]; q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.97; q.vy = q.vy * 0.97 + 40 * dt; if (q.age > q.life) fw.splice(i, 1); }
      for (const f of fl) { f.y += (0.03 + f.z * 0.05 + blizz * 0.4) * dt; f.x += (Math.sin(t + f.ph) * 0.01 + blizz * 0.35) * dt; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); } if (f.x > 1.02) f.x = -0.02; }
    }
    function firework() {
      const x = rand(0.15, 0.85) * w, y = rand(0.1, 0.35) * h, c = pick(['#F7E2B5', '#E8BD72', '#ff5a6e', '#6fd3a2']);
      for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, sp = rand(40, 90); fw.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rand(0.8, 1.3), c }); }
    }
    function drawSprite(name, alpha, base, scale) {
      const im = spr(name), m = SPR[name];
      if (!ok(im) || alpha < 0.01) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(w / 2 + st.shift + st.slide, base - st.hop * 46 * scale);
      ctx.rotate(st.tilt + st.spin);
      ctx.transform(1, 0, -st.lean * 0.16, 1, 0, 0);
      ctx.scale(st.sx * scale * st.grow, st.sy * scale * st.grow);
      ctx.drawImage(im, -m.cx, -m.bot);
      ctx.restore();
    }
    function draw() {
      ctx.clearRect(0, 0, w, h);
      // snow
      ctx.fillStyle = '#fff';
      for (const f of fl) {
        ctx.globalAlpha = 0.25 + f.z * 0.45;
        if (blizz > 0.1) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.8 + f.z; ctx.beginPath(); ctx.moveTo(f.x * w, f.y * h); ctx.lineTo(f.x * w - 12 * blizz, f.y * h - 6 * blizz); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(f.x * w, f.y * h, 0.8 + f.z * 1.6, 0, TAU); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      const base = h * 0.9, scale = Math.min(w / 300, (h * 0.78) / 345);
      // ground and puddle
      ctx.fillStyle = 'rgba(255,255,255,.08)';
      ctx.beginPath(); ctx.ellipse(w / 2, base + 4, w * 0.42, h * 0.05, 0, 0, TAU); ctx.fill();
      if (st.melt > 0.02) {
        const pw = (70 + 90 * st.melt) * scale;
        const g = ctx.createRadialGradient(w / 2, base + 2, 0, w / 2, base + 2, pw);
        g.addColorStop(0, `rgba(196,228,250,${0.6 * st.melt})`); g.addColorStop(1, 'rgba(196,228,250,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(w / 2, base + 3, pw, pw * 0.16, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * st.melt})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(w / 2 - pw * 0.2, base + 2, pw * 0.4, pw * 0.05, 0, Math.PI * 1.1, Math.PI * 1.7); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(14,23,38,.3)';
      ctx.beginPath(); ctx.ellipse(w / 2 + st.slide, base + 4, 72 * scale * st.sx, 11 * scale, 0, 0, TAU); ctx.fill();
      if (st.fade < 1 && st.prev !== st.cur) { drawSprite(st.prev, 1 - st.fade, base, scale); drawSprite(st.cur, st.fade, base, scale); }
      else drawSprite(st.cur, 1, base, scale);
      // icicles on the melting body
      if (st.melt > 0.3) {
        ctx.fillStyle = `rgba(210,236,255,${(st.melt - 0.3) * 1.2})`;
        for (let i = 0; i < 6; i++) { const x = w / 2 - 50 * scale + i * 20 * scale, y = base - 80 * scale * (1 - st.melt * 0.36); ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.lineTo(x + 3, y); ctx.lineTo(x, y + 10 * st.melt); ctx.fill(); }
      }
      // marks around him
      const headY = base - 300 * scale * st.sy * st.grow;
      for (const m of marks) {
        const a = clamp((m.life - m.age) * 2, 0, 1) * clamp(m.age * 5, 0, 1);
        const x = w / 2 + m.x * w + (m.kind === 'zzz' ? m.age * 14 : 0), y = headY + m.y * h + (m.kind === 'drip' ? 230 * scale : 0);
        ctx.globalAlpha = a;
        if (m.kind === 'note') { ctx.fillStyle = m.c; ctx.font = `${Math.round(16 * m.s)}px serif`; ctx.fillText('♪', x + 30, y); }
        else if (m.kind === 'zzz') { ctx.fillStyle = '#F7E2B5'; ctx.font = `italic 600 ${Math.round(13 + m.age * 6)}px ${DISPLAY}`; ctx.fillText('z', x + 34, y - 6); }
        else if (m.kind === 'drop') { ctx.fillStyle = '#8fd0ff'; ctx.beginPath(); ctx.moveTo(x + 36, y - 16); ctx.quadraticCurveTo(x + 44, y - 4, x + 36, y); ctx.quadraticCurveTo(x + 28, y - 4, x + 36, y - 16); ctx.fill(); }
        else if (m.kind === 'sweat' || m.kind === 'drip') { ctx.fillStyle = '#bfe6ff'; ctx.beginPath(); ctx.ellipse(x + (m.kind === 'sweat' ? 26 : 0), y + 14, 2.2, 3.4, 0, 0, TAU); ctx.fill(); }
        else if (m.kind === 'cloud') { ctx.fillStyle = 'rgba(255,255,255,.92)'; for (const [dx, dy, r] of [[40, -20, 9], [52, -26, 11], [64, -20, 9], [50, -14, 8]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, TAU); ctx.fill(); } ctx.fillStyle = '#5B5560'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + 45 + i * 7, y - 20, 1.6, 0, TAU); ctx.fill(); } }
        else if (m.kind === 'puff') { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(x + 46 + m.age * 30, y + 40, 6 + m.age * 10, 0, TAU); ctx.fill(); }
        else { ctx.fillStyle = m.c; star4(ctx, x + m.vx * m.age * 2, y + 30, 4 * m.s); }
      }
      ctx.globalAlpha = 1;
      // render progress orb
      if (act === 'render' && at < 3.6) {
        const p = at / 3.6, ox = w / 2 + 70 * scale, oy = headY + 10;
        ctx.strokeStyle = 'rgba(255,247,240,.2)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(ox, oy, 13, 0, TAU); ctx.stroke();
        ctx.strokeStyle = '#E8BD72'; ctx.beginPath(); ctx.arc(ox, oy, 13, -Math.PI / 2, -Math.PI / 2 + p * TAU); ctx.stroke();
      }
      // Withy's world around him
      if (santaX >= 0 && santaX <= 1.2) drawSanta(ctx, lerp(-w * 0.45, w * 1.05, santaX), h * 0.12 + Math.sin(santaX * Math.PI) * h * 0.05, w * 0.42, -0.06);
      for (const q of fw) { ctx.globalAlpha = 1 - q.age / q.life; ctx.fillStyle = q.c; ctx.fillRect(q.x - 1, q.y - 1, 2.2, 2.2); }
      ctx.globalAlpha = 1;
      if (frost > 0) {
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.7);
        g.addColorStop(0, 'rgba(220,240,255,0)'); g.addColorStop(1, `rgba(220,240,255,${0.75 * frost})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
    }
    function loop() {
      raf = 0;
      if (!visible || document.hidden) return;
      const n = now(), dt = Math.min(0.05, n - last); last = n;
      update(dt); draw();
      raf = requestAnimationFrame(loop);
    }
    btns.forEach((b) => b.addEventListener('click', () => run(b.dataset.act, true)));
    stage.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); ptr.x = ((e.clientX - r.left) * w) / r.width; ptr.y = ((e.clientY - r.top) * h) / r.height; ptr.moved = now(); });
    window.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); if (r.width) { ptr.x = ((e.clientX - r.left) * w) / r.width; ptr.y = ((e.clientY - r.top) * h) / r.height; ptr.moved = now(); } }, { passive: true });
    stage.addEventListener('click', (e) => { if (e.target.closest('button')) return; const r = cv.getBoundingClientRect(); if (!clickPart(((e.clientX - r.left) * w) / r.width, ((e.clientY - r.top) * h) / r.height)) run('follow', true); });
    resize();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) { resize(); if (RM) { update(0.016); draw(); } else if (!raf) { last = now(); raf = requestAnimationFrame(loop); } }
    }, { threshold: 0.05 }).observe(stage);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && visible && !raf && !RM) { last = now(); raf = requestAnimationFrame(loop); } });
    Object.keys(SPR).forEach(spr);
    if (RM) btns.forEach((b) => b.addEventListener('click', () => { update(0.016); draw(); }));
  }

  // Shared with withy-desk.js (the hero desktop), so both draw the app's art the same way.
  window.__withyKit = {
    TAU, clamp, lerp, rand, pick, easeOut, backOut, smooth: easeIO, fbm, vnoise, hash, img, SRC, GIFT_AR,
    drawSanta, drawPlow, drawGift, drawTree, bubble, star4, star5, Sparks, AR, T, DISPLAY, BODY,
  };

  /* ───────────── boot ───────────── */
  function boot() {
    [SRC.santa, SRC.tree, SRC.plow, ...SRC.gifts].forEach(img);
    document.querySelectorAll('[data-scene]').forEach((el) => {
      const make = SCENES[el.dataset.scene];
      if (make) new Stage(el, make);
    });
    window.__withyDrawSanta = drawSanta;
    initFilters();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
