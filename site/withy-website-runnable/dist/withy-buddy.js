/* SnowBuddy snowman for the website.
 * A canvas port of the app's own SnowmanRenderer (SnowBuddy/src/Rendering/SnowmanRenderer.cs) and the
 * springs that drive it (Core/EyeEngine.cs), so he looks and moves like he does on the desktop:
 * pupils on the ray to your pointer, the face, carrot, hat and arms turning toward it, blinks,
 * a lean that lags behind, the scarf and pom-pom swinging, and the moods' arms and faces.
 */
(() => {
  'use strict';

  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const c01 = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const AR = document.documentElement.lang === 'ar';
  const T = (en, ar) => (AR && ar ? ar : en);
  const P = 1 / 38; // one pixel at size 1, in body radii

  /* ───────────── colours and gradients (WPF brushes, bounding-box relative) ───────────── */
  const col = (a, r, g, b) => `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
  function radial(ctx, bx, by, bw, bh, cx, cy, rad, ox, oy, stops) {
    const g = ctx.createRadialGradient(bx + ox * bw, by + oy * bh, 0, bx + cx * bw, by + cy * bh, rad * Math.max(bw, bh));
    for (const s of stops) g.addColorStop(s[0], col(s[1], s[2], s[3], s[4]));
    return g;
  }
  function linear(ctx, bx, by, bw, bh, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(bx + x0 * bw, by + y0 * bh, bx + x1 * bw, by + y1 * bh);
    for (const s of stops) g.addColorStop(s[0], typeof s[1] === 'string' ? s[1] : col(s[1], s[2], s[3], s[4]));
    return g;
  }
  const SNOW = [[0, 0xFF, 0xFF, 0xFF, 0xFF], [0.45, 0xFF, 0xF6, 0xF8, 0xFB], [0.78, 0xFF, 0xE2, 0xE8, 0xF0], [1, 0xFF, 0xC4, 0xCE, 0xDC]];
  const SHADE = [[0, 0x00, 0x50, 0x64, 0x88], [0.55, 0x0C, 0x50, 0x64, 0x88], [1, 0x55, 0x40, 0x52, 0x78]];
  const RIM = [[0, 0x00, 0x6A, 0x80, 0xA8], [0.7, 0x00, 0x6A, 0x80, 0xA8], [0.92, 0x30, 0x6A, 0x80, 0xA8], [1, 0x70, 0x5A, 0x70, 0x98]];
  const BOUNCE = [[0, 0x00, 0xB8, 0xD8, 0xFF], [0.75, 0x00, 0xB8, 0xD8, 0xFF], [1, 0x50, 0xB8, 0xD8, 0xFF]];
  const SHEEN = [[0, 0xE0, 0xFF, 0xFF, 0xFF], [0.5, 0x60, 0xFF, 0xFF, 0xFF], [1, 0x00, 0xFF, 0xFF, 0xFF]];
  const NECK = [[0, 0x60, 0x3A, 0x48, 0x68], [0.6, 0x26, 0x3A, 0x48, 0x68], [1, 0x00, 0x3A, 0x48, 0x68]];
  const GROUND = [[0, 0x5A, 0x14, 0x1C, 0x2C], [0.55, 0x26, 0x14, 0x1C, 0x2C], [1, 0x00, 0x14, 0x1C, 0x2C]];
  const COAL = [[0, 0xFF, 0x4A, 0x4E, 0x58], [0.4, 0xFF, 0x1E, 0x20, 0x26], [1, 0xFF, 0x08, 0x08, 0x0C]];
  const CATCH = [[0, 0xFF, 0xFF, 0xFF, 0xFF], [0.6, 0xD0, 0xFF, 0xFF, 0xFF], [1, 0x00, 0xFF, 0xFF, 0xFF]];
  const BLUSH = [[0, 0xA8, 0xFF, 0x7E, 0x92], [0.55, 0x4E, 0xFF, 0x7E, 0x92], [1, 0x00, 0xFF, 0x7E, 0x92]];
  const CARROT = [[0, 0xFF, 0xFF, 0xA8, 0x50], [0.45, 0xFF, 0xF4, 0x7C, 0x22], [1, 0xFF, 0xC8, 0x52, 0x10]];
  const WOOD = [[0, 0xFF, 0x8A, 0x5A, 0x34], [0.5, 0xFF, 0x6A, 0x42, 0x24], [1, 0xFF, 0x46, 0x2A, 0x16]];
  const POM = [[0, 0xFF, 0xFF, 0xFF, 0xFF], [0.6, 0xFF, 0xF2, 0xEE, 0xE8], [1, 0xFF, 0xC8, 0xC2, 0xBC]];
  const WATER = [[0, 0x90, 0xE8, 0xF6, 0xFF], [0.6, 0x70, 0xA8, 0xD4, 0xF2], [1, 0x30, 0x80, 0xB0, 0xE0]];
  const DROP = [[0, 0xF0, 0xFF, 0xFF, 0xFF], [0.5, 0xA0, 0xC8, 0xE6, 0xFF], [1, 0x80, 0x78, 0xA8, 0xD8]];
  const CUP = [[0, 0xFF, 0x3A, 0x3A, 0x42], [0.5, 0xFF, 0x1C, 0x1C, 0x22], [1, 0xFF, 0x0E, 0x0E, 0x12]];

  // Ellipse filled with a gradient defined in its own unit box (exact for WPF's bbox-relative brushes).
  function ell(ctx, x, y, rx, ry, fill, kind, args) {
    if (rx <= 0 || ry <= 0) return;
    ctx.save();
    ctx.translate(x, y); ctx.scale(rx, ry);
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU);
    if (kind === 'r') ctx.fillStyle = radial(ctx, -1, -1, 2, 2, args[0], args[1], args[2], args[3], args[4], fill);
    else ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }
  const pen = (ctx, style, w) => { ctx.strokeStyle = style; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; };

  /* knit colours shift toward the colour-picker tint, keeping the red's lightness */
  function knit(f, r, g, b, a) {
    const t = c01(f.Tint || 0);
    if (t <= 0) return col(a, r, g, b);
    const tr = (f.TintColor >> 16) & 255, tg = (f.TintColor >> 8) & 255, tb = f.TintColor & 255;
    const k = (r + g + b) / (3 * 0xA8);
    const sh = (v) => clamp(Math.round(v * k), 0, 255);
    return col(a, Math.round(lerp(r, sh(tr), t)), Math.round(lerp(g, sh(tg), t)), Math.round(lerp(b, sh(tb), t)));
  }
  function knitFill(ctx, f, bx, by, bw, bh, vertical) {
    const g = ctx.createLinearGradient(bx, by, vertical ? bx : bx + bw, vertical ? by + bh : by + bh * 0.3);
    g.addColorStop(0, knit(f, 0xE8, 0x4A, 0x40, 0xFF)); g.addColorStop(0.5, knit(f, 0xC8, 0x30, 0x2C, 0xFF)); g.addColorStop(1, knit(f, 0x8E, 0x1C, 0x1E, 0xFF));
    return g;
  }

  /* ───────────── layout ───────────── */
  function layout(f) {
    const L = {};
    L.M = c01(f.Melt);
    const m = L.M, extra = clamp(f.ExtraSize || 0, 0, 0.65);
    const lx = clamp(f.LookX, -1.5, 1.5), ly = clamp(f.LookY, -1, 1);
    L.BodyRx = 0.96 * (1 + 0.18 * m + extra);
    L.BodyRy = 0.86 * (1 - 0.34 * m + extra * 0.65);
    L.BodyCy = -L.BodyRy * (1 - 0.04 * m);
    L.HeadR = 0.72 * (1 - 0.08 * m);
    const sink = L.HeadR * (0.76 - 0.18 * m);
    L.JointY = L.BodyCy - L.BodyRy * 0.84;
    L.HeadCy = L.JointY - sink + 0.05 * ly * L.HeadR + (f.HeadOffsetY || 0);
    L.HeadCx = 0.04 * m + 0.11 * clamp(lx, -1.2, 1.2) + (f.HeadOffsetX || 0);
    L.HeadTilt = (f.HeadTilt || 0) + 0.14 * m + 0.07 * clamp(lx, -1, 1) * (1 - m);
    L.FaceX = 0.35 * lx * L.HeadR;
    L.FaceY = (0.17 * ly + 0.04 * m) * L.HeadR;
    L.Squeeze = 1 - 0.18 * Math.min(Math.abs(lx), 1);
    return L;
  }
  const softFloor = (y, edge, soft) => (y < edge - soft ? y : y > edge + soft ? edge : y - ((y - (edge - soft)) * (y - (edge - soft))) / (4 * soft));
  function snowBall(cx, cy, rx, ry, melt, onGround) {
    const p = new Path2D(), n = 96;
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n, c = Math.cos(a), s = Math.sin(a);
      const low = c01((s + 1) / 2);
      let x = cx + c * rx * (1 + 0.32 * melt * low * low * low), y = cy + s * ry;
      const wob = 0.012 * Math.sin(a * 5 + 1.3) + 0.008 * Math.sin(a * 9 + 0.4);
      x += c * wob * rx; y += s * wob * ry;
      if (melt > 0) y += melt * 0.07 * Math.max(0, s) * (0.6 + 0.4 * Math.sin(a * 7 + 2));
      if (onGround) y = softFloor(y, -0.015, 0.02 + 0.06 * melt);
      if (i) p.lineTo(x, y); else p.moveTo(x, y);
    }
    p.closePath();
    return p;
  }
  function drawSnow(ctx, shape, cx, cy, rx, ry) {
    const bx = cx - rx, by = cy - ry, bw = 2 * rx, bh = 2 * ry;
    ctx.fillStyle = radial(ctx, bx, by, bw, bh, 0.42, 0.38, 0.72, 0.3, 0.24, SNOW); ctx.fill(shape);
    ctx.save(); ctx.clip(shape);
    for (const [lx, ly, lr] of [[-0.3, 0.2, 0.35], [0.35, -0.1, 0.3], [0.05, 0.5, 0.32]]) { ctx.globalAlpha = 0.45; ell(ctx, cx + lx * rx, cy + ly * ry, lr * rx * 1.2, lr * ry, SHEEN, 'r', [0.5, 0.5, 0.5, 0.5, 0.5]); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = linear(ctx, bx, by, bw, bh, 0.25, 0.15, 0.9, 1, SHADE); ctx.fill(shape);
    ctx.fillStyle = radial(ctx, bx, by, bw, bh, 0.45, 0.4, 0.62, 0.42, 0.38, RIM); ctx.fill(shape);
    ctx.fillStyle = linear(ctx, bx, by, bw, bh, 0.5, 0.65, 0.5, 1, BOUNCE); ctx.fill(shape);
    ctx.globalAlpha = 0.85; ell(ctx, cx - rx * 0.38, cy - ry * 0.45, rx * 0.34, ry * 0.24, SHEEN, 'r', [0.5, 0.5, 0.5, 0.5, 0.5]); ctx.globalAlpha = 1;
    ctx.restore();
    pen(ctx, col(0x40, 0x5A, 0x6C, 0x90), P); ctx.stroke(shape);
  }
  function drawButtons(ctx, L) {
    const sx = 0.72 + 0.28 * L.Squeeze;
    for (const v of [-0.38, 0.02]) {
      const x = 0.01 + L.FaceX * 0.55, y = L.BodyCy + v * L.BodyRy, r = 0.08 * (1 - 0.14 * L.M);
      ell(ctx, x + 0.015, y + 0.03, r * 1.1 * sx, r, col(0x40, 0x30, 0x3C, 0x58));
      ell(ctx, x, y, r * sx, r * 0.92, COAL, 'r', [0.5, 0.5, 0.56, 0.36, 0.3]);
      ell(ctx, x - r * 0.35 * sx, y - r * 0.35, r * 0.32 * sx, r * 0.26, CATCH, 'r', [0.5, 0.5, 0.5, 0.5, 0.5]);
    }
  }

  /* ───────────── face ───────────── */
  function drawFace(ctx, L, f, le, re) {
    const hr = L.HeadR;
    ctx.save();
    ctx.translate(L.HeadCx, L.HeadCy); ctx.rotate(L.HeadTilt); ctx.translate(-L.HeadCx, -L.HeadCy);
    const fx = L.HeadCx + L.FaceX, fy = L.HeadCy + L.FaceY;
    ctx.globalAlpha = c01(0.72 + 0.28 * c01(f.Happy) - 0.35 * L.M);
    for (const s of [-1, 1]) ell(ctx, fx + s * 0.44 * hr * L.Squeeze, fy + 0.11 * hr, 0.175 * hr * L.Squeeze, 0.105 * hr, BLUSH, 'r', [0.5, 0.5, 0.5, 0.5, 0.5]);
    ctx.globalAlpha = 1;
    drawMouth(ctx, L, f, fx, fy);
    const over = c01(f.FaceOverride);
    drawEye(ctx, L, f, le, -1, fx, fy, over);
    drawEye(ctx, L, f, re, 1, fx, fy, over);
    drawCarrot(ctx, L, f, fx, fy);
    ctx.restore();
  }
  function drawEye(ctx, L, f, e, side, fx, fy, over) {
    const hr = L.HeadR, surprise = c01(f.Surprise), grow = 1 + 0.22 * surprise;
    const turn = 1 - 0.18 * Math.max(0, side * -clamp(f.LookX, -1, 1));
    const rx = 0.142 * hr * grow * turn * L.Squeeze, ry = 0.162 * hr * grow;
    const ex = fx + side * 0.31 * hr * L.Squeeze + e.GazeX * 0.055 * hr;
    const ey = fy - 0.08 * hr + e.GazeY * 0.055 * hr;
    const open = clamp(e.Open, 0, 1.15), happy = c01(e.Happy);
    const squint = c01((happy - 0.35) / 0.35) * 0.65, crescent = c01((happy - 0.52) / 0.26);
    const lift = over * (f.BrowLift || 0) + 0.35 * surprise, worry = over * (f.BrowWorry || 0) + 0.35 * L.M;
    const browA = c01((Math.abs(lift) * 2.5 + Math.abs(worry) * 2.2 + surprise - 0.25) * 3);
    if (browA > 0.02) {
      const by = ey - ry * 1.48 - lift * 0.18 * hr, slope = worry * 0.1 * hr;
      const ix = ex - side * rx * 0.9, iy = by - slope, ox = ex + side * rx * 1.1, oy = by + slope * 0.6;
      ctx.globalAlpha = browA; pen(ctx, col(0xF0, 0x1A, 0x1C, 0x22), 3 * P);
      ctx.beginPath(); ctx.moveTo(ix, iy); ctx.quadraticCurveTo((ix + ox) / 2, by - 0.035 * hr, ox, oy); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (crescent > 0.01) {
      ctx.globalAlpha = crescent; pen(ctx, col(0xFF, 0x16, 0x18, 0x1E), 4 * P);
      ctx.beginPath(); ctx.moveTo(ex - rx, ey + ry * 0.22); ctx.quadraticCurveTo(ex, ey - ry * 1.15, ex + rx, ey + ry * 0.22); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const ea = 1 - crescent;
    if (ea <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = ea;
    if (squint < 0.05) ell(ctx, ex + 0.01, ey + 0.02, rx * 1.08, ry * 1.06, col(0x38, 0x30, 0x40, 0x60));
    ell(ctx, ex, ey, rx, ry, COAL, 'r', [0.5, 0.5, 0.56, 0.36, 0.3]);
    ell(ctx, ex - rx * 0.3 + e.GazeX * rx * 0.2, ey - ry * 0.35 + e.GazeY * ry * 0.14, rx * 0.4, ry * 0.34, CATCH, 'r', [0.5, 0.5, 0.5, 0.5, 0.5]);
    ell(ctx, ex + rx * 0.34 + e.GazeX * rx * 0.12, ey + ry * 0.38, rx * 0.16, ry * 0.14, CATCH, 'r', [0.5, 0.5, 0.5, 0.5, 0.5]);
    const snowLid = col(0xFF, 0xF2, 0xF5, 0xF9);
    if (squint > 0.01) {
      const rise = ey + ry * (1.08 - 0.55 * squint);
      ctx.save(); ctx.beginPath(); ctx.ellipse(ex, ey, rx * 1.02, ry * 1.02, 0, 0, TAU); ctx.clip();
      ctx.beginPath(); ctx.moveTo(ex - rx * 1.3, ey + ry * 1.5); ctx.lineTo(ex - rx * 1.3, rise + ry * 0.2);
      ctx.quadraticCurveTo(ex, rise - ry * 0.35, ex + rx * 1.3, rise + ry * 0.2); ctx.lineTo(ex + rx * 1.3, ey + ry * 1.5); ctx.closePath();
      ctx.fillStyle = snowLid; ctx.fill(); ctx.restore();
    }
    const lid = 1 - c01(open);
    if (lid > 0.01) {
      const edge = ey - ry + 2 * ry * lid * 1.02, curve = ry * 0.35 * (1 - lid);
      ctx.save(); ctx.beginPath(); ctx.ellipse(ex, ey, rx * 1.12, ry * 1.12, 0, 0, TAU); ctx.clip();
      ctx.beginPath(); ctx.moveTo(ex - rx * 1.3, ey - ry * 1.5); ctx.lineTo(ex + rx * 1.3, ey - ry * 1.5); ctx.lineTo(ex + rx * 1.3, edge);
      ctx.quadraticCurveTo(ex, edge + curve, ex - rx * 1.3, edge); ctx.closePath(); ctx.fillStyle = snowLid; ctx.fill(); ctx.restore();
      pen(ctx, col(Math.round(0x50 + 0xA0 * lid), 0x1A, 0x1C, 0x24), (1.4 + 2.2 * lid) * P);
      ctx.beginPath(); ctx.moveTo(ex - rx * 1.05, edge - curve * 0.1); ctx.quadraticCurveTo(ex, edge + curve * 1.1 + ry * 0.12 * lid, ex + rx * 1.05, edge - curve * 0.1); ctx.stroke();
    }
    ctx.restore();
  }
  function drawCarrot(ctx, L, f, fx, fy) {
    const hr = L.HeadR, rx0 = fx, ry0 = fy + 0.05 * hr;
    const lx = clamp(f.LookX, -1.4, 1.4), ly = clamp(f.LookY, -1, 1);
    const w = 0.088 * hr, dx = clamp(lx / 0.85, -1, 1) * hr * 0.44, dy = hr * (0.04 + 0.17 * ly + 0.25 * L.M);
    const len = Math.hypot(dx, dy);
    ell(ctx, rx0 + 0.015, ry0 + 0.025, w * 1.05, w * 0.9, col(0x2A, 0x60, 0x40, 0x30));
    if (len < w * 0.45) {
      ctx.save(); ctx.translate(rx0 + dx * 0.5, ry0 + dy * 0.5); ctx.scale(w, w * 0.92);
      ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fillStyle = linear(ctx, -1, -1, 2, 2, 0, 0, 0, 1, CARROT); ctx.fill(); ctx.restore();
      ell(ctx, rx0 - w * 0.28 + dx * 0.4, ry0 - w * 0.28 + dy * 0.4, w * 0.36, w * 0.26, col(0x70, 0xFF, 0xE0, 0xB0));
      return;
    }
    const nx = -dy / len, ny = dx / len, tipW = w * 0.22, tx = rx0 + dx, ty = ry0 + dy;
    const cone = new Path2D();
    cone.moveTo(rx0 + nx * w, ry0 + ny * w);
    cone.quadraticCurveTo((rx0 + tx) / 2 + nx * w * 0.62, (ry0 + ty) / 2 + ny * w * 0.62, tx + nx * tipW, ty + ny * tipW);
    const a = Math.atan2(ny, nx);
    cone.arc(tx, ty, tipW, a, a + Math.PI, dx * ny - dy * nx > 0);
    cone.quadraticCurveTo((rx0 + tx) / 2 - nx * w * 0.62, (ry0 + ty) / 2 - ny * w * 0.62, rx0 - nx * w, ry0 - ny * w);
    cone.arc(rx0, ry0, w, a + Math.PI, a, dx * ny - dy * nx > 0);
    cone.closePath();
    const minY = Math.min(ry0, ty) - w, maxY = Math.max(ry0, ty) + w;
    ctx.fillStyle = linear(ctx, 0, minY, 1, maxY - minY, 0, 0, 0, 1, CARROT); ctx.fill(cone);
    pen(ctx, col(0x90, 0xB0, 0x44, 0x0C), 0.8 * P); ctx.stroke(cone);
    ctx.save(); ctx.clip(cone);
    pen(ctx, col(0x80, 0xB8, 0x4E, 0x10), 0.9 * P);
    for (let i = 1; i <= 3; i++) {
      const t = i / 4, px = rx0 + dx * t, py = ry0 + dy * t, half = w * (1 - t * 0.8) * 0.9;
      ctx.beginPath(); ctx.moveTo(px + nx * half, py + ny * half); ctx.quadraticCurveTo(px + dx * 0.04, py + dy * 0.04, px - nx * half * 0.4, py - ny * half * 0.4); ctx.stroke();
    }
    ell(ctx, rx0 + dx * 0.3 - nx * w * 0.35, ry0 + dy * 0.3 - ny * w * 0.35, w * 0.5, w * 0.18, col(0x70, 0xFF, 0xE0, 0xB0));
    ctx.restore();
  }
  function drawMouth(ctx, L, f, fx, fy) {
    const hr = L.HeadR;
    let w = 0.17, open = 0, smile = 0.085;
    w = lerp(w, 0.15, L.M); smile = lerp(smile, -0.04, L.M); open = lerp(open, 0.02, L.M);
    const oh = c01(f.Surprise); w = lerp(w, 0.09, oh); open = lerp(open, 0.15, oh); smile = lerp(smile, 0, oh);
    const grin = c01(f.Happy); w = lerp(w, 0.26, grin); open = lerp(open, 0.2, grin); smile = lerp(smile, 0.11, grin);
    const over = c01(f.FaceOverride); w = lerp(w, f.MouthW || 0, over); open = lerp(open, f.MouthOpen || 0, over); smile = lerp(smile, f.MouthSmile || 0, over);
    if (w < 0.02) return;
    const cy = fy + 0.28 * hr, k = hr * 1.1 * L.Squeeze;
    if (open < 0.025) {
      ctx.beginPath(); ctx.moveTo(fx - w * k, cy - smile * k); ctx.quadraticCurveTo(fx, cy + smile * k * 1.2, fx + w * k, cy - smile * k);
      pen(ctx, col(0x50, 0x40, 0x50, 0x70), 4.2 * P); ctx.stroke();
      pen(ctx, col(0xFF, 0x1E, 0x1A, 0x20), 2.6 * P); ctx.stroke();
      return;
    }
    const n = 18, mouth = new Path2D();
    for (let i = 0; i < n; i++) { const t = -1 + (2 * i) / (n - 1); const x = fx + t * w * k, y = cy + (-smile * t * t + 0.02 * (1 - t * t) - open * 0.15 * (1 - t * t)) * k; i ? mouth.lineTo(x, y) : mouth.moveTo(x, y); }
    for (let i = 0; i < n; i++) { const t = 1 - (2 * i) / (n - 1); const lift = Math.sqrt(Math.max(1 - t * t, 0)); mouth.lineTo(fx + t * w * k, cy + (-smile * t * t + 0.02 + open * lift) * k); }
    mouth.closePath();
    ctx.fillStyle = col(0xFF, 0x2A, 0x14, 0x18); ctx.fill(mouth);
    pen(ctx, col(0xFF, 0x1E, 0x1A, 0x20), 2 * P); ctx.stroke(mouth);
    ctx.save(); ctx.clip(mouth); ell(ctx, fx, cy + (0.02 + open * 0.95) * k, w * 0.55 * k, open * 0.45 * k, col(0xFF, 0xE0, 0x62, 0x6E)); ctx.restore();
  }

  /* ───────────── scarf ───────────── */
  function stitches(ctx, f, at, cols, rows, size) {
    const dark = new Path2D(), light = new Path2D();
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const [cx, cy] = at((i + 0.5) / cols, (j + 0.5) / rows);
      dark.moveTo(cx - size * 0.55, cy - size * 0.5); dark.lineTo(cx, cy + size * 0.45); dark.lineTo(cx + size * 0.55, cy - size * 0.5);
      light.moveTo(cx - size * 0.43, cy - size * 0.62); light.lineTo(cx, cy + size * 0.2);
    }
    pen(ctx, knit(f, 0x6A, 0x10, 0x14, 0xB0), size * 0.38); ctx.stroke(dark);
    pen(ctx, knit(f, 0xFF, 0x8A, 0x7C, 0x70), size * 0.22); ctx.stroke(light);
  }
  function drawScarfBand(ctx, L, f, neckCx) {
    const j = L.JointY, cx = neckCx * 0.7, w = 0.7 + 0.06 * L.M;
    const band = new Path2D();
    band.moveTo(cx - w, j - 0.14);
    band.quadraticCurveTo(cx, j, cx + w, j - 0.14);
    band.quadraticCurveTo(cx + w + 0.08, j, cx + w - 0.02, j + 0.11);
    band.quadraticCurveTo(cx, j + 0.32, cx - w + 0.02, j + 0.11);
    band.quadraticCurveTo(cx - w - 0.08, j, cx - w, j - 0.14);
    band.closePath();
    ctx.save(); ctx.translate(0.02, 0.05); ctx.fillStyle = col(0x48, 0x30, 0x40, 0x60); ctx.fill(band); ctx.restore();
    ctx.save(); ctx.translate(0, -0.025);
    ctx.fillStyle = knitFill(ctx, f, cx - w, j - 0.14, 2 * w, 0.46, true); ctx.fill(band);
    ctx.save(); ctx.clip(band);
    stitches(ctx, f, (u, v) => { const x = cx - w + 2 * w * u, t = (x - cx) / w; const top = j - 0.14 + 0.14 * (1 - t * t), bot = j + 0.11 + 0.21 * (1 - t * t); return [x, top + (bot - top) * (0.12 + 0.8 * v)]; }, 16, 3, 0.07);
    pen(ctx, knit(f, 0x5A, 0x0C, 0x10, 0x60), 2.2 * P); ctx.beginPath(); ctx.moveTo(cx - w, j - 0.02); ctx.quadraticCurveTo(cx, j + 0.17, cx + w, j - 0.02); ctx.stroke();
    ctx.fillStyle = linear(ctx, cx - w, 0, 2 * w, 1, 0, 0, 1, 0, [[0, 0x70, 0x30, 0x06, 0x0A], [0.25, 0, 0x30, 0x06, 0x0A], [0.7, 0, 0x30, 0x06, 0x0A], [1, 0x80, 0x30, 0x06, 0x0A]]); ctx.fill(band);
    ctx.restore();
    pen(ctx, knit(f, 0x60, 0x0E, 0x12, 0xC0), P); ctx.stroke(band);
    ctx.restore();
  }
  function drawScarfTail(ctx, L, f, neckCx) {
    const j = L.JointY, ax = neckCx * 0.75 + 0.28 + L.FaceX * 0.45, ay = j + 0.1;
    const swing = (f.ScarfSwing || 0) + 0.06 + 0.1 * L.M, len = 0.95 - 0.1 * L.M, w0 = 0.27, w1 = 0.25;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(-swing); ctx.translate(-ax, -ay);
    const tail = new Path2D();
    tail.moveTo(ax - w0 / 2, ay - 0.05);
    tail.quadraticCurveTo(ax - w0 / 2 - 0.03, ay + len * 0.5, ax - w1 / 2 + 0.04, ay + len);
    tail.lineTo(ax + w1 / 2 + 0.06, ay + len - 0.02);
    tail.quadraticCurveTo(ax + w0 / 2 + 0.05, ay + len * 0.5, ax + w0 / 2, ay - 0.05);
    tail.closePath();
    ctx.save(); ctx.translate(0.03, 0.04); ctx.fillStyle = col(0x40, 0x30, 0x40, 0x60); ctx.fill(tail); ctx.restore();
    ctx.fillStyle = knitFill(ctx, f, ax - w0 / 2, ay, w0, len, false); ctx.fill(tail);
    ctx.save(); ctx.clip(tail);
    stitches(ctx, f, (u, v) => { const y = ay - 0.05 + (len + 0.05) * v, half = (w0 + (w1 - w0) * v) / 2; return [ax - half + 2 * half * u + 0.04 * v * v, y]; }, 4, 11, 0.065);
    pen(ctx, knit(f, 0x6A, 0x10, 0x14, 0x90), 2.2 * P);
    for (let k = 0; k < 2; k++) { const y = ay + len * (0.78 + 0.08 * k); ctx.beginPath(); ctx.moveTo(ax - 0.2, y); ctx.lineTo(ax + 0.25, y + 0.01); ctx.stroke(); }
    ctx.restore();
    pen(ctx, knit(f, 0x60, 0x0E, 0x12, 0xC0), P); ctx.stroke(tail);
    for (let i = 0; i < 6; i++) {
      const x = ax - w1 / 2 + 0.06 + (i * w1) / 5.5, y = ay + len - 0.01, sw = 0.03 * Math.sin(i * 1.7 + swing * 8);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw, y + 0.08, x + sw * 1.5, y + 0.15 + 0.02 * (i % 2));
      pen(ctx, knit(f, 0x9A, 0x22, 0x22, 0xFF), 3.2 * P); ctx.stroke();
      pen(ctx, knit(f, 0xE0, 0x5A, 0x50, 0xA0), 1.2 * P); ctx.stroke();
    }
    ctx.restore();
  }

  /* ───────────── hat ───────────── */
  function hatPoint(u, v, cx, cuffY, w, hr, dh, crown) {
    const ang = (u - 0.5) * Math.PI;
    const baseX = cx + Math.sin(ang) * w * 0.96, baseY = cuffY - 0.05 * hr * Math.cos(ang);
    const bulge = Math.sin(v * Math.PI) * 0.1 * w * Math.sin(ang), gather = Math.pow(v, 1.35);
    return [lerp(baseX, crown[0], gather * 0.88) + bulge, lerp(baseY, crown[1], Math.sin(v * Math.PI * 0.5)) - 0.04 * hr * Math.cos(ang) * (1 - v)];
  }
  function drawHat(ctx, L, f) {
    const hr = L.HeadR, cx = L.HeadCx, cy = L.HeadCy;
    const tilt = L.HeadTilt + 0.09 + 0.28 * L.M * L.M;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.translate(-cx, -cy);
    const slide = 0.18 * hr * L.M * L.M, cuffY = cy - hr * 0.64 + slide, cuffH = hr * 0.33, w = hr * 1.05, dh = 0.96;
    const crownShift = 0.08 * clamp(f.LookX, -1, 1) * hr;
    const crown = [cx + w * 0.04 + crownShift, cuffY - hr * 0.98 * dh];
    ctx.beginPath(); ctx.moveTo(cx - w, cuffY + cuffH * 0.42); ctx.quadraticCurveTo(cx, cuffY + cuffH * 0.66, cx + w, cuffY + cuffH * 0.42); ctx.quadraticCurveTo(cx, cuffY + cuffH * 0.48, cx - w, cuffY + cuffH * 0.42);
    ctx.fillStyle = col(0x36, 0x24, 0x32, 0x52); ctx.fill();
    const dome = new Path2D();
    dome.moveTo(cx - w * 0.98, cuffY + 0.04);
    dome.bezierCurveTo(cx - w * 1.12, cuffY - hr * 0.64 * dh, cx - w * 0.56 + crownShift * 0.6, crown[1] - hr * 0.06, crown[0] - hr * 0.12, crown[1]);
    dome.quadraticCurveTo(crown[0], crown[1] + hr * 0.05, crown[0] + hr * 0.12, crown[1]);
    dome.bezierCurveTo(cx + w * 0.6 + crownShift * 0.6, crown[1] - hr * 0.04, cx + w * 1.1, cuffY - hr * 0.6 * dh, cx + w * 0.98, cuffY + 0.04);
    dome.closePath();
    const bx = cx - w * 1.12, by = crown[1] - hr * 0.06, bw = w * 2.24, bh = cuffY + 0.04 - by;
    const dg = ctx.createRadialGradient(bx + 0.32 * bw, by + 0.25 * bh, 0, bx + 0.36 * bw, by + 0.32 * bh, 0.78 * bw);
    dg.addColorStop(0, knit(f, 0xF2, 0x56, 0x48, 0xFF)); dg.addColorStop(0.48, knit(f, 0xD2, 0x34, 0x2E, 0xFF)); dg.addColorStop(0.85, knit(f, 0x98, 0x1D, 0x20, 0xFF)); dg.addColorStop(1, knit(f, 0x72, 0x12, 0x16, 0xFF));
    ctx.fillStyle = dg; ctx.fill(dome);
    ctx.save(); ctx.clip(dome);
    // cable braids and V loops
    const braids = new Path2D(), shadowL = new Path2D(), darkL = new Path2D(), warmL = new Path2D(), lightL = new Path2D();
    for (let p = 0; p < 5; p++) {
      const u = (p + 0.5) / 5;
      for (let s = 0; s < 5; s++) {
        const a = hatPoint(u, s / 5, cx, cuffY, w, hr, dh, crown), b = hatPoint(u, (s + 0.95) / 5, cx, cuffY, w, hr, dh, crown);
        const tw = 0.045 * hr * (1 - 0.5 * ((s + 0.95) / 5)) * (s % 2 === 0 ? 1 : -1);
        braids.moveTo(a[0], a[1]); braids.quadraticCurveTo((a[0] + b[0]) / 2 + tw, (a[1] + b[1]) / 2, b[0], b[1]);
      }
    }
    for (let i = 0; i < 16; i++) {
      const u = (i + 0.5) / 16;
      for (let jj = 0; jj < 8; jj++) {
        const v = (jj + 0.45) / 8, pt = hatPoint(u, v, cx, cuffY, w, hr, dh, crown);
        const fo = 0.55 + 0.45 * Math.sin(u * Math.PI), sc = (0.62 + 0.42 * (1 - v)) * (0.94 + 0.12 * Math.sin(i * 3.7 + jj * 1.9));
        const sz = 0.068 * hr * sc, wx = sz * 0.62 * fo, wy = sz * 0.54;
        const lx = pt[0] - wx, ly = pt[1] - wy * 0.9, rx = pt[0] + wx, bx2 = pt[0], by2 = pt[1] + wy * 0.85;
        shadowL.moveTo(lx, ly + 0.015); shadowL.lineTo(bx2, by2 + 0.018); shadowL.lineTo(rx, ly + 0.015);
        const body = (i + jj) % 3 === 0 ? warmL : darkL;
        body.moveTo(lx, ly); body.lineTo(bx2, by2); body.lineTo(rx, ly);
        lightL.moveTo(lx + wx * 0.15, ly - wy * 0.18); lightL.lineTo(bx2 - wx * 0.08, by2 - wy * 0.3);
      }
    }
    pen(ctx, knit(f, 0x48, 0x09, 0x0D, 0x98), 2.5 * P); ctx.stroke(shadowL);
    pen(ctx, knit(f, 0xF0, 0x6A, 0x5C, 0x58), 3.2 * P); ctx.stroke(braids);
    pen(ctx, knit(f, 0x7A, 0x12, 0x16, 0xB8), 2 * P); ctx.stroke(darkL);
    pen(ctx, knit(f, 0xB8, 0x26, 0x26, 0xA8), 2.3 * P); ctx.stroke(warmL);
    pen(ctx, knit(f, 0xFF, 0x9A, 0x8A, 0x7E), 1.25 * P); ctx.stroke(lightL);
    ell(ctx, cx - w * 0.42, cuffY - hr * 0.56, w * 0.36, hr * 0.22, col(0x42, 0xFF, 0xC8, 0xB8));
    ell(ctx, cx + w * 0.72, cuffY - hr * 0.2, w * 0.48, hr * 0.54, col(0x52, 0x28, 0x04, 0x08));
    ctx.fillStyle = linear(ctx, 0, cuffY - hr * 0.22, 1, hr * 0.26, 0.5, 0, 0.5, 1, [[0, 0, 0x2A, 0x04, 0x08], [1, 0x7A, 0x28, 0x04, 0x08]]);
    ctx.fillRect(cx - w * 1.15, cuffY - hr * 0.22, w * 2.3, hr * 0.26);
    ctx.restore();
    // wool wisps
    const wisps = new Path2D();
    for (let i = 0; i < 18; i++) {
      const u = (i + 0.5) / 18, ang = (u - 0.5) * Math.PI;
      const px = lerp(cx + Math.sin(ang) * w, crown[0], 0.35 + 0.35 * Math.abs(Math.cos(ang))), py = cuffY - hr * dh * (0.28 + 0.68 * Math.cos(ang));
      wisps.moveTo(px, py); wisps.lineTo(px + Math.sin(ang) * 0.036 * hr, py - Math.cos(ang) * 0.036 * hr);
    }
    pen(ctx, knit(f, 0xEA, 0x5E, 0x50, 0x72), 1.05 * P); ctx.stroke(wisps);
    pen(ctx, knit(f, 0x5E, 0x0E, 0x12, 0xB8), P); ctx.stroke(dome);
    // cuff
    const cw = w * 1.07, curve = hr * 0.1, cuff = new Path2D();
    cuff.moveTo(cx - cw, cuffY - cuffH * 0.32);
    cuff.quadraticCurveTo(cx, cuffY - cuffH * 0.32 - curve, cx + cw, cuffY - cuffH * 0.32);
    cuff.bezierCurveTo(cx + cw * 1.05, cuffY - cuffH * 0.04, cx + cw * 1.04, cuffY + cuffH * 0.42, cx + cw * 0.98, cuffY + cuffH * 0.6);
    cuff.quadraticCurveTo(cx, cuffY + cuffH * 0.6 - curve * 0.9, cx - cw * 0.98, cuffY + cuffH * 0.6);
    cuff.bezierCurveTo(cx - cw * 1.04, cuffY + cuffH * 0.42, cx - cw * 1.05, cuffY - cuffH * 0.04, cx - cw, cuffY - cuffH * 0.32);
    cuff.closePath();
    const cby = cuffY - cuffH * 0.32 - curve, cbh = cuffH * 0.92 + curve;
    ctx.fillStyle = knitFill(ctx, f, cx - cw, cby, 2 * cw, cbh, true); ctx.fill(cuff);
    ctx.save(); ctx.clip(cuff);
    const grooves = new Path2D(), ridges = new Path2D(), hl = new Path2D();
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * 2 - 1, sx = Math.sin(t * Math.PI * 0.48) * cw;
      const xT = cx + sx * 1.01, xB = cx + sx * 0.97, arch = (1 - t * t) * curve;
      const yT = cuffY - cuffH * 0.34 - arch, yB = cuffY + cuffH * 0.62 - arch * 0.9;
      const mX = (xT + xB) / 2 + t * 0.03 * cw, mY = (yT + yB) / 2, off = (1 - Math.abs(t) * 0.55) * 0.042 * cw;
      grooves.moveTo(xT, yT); grooves.quadraticCurveTo(mX, mY, xB, yB);
      ridges.moveTo(xT + off, yT + 0.01); ridges.quadraticCurveTo(mX + off, mY, xB + off, yB - 0.01);
      hl.moveTo(xT + off * 0.72, yT + 0.02); hl.quadraticCurveTo(mX + off * 0.72, mY, xB + off * 0.72, yB - 0.02);
    }
    pen(ctx, knit(f, 0x52, 0x0B, 0x10, 0xB8), 2.3 * P); ctx.stroke(grooves);
    pen(ctx, knit(f, 0xD8, 0x3A, 0x34, 0x82), 2.6 * P); ctx.stroke(ridges);
    pen(ctx, knit(f, 0xFF, 0x9C, 0x8E, 0x6C), 1.15 * P); ctx.stroke(hl);
    const vol = ctx.createLinearGradient(0, cby, 0, cby + cbh); vol.addColorStop(0, knit(f, 0xFF, 0xBA, 0xAC, 0x42)); vol.addColorStop(1, knit(f, 0x2E, 0x05, 0x09, 0x7A));
    ctx.fillStyle = vol; ctx.fill(cuff);
    ctx.fillStyle = linear(ctx, cx - cw, 0, 2 * cw, 1, 0, 0, 1, 0, [[0, 0x64, 0x26, 0x04, 0x08], [0.24, 0, 0x26, 0x04, 0x08], [0.72, 0, 0x26, 0x04, 0x08], [1, 0x78, 0x26, 0x04, 0x08]]); ctx.fill(cuff);
    ctx.restore();
    pen(ctx, knit(f, 0x5E, 0x0E, 0x12, 0xC4), 1.05 * P); ctx.stroke(cuff);
    // pom-pom
    const tbx = crown[0], tby = crown[1] + hr * 0.02;
    ctx.save(); ctx.translate(tbx, tby); ctx.rotate((f.PomSwing || 0) - L.HeadTilt * 0.18); ctx.translate(-tbx, -tby);
    const px = tbx, py = tby - hr * 0.24, pr = hr * 0.39;
    ell(ctx, tbx + 0.01, tby - 0.01, pr * 0.56, pr * 0.24, col(0x48, 0x38, 0x08, 0x0C));
    for (let i = 0; i < 42; i++) {
      const a = i * 2.39996, irr = 0.88 + 0.2 * Math.sin(i * 2.7 + 0.4), r = pr * (0.46 + (0.42 * ((i * 37) % 11)) / 11) * irr;
      const tr = pr * (0.34 + 0.08 * (i % 3));
      ell(ctx, px + Math.cos(a) * r * 0.64, py + Math.sin(a) * r * 0.6, tr, tr * 0.96, POM, 'r', [0.5, 0.5, 0.6, 0.36, 0.3]);
    }
    ell(ctx, px, py, pr * 0.74, pr * 0.71, POM, 'r', [0.5, 0.5, 0.6, 0.36, 0.3]);
    const fib = new Path2D();
    for (let i = 0; i < 28; i++) {
      const a = (i * TAU) / 28 + 0.12 * Math.sin(i * 3.1), r0 = pr * (0.76 + 0.1 * (i % 2)), r1 = pr * (0.96 + (0.1 * ((i * 5) % 3)) / 2), bend = 0.11 * Math.sin(i * 2.3);
      fib.moveTo(px + Math.cos(a) * r0, py + Math.sin(a) * r0 * 0.96); fib.lineTo(px + Math.cos(a + bend) * r1, py + Math.sin(a + bend) * r1 * 0.96);
    }
    pen(ctx, col(0xA4, 0xFF, 0xFC, 0xF8), 1.05 * P); ctx.stroke(fib);
    ell(ctx, px + pr * 0.26, py + pr * 0.32, pr * 0.46, pr * 0.36, col(0x46, 0x58, 0x52, 0x62));
    ell(ctx, px - pr * 0.32, py - pr * 0.32, pr * 0.28, pr * 0.22, col(0xD8, 0xFF, 0xFF, 0xFF));
    ctx.restore();
    ctx.restore();
  }

  /* ───────────── arms ───────────── */
  function armInFront(f, side) {
    const raise = side < 0 ? f.ArmLeft : f.ArmRight, elbow = side < 0 ? f.ElbowLeft : f.ElbowRight;
    if (raise > 0.05 || elbow > 0.22) return true;
    return side * clamp(f.LookX, -1, 1) < 0.25;
  }
  function stick(ctx, a, b, w0, w1) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    const nx = -dy / len, ny = dx / len, ang = Math.atan2(ny, nx);
    const g = new Path2D();
    g.moveTo(a[0] + (nx * w0) / 2, a[1] + (ny * w0) / 2);
    g.quadraticCurveTo((a[0] + b[0]) / 2 + nx * (w0 + w1) * 0.28 + nx * 0.012, (a[1] + b[1]) / 2 + ny * (w0 + w1) * 0.28, b[0] + (nx * w1) / 2, b[1] + (ny * w1) / 2);
    g.arc(b[0], b[1], w1 / 2, ang, ang + Math.PI, true);
    g.quadraticCurveTo((a[0] + b[0]) / 2 - nx * (w0 + w1) * 0.28, (a[1] + b[1]) / 2 - ny * (w0 + w1) * 0.28, a[0] - (nx * w0) / 2, a[1] - (ny * w0) / 2);
    g.closePath();
    const minY = Math.min(a[1], b[1]) - w0, h = Math.abs(a[1] - b[1]) + 2 * w0;
    ctx.fillStyle = linear(ctx, 0, minY, 1, h, 0, 0, 0, 1, WOOD); ctx.fill(g);
    pen(ctx, col(0xC0, 0x2A, 0x18, 0x0A), 0.7 * P); ctx.stroke(g);
    pen(ctx, col(0x60, 0xD8, 0xB0, 0x80), w1 * 0.3);
    ctx.beginPath(); ctx.moveTo(a[0] + nx * w0 * 0.18, a[1] - Math.abs(ny) * w0 * 0.2); ctx.lineTo(b[0] - dx * 0.12, b[1] - dy * 0.12 - w1 * 0.15); ctx.stroke();
  }
  function drawArm(ctx, L, f, side, inFront) {
    let raise = side < 0 ? f.ArmLeft : f.ArmRight;
    const elbow = side < 0 ? f.ElbowLeft : f.ElbowRight;
    raise -= 0.72 * L.M;
    const turn = clamp(f.LookX, -1, 1);
    const sh = [side * L.BodyRx * (0.86 - 0.1 * side * turn) + L.FaceX * 0.32, L.BodyCy - L.BodyRy * 0.4];
    const e1 = 0.32 + raise, e2 = e1 + elbow;
    const el = [sh[0] + side * Math.cos(e1) * 0.64, sh[1] - Math.sin(e1) * 0.64];
    const hd = [el[0] + side * Math.cos(e2) * 0.42, el[1] - Math.sin(e2) * 0.42];
    if (inFront) ell(ctx, sh[0], sh[1], 0.065, 0.07, col(0x1E, 0x42, 0x56, 0x7A));
    ctx.save(); ctx.translate(0.03, 0.05); pen(ctx, col(inFront ? 0x38 : 0x28, 0x20, 0x28, 0x40), 0.11);
    ctx.beginPath(); ctx.moveTo(sh[0], sh[1]); ctx.lineTo(el[0], el[1]); ctx.lineTo(hd[0], hd[1]); ctx.stroke(); ctx.restore();
    stick(ctx, sh, el, 0.095, 0.072);
    stick(ctx, el, hd, 0.072, 0.052);
    const mid = [sh[0] + (el[0] - sh[0]) * 0.6, sh[1] + (el[1] - sh[1]) * 0.6], sa = e1 + 0.75;
    stick(ctx, mid, [mid[0] + side * Math.cos(sa) * 0.21, mid[1] - Math.sin(sa) * 0.19], 0.046, 0.022);
    const wig = 0.14 * Math.sin((f.FingerWiggle || 0) * TAU);
    const spread = [0.55 + wig, -0.05 - wig * 0.5, -0.6 + wig], lens = [0.17, 0.21, 0.15];
    for (let i = 0; i < 3; i++) { const a = e2 + spread[i]; stick(ctx, hd, [hd[0] + side * Math.cos(a) * lens[i], hd[1] - Math.sin(a) * lens[i]], 0.046, 0.021); }
    ell(ctx, sh[0] + (el[0] - sh[0]) * 0.35, sh[1] + (el[1] - sh[1]) * 0.35, 0.022, 0.016, col(0xB0, 0x3A, 0x22, 0x10));
    ell(ctx, el[0], el[1], 0.03, 0.026, col(0xB0, 0x3A, 0x22, 0x10));
  }

  /* ───────────── melting and headphones ───────────── */
  function drawPuddle(ctx, L, f) {
    const m = L.M, rx = 1.05 + 1.05 * m, ry = 0.13 + 0.09 * m;
    ctx.save(); ctx.globalAlpha = c01(m * 2.2);
    const pool = new Path2D();
    for (let i = 0; i < 48; i++) { const a = (i * TAU) / 48, k = 1 + 0.07 * Math.sin(a * 3 + 0.7) + 0.05 * Math.sin(a * 5 + 2.1); const x = 0.06 + Math.cos(a) * rx * k, y = 0.03 + Math.sin(a) * ry * k; i ? pool.lineTo(x, y) : pool.moveTo(x, y); }
    pool.closePath();
    ctx.fillStyle = radial(ctx, 0.06 - rx, 0.03 - ry, 2 * rx, 2 * ry, 0.5, 0.5, 0.55, 0.4, 0.35, WATER); ctx.fill(pool);
    pen(ctx, col(0x90, 0xFF, 0xFF, 0xFF), 1.2 * P); ctx.stroke(pool);
    ctx.save(); ctx.clip(pool);
    ell(ctx, -rx * 0.35, -ry * 0.25, rx * 0.3, ry * 0.18, col(0x70, 0xFF, 0xFF, 0xFF));
    for (let k = 0; k < 2; k++) { const p = ((f.DripPhase || 0) + k * 0.5) % 1; ctx.globalAlpha = 1 - p; pen(ctx, col(0xC0, 0xFF, 0xFF, 0xFF), 1.2 * P); ctx.beginPath(); ctx.ellipse(0.62, 0.03, 0.04 + 0.3 * p, 0.012 + 0.07 * p, 0, 0, TAU); ctx.stroke(); }
    ctx.restore(); ctx.restore();
  }
  function drawDrops(ctx, L, f) {
    const xs = [0.88, -0.9];
    for (let i = 0; i < 2; i++) {
      if (L.M < 0.3 + 0.25 * i) continue;
      const p = ((f.DripPhase || 0) + i * 0.47) % 1, x = xs[i] * L.BodyRx, y0 = -0.22 * L.BodyRy, y = y0 + (0.02 - y0) * p * p, r = 0.036;
      ctx.save(); ctx.globalAlpha = (p > 0.88 ? (1 - p) / 0.12 : 1) * c01((L.M - 0.25) * 2);
      ctx.beginPath(); ctx.moveTo(x, y - r * 2); ctx.quadraticCurveTo(x + r * 1.05, y - r * 0.4, x + r, y + r * 0.2); ctx.arc(x, y + r * 0.2, r, 0, Math.PI); ctx.quadraticCurveTo(x - r * 1.05, y - r * 0.4, x, y - r * 2);
      ctx.fillStyle = radial(ctx, x - r, y - 2 * r, 2 * r, 3 * r, 0.5, 0.5, 0.6, 0.35, 0.3, DROP); ctx.fill();
      ell(ctx, x - r * 0.35, y - r * 0.2, r * 0.24, r * 0.32, col(0xE8, 0xFF, 0xFF, 0xFF));
      ctx.restore();
    }
  }
  function drawHeadphones(ctx, L, f, behind) {
    const hr = L.HeadR, cx = L.HeadCx, cy = L.HeadCy, turn = clamp(f.LookX, -1, 1);
    const cupY = cy + hr * 0.06, cuffY = cy - hr * 0.64 + 0.18 * hr * L.M * L.M, domeTop = cuffY - hr * 1.06;
    ctx.save(); ctx.globalAlpha = c01(f.Headphones);
    ctx.translate(cx, cy); ctx.rotate(L.HeadTilt); ctx.translate(-cx, -cy);
    if (!behind) {
      const lx = cx - hr * (1.08 + 0.1 * turn), rx = cx + hr * (1.08 - 0.1 * turn), topY = domeTop - hr * 0.1, sideX = hr * 1.34;
      const band = new Path2D();
      band.moveTo(lx, cupY - hr * 0.12);
      band.bezierCurveTo(cx - sideX, cuffY - hr * 0.25, cx - hr * 0.85, topY, cx, topY);
      band.bezierCurveTo(cx + hr * 0.85, topY, cx + sideX, cuffY - hr * 0.25, rx, cupY - hr * 0.12);
      pen(ctx, col(0x55, 0, 0, 0), hr * 0.16); ctx.stroke(band);
      pen(ctx, col(0xFF, 0x1A, 0x1B, 0x22), hr * 0.125); ctx.stroke(band);
      pen(ctx, col(0xFF, 0x3D, 0x40, 0x4A), hr * 0.05); ctx.stroke(band);
    }
    for (const side of [-1, 1]) {
      const far = side * turn < -0.35;
      if (far !== behind) continue;
      const facing = 1 - 0.52 * Math.abs(turn), w = hr * 0.34 * (0.48 + 0.52 * facing), h = hr * 0.54;
      const x = cx + side * hr * (1.05 - 0.14 * side * turn) - w / 2;
      const rrect = (x0, y0, ww, hh, r, fill) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, ww, hh, r) : ctx.rect(x0, y0, ww, hh); ctx.fillStyle = fill; ctx.fill(); };
      rrect(x - side * w * 0.14, cupY - h * 0.46, w * 0.92, h * 0.92, w * 0.42, col(0xFF, 0x2C, 0x2D, 0x35));
      rrect(x + 0.025, cupY - h / 2 + 0.04, w, h, w * 0.46, col(0x50, 0, 0, 0));
      rrect(x, cupY - h / 2, w, h, w * 0.46, linear(ctx, x, cupY - h / 2, w, h, 0.2, 0, 0.8, 1, CUP));
      pen(ctx, col(0xFF, 0x0C, 0x0C, 0x0E), P); ctx.stroke();
      pen(ctx, col(0x78, 0xFF, 0xFF, 0xFF), 1.1 * P); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + w * 0.24, cupY - h / 2 + h * 0.15, w * 0.14, h * 0.36, 0.03) : ctx.rect(x + w * 0.24, cupY - h / 2 + h * 0.15, w * 0.14, h * 0.36); ctx.stroke();
      ell(ctx, x + w / 2, cupY + h / 2 - h * 0.16, 2 * P, 2 * P, col(0xFF, 0x7A, 0xE6, 0xFF));
    }
    ctx.restore();
  }

  /* ───────────── the full snowman ───────────── */
  function drawSnowman(ctx, R, gx, gy, f, le, re) {
    const L = layout(f), sx = f.ScaleX > 0 ? f.ScaleX : 1, sy = f.ScaleY > 0 ? f.ScaleY : 1;
    const hop = c01(f.Hop / 0.4);
    ctx.save(); ctx.translate(gx, gy); ctx.scale(R, R);
    ctx.globalAlpha = 1 - 0.6 * hop;
    ell(ctx, 0.08, 0.02, (1.15 + 0.3 * L.M) * sx * (1 - 0.25 * hop), 0.17, GROUND, 'r', [0.5, 0.5, 0.5, 0.5, 0.5]);
    ctx.globalAlpha = 1;
    if (L.M > 0.02) drawPuddle(ctx, L, f);
    ctx.restore();

    ctx.save();
    ctx.translate(gx, gy - f.Hop * R);
    ctx.rotate(f.Tilt);
    ctx.scale(sx * R, sy * R);
    ctx.transform(1, 0, -f.Lean / 3, 1, 0, 0);
    const fl = armInFront(f, -1), fr = armInFront(f, 1);
    if (!fl) drawArm(ctx, L, f, -1, false);
    if (!fr) drawArm(ctx, L, f, 1, false);
    const body = snowBall(0, L.BodyCy, L.BodyRx, L.BodyRy, L.M, true);
    drawSnow(ctx, body, 0, L.BodyCy, L.BodyRx, L.BodyRy);
    drawButtons(ctx, L);
    if (L.M > 0.05) {
      ctx.save(); ctx.clip(body);
      ctx.fillStyle = linear(ctx, 0, -0.26 * L.M - 0.08, 1, 0.36 * L.M + 0.12, 0.5, 0, 0.5, 1, [[0, 0, 0x9C, 0xC8, 0xEE], [0.55, Math.round(0x42 * L.M), 0xA8, 0xD2, 0xF2], [1, Math.round(0x88 * L.M), 0x86, 0xBC, 0xE6]]);
      ctx.fillRect(-L.BodyRx * 1.4, -0.26 * L.M - 0.08, L.BodyRx * 2.8, 0.36 * L.M + 0.12); ctx.restore();
    }
    const neckCx = L.HeadCx - (f.HeadOffsetX || 0);
    const head = snowBall(L.HeadCx, L.HeadCy, L.HeadR, L.HeadR * (1 - 0.08 * L.M), L.M * 0.45, false);
    ctx.save(); ctx.clip(body); ell(ctx, neckCx * 0.6, L.JointY + 0.16, 0.95, 0.3, NECK, 'r', [0.5, 0.5, 0.5, 0.5, 0.5]); ctx.restore();
    drawScarfTail(ctx, L, f, neckCx);
    drawScarfBand(ctx, L, f, neckCx);
    drawSnow(ctx, head, L.HeadCx, L.HeadCy, L.HeadR, L.HeadR);
    if (f.Headphones > 0.01) drawHeadphones(ctx, L, f, true);
    drawFace(ctx, L, f, le, re);
    drawHat(ctx, L, f);
    if (f.Headphones > 0.01) drawHeadphones(ctx, L, f, false);
    if (L.M > 0.05) drawDrops(ctx, L, f);
    if (fl) drawArm(ctx, L, f, -1, true);
    if (fr) drawArm(ctx, L, f, 1, true);
    // where his head is, for marks and clicks
    const m = ctx.getTransform(), dpr = ctx.__dpr || 1;
    const hx = L.HeadCx, hy = L.HeadCy - L.HeadR * 1.98;
    ctx.restore();
    return { L, top: [(m.a * hx + m.c * hy + m.e) / dpr, (m.b * hx + m.d * hy + m.f) / dpr] };
  }

  /* ───────────── motion (EyeEngine's springs) ───────────── */
  class Spring { constructor(v) { this.v = v; this.vel = 0; this.t = v; } step(h, w, z) { this.vel += (w * w * (this.t - this.v) - 2 * z * w * this.vel) * h; this.v += this.vel * h; } }
  const MOODS = {
    none: null,
    groove: [0.22, 0.07, 0.1, 0.2, 0],
    alert: [0.18, 0.14, -0.06, 0.3, 0.35],
    thinking: [0.16, 0.02, 0.075, 0.26, -0.06],
    excited: [0.32, 0.28, 0.12, 0.35, 0],
    lookaway: [0.06, 0.07, 0, 0.28, -0.12],
    strained: [0.17, 0.09, -0.08, 0.05, 0.5],
    rendering: [0.15, 0.03, 0.03, 0.08, -0.1],
    water: [0.2, 0.1, 0.08, 0.25, 0],
  };

  function initBuddy(root) {
    const stage = root.querySelector('[data-buddy-stage]');
    if (!stage) return;
    const bub = root.querySelector('[data-buddy-bubble]');
    const btns = [...root.querySelectorAll('[data-act]')];
    const cv = document.createElement('canvas');
    cv.className = 'buddy-canvas';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', T('SnowBuddy, the snowman', 'SnowBuddy، السنومان'));
    stage.prepend(cv);
    const ctx = cv.getContext('2d');
    let w = 0, h = 0, dpr = 1, R = 40, gx = 0, gy = 0, visible = false, raf = 0, last = performance.now() / 1000, time = 0;
    const ptr = { x: 0, y: 0, valid: false, moved: -99 };
    const S = {
      gLX: new Spring(0), gLY: new Spring(0), gRX: new Spring(0), gRY: new Spring(0), lid: new Spring(1), happy: new Spring(0), surprise: new Spring(0),
      squash: new Spring(0), faceX: new Spring(0), faceY: new Spring(0), hop: new Spring(0), lean: new Spring(0), over: new Spring(0),
      armL: new Spring(-1.15), armR: new Spring(-1.15), elL: new Spring(0.05), elR: new Spring(0.05), scarf: new Spring(0), pom: new Spring(0),
    };
    let mood = 'none', head = 0, headT = 0, groove = 0, phase = 0, melt = 0, meltT = 0, drip = 0, tint = 0, tintT = 0;
    let blinkStart = -1, nextBlink = 1.5, lastLeanTilt = 0, jump = null, lookAround = { at: 0, x: 0, y: 0 }, marks = [], act = null, actT = 0, userT = -99, auto = 0, autoAt = 4;
    const order = btns.map((b) => b.dataset.act).filter(Boolean);

    function resize() {
      const r = stage.getBoundingClientRect();
      w = Math.max(200, r.width); h = Math.max(200, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      R = Math.min(w / 4.7, h / 4.7); gx = w / 2; gy = h * 0.88;
    }
    function say(text, icon) {
      if (!bub) return;
      if (!text) { bub.classList.remove('show'); return; }
      bub.innerHTML = `<span class="buddy-bub-text">${text}</span>`;
      bub.classList.add('show');
    }
    function mark(kind, n = 1) { for (let i = 0; i < n; i++) marks.push({ kind, age: 0, life: kind === 'spark' ? 0.9 + Math.random() * 0.5 : 1.8, x: (Math.random() - 0.5) * 0.9, vx: (Math.random() - 0.5) * 20, vy: -20 - Math.random() * 20 }); }
    function startJump(hops, height) { jump = { t: time + 0.08, hops, height, landed: 0 }; S.squash.vel -= 2.8; }
    function highlight(name) { btns.forEach((b) => { const on = b.dataset.act === name; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); }

    const ACT = {
      music: { dur: 6.5, start() { headT = 1; say(T('♪ Now playing', '♪ شغّال دلوقتي')); }, end() { headT = 0; } },
      water: { dur: 4.5, start() { mood = 'water'; say(T('Time for some water', 'وقت كوباية مية')); mark('drop', 1); startJump(1, 0.25); } },
      eyes: { dur: 9.5, start() { meltT = 0; } },
      copy: { dur: 4.2, start() { mood = 'thinking'; say(T('Copied. I’ll remember it.', 'اتنسخ. هفتكره.')); mark('cloud', 1); } },
      santa: { dur: 4.2, start() { mood = 'alert'; S.surprise.vel += 6; S.hop.vel += 2.4; say(T('Santa’s coming!', 'سانتا جاي!')); } },
    };
    function run(name, fromUser) {
      if (fromUser) userT = time;
      if (act && ACT[act] && ACT[act].end) ACT[act].end();
      mood = 'none'; meltT = 0; say('');
      act = name; actT = 0;
      highlight(name);
      ACT[name] && ACT[name].start();
    }
    function stopAct() { if (act && ACT[act] && ACT[act].end) ACT[act].end(); act = null; mood = 'none'; meltT = 0; say(''); highlight(null); autoAt = time + 6; }

    function update(dt) {
      time += dt;
      if (act) {
        actT += dt;
        const A = ACT[act];
        if (act === 'eyes') {
          // he melts while you work, a break refreezes him
          if (actT < 3.8) { meltT = actT / 3.8; if (actT > 2.4 && mood !== 'strained') mood = 'strained'; }
          else if (actT < 5.2) { if (mood !== 'alert') { mood = 'alert'; say(T('Time for a break', 'وقت البريك')); } meltT = 1; }
          else if (actT < 8) { mood = 'none'; meltT = Math.max(0, 1 - (actT - 5.2) / 2.2); say(''); }
          else if (mood !== 'excited') { mood = 'excited'; meltT = 0; say(T('Fresh again!', 'رجع صاحي!')); startJump(2, 0.42); mark('spark', 10); }
        }
        if (actT > A.dur) stopAct();
      } else if (time - userT > 8 && time > autoAt && order.length) {
        run(order[auto++ % order.length]);
      }

      // gaze: on the ray to the pointer, or looking around when it's gone
      const fresh = performance.now() / 1000 - ptr.moved < 5;
      let tx = 0, ty = 0;
      if (mood === 'thinking') { tx = 0.5; ty = -0.72; }
      else if (mood === 'water') { tx = 0.6; ty = -0.6; }
      else if (mood === 'lookaway') { tx = -1; ty = 0.12; }
      else if (mood === 'strained') { tx = 0; ty = 0.45; }
      else if (act === 'santa') { tx = -0.2; ty = -0.9; }
      else if (ptr.valid && fresh) {
        const ex = gx, ey = gy - R * 2.15, dx = ptr.x - ex, dy = ptr.y - ey, dist = Math.hypot(dx, dy);
        if (dist > 1) { const reach = (1 - Math.exp(-dist / (R * 1.1))) * (1 - 0.16 * c01((dist - 700) / 1700)); tx = (dx / dist) * reach; ty = (dy / dist) * reach; }
      } else {
        if (time > lookAround.at) { lookAround = { at: time + 1.2 + Math.random() * 2.4, x: (Math.random() - 0.5) * 1.4, y: (Math.random() - 0.5) * 0.6 }; }
        tx = lookAround.x; ty = lookAround.y;
      }
      const d = Math.hypot(tx, ty); if (d > 1) { tx /= d; ty /= d; }
      S.gLX.t = S.gRX.t = tx; S.gLY.t = S.gRY.t = ty;
      S.faceX.t = clamp(tx, -1, 1); S.faceY.t = clamp(ty, -1, 1);

      // blinks
      if (blinkStart < 0 && time >= nextBlink) blinkStart = time;
      let lidT = 1;
      if (blinkStart >= 0) {
        const e = time - blinkStart;
        if (e < 0.1) lidT = 0;
        if (e > 0.23) { blinkStart = -1; const u = Math.max(Math.random(), 1e-4); nextBlink = time + 4.2 * (0.45 + Math.min(-Math.log(u), 3.5) * 0.55); }
      }
      if (act === 'eyes' && actT > 5.2 && actT < 8) lidT = 0;
      if (mood === 'lookaway') lidT = Math.min(lidT, 0.55);
      if (mood === 'strained') lidT = Math.min(lidT, 0.78);
      if (mood === 'none' && groove > 0.2) lidT = Math.min(lidT, 0.8);
      S.lid.t = lidT;

      // music
      head += (headT - head) * Math.min(1, dt * 7);
      const grooving = head > 0.5 && mood === 'none';
      groove += ((grooving ? 0.8 : 0) - groove) * Math.min(1, dt * 3);
      if (groove > 0.002) phase += dt * Math.PI * 1.9; else phase = 0;
      if (grooving && Math.random() < dt * 2.5) mark('note', 1);

      // face for the mood
      const mf = mood !== 'none' ? MOODS[mood] : grooving ? MOODS.groove : null;
      S.over.t = mf ? 1 : 0;
      S.happy.t = mood === 'excited' ? 1 : mood === 'water' ? 0.4 : 0;
      if (mood === 'alert' && act !== 'santa') S.surprise.t = 0.6; else S.surprise.t = act === 'santa' && actT < 1.4 ? 1 : 0;
      if (mf) { face.MouthW = mf[0]; face.MouthOpen = mf[1]; face.MouthSmile = mf[2]; face.BrowLift = mf[3]; face.BrowWorry = mf[4]; }

      // arms for each mood (EyeEngine.UpdateSnowman)
      let aL = -1.15, aR = -1.15, eL = 0.05, eR = 0.05;
      const mt = actT;
      if (act === 'eyes' && actT > 5.2 && actT < 8) { aL = aR = -1.42; eL = eR = -0.15; }
      else if (mood === 'excited' || act === 'click') { aL = aR = 1.05; eL = eR = 0.35; }
      else if (act === 'santa') { aL = aR = 1.2; eL = eR = -0.15; }
      else if (mood === 'alert') { const q = TAU * 2.4 * mt; aL = 0.85 + 0.22 * Math.sin(q); aR = 0.85 - 0.22 * Math.sin(q + 0.8); eL = 0.65 + 0.55 * Math.sin(q); eR = 0.65 + 0.55 * Math.sin(q + 0.8); }
      else if (mood === 'thinking') { aR = 0.42; eR = 1.62 + 0.22 * Math.sin(TAU * 3 * mt); aL = -1.12; eL = -1.05; }
      else if (mood === 'water') { aR = 0.82; eR = 0.35; aL = -1.32; eL = -0.2; }
      else if (mood === 'strained') { aL = aR = -1.35; eL = eR = -0.15; }
      else if (groove > 0.15) { aL = groove * (0.55 + 0.55 * Math.sin(phase * 0.5)) - (1 - groove) * 1.15; aR = groove * (0.55 - 0.55 * Math.sin(phase * 0.5)) - (1 - groove) * 1.15; eL = groove * (0.6 + 0.3 * Math.sin(phase)); eR = groove * (0.6 - 0.3 * Math.sin(phase)); }
      else if (act === 'wave') { const wv = 0.65 + 0.55 * Math.sin(TAU * 2.2 * mt); aR = 0.85; eR = wv; aL = -1.12; eL = -1.05; }
      S.armL.t = aL; S.armR.t = aR; S.elL.t = eL; S.elR.t = eR;

      // body
      let lean = 0.08 * S.faceX.v + 0.05 * groove * Math.sin(phase);
      if (mood === 'lookaway') lean -= 0.12;
      if (mood === 'strained') lean += 0.03 * Math.sin(time * 9);
      S.lean.t = lean;
      meltT = clamp(meltT, 0, 1); melt += (meltT - melt) * Math.min(1, dt * 2.2);
      if (melt > 0.25) drip = (drip + dt * 0.7) % 1;
      tint += (tintT - tint) * Math.min(1, dt * 4);

      let jumpHop = 0, stretch = 0;
      if (jump && time >= jump.t) {
        const flight = 0.42, ground = 0.14, el = time - jump.t, hopI = Math.floor(el / (flight + ground)), local = el - hopI * (flight + ground), air = local < flight;
        const landed = hopI + (air ? 0 : 1);
        if (landed > jump.landed && jump.landed < jump.hops) { S.squash.vel -= 11 * jump.height * Math.pow(0.45, jump.landed); jump.landed++; }
        if (hopI >= jump.hops) jump = null;
        else if (air) { const u = local / flight, hh = jump.height * Math.pow(0.45, hopI); jumpHop = 4 * hh * u * (1 - u); const sp = 1 - 2 * u; stretch = 0.2 * sp * sp * (hh / 0.42); }
      }
      const leanTilt = S.lean.v + 2 * (0.08 * S.faceX.v + 0.09 * groove * Math.sin(phase * 0.5));
      const dLT = (leanTilt - lastLeanTilt) / Math.max(dt, 0.004); lastLeanTilt = leanTilt;
      S.scarf.vel -= dLT * 0.45; S.pom.vel -= dLT * 0.85;

      // integrate in small steps like the app
      const steps = Math.max(1, Math.ceil(dt / 0.008)), hh = dt / steps;
      for (let i = 0; i < steps; i++) {
        S.gLX.step(hh, 25, 0.78); S.gLY.step(hh, 25, 0.78); S.gRX.step(hh, 25, 0.78); S.gRY.step(hh, 25, 0.78);
        S.lid.step(hh, 22, 1); S.happy.step(hh, 26, 0.85); S.surprise.step(hh, 26, 0.62); S.squash.step(hh, 30, 0.34);
        S.faceX.step(hh, 9, 0.9); S.faceY.step(hh, 9, 0.9); S.hop.step(hh, 15, 0.32); S.lean.step(hh, 8, 0.42); S.over.step(hh, 14, 1);
        S.armL.step(hh, 13, 0.52); S.armR.step(hh, 13, 0.52); S.elL.step(hh, 13, 0.55); S.elR.step(hh, 13, 0.55);
        S.scarf.step(hh, 7, 0.32); S.pom.step(hh, 11, 0.28);
      }

      const breath = Math.sin(time * 2.1) * 0.5 + 0.5, squash = S.squash.v, surprise = S.surprise.v;
      const puff = 1 + 0.08 * clamp(surprise, 0, 1.2);
      const beat = Math.abs(Math.sin(phase));
      F.Melt = melt;
      F.ScaleX = (1 - squash * 0.9) * puff * (1 + 0.016 * breath) * (1 - 0.55 * stretch) * (1 + 0.045 * groove * (1 - beat));
      F.ScaleY = (1 + squash * 1.2) * puff * (1 + 0.024 * breath) * (1 + stretch) * (1 - 0.06 * groove * (1 - beat));
      F.Hop = Math.max(S.hop.v, 0) + jumpHop + 0.06 * groove * beat;
      F.Lean = clamp(S.lean.v, -0.35, 0.35);
      F.LookX = clamp(S.faceX.v, -1.2, 1.2); F.LookY = clamp(S.faceY.v, -1, 1);
      if (mood === 'lookaway') F.LookX = Math.min(F.LookX, -1) * 1.3;
      F.Tilt = 0.08 * F.LookX + 0.11 * groove * Math.sin(phase * 0.5) + (act === 'eyes' && actT > 5.2 && actT < 8 ? 0.05 : 0);
      F.HeadTilt = -0.06 * groove * Math.sin(phase * 0.5);
      F.ArmLeft = S.armL.v; F.ArmRight = S.armR.v; F.ElbowLeft = S.elL.v; F.ElbowRight = S.elR.v;
      F.ScarfSwing = clamp(S.scarf.v, -0.8, 0.8); F.PomSwing = clamp(S.pom.v, -0.9, 0.9);
      F.DripPhase = drip; F.FaceOverride = c01(S.over.v);
      F.MouthW = face.MouthW; F.MouthOpen = face.MouthOpen; F.MouthSmile = face.MouthSmile; F.BrowLift = face.BrowLift; F.BrowWorry = face.BrowWorry;
      F.Happy = S.happy.v; F.Surprise = c01(surprise); F.Headphones = head; F.Tint = tint; F.TintColor = 0x3B6FB6;
      F.FingerWiggle = mood !== 'none' || groove > 0.2 || act ? (time * 1.6) % 1 : 0;
      LE.GazeX = S.gLX.v; LE.GazeY = S.gLY.v; RE.GazeX = S.gRX.v; RE.GazeY = S.gRY.v;
      LE.Open = RE.Open = S.lid.v; LE.Happy = RE.Happy = S.happy.v;

      for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i]; m.age += dt; if (m.age > m.life) marks.splice(i, 1); }
    }
    const F = {}, LE = {}, RE = {}, face = { MouthW: 0, MouthOpen: 0, MouthSmile: 0, BrowLift: 0, BrowWorry: 0 };

    function drawMarks(top) {
      for (const m of marks) {
        const a = c01((m.life - m.age) * 2) * c01(m.age * 6);
        const x = top[0] + m.x * R + m.vx * m.age, y = top[1] + m.vy * m.age;
        ctx.globalAlpha = a;
        if (m.kind === 'note') { ctx.fillStyle = '#F7E2B5'; ctx.font = `${Math.round(R * 0.42)}px serif`; ctx.fillText('♪', x + R * 0.6, y); }
        else if (m.kind === 'drop') { const s = R * 0.22, cx = x + R * 0.9, cy = y + R * 0.2; ctx.fillStyle = '#8fd0ff'; ctx.beginPath(); ctx.moveTo(cx, cy - s); ctx.quadraticCurveTo(cx + s * 0.7, cy, cx, cy + s * 0.5); ctx.quadraticCurveTo(cx - s * 0.7, cy, cx, cy - s); ctx.fill(); }
        else if (m.kind === 'cloud') { ctx.fillStyle = 'rgba(255,255,255,.92)'; const cx = x + R * 1.1, cy = y + R * 0.1; for (const [dx, dy, r] of [[0, 0, 0.26], [0.3, -0.12, 0.3], [0.6, 0, 0.26], [0.3, 0.12, 0.22]]) { ctx.beginPath(); ctx.arc(cx + dx * R, cy + dy * R, r * R, 0, TAU); ctx.fill(); } }
        else if (m.kind === 'spark') { ctx.fillStyle = '#F7E2B5'; const cx = x + m.vx * m.age * 3, cy = y + R * 0.6, s = R * 0.12; ctx.beginPath(); ctx.moveTo(cx, cy - s); ctx.quadraticCurveTo(cx, cy, cx + s, cy); ctx.quadraticCurveTo(cx, cy, cx, cy + s); ctx.quadraticCurveTo(cx, cy, cx - s, cy); ctx.quadraticCurveTo(cx, cy, cx, cy - s); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    }
    let santaX = -1;
    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.__dpr = dpr;
      const out = drawSnowman(ctx, R, gx, gy, F, LE, RE);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMarks(out.top);
      if (act === 'santa' && window.__withyDrawSanta) window.__withyDrawSanta(ctx, lerp(-w * 0.5, w * 1.05, actT / 3.6), h * 0.1 + Math.sin((actT / 3.6) * Math.PI) * h * 0.05, w * 0.42, -0.05);
      lastLayout = out.L;
    }
    let lastLayout = null;
    function loop() {
      raf = 0;
      if (!visible || document.hidden) return;
      const n = performance.now() / 1000, dt = Math.min(0.05, n - last); last = n;
      update(dt); draw();
      raf = requestAnimationFrame(loop);
    }
    function setPtr(e) {
      const r = cv.getBoundingClientRect();
      if (!r.width) return;
      ptr.x = ((e.clientX - r.left) * w) / r.width; ptr.y = ((e.clientY - r.top) * h) / r.height; ptr.valid = true; ptr.moved = performance.now() / 1000;
    }
    window.addEventListener('pointermove', setPtr, { passive: true });
    btns.forEach((b) => b.addEventListener('click', () => { if (act === b.dataset.act) stopAct(); else run(b.dataset.act, true); }));
    stage.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      setPtr(e); userT = time;
      // clicked him: a happy hop with his arms up
      if (act && act !== 'click') stopAct();
      act = 'click'; actT = 0; ACT.click = ACT.click || { dur: 1.4, start() {} };
      mood = 'excited'; startJump(1, 0.36); mark('spark', 8);
      say(pickOne([T('Hi!', 'أهلاً!'), T('Hee hee!', 'هيهي!'), T('That tickles!', 'بتزغزغني!')]));
    });
    const pickOne = (a) => a[(Math.random() * a.length) | 0];
    resize();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) { resize(); if (RM) { update(0.016); draw(); } else if (!raf) { last = performance.now() / 1000; raf = requestAnimationFrame(loop); } }
    }, { threshold: 0.05 }).observe(stage);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && visible && !raf && !RM) { last = performance.now() / 1000; raf = requestAnimationFrame(loop); } });
    if (RM) window.addEventListener('pointermove', () => { if (visible) { update(0.05); draw(); } }, { passive: true });
  }

  function boot() { document.querySelectorAll('[data-buddy]').forEach(initBuddy); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
