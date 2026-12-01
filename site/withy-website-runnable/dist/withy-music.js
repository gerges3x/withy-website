/* Christmas music: "Jingle Bells (Calm)" by Kevin MacLeod (incompetech.com), CC BY 4.0 (credited on /en/credits/).
 * On by default: it starts with the visitor's first click, tap or key (browsers do not let sound start
 * before that). The round button in the corner turns it off, and that choice is remembered.
 */
(() => {
  'use strict';
  if (window.__withyMusic) return;
  window.__withyMusic = true;

  const SRC = '/audio/jingle-bells-calm.mp3';
  const VOLUME = 0.35;
  const KEY = 'withy-music', POS = 'withy-music-at';
  const get = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

  let audio = null, playing = false, fade = null;
  function el() {
    if (audio) return audio;
    audio = new Audio();
    audio.src = SRC; audio.loop = true; audio.preload = 'auto'; audio.volume = 0;
    const at = parseFloat(get(POS)); // carry on from where the last page stopped
    if (at > 0) audio.addEventListener('loadedmetadata', () => { if (at < audio.duration) audio.currentTime = at; }, { once: true });
    return audio;
  }
  function ramp(to, ms, then) {
    clearInterval(fade);
    const a = audio, from = a.volume, t0 = performance.now();
    fade = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k === 1) { clearInterval(fade); then && then(); }
    }, 30);
  }
  async function play() {
    const a = el();
    try { await a.play(); } catch (_) { return false; }
    ramp(VOLUME, 1500);
    return true;
  }
  function pause() { if (audio) ramp(0, 500, () => { if (!playing) audio.pause(); }); }
  addEventListener('pagehide', () => { if (audio && playing) set(POS, String(audio.currentTime)); });

  /* ───── the button ───── */
  const css = document.createElement('style');
  css.textContent = `
.wm{position:fixed;right:18px;bottom:18px;z-index:60;display:flex;align-items:center;gap:10px;flex-direction:row-reverse;font:500 14px/1.2 inherit}
.wm-btn{width:50px;height:50px;border-radius:50%;border:1.5px solid #E8BD72;background:#2A0D16;color:#F7E2B5;display:grid;place-items:center;cursor:pointer;
  box-shadow:0 8px 24px #0006;transition:transform .2s,box-shadow .3s,background .2s;padding:0}
.wm-btn:hover{transform:translateY(-2px);background:#3a1220}
.wm-btn:focus-visible{outline:2px solid #F7E2B5;outline-offset:3px}
.wm-btn svg{width:22px;height:22px}
.wm-bars{display:none;gap:3px;align-items:flex-end;height:18px}
.wm-bars i{width:3px;border-radius:2px;background:#E8BD72;animation:wm-b 1s ease-in-out infinite}
.wm-bars i:nth-child(2){animation-delay:-.4s}.wm-bars i:nth-child(3){animation-delay:-.7s}.wm-bars i:nth-child(4){animation-delay:-.2s}
@keyframes wm-b{0%,100%{height:5px}50%{height:18px}}
.wm.on .wm-note{display:none}.wm.on .wm-bars{display:flex}
.wm.on .wm-btn{box-shadow:0 8px 24px #0006,0 0 0 6px #E8BD7222}
.wm-tip{background:#FFF7F0;color:#2A0D16;padding:8px 14px;border-radius:999px;box-shadow:0 6px 18px #0005;white-space:nowrap;
  opacity:0;transform:translateX(8px);pointer-events:none;transition:opacity .25s,transform .25s}
.wm:hover .wm-tip,.wm.hint .wm-tip{opacity:1;transform:none}
@media (max-width:600px){.wm{right:12px;bottom:12px}.wm-btn{width:44px;height:44px}.wm:hover .wm-tip{opacity:0}.wm.hint .wm-tip{opacity:1}}
@media (prefers-reduced-motion:reduce){.wm-bars i{animation:none;height:12px}}`;
  document.head.appendChild(css);

  const box = document.createElement('div');
  box.className = 'wm';
  box.innerHTML = `<button class="wm-btn" type="button" aria-pressed="false" aria-label="Play Christmas music">
<svg class="wm-note" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 17.5a3 3 0 1 1-2-2.83V5.2a1 1 0 0 1 .76-.97l10-2.5A1 1 0 0 1 19 2.7v12.8a3 3 0 1 1-2-2.83V7.03l-8 2v8.47Z"/></svg>
<span class="wm-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span></button><span class="wm-tip" aria-hidden="true">Christmas music</span>`;
  const btn = box.querySelector('.wm-btn'), tip = box.querySelector('.wm-tip');

  function show(on) {
    box.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Pause Christmas music' : 'Play Christmas music');
    tip.textContent = on ? 'Music on · tap to pause' : 'Christmas music';
  }

  // Music is on by default. Browsers only allow sound after the visitor touches the page,
  // so until then it is "armed" and starts with the first click, tap or key anywhere.
  let armed = false;
  const GESTURES = ['pointerdown', 'keydown', 'touchend'];
  function arm() {
    if (armed) return; armed = true;
    show(false); tip.textContent = 'Music starts when you tap';
    GESTURES.forEach((k) => addEventListener(k, go, true));
  }
  function disarm() { armed = false; GESTURES.forEach((k) => removeEventListener(k, go, true)); }
  async function go(e) {
    if (e && box.contains(e.target)) return; // the button handles itself
    if (!playing) return disarm();
    if (await play()) { disarm(); show(true); }
  }
  async function start() {
    playing = true;
    if (await play()) { disarm(); show(true); } else arm();
  }

  btn.addEventListener('click', async () => {
    box.classList.remove('hint');
    if (armed || !playing) { set(KEY, 'on'); await start(); return; } // armed: the click starts it
    playing = false; set(KEY, 'off'); show(false); pause();
  });

  document.addEventListener('visibilitychange', () => { // quiet while the tab is in the background
    if (!audio || !playing) return;
    if (document.hidden) { clearInterval(fade); audio.pause(); } else play();
  });

  const mount = () => {
    document.body.appendChild(box);
    if (get(KEY) !== 'off') start(); // on unless the visitor turned it off before
    if (get(KEY) === null) { // first visit: say once what the button is
      setTimeout(() => { box.classList.add('hint'); setTimeout(() => box.classList.remove('hint'), 4500); }, 2500);
    }
  };
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
})();
