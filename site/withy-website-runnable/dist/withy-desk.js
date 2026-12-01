/* Withy hero desktop.
 * A small Windows desktop that plays the way the Windows app does: snow settles on the windows and the
 * taskbar and falls off when you move them, Santa drops gifts and five touching gifts become a tree,
 * lights hang from point to point, the screen freezes over, the plow patrols the taskbar, and Reset buries
 * everything in a blizzard and digs it out. The panel is the app's own tray panel.
 */
(() => {
  'use strict';
  const K = window.__withyKit;
  if (!K) return;
  const { TAU, clamp, lerp, rand, pick, easeOut, backOut, fbm, vnoise, GIFT_AR, drawSanta, drawPlow, drawGift, drawTree, bubble, star4, Sparks, T, DISPLAY, BODY } = K;

  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const P = 3; // width of one column of settled snow, px
  const DENSITY = [0, 0.45, 1, 2, 6]; // Stop, Light, Normal, Heavy, Blizzard
  const SETTLE = [0, 7, 10, 14, 70]; // blizzard piles up many times faster
  const WIND = [0, 30, 85]; // Calm, Breezy, Windy (px/s)
  const TINTS = [
    {}, { f: 'hue-rotate(18deg) saturate(1.25)' }, { f: 'hue-rotate(55deg) saturate(.75) brightness(1.05)' },
    { f: 'saturate(.15) brightness(1.3)' }, { slim: 0.78 },
  ];
  const SETS = [
    ['#ff4d5e', '#3ddc84', '#ffd35c', '#4da3ff'], ['#ffcf7a', '#ffb35c', '#ffe7b0', '#ff9f4a'],
    ['#ff3b55', '#ffffff'], ['#bfe6ff', '#ffffff', '#8fd0ff', '#d9f3ff'],
  ];
  const GREETS = [T('Merry Christmas', 'ميري كريسماس'), T('Happy New Year', 'سنة سعيدة')];
  const SAYS = [T('Ho ho ho! Merry Christmas!', 'هو هو هو! ميري كريسماس!'), T('Ho ho ho!', 'هو هو هو!')];
  const TXT = {
    santa: T('Santa is on his way!', 'سانتا جاي في السكة!'),
    santaOff: T('Santa is heading home.', 'سانتا راجع البيت.'),
    lights: T('Drag from point to point.', 'اسحب من نقطة لنقطة.'),
    lightsOff: T('All the lights are down.', 'الإضاءة كلها اتشالت.'),
    freeze: T('Wipe it with the mouse, or press any key.', 'امسحه بالماوس، أو دوس أي زرار.'),
    plowOn: T('The snowplow is out.', 'كاسحة التلج نزلت.'),
    plowOff: T('The snowplow is parked.', 'كاسحة التلج ركنت.'),
    write: T('Write in the snow.', 'اكتب في التلج.'),
    clean: T('All clear. A fresh start.', 'كله اتمسح. بداية جديدة.'),
    clear1: T('Tap again to clear everything.', 'دوس تاني عشان تمسح كل حاجة.'),
    clear2: T('A fresh, empty screen.', 'شاشة نضيفة وفاضية.'),
    tree: T('Five gifts make a tree!', 'خمس هدايا عملوا شجرة!'),
  };
  const LBL = {
    santa: T('Santa', 'سانتا'), stop: T('Stop', 'وقّفه'), lights: T('Lights', 'إضاءة'), more: T('More', 'كمان'),
    freeze: T('Freeze', 'تجميد'), melt: T('Melt', 'دوّب'), plowOn: T('Plow on', 'الكاسحة'), plowOff: T('Plow off', 'الكاسحة'),
    pause: T('Pause', 'إيقاف'), play: T('Play', 'تشغيل'),
    on: T('Snowing', 'بتتلج'), paused: T('Paused', 'متوقف'), off: T('Not snowing', 'مش بتتلج'),
  };

  // A soft round flake, drawn once and stamped.
  const FLAKE = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    return c;
  })();

  function initDesk(root) {
    const desk = root.querySelector('[data-desk]');
    const cv = root.querySelector('[data-canvas]');
    const barEl = root.querySelector('[data-taskbar]');
    const panel = root.querySelector('[data-panel]');
    if (!desk || !cv || !barEl) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const toastEl = root.querySelector('[data-toast]');
    const winEls = [...root.querySelectorAll('[data-win]')];
    const fullPage = desk.classList.contains('is-fullscreen');

    let W = 0, H = 0, DPR = 1, t = 0, last = 0, raf = 0, vis = false, firstSeen = -1;
    let amt = RM ? 0 : 2, wind = 1, paused = false, dens = DENSITY[amt];
    let userT = -99, nextSanta = 1e9, sayN = 0, treesMade = 0, greetN = 0;
    const flakes = [], clumps = [], items = [], sparks = new Sparks(), flashes = [];
    const ptr = { x: -999, y: -999, vx: 0, vy: 0 };

    /* ───── surfaces: the tops of the windows and the taskbar ───── */
    const mkSurf = (el, kind) => ({ el, kind, x: 0, y: 0, w: 0, h: 0, z: kind === 'bar' ? 1000 : 1, vx: 0, vy: 0, calm: 0, pile: new Float32Array(0), hidden: false, init: false });
    const surfs = winEls.map((el) => mkSurf(el, 'win'));
    const BAR = mkSurf(barEl, 'bar');
    surfs.push(BAR);

    function seedPile(p, low) {
      const n = p.length, a = low ? 6 : 10;
      for (let i = 0; i < n; i++) p[i] = Math.min(1, Math.min(i, n - 1 - i) / 6) * (a + Math.sin(i * 0.11) * 3 + Math.sin(i * 0.031 + 1) * 3);
    }
    function readSurfaces(dt) {
      const R = desk.getBoundingClientRect();
      for (const s of surfs) {
        const hid = s.kind === 'win' && (s.el.hidden || s.el.classList.contains('minimised'));
        if (hid) { if (!s.hidden && s.init) dropAll(s); s.hidden = true; s.vx = s.vy = 0; continue; }
        const r = s.el.getBoundingClientRect();
        const x = r.left - R.left, y = r.top - R.top;
        if (s.hidden) s.calm = 0.35; // it is coming back from the taskbar: no shaking while it animates
        if (!s.init || s.calm > 0 || dt <= 0) { s.vx = s.vy = 0; s.calm = Math.max(0, s.calm - dt); }
        else { s.vx = lerp(s.vx, (x - s.x) / dt, 0.6); s.vy = lerp(s.vy, (y - s.y) / dt, 0.6); }
        s.hidden = false; s.x = x; s.y = y; s.w = r.width; s.h = r.height;
        if (s.kind === 'win') s.z = +(s.el.style.getPropertyValue('--z') || 1);
        const n = Math.max(2, Math.ceil(s.w / P) + 1);
        if (s.pile.length !== n) {
          const p = new Float32Array(n);
          if (s.init) p.set(s.pile.subarray(0, Math.min(n, s.pile.length))); else if (!RM) seedPile(p, s.kind === 'bar');
          s.pile = p;
        }
        s.init = true;
      }
    }
    const vis_ = () => surfs.filter((s) => !s.hidden && s.init);
    function occluded(s, x, y) {
      for (const o of surfs) {
        if (o === s || o.hidden || !o.init || o.z <= s.z) continue;
        if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return true;
      }
      return false;
    }
    const col = (s, x) => clamp(Math.floor((x - s.x) / P), 0, s.pile.length - 1);
    const pileAt = (s, x) => s.pile[col(s, x)] || 0;
    // the first surface something falling from y0 to y1 at x lands on
    function landOn(x, y0, y1) {
      let best = null, bt = 1e9;
      for (const s of surfs) {
        if (s.hidden || !s.init || x < s.x || x > s.x + s.w) continue;
        const top = s.y - pileAt(s, x);
        if (y0 <= top + 1 && y1 >= top && top < bt && !occluded(s, x, top - 1)) { best = s; bt = top; }
      }
      return best ? { s: best, top: bt } : null;
    }
    function addSnow(s, x, a) {
      const c = col(s, x), cap = s.kind === 'bar' ? 30 : 46;
      s.pile[c] = Math.min(s.pile[c] + a, cap);
    }
    function clumpsFrom(s, c, h, vx = 0) {
      const n = Math.min(5, Math.ceil(h / 1.6));
      for (let i = 0; i < n && clumps.length < 700; i++) {
        clumps.push({ x: s.x + c * P + rand(0, 4), y: s.y - rand(0, h), vx: vx + rand(-40, 40), vy: rand(20, 80), r: rand(1.3, 3) });
      }
    }
    function dropAll(s) {
      for (let c = 0; c < s.pile.length; c += 2) if (s.pile[c] > 0.6) clumpsFrom(s, c, s.pile[c]);
      s.pile.fill(0);
      for (const it of items) if (it.surf === s && it.state === 'rest') fall(it, 0, 0);
      strings.splice(0, strings.length, ...strings.filter((st) => st.a.s !== s && st.b.s !== s));
    }

    /* ───── falling snow ───── */
    function mkFlake(f, anyY, wv) {
      const z = Math.random();
      f.x = anyY ? rand(-40, W + 40) : rand(Math.min(-40, -wv * 2), W + 40);
      f.y = anyY ? rand(-10, H) : rand(-14, -2);
      f.z = z; f.r = 0.6 + z * 1.8; f.v = 24 + z * 48; f.ph = rand(0, TAU);
      return f;
    }
    const storm = () => clamp((dens - 2) / 4, 0, 1);
    const windNow = () => { const st = storm(); return WIND[wind] + st * 150 + st * Math.sin(t * 0.7) * 45; };
    function updSnow(dt) {
      const goal = show && show.phase === 'storm' ? 6 : DENSITY[amt];
      dens = dens < goal ? Math.min(goal, dens + dt * 1.6) : Math.max(goal, dens - dt * (dens > 2.2 ? 0.28 : 1.2));
      const target = Math.round(((W * H) / 1e6) * 330 * dens);
      const wv = windNow(), st = storm(), settle = show ? 0 : SETTLE[amt] || 10;
      const snowing = dens > 0.02;
      let budget = Math.ceil(target * dt * 1.4) + 1;
      // a sudden jump (Blizzard) fills the air at once instead of waiting for flakes to fall from the top
      const anyY = target - flakes.length > target * 0.25;
      while (snowing && flakes.length < target && budget-- > 0) flakes.push(mkFlake({}, anyY, wv));
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i], py = f.y;
        f.y += f.v * (1 + st * 1.6) * dt;
        f.x += (wv * (0.45 + f.z * 0.8) + Math.sin(t * 1.3 + f.ph) * 8) * dt;
        let gone = f.y > H + 6 || f.x > W + 160 || f.x < -160;
        if (!gone && f.z > 0.3 && settle) {
          const hit = landOn(f.x, py, f.y);
          if (hit) { addSnow(hit.s, f.x, f.r * 0.35 * settle); gone = true; }
        }
        if (gone) { if (snowing && flakes.length <= target) mkFlake(f, false, wv); else flakes.splice(i, 1); }
      }
      // loose clumps knocked off windows
      for (let i = clumps.length - 1; i >= 0; i--) {
        const c = clumps[i], py = c.y;
        c.vy += 700 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
        const hit = landOn(c.x, py, c.y);
        if (hit) { addSnow(hit.s, c.x, c.r * 0.9); clumps.splice(i, 1); }
        else if (c.y > H + 10 || c.x < -40 || c.x > W + 40) clumps.splice(i, 1);
      }
    }
    function updPiles(dt) {
      const melt = DENSITY[amt] === 0 && !show;
      for (const s of surfs) {
        if (s.hidden || !s.init) continue;
        const n = s.pile, L = n.length;
        // moving a window shakes its snow off
        const sp = Math.hypot(s.vx, s.vy);
        if (s.kind === 'win' && sp > 420) {
          const k = Math.min(0.5, sp / 3600);
          for (let c = 0; c < L; c++) {
            const d = n[c] * k;
            if (d > 0.3) { n[c] -= d; if (Math.random() < 0.35) clumpsFrom(s, c, d, -s.vx * 0.15); }
          }
        }
        // snow slides until it rests at its angle
        for (let k = 0; k < 2; k++) for (let c = 0; c < L - 1; c++) {
          const d = n[c] - n[c + 1];
          if (Math.abs(d) > 1.6) { const m = (Math.abs(d) - 1.6) * 0.25 * Math.sign(d); n[c] -= m; n[c + 1] += m; }
        }
        for (let c = 1; c < L - 1; c++) n[c] = n[c] * 0.9 + (n[c - 1] + n[c + 1]) * 0.05;
        if (s.kind === 'win') for (const c of [0, L - 1]) if (n[c] > 2.5) { const d = n[c] - 2.5; n[c] = 2.5; if (Math.random() < 0.3) clumpsFrom(s, c, d); }
        if (melt) for (let c = 0; c < L; c++) n[c] = Math.max(0, n[c] * (1 - 0.06 * dt) - 0.18 * dt);
        // the mouse pushes through it
        if (ptr.x >= s.x && ptr.x <= s.x + s.w && !occluded(s, ptr.x, ptr.y)) {
          const c0 = Math.floor((ptr.x - s.x) / P), lift = s.y - ptr.y;
          for (let c = Math.max(0, c0 - 4); c < Math.min(L, c0 + 5); c++) {
            if (n[c] > lift && lift > -2) {
              const d = n[c] - Math.max(0, lift);
              n[c] -= d;
              if (d > 1.2 && Math.random() < 0.4) clumpsFrom(s, c, d, (c - c0) * 18 + ptr.vx * 0.05);
            }
          }
        }
      }
    }

    /* ───── gifts and trees ───── */
    const giftH = () => clamp(H * 0.042, 20, 30);
    const treeH = () => clamp(H * 0.2, 92, 150);
    function itemW(it) {
      if (it.type === 'tree') return it.h * 0.55;
      const side = Math.abs(Math.sin(it.face)) > 0.5;
      return side ? it.h : it.h * GIFT_AR[it.k % 3];
    }
    function fall(it, vx, vy) { it.state = 'fall'; it.surf = null; it.vx = vx; it.vy = vy; it.bounced = false; }
    function spawnGift(x, y, vx) {
      if (items.filter((i) => i.type === 'gift').length >= 22) {
        const old = items.find((i) => i.type === 'gift' && i.state === 'rest');
        if (old) old.fade = 1;
      }
      items.push({ type: 'gift', k: (Math.random() * 3) | 0, x, y, vx, vy: 0, rot: rand(-0.6, 0.6), vr: rand(-7, 7), face: pick([0, 0, 0, Math.PI / 2, -Math.PI / 2, Math.PI]), h: giftH(), state: 'fall', bounced: false, surf: null, dx: 0, a: 1 });
    }
    function makeTree(s, x) {
      if (items.filter((i) => i.type === 'tree' && !i.fade).length >= 6) { const old = items.find((i) => i.type === 'tree' && !i.fade); if (old) old.fade = 1; }
      items.push({ type: 'tree', x, y: s.y, h: treeH(), tint: TINTS[treesMade++ % TINTS.length], born: t, sway: rand(0, 6), state: 'rest', surf: s, dx: x - s.x, rot: 0, face: 0, a: 1 });
      flashes.push({ x, y: s.y - treeH() * 0.5, a: 1 });
      sparks.add(x, s.y - treeH() * 0.45, 40, 120);
      if (treesMade === 1) toast(TXT.tree, 'tree', true);
    }
    let spiral = null;
    function updItems(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        if (it.fade) { it.a -= dt * 1.5; if (it.a <= 0) { items.splice(i, 1); continue; } }
        if (it.state === 'held') continue;
        if (it.state === 'fall') {
          const py = it.y;
          it.vy += 1100 * dt; it.y += it.vy * dt; it.x += it.vx * dt; it.vx *= 1 - 0.8 * dt;
          if (it.type === 'gift') it.rot += it.vr * dt; else it.rot = lerp(it.rot, 0, Math.min(1, dt * 6));
          if (it.x < 10) { it.x = 10; it.vx = Math.abs(it.vx) * 0.4; } else if (it.x > W - 10) { it.x = W - 10; it.vx = -Math.abs(it.vx) * 0.4; }
          const hit = it.vy > 0 ? landOn(it.x, py, it.y) : null;
          if (hit) {
            const top = hit.top + 2;
            if (it.type === 'gift' && !it.bounced && it.vy > 160) { it.y = top; it.vy = -it.vy * 0.3; it.vr *= 0.5; it.vx *= 0.5; it.bounced = true; }
            else { it.state = 'rest'; it.surf = hit.s; it.dx = it.x - hit.s.x; it.vy = 0; it.squash = it.type === 'tree' ? 1 : 0; }
          } else if (it.y > H + 60) items.splice(i, 1);
          continue;
        }
        if (it.state === 'spiral') continue;
        // resting: ride along with whatever it sits on
        const s = it.surf;
        if (!s || s.hidden) { fall(it, 0, 0); continue; }
        if (it.type === 'gift' && Math.hypot(s.vx, s.vy) > 650) { fall(it, s.vx * 0.35, Math.min(-120, s.vy * 0.35)); it.vr = rand(-8, 8); continue; }
        it.x = s.x + it.dx;
        if (it.dx < -2 || it.dx > s.w + 2) { fall(it, 0, 0); continue; }
        it.y = s.y - pileAt(s, it.x) * 0.55 + 2;
        if (it.type === 'gift') it.rot = lerp(it.rot, it.face + Math.round((it.rot - it.face) / TAU) * TAU, Math.min(1, dt * 9));
        if (it.squash) it.squash = Math.max(0, it.squash - dt * 3);
      }
      // gifts that sit together slide together, and five touching ones become a tree
      for (const s of surfs) {
        if (s.hidden) continue;
        const g = items.filter((it) => it.type === 'gift' && it.state === 'rest' && it.surf === s && !it.fade).sort((a, b) => a.dx - b.dx);
        if (g.length < 2) continue;
        const groups = [[g[0]]];
        for (let i = 1; i < g.length; i++) {
          const a = g[i - 1], b = g[i], gap = b.dx - a.dx - (itemW(a) + itemW(b)) / 2;
          if (gap > 0.5 && gap < 90) { const m = Math.min(gap / 2, 30 * dt); a.dx += m; b.dx -= m; }
          else if (gap < -0.5) { a.dx += gap / 2; b.dx -= gap / 2; }
          if (gap < 3) groups[groups.length - 1].push(b); else groups.push([b]);
        }
        if (!spiral && !show) {
          const five = groups.find((gr) => gr.length >= 5);
          if (five) {
            const gs = five.slice(0, 5), cx = gs.reduce((m, it) => m + it.dx, 0) / 5;
            gs.forEach((it) => { it.state = 'spiral'; it.sx = it.dx; });
            spiral = { s, gifts: gs, cx, t: 0 };
          }
        }
      }
      if (spiral) {
        const sp = spiral, s = sp.s;
        sp.t += dt;
        if (s.hidden) { sp.gifts.forEach((it) => fall(it, 0, 0)); spiral = null; return; }
        const k = clamp(sp.t / 1.1, 0, 1), base = s.y - pileAt(s, s.x + sp.cx);
        for (const it of sp.gifts) { it.dx = lerp(it.sx, sp.cx, easeOut(k)); it.x = s.x + it.dx; it.y = base + 2; it.a = 1 - k * 0.9; it.rot += dt * 4 * k; }
        const a = sp.t * 14, r = 30 * (1 - k) + 6;
        sparks.add(s.x + sp.cx + Math.cos(a) * r, base - 10 - sp.t * 50 + Math.sin(a) * 4, 2, 10, '#F7E2B5', 3);
        if (sp.t > 1.1) {
          for (const it of sp.gifts) { const j = items.indexOf(it); if (j >= 0) items.splice(j, 1); }
          makeTree(s, s.x + sp.cx);
          spiral = null;
        }
      }
    }
    function hitItem(p) {
      const order = [...items].filter((it) => !it.fade && it.state !== 'spiral').sort((a, b) => zOf(b) - zOf(a));
      for (const it of order) {
        const w = itemW(it) + 10, h = (it.type === 'tree' ? it.h : it.h) + 8;
        if (Math.abs(p.x - it.x) <= w / 2 && p.y <= it.y + 4 && p.y >= it.y - h) {
          if (it.state === 'rest' && occluded(it.surf, p.x, p.y)) continue;
          return it;
        }
      }
      return null;
    }
    const zOf = (it) => (it.state === 'rest' && it.surf ? it.surf.z : 5000);

    /* ───── Santa ───── */
    let santa = null;
    const SW = () => clamp(W * 0.15, 130, 220);
    function planDrop() {
      const sp = giftH() * 0.95, half = sp * 2;
      const pr = panelRect();
      let best = null, bs = -1e9;
      for (let xc = Math.max(half + 16, W * 0.06); xc < W - half - 16; xc += 18) {
        if (pr && xc + half + 24 > pr.x && pr.y < BAR.y) continue;
        const a = landOn(xc - half, H * 0.12, H), b = landOn(xc, H * 0.12, H), c = landOn(xc + half, H * 0.12, H);
        if (!a || !b || !c || a.s !== b.s || b.s !== c.s) continue;
        let sc = rand(0, 3) + (b.s === BAR ? 1.5 : 0);
        for (const it of items) {
          if (it.state !== 'rest' || it.surf !== b.s) continue;
          const d = Math.abs(it.x - xc);
          if (it.type === 'tree' && d < it.h * 0.6) sc -= 6;
          if (it.type === 'gift' && d < 120) sc += 2;
        }
        if (sc > bs) { bs = sc; best = xc; }
      }
      if (best == null) best = W * 0.35;
      const lead = 26; // the gifts drift forward a little as they fall
      return [-2, -1, 0, 1, 2].map((i) => best + i * sp - lead);
    }
    function sendSanta(fromUser) {
      if (santa) { if (!santa.off) { santa.off = true; santa.offU = santa.u; if (fromUser) toast(TXT.santaOff, 'gift'); } return; }
      santa = { u: 0, dur: clamp(W / 150, 6.2, 9.5), off: false, said: false, drops: planDrop(), sw: SW() };
      if (fromUser) toast(TXT.santa, 'gift');
      render();
    }
    function updSanta(dt) {
      if (!santa) return;
      const s = santa;
      s.u += (dt / s.dur) * (s.off ? 1.7 : 1);
      s.x = lerp(-s.sw * 1.05, W + 10, s.u);
      s.y = H * 0.1 + Math.sin(s.u * Math.PI) * H * 0.07 - (s.off ? (s.u - s.offU) * H * 2.6 : 0);
      s.rot = Math.cos(s.u * Math.PI) * -0.1 - (s.off ? 0.25 : 0);
      const dx = s.x + s.sw * 0.12;
      while (!s.off && s.drops.length && dx >= s.drops[0]) { s.drops.shift(); spawnGift(dx, s.y + 8, 34); }
      if (!s.off && !s.said && s.u > 0.42) { s.said = true; s.sayT = t; s.text = SAYS[sayN++ % 2]; }
      sparks.add(s.x + s.sw * 0.05, s.y + rand(-4, 6), 1, 14, pick(['#F7E2B5', '#E8BD72', '#ffffff']), 2.4);
      if (s.u >= 1 || s.y < -90) { santa = null; nextSanta = t + 45; render(); }
    }

    /* ───── the snowplow ───── */
    const plow = { on: !RM, x: -200, dir: 1, pause: 0, parked: RM, heap: 0 };
    const PW = () => clamp(W * 0.07, 60, 90);
    function updPlow(dt) {
      const pw = PW();
      if (plow.parked) { if (!plow.on) return; plow.parked = false; plow.x = -pw - 4; plow.dir = 1; }
      if (plow.pause > 0) { plow.pause -= dt; return; }
      plow.x += plow.dir * 78 * dt;
      if (!plow.on && (plow.x > W + 20 || plow.x < -pw - 20)) { plow.parked = true; return; }
      const n = BAR.pile, blade = plow.dir > 0 ? plow.x + pw - 3 : plow.x + 3;
      // push what is under the truck into a heap in front of the blade
      let carry = 0;
      for (let x = plow.x + pw * 0.08; x < plow.x + pw * 0.92; x += P) {
        if (x < 0 || x > W) continue;
        const c = col(BAR, x);
        if (n[c] > 0.6) { carry += n[c] - 0.6; n[c] = 0.6; }
      }
      const ca = col(BAR, blade + plow.dir * 2);
      [0.22, 0.19, 0.16, 0.13, 0.11, 0.09, 0.06, 0.04].forEach((f, k) => { const c = ca + plow.dir * k; if (c >= 0 && c < n.length) n[c] = Math.min(n[c] + carry * f, 22 - k * 1.5); });
      // gifts in the way get thrown over the truck
      for (const it of items) {
        if (it.type !== 'gift' || it.state !== 'rest' || it.surf !== BAR) continue;
        const d = (it.x - blade) * plow.dir;
        if (d > -4 && d < 6) { fall(it, -plow.dir * rand(90, 150), -rand(240, 320)); it.vr = rand(-9, 9); }
      }
      // at the corner the heap tips off the edge
      if (plow.on && ((plow.dir > 0 && plow.x + pw >= W - 2) || (plow.dir < 0 && plow.x <= 2))) {
        const c0 = plow.dir > 0 ? n.length - 1 : 0;
        for (let k = 0; k < 14; k++) { const c = c0 - plow.dir * k; if (c >= 0 && c < n.length && n[c] > 0.6) { clumpsFrom(BAR, c, n[c], plow.dir * 90); n[c] = 0.6; } }
        plow.dir = -plow.dir; plow.pause = 0.7;
      }
    }

    /* ───── light strings ───── */
    const strings = [];
    let armed = false, drawing = null, setN = 0;
    function anchorAt(p) {
      const ws = surfs.filter((s) => !s.hidden && s.init).sort((a, b) => b.z - a.z);
      for (const s of ws) {
        if (p.x > s.x - 6 && p.x < s.x + s.w + 6 && Math.abs(p.y - s.y) < 14 && !occluded(s, p.x, s.y - 1)) return { s, dx: clamp(p.x - s.x, 0, s.w) };
      }
      return { x: p.x, y: p.y };
    }
    const posOf = (a) => (a.s ? (a.s.hidden ? null : { x: a.s.x + a.dx, y: a.s.y }) : a);
    function drawString(A, B, set, seed, preview) {
      const d = Math.hypot(B.x - A.x, B.y - A.y), sag = 6 + d * 0.16;
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 + sag * 2;
      ctx.strokeStyle = preview ? 'rgba(232,189,114,.8)' : '#24382d'; ctx.lineWidth = preview ? 1.4 : 1.2;
      if (preview) ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(mx, my, B.x, B.y); ctx.stroke();
      ctx.setLineDash([]);
      if (preview) return;
      const n = Math.max(2, Math.round(d / 14)), cs = SETS[set % SETS.length];
      for (let i = 1; i < n; i++) {
        const u = i / n, x = (1 - u) * (1 - u) * A.x + 2 * (1 - u) * u * mx + u * u * B.x, y = (1 - u) * (1 - u) * A.y + 2 * (1 - u) * u * my + u * u * B.y;
        const hs = Math.sin(i * 12.9898 + seed) * 43758.5453, h1 = hs - Math.floor(hs);
        const b = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * (1.6 + h1 * 3) + h1 * 40));
        const c = cs[i % cs.length];
        ctx.globalAlpha = 0.5 * b;
        const g = ctx.createRadialGradient(x, y + 3, 0, x, y + 3, 11);
        g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 11, y - 8, 22, 22);
        ctx.globalAlpha = 0.4 + 0.6 * b;
        ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y + 3.4, 2.5, 3.6, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = '#3a3a3a'; ctx.fillRect(x - 1.4, y - 0.8, 2.8, 2);
      }
    }

    /* ───── frozen screen ───── */
    const fr = { st: 'clear', p: 0, built: false, fw: 0, fh: 0, ft: null, tex: null, wipe: null, off: null, octx: null, id: null, dirty: false, shards: [], icicles: [], shake: { dir: 0, n: 0, t: -9 } };
    function frostBuild() {
      const fw = Math.ceil(W / 2), fh = Math.ceil(H / 2);
      fr.fw = fw; fr.fh = fh;
      fr.ft = new Float32Array(fw * fh); fr.tex = new Float32Array(fw * fh); fr.wipe = new Float32Array(fw * fh);
      const half = Math.min(fw, fh) / 2;
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        const i = y * fw + x, e = Math.min(x, fw - 1 - x, y, fh - 1 - y) / half;
        fr.ft[i] = e * 1.05 + fbm(x * 0.05, y * 0.05) * 0.35;
        fr.tex[i] = Math.pow(1 - Math.abs(2 * fbm(x * 0.075 + 3, y * 0.075) - 1), 14) * 0.7 + Math.pow(1 - Math.abs(2 * vnoise(x * 0.26, y * 0.26 + 5) - 1), 18) * 0.5;
      }
      fr.off = document.createElement('canvas'); fr.off.width = fw; fr.off.height = fh;
      fr.octx = fr.off.getContext('2d'); fr.id = fr.octx.createImageData(fw, fh);
      fr.icicles = []; for (let x = 8; x < W - 6; x += rand(10, 18)) fr.icicles.push({ x, len: rand(8, 24), wd: rand(3, 6) });
      fr.built = true; fr.dirty = true;
    }
    function freeze() { if (!fr.built || fr.fw !== Math.ceil(W / 2) || fr.fh !== Math.ceil(H / 2)) frostBuild(); fr.wipe.fill(0); fr.st = 'freezing'; toast(TXT.freeze, 'freeze'); render(); }
    function melt() { if (fr.st === 'freezing' || fr.st === 'frozen') { fr.st = 'melting'; render(); } }
    function shatter() {
      for (let i = 0; i < 46; i++) {
        const e = Math.random();
        const x = e < 0.5 ? rand(0, W) : Math.random() < 0.5 ? rand(0, W * 0.2) : rand(W * 0.8, W);
        const y = e < 0.5 ? (Math.random() < 0.5 ? rand(0, H * 0.25) : rand(H * 0.7, H)) : rand(0, H);
        fr.shards.push({ x, y, vx: rand(-80, 80), vy: rand(-160, -20), r: rand(5, 14), rot: rand(0, TAU), vr: rand(-8, 8), a: 1 });
      }
      fr.p = 0; fr.st = 'break'; fr.dirty = true; render();
    }
    function wipeFrost(x0, y0, x1, y1) {
      if (fr.st !== 'freezing' && fr.st !== 'frozen') return;
      const R = 9, steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8));
      for (let k = 0; k <= steps; k++) {
        const ex = lerp(x0, x1, k / steps) / 2, ey = lerp(y0, y1, k / steps) / 2;
        for (let y = Math.max(0, Math.floor(ey - R)); y < Math.min(fr.fh, ey + R); y++) for (let x = Math.max(0, Math.floor(ex - R)); x < Math.min(fr.fw, ex + R); x++) {
          const d = Math.hypot(x - ex, y - ey) / R;
          if (d < 1) { const i = y * fr.fw + x; fr.wipe[i] = Math.max(fr.wipe[i], 1 - d * d * 0.6); }
        }
      }
      fr.dirty = true;
    }
    function updFrost(dt) {
      if (fr.st === 'freezing') { fr.p = Math.min(1, fr.p + dt / 3.4); fr.dirty = true; if (fr.p >= 1) { fr.st = 'frozen'; render(); } }
      else if (fr.st === 'melting') { fr.p = Math.max(0, fr.p - dt / 0.9); fr.dirty = true; if (fr.p <= 0) { fr.st = 'clear'; render(); } }
      else if (fr.st === 'break') {
        for (const s of fr.shards) { s.vy += 640 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt; s.a -= dt * 0.7; }
        fr.shards = fr.shards.filter((s) => s.a > 0 && s.y < H + 20);
        if (!fr.shards.length) { fr.st = 'clear'; render(); }
      }
      if (fr.dirty && fr.p > 0 && fr.built) {
        const d = fr.id.data, Pp = fr.p * 0.98, melting = fr.st === 'melting';
        for (let i = 0, n = fr.fw * fr.fh; i < n; i++) {
          let a = clamp((Pp - fr.ft[i]) * 2.6, 0, 1) * (1 - fr.wipe[i]);
          if (melting) a *= fr.p;
          const tx = clamp(fr.tex[i], 0, 1);
          d[i * 4] = 214 + 41 * tx; d[i * 4 + 1] = 232 + 23 * tx; d[i * 4 + 2] = 250 + 5 * tx; d[i * 4 + 3] = a * (0.52 + 0.4 * tx) * 255;
        }
        fr.octx.putImageData(fr.id, 0, 0);
        fr.dirty = false;
      }
    }

    /* ───── Reset: a blizzard buries the screen, a greeting is carved, the plow digs it out ───── */
    let show = null;
    function startShow() {
      if (show) return;
      show = { phase: 'storm', pt: 0, strokes: [], cur: null, lastStroke: -99, greet: GREETS[greetN++ % 2] };
      armed = false; drawing = null; desk.classList.remove('wd-arm');
      // like the app's tray panel, it steps aside for the show
      show.panelWasOpen = !!panel && !panel.classList.contains('closed');
      panel?.classList.add('closed');
      render();
    }
    function endShow(clean) {
      if (clean) clearEverything(false);
      if (show && show.panelWasOpen) panel?.classList.remove('closed');
      show = null; render();
    }
    function updShow(dt) {
      if (!show) return;
      const s = show;
      s.pt += dt;
      if (s.phase === 'storm' && s.pt > 2.8) { s.phase = 'carve'; s.pt = 0; clearEverything(false); } // buried: what was under it is gone
      else if (s.phase === 'carve' && s.pt > 1.4) { s.phase = 'write'; s.pt = 0; toast(TXT.write, 'reset'); }
      else if (s.phase === 'write' && ((s.pt > 4.5 && t - s.lastStroke > 1.8) || s.pt > 14)) { s.phase = 'plow'; s.pt = 0; s.heap = 0; }
      else if (s.phase === 'plow') { s.heap = Math.min(H * 0.42, s.heap + dt * 60); if (s.pt > 3.4) { s.phase = 'clean'; s.pt = 0; toast(TXT.clean, 'sparkle'); } }
      else if (s.phase === 'clean' && s.pt > 0.6) endShow(false);
    }
    function showLevel() {
      const s = show;
      if (!s) return H + 20;
      if (s.phase === 'storm') return lerp(H + 6, -8, easeOut(s.pt / 2.5));
      if (s.phase === 'clean') return H + 20;
      return -8;
    }

    /* ───── clear everything ───── */
    function clearEverything(say = true) {
      for (const s of surfs) s.pile.fill(0);
      clumps.length = 0; items.length = 0; strings.length = 0; spiral = null; drawing = null;
      fr.st = 'clear'; fr.p = 0; fr.shards = [];
      if (say) toast(TXT.clear2, 'broom');
      render();
    }

    /* ───── drawing ───── */
    function clipAbove(s) {
      for (const o of surfs) {
        if (o === s || o.hidden || !o.init || o.z <= s.z) continue;
        ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(o.x, o.y, o.w, o.h); ctx.clip('evenodd');
      }
    }
    function drawPile(s) {
      const n = s.pile;
      let top = 0;
      for (let i = 0; i < n.length; i++) if (n[i] > top) top = n[i];
      if (top < 0.4) return;
      ctx.beginPath(); ctx.moveTo(s.x, s.y + 1);
      for (let i = 0; i < n.length; i++) ctx.lineTo(Math.min(s.x + i * P, s.x + s.w), s.y - n[i]);
      ctx.lineTo(s.x + s.w, s.y + 1); ctx.closePath();
      const g = ctx.createLinearGradient(0, s.y - top, 0, s.y + 1);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.65, '#eef3fb'); g.addColorStop(1, '#c6d3e8');
      ctx.save();
      ctx.shadowColor = 'rgba(10,20,40,.38)'; ctx.shadowBlur = 7; ctx.shadowOffsetY = 2;
      ctx.fillStyle = g; ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1; ctx.stroke();
      // a few glints catch the light
      ctx.fillStyle = '#fff';
      for (let i = 3; i < n.length - 3; i += 9) {
        if (n[i] < 4) continue;
        const k = Math.sin(t * 2.2 + i * 1.7);
        if (k > 0.82) { ctx.globalAlpha = (k - 0.82) * 5; star4(ctx, s.x + i * P, s.y - n[i] + 2, 2.6); }
      }
      ctx.globalAlpha = 1;
    }
    function drawItem(it) {
      const a = clamp(it.a, 0, 1);
      if (it.type === 'tree') {
        const age = t - it.born, sc = age < 0.7 ? backOut(age / 0.7) : 1, sq = it.squash ? 1 - Math.sin(it.squash * Math.PI) * 0.08 : 1;
        const sway = Math.sin(t * 1.3 + it.sway) * (0.016 + wind * 0.01 + storm() * 0.05);
        drawTree(ctx, it.x, it.y + 3, it.h * sq, it.rot + sway, Math.max(0.01, sc), it.tint.f, a, it.tint.slim || 1);
      } else drawGift(ctx, it.k, it.x, it.y, it.h, it.rot, a);
    }
    function drawPlowAt(x, base, pw) {
      const bounce = Math.sin(t * 22) * 0.5;
      if (plow.dir < 0) { ctx.save(); ctx.translate(x + pw, 0); ctx.scale(-1, 1); drawPlow(ctx, 0, base, pw, bounce); ctx.restore(); }
      else drawPlow(ctx, x, base, pw, bounce);
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      const order = surfs.filter((s) => !s.hidden && s.init).sort((a, b) => a.z - b.z);
      for (const s of order) {
        ctx.save();
        clipAbove(s);
        drawPile(s);
        for (const it of items) if (it.surf === s && it.type === 'tree' && (it.state === 'rest')) drawItem(it);
        for (const it of items) if (it.surf === s && it.type === 'gift' && (it.state === 'rest' || it.state === 'spiral')) drawItem(it);
        if (s === BAR && !plow.parked) drawPlowAt(plow.x, BAR.y + 2, PW());
        ctx.restore();
      }
      for (const it of items) if (it.state === 'fall' || it.state === 'held') drawItem(it);
      for (const f of flashes) {
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 180);
        g.addColorStop(0, `rgba(255,236,190,${0.75 * f.a})`); g.addColorStop(1, 'rgba(255,236,190,0)');
        ctx.fillStyle = g; ctx.fillRect(f.x - 180, f.y - 180, 360, 360);
      }
      sparks.draw(ctx);
      for (const st of strings) { const A = posOf(st.a), B = posOf(st.b); if (A && B) drawString(A, B, st.set, st.seed); }
      if (drawing) { const A = posOf(drawing.a); if (A) drawString(A, drawing.cur, 0, 0, true); }
      if (santa) {
        drawSanta(ctx, santa.x, santa.y, santa.sw, santa.rot);
        if (santa.said && t - santa.sayT < 3) bubble(ctx, santa.x + santa.sw * 0.16, santa.y - santa.sw * 0.12, santa.text, Math.min(1, (3 - (t - santa.sayT)) * 3), 12);
      }
      // falling snow
      const st = storm(), wv = windNow();
      for (const c of clumps) { ctx.globalAlpha = 0.95; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.fill(); }
      for (const f of flakes) {
        ctx.globalAlpha = 0.4 + f.z * 0.55;
        if (st > 0.3) {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = f.r * 0.9;
          ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - wv * 0.045 * (0.5 + f.z), f.y - f.v * 0.1 * st); ctx.stroke();
        } else {
          const r = f.r * 2.2;
          ctx.drawImage(FLAKE, f.x - r, f.y - r, r * 2, r * 2);
        }
      }
      ctx.globalAlpha = 1;
      // frost
      if (fr.p > 0 && fr.built) {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(fr.off, 0, 0, W, H);
        const k = clamp((fr.p - 0.35) / 0.65, 0, 1) * (fr.st === 'melting' ? fr.p : 1);
        const g = ctx.createLinearGradient(0, 0, 0, 16);
        g.addColorStop(0, `rgba(240,248,255,${0.9 * k})`); g.addColorStop(1, 'rgba(240,248,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, 16);
        for (const ic of fr.icicles) {
          const L = ic.len * k;
          if (L < 1) continue;
          const gi = ctx.createLinearGradient(0, 0, 0, L);
          gi.addColorStop(0, 'rgba(235,246,255,.95)'); gi.addColorStop(1, 'rgba(200,228,255,.25)');
          ctx.fillStyle = gi; ctx.beginPath(); ctx.moveTo(ic.x - ic.wd / 2, 0); ctx.lineTo(ic.x + ic.wd / 2, 0); ctx.lineTo(ic.x, L); ctx.closePath(); ctx.fill();
        }
      }
      for (const s of fr.shards) {
        ctx.save(); ctx.globalAlpha = clamp(s.a, 0, 1); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
        ctx.fillStyle = 'rgba(225,240,255,.85)'; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(-s.r, -s.r * 0.3); ctx.lineTo(s.r * 0.6, -s.r * 0.6); ctx.lineTo(s.r * 0.2, s.r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      if (show) drawShow();
    }
    function drawShow() {
      const s = show, L = showLevel();
      const TW = clamp(W * 0.12, 100, 150);
      const plowX = s.phase === 'plow' ? lerp(-TW, W + TW * 0.3, s.pt / 3.4) : -9999;
      if (L < H) {
        ctx.save();
        if (s.phase === 'plow') { ctx.beginPath(); ctx.rect(Math.max(0, plowX + TW * 0.98), 0, W, H); ctx.clip(); }
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 6) ctx.lineTo(x, L + Math.sin(x * 0.05 + t * 2) * 3 + Math.sin(x * 0.13) * 2);
        ctx.lineTo(W, H); ctx.closePath();
        const g = ctx.createLinearGradient(0, Math.max(0, L), 0, H); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d7e1ee');
        ctx.fillStyle = g; ctx.fill();
        if (s.phase !== 'storm') {
          const fs = Math.round(Math.min(H * 0.15, W * 0.095));
          ctx.font = `italic 500 ${fs}px ${DISPLAY}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const tw = ctx.measureText(s.greet).width, k = s.phase === 'carve' ? easeOut(s.pt / 1.3) : 1, cy = H * 0.4;
          ctx.save(); ctx.beginPath(); ctx.rect(W / 2 - tw / 2 - 6, 0, (tw + 12) * k, H); ctx.clip();
          ctx.fillStyle = '#ffffff'; ctx.fillText(s.greet, W / 2 + 1.2, cy + 1.6);
          ctx.fillStyle = '#a3b3cc'; ctx.fillText(s.greet, W / 2, cy);
          ctx.restore();
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          for (const st of s.strokes) {
            if (st.length < 2) continue;
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.beginPath(); st.forEach((q, i) => (i ? ctx.lineTo(q.x + 1, q.y + 1.4) : ctx.moveTo(q.x + 1, q.y + 1.4))); ctx.stroke();
            ctx.strokeStyle = '#a9b9d0'; ctx.lineWidth = 5; ctx.beginPath(); st.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
          }
        }
        ctx.restore();
      }
      if (s.phase === 'plow') {
        ctx.fillStyle = '#f4f7fc';
        ctx.beginPath(); ctx.ellipse(plowX + TW * 1.02, H * 0.9, s.heap * 0.42, s.heap, 0, 0, TAU); ctx.fill();
        const d = plow.dir; plow.dir = 1; drawPlowAt(plowX, H - 4, TW); plow.dir = d;
      }
    }

    /* ───── loop ───── */
    function frame(now) {
      raf = 0;
      if (!vis || document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now; t += dt;
      readSurfaces(dt);
      if (!paused) { updSnow(dt); updPiles(dt); }
      updItems(dt);
      updSanta(dt);
      updPlow(dt);
      updFrost(dt);
      updShow(dt);
      sparks.update(dt);
      for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].a -= dt * 2.2; if (flashes[i].a <= 0) flashes.splice(i, 1); }
      if (!RM && !santa && !show && t > nextSanta && t - userT > 5) sendSanta(false);
      draw();
      raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf && vis && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }

    function resize() {
      const r = desk.getBoundingClientRect();
      if (!r.width || !r.height) return;
      W = r.width; H = r.height; DPR = Math.min(devicePixelRatio || 1, 1.5);
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (fr.built && (fr.fw !== Math.ceil(W / 2) || fr.fh !== Math.ceil(H / 2))) { fr.built = false; fr.st = 'clear'; fr.p = 0; }
      readSurfaces(0);
      if (!flakes.length && dens > 0) { const n = Math.round(((W * H) / 1e6) * 330 * dens); for (let i = 0; i < n; i++) flakes.push(mkFlake({}, true, 0)); }
      if (!raf) draw();
    }

    /* ───── pointer ───── */
    const local = (e) => { const r = desk.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    let grab = null, lastMove = 0;
    function take(e, g) { e.preventDefault(); e.stopPropagation(); try { desk.setPointerCapture(e.pointerId); } catch (_) {} grab = g; kick(); }
    desk.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || (panel && panel.contains(e.target)) || (toastEl && toastEl.contains(e.target))) return;
      const p = local(e);
      userT = t;
      if (show) {
        if (show.phase === 'write' || show.phase === 'carve') { show.cur = [p]; show.strokes.push(show.cur); show.lastStroke = t; }
        take(e, { kind: 'write' });
        return;
      }
      if (armed) { drawing = { a: anchorAt(p), cur: p }; take(e, { kind: 'lights' }); return; }
      if (e.target.closest('button')) return;
      const it = hitItem(p);
      if (it) {
        if (it.state === 'rest') it.dx = it.x - it.surf.x;
        it.state = 'held'; it.surf = null; it.ox = p.x - it.x; it.oy = p.y - it.y; it.vx = it.vy = 0;
        const j = items.indexOf(it); items.splice(j, 1); items.push(it);
        desk.style.cursor = 'grabbing';
        take(e, { kind: 'item', it });
      }
    }, { capture: true });
    desk.addEventListener('pointermove', (e) => {
      const p = local(e), now = performance.now(), dt = Math.max(0.008, (now - lastMove) / 1000);
      lastMove = now;
      const vx = (p.x - ptr.x) / dt, vy = (p.y - ptr.y) / dt;
      const fresh = ptr.x > -500;
      if (fresh) { ptr.vx = lerp(ptr.vx, vx, 0.5); ptr.vy = lerp(ptr.vy, vy, 0.5); }
      if (fresh) wipeFrost(ptr.x, ptr.y, p.x, p.y);
      // shaking the mouse hard breaks the frost
      if ((fr.st === 'frozen' || fr.st === 'freezing') && Math.abs(vx) > 900) {
        const d = Math.sign(vx), sh = fr.shake;
        if (d !== sh.dir) { if (t - sh.t > 0.45) sh.n = 0; sh.n++; sh.t = t; sh.dir = d; }
        if (sh.n >= 5) { sh.n = 0; shatter(); }
      }
      ptr.x = p.x; ptr.y = p.y;
      if (grab) {
        if (grab.kind === 'item') { grab.it.x = clamp(p.x - grab.it.ox, 8, W - 8); grab.it.y = clamp(p.y - grab.it.oy, 10, H - 10); }
        else if (grab.kind === 'lights' && drawing) drawing.cur = p;
        else if (grab.kind === 'write' && show && show.cur) { const l = show.cur[show.cur.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 2) show.cur.push(p); show.lastStroke = t; }
      } else if (!(panel && panel.contains(e.target))) {
        desk.style.cursor = show || armed ? 'crosshair' : hitItem(p) ? 'grab' : '';
      }
      kick();
    });
    const release = (e) => {
      if (!grab) return;
      const p = local(e);
      if (grab.kind === 'item') {
        const it = grab.it;
        // a gentle toss: gifts fly a little, trees are heavy
        const k = it.type === 'tree' ? 0.15 : 0.35, cap = it.type === 'tree' ? 220 : 520;
        // dropped across a window's top edge: it goes on that window, not through it
        let best = null;
        for (const s of surfs) {
          if (s.hidden || !s.init || it.x < s.x || it.x > s.x + s.w) continue;
          const top = s.y - pileAt(s, it.x);
          if (top > it.y - it.h * 0.9 && top < it.y + 4 && !occluded(s, it.x, top - 1) && (!best || top < best)) best = top;
        }
        if (best != null) it.y = best - 1;
        fall(it, clamp(ptr.vx * k, -cap, cap), clamp(ptr.vy * k, -cap, cap));
        if (it.type === 'gift') it.vr = clamp(ptr.vx * 0.01, -9, 9);
        desk.style.cursor = 'grab';
      } else if (grab.kind === 'lights' && drawing) {
        const b = anchorAt(p), A = posOf(drawing.a), B = posOf(b);
        if (A && B && Math.hypot(A.x - B.x, A.y - B.y) > 24) {
          strings.push({ a: drawing.a, b, set: setN++, seed: rand(0, 99) });
          if (strings.length > 10) strings.shift();
          armed = false; desk.classList.remove('wd-arm'); render();
        }
        drawing = null;
      } else if (grab.kind === 'write' && show) show.cur = null;
      grab = null;
    };
    desk.addEventListener('pointerup', release);
    desk.addEventListener('pointercancel', release);
    desk.addEventListener('pointerleave', () => { if (!grab) { ptr.x = -999; ptr.y = -999; } });

    document.addEventListener('keydown', (e) => {
      if (!vis || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      if (e.key === 'Escape') {
        if (drawing) drawing = null;
        else if (armed) { armed = false; desk.classList.remove('wd-arm'); render(); }
        else if (show) endShow(false);
        return;
      }
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      if (fr.st === 'frozen' || fr.st === 'freezing') melt();
    });

    /* ───── windows: drag, focus, minimise, close, taskbar ───── */
    let topZ = 10;
    const mobileSpots = [{ x: '4%', y: '6%' }, { x: '10%', y: '34%' }, { x: '14%', y: '15%' }];
    const homes = winEls.map((el, i) => ({ el, x: el.dataset.initX, y: el.dataset.initY, z: el.dataset.initZ, mx: mobileSpots[i]?.x || '6%', my: mobileSpots[i]?.y || '10%' }));
    function placeWindows() {
      const small = innerWidth <= 720 && !fullPage;
      for (const h of homes) { h.el.style.setProperty('--x', small ? h.mx : h.x); h.el.style.setProperty('--y', small ? h.my : h.y); h.el.style.setProperty('--z', h.z); }
    }
    placeWindows();
    const front = (el) => { el.style.setProperty('--z', String(++topZ)); kick(); };
    winEls.forEach((el, i) => {
      const bar = el.querySelector('[data-drag]');
      el.addEventListener('pointerdown', () => front(el));
      bar?.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        e.preventDefault(); bar.setPointerCapture(e.pointerId);
        const D = desk.getBoundingClientRect(), r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
        const move = (m) => {
          el.style.setProperty('--x', `${clamp(m.clientX - D.left - ox, -r.width + 80, D.width - 80)}px`);
          el.style.setProperty('--y', `${clamp(m.clientY - D.top - oy, 0, D.height - 96)}px`);
          userT = t; kick();
        };
        const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
        bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
      });
      el.querySelector('[data-min]')?.addEventListener('click', () => { el.classList.add('minimised'); kick(); });
      el.querySelector('[data-close]')?.addEventListener('click', () => { el.hidden = true; kick(); });
      root.querySelector(`[data-task="${i}"]`)?.addEventListener('click', () => { el.hidden = false; el.classList.remove('minimised'); front(el); });
    });

    /* ───── the tray panel ───── */
    const $ = (s) => root.querySelector(s);
    let toastT = 0, toastAt = -99;
    function toast(text, icon, quiet) {
      if (!toastEl || (quiet && t - toastAt < 3)) return; // a hint never talks over what you just did
      toastAt = t;
      const ic = root.querySelector(`[data-icon="${icon}"]`);
      toastEl.innerHTML = (ic ? ic.outerHTML : '') + '<span></span>';
      toastEl.lastChild.textContent = text;
      toastEl.classList.add('on');
      clearTimeout(toastT);
      toastT = setTimeout(() => toastEl.classList.remove('on'), 2600);
    }
    function sparkle(el) {
      if (RM || !el) return;
      for (let k = 0; k < 5; k++) {
        const s = document.createElement('span');
        s.className = 'wd-spark';
        const a = (k / 5) * TAU + Math.random() * 0.6, r = 18 + Math.random() * 14;
        s.style.setProperty('--dx', `${(Math.cos(a) * r).toFixed(1)}px`); s.style.setProperty('--dy', `${(Math.sin(a) * r).toFixed(1)}px`);
        el.appendChild(s);
        setTimeout(() => s.remove(), 750);
      }
    }
    const setTile = (act, on, label) => { const b = $(`[data-act="${act}"]`); if (!b) return; b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', String(!!on)); const l = b.querySelector('b'); if (l && label) l.textContent = label; };
    function render() {
      root.querySelectorAll('[data-amount] [data-v]').forEach((b) => { const on = +b.dataset.v === amt; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      root.querySelectorAll('[data-wind] [data-v]').forEach((b) => { const on = +b.dataset.v === wind; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      setTile('santa', !!santa && !santa.off, santa && !santa.off ? LBL.stop : LBL.santa);
      setTile('lights', armed, strings.length ? LBL.more : LBL.lights);
      setTile('freeze', fr.st === 'freezing' || fr.st === 'frozen', fr.st === 'freezing' || fr.st === 'frozen' ? LBL.melt : LBL.freeze);
      setTile('plow', plow.on, plow.on ? LBL.plowOn : LBL.plowOff);
      const pb = $('[data-act="pause"]');
      if (pb) { pb.classList.toggle('paused', paused); const l = pb.querySelector('span'); if (l) l.textContent = paused ? LBL.play : LBL.pause; }
      const pill = $('[data-pill]');
      if (pill) {
        const st = paused ? 'paused' : amt === 0 ? 'off' : 'on';
        pill.textContent = LBL[st]; pill.classList.toggle('paused', st === 'paused'); pill.classList.toggle('off', st === 'off');
      }
      const rs = $('[data-act="reset"]');
      if (rs) rs.classList.toggle('on', !!show);
    }
    root.querySelectorAll('[data-amount] [data-v]').forEach((b) => b.addEventListener('click', () => {
      amt = +b.dataset.v; paused = false; userT = t; sparkle(b); render(); kick();
    }));
    root.querySelectorAll('[data-wind] [data-v]').forEach((b) => b.addEventListener('click', () => { wind = +b.dataset.v; userT = t; render(); kick(); }));
    // on a phone the panel covers the desk, so it steps aside to let you watch
    const peek = () => { if (panel && innerWidth <= 720 && !fullPage) setTimeout(() => panel.classList.add('closed'), 450); };
    $('[data-act="santa"]')?.addEventListener('click', (e) => { userT = t; sparkle(e.currentTarget); const was = !!santa; sendSanta(true); if (!was) peek(); kick(); });
    let lightsTimer = 0;
    $('[data-act="lights"]')?.addEventListener('click', (e) => {
      const b = e.currentTarget;
      userT = t;
      if (lightsTimer) { clearTimeout(lightsTimer); lightsTimer = 0; strings.length = 0; armed = false; desk.classList.remove('wd-arm'); toast(TXT.lightsOff, 'lights'); render(); kick(); return; }
      lightsTimer = setTimeout(() => {
        lightsTimer = 0;
        armed = !armed; desk.classList.toggle('wd-arm', armed);
        if (armed) { sparkle(b); toast(TXT.lights, 'lights'); peek(); }
        render(); kick();
      }, 260);
    });
    $('[data-act="freeze"]')?.addEventListener('click', (e) => {
      userT = t;
      if (fr.st === 'freezing' || fr.st === 'frozen') melt(); else { sparkle(e.currentTarget); freeze(); peek(); }
      kick();
    });
    $('[data-act="plow"]')?.addEventListener('click', (e) => {
      userT = t; plow.on = !plow.on;
      if (plow.on) sparkle(e.currentTarget);
      toast(plow.on ? TXT.plowOn : TXT.plowOff, 'plow'); render(); kick();
    });
    $('[data-act="pause"]')?.addEventListener('click', () => { userT = t; paused = !paused; render(); kick(); });
    $('[data-act="reset"]')?.addEventListener('click', () => { userT = t; if (show) endShow(false); else startShow(); kick(); });
    let clearArmed = 0;
    $('[data-act="clear"]')?.addEventListener('click', (e) => {
      const b = e.currentTarget;
      userT = t;
      if (performance.now() < clearArmed) { clearArmed = 0; b.classList.remove('armed'); clearEverything(true); kick(); return; }
      clearArmed = performance.now() + 3000; b.classList.add('armed'); toast(TXT.clear1, 'broom');
      setTimeout(() => { if (performance.now() >= clearArmed) b.classList.remove('armed'); }, 3100);
    });
    const tog = $('[data-panel-toggle]');
    const small = innerWidth <= 720 && !fullPage;
    if (panel && small) { panel.classList.add('closed'); tog?.classList.add('wd-pulse'); }
    tog?.addEventListener('click', () => { panel?.classList.toggle('closed'); tog.classList.remove('wd-pulse'); });
    function panelRect() {
      if (!panel || panel.classList.contains('closed')) return null;
      const D = desk.getBoundingClientRect(), r = panel.getBoundingClientRect();
      return { x: r.left - D.left, y: r.top - D.top, w: r.width, h: r.height };
    }

    // the clock in the tray
    const clock = $('[data-clock]');
    const tick = () => { if (clock) clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
    tick(); setInterval(tick, 30000);

    new IntersectionObserver(([e]) => {
      vis = e.isIntersecting;
      if (vis && firstSeen < 0) { firstSeen = t; nextSanta = t + 1.6; }
      if (vis) kick();
    }, { threshold: 0.05 }).observe(desk);
    new ResizeObserver(() => resize()).observe(desk);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
    resize();
    render();
    desk.__wd = { items, surfs, plow, get santa() { return santa; }, get show() { return show; }, fr, strings, sendSanta, startShow };
  }

  function boot() { document.querySelectorAll('[data-desk-root]').forEach(initDesk); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
