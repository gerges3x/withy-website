const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const lerp = (a, b, t) => a + (b - a) * t;

const SPRITE_META = {
  idle:     { src: '/img/art/snowman/idle.png',     cx: 138.5, bot: 337 },
  wave:     { src: '/img/art/snowman/wave.png',     cx: 199.0, bot: 327 },
  happy:    { src: '/img/art/snowman/happy.png',    cx: 141.5, bot: 321 },
  music:    { src: '/img/art/snowman/music.png',    cx: 200.0, bot: 294 },
  break:    { src: '/img/art/snowman/break.png',    cx: 95.5,  bot: 282 },
  water:    { src: '/img/art/snowman/water.png',    cx: 106.0, bot: 286 },
  thinking: { src: '/img/art/snowman/thinking.png', cx: 94.5,  bot: 337 },
  sleep:    { src: '/img/art/snowman/sleep.png',    cx: 188.0, bot: 309 },
  alert:    { src: '/img/art/snowman/alert.png',    cx: 129.5, bot: 275 },
  privacy:  { src: '/img/art/snowman/privacy.png',  cx: 135.0, bot: 285 },
  color:    { src: '/img/art/snowman/color.png',    cx: 102.0, bot: 289 },
};

const spriteCache = new Map();

function getSprite(name, onLoad) {
  const key = SPRITE_META[name] ? name : 'idle';
  let entry = spriteCache.get(key);
  if (!entry) {
    const meta = SPRITE_META[key];
    const img = new Image();
    entry = { img, loaded: false, cx: meta.cx, bot: meta.bot };
    img.onload = () => {
      entry.loaded = true;
      onLoad?.();
    };
    img.src = meta.src;
    spriteCache.set(key, entry);
  }
  return entry;
}

function drawSnowmanFrame(ctx, width, height, state) {
  ctx.clearRect(0, 0, width, height);

  const scale = Math.min(width / 260, height / 365);
  const baseX = width * 0.5;
  const baseY = height * 0.92;

  // Soft ground shadow
  const hopFrac = clamp(state.hop / 0.35, 0, 1);
  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.scale(scale, scale);
  ctx.globalAlpha = 0.28 * (1 - 0.55 * hopFrac);
  ctx.fillStyle = '#0e1726';
  ctx.beginPath();
  ctx.ellipse(0, 4, 72 * state.scaleX * (1 - 0.2 * hopFrac), 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const drawSpriteLayer = (spriteName, alpha) => {
    if (alpha <= 0.01) return;
    const sp = getSprite(spriteName, state.redraw);
    if (!sp.loaded) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(baseX + state.shiftX, baseY - state.hop * 42 * scale);
    ctx.rotate(state.tilt);
    ctx.transform(1, 0, -state.lean * 0.16, 1, 0, 0);
    ctx.scale(state.scaleX * scale, state.scaleY * scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sp.img, -sp.cx, -sp.bot);
    ctx.restore();
  };

  if (state.fade < 1 && state.prevSprite !== state.currSprite) {
    drawSpriteLayer(state.prevSprite, 1 - state.fade);
    drawSpriteLayer(state.currSprite, state.fade);
  } else {
    drawSpriteLayer(state.currSprite, 1);
  }
}

export function i() {
  const canvases = [...document.querySelectorAll('[data-snowman-canvas]')];
  if (!canvases.length) return () => {};

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const abortCtrl = new AbortController();
  const { signal } = abortCtrl;
  const cleanups = [];

  const pointer = {
    x: window.innerWidth * 0.5,
    y: window.innerHeight * 0.4,
    lastMove: 0,
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.lastMove = performance.now();
    },
    { passive: true, signal }
  );

  // Preload core sprites early
  Object.keys(SPRITE_META).forEach((k) => getSprite(k));

  for (const canvas of canvases) {
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    const role = canvas.dataset.snowmanCanvas || 'hero';
    const sequence =
      role === 'hero'
        ? ['wave', 'idle', 'happy', 'wave', 'idle']
        : role === 'companion'
          ? ['wave', 'idle', 'music', 'happy', 'break', 'water', 'thinking', 'idle']
          : ['wave', 'idle'];

    let w = 0;
    let h = 0;
    let visible = false;
    let rafId = 0;
    let seqIdx = 0;
    let mode = sequence[0];
    let modeTimer = 0;
    let lastTime = performance.now();

    const state = {
      currSprite: mode,
      prevSprite: mode,
      fade: 1,
      hop: 0,
      lean: 0,
      tilt: 0,
      shiftX: 0,
      scaleX: 1,
      scaleY: 1,
      redraw: () => drawSnowmanFrame(ctx, w, h, state),
    };

    const setMode = (nextMode) => {
      if (nextMode !== state.currSprite) {
        state.prevSprite = state.currSprite;
        state.currSprite = nextMode;
        state.fade = 0;
      }
      mode = nextMode;
      modeTimer = 0;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = rect.width || Number(canvas.getAttribute('width')) || 140;
      h = rect.height || Number(canvas.getAttribute('height')) || 160;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSnowmanFrame(ctx, w, h, state);
    };

    // Ensure first sprite redraws once loaded
    getSprite(state.currSprite, () => {
      if (w > 0 && h > 0) drawSnowmanFrame(ctx, w, h, state);
    });

    const tick = (now) => {
      rafId = 0;
      if (!visible || document.hidden) return;

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const t = now / 1000;

      modeTimer += dt;
      const duration = mode === 'music' ? 3.8 : mode === 'happy' ? 2.0 : 3.2;
      if (modeTimer >= duration) {
        seqIdx = (seqIdx + 1) % sequence.length;
        setMode(sequence[seqIdx]);
      }

      if (state.fade < 1) {
        state.fade = Math.min(1, state.fade + dt * 6);
      }

      // Pointer tracking tilt & lean
      const trackingPointer = now - pointer.lastMove < 3500;
      let targetLookX = Math.sin(t * 0.8) * 0.1;
      if (trackingPointer) {
        const rect = canvas.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        targetLookX = clamp((pointer.x - cx) / Math.max(180, window.innerWidth * 0.28), -1, 1);
      }

      // Expressive animations per pose
      let targetHop = 0;
      let targetLean = targetLookX * 0.22;
      let targetTilt = targetLookX * 0.045 + Math.sin(t * 1.4) * 0.015;
      let targetShiftX = targetLookX * 3.5;

      if (mode === 'happy') {
        const p = clamp(modeTimer / 1.0, 0, 1);
        targetHop = p < 0.7 ? Math.sin((p / 0.7) * Math.PI) * 0.24 : 0;
      } else if (mode === 'music') {
        const beat = Math.sin(t * 6.0);
        targetHop = Math.abs(beat) * 0.08;
        targetLean = beat * 0.16;
        targetTilt = beat * 0.045;
      } else if (mode === 'wave') {
        targetTilt += Math.sin(t * 3.2) * 0.02;
      } else if (mode === 'sleep') {
        targetTilt = 0.03 + Math.sin(t * 1.1) * 0.015;
      }

      const smooth = Math.min(1, dt * 8);
      state.hop = lerp(state.hop, targetHop, smooth);
      state.lean = lerp(state.lean, targetLean, smooth);
      state.tilt = lerp(state.tilt, targetTilt, smooth);
      state.shiftX = lerp(state.shiftX, targetShiftX, smooth);

      const breathe = Math.sin(t * 2.4) * 0.016;
      state.scaleY = 1 + breathe + state.hop * 0.18;
      state.scaleX = 1 - breathe * 0.7 - state.hop * 0.12;

      drawSnowmanFrame(ctx, w, h, state);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    canvas.addEventListener(
      'click',
      () => {
        setMode('happy');
      },
      { signal }
    );

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) {
          resize();
          if (!reducedMotion && !rafId) {
            lastTime = performance.now();
            rafId = requestAnimationFrame(tick);
          }
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.08 }
    );

    observer.observe(canvas);
    cleanups.push(() => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    });
  }

  document.querySelectorAll('[data-snowman-peek]').forEach((el) => {
    const obs = new IntersectionObserver(
      ([entry]) => {
        el.classList.toggle('is-peeking', entry.isIntersecting);
      },
      { threshold: 0.2 }
    );
    obs.observe(el.parentElement || el);
    cleanups.push(() => obs.disconnect());
  });

  return () => {
    abortCtrl.abort();
    cleanups.forEach((fn) => fn());
  };
}
