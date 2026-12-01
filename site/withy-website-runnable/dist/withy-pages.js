/* Two small pages:
 *  /en/thanks/   after a card payment: waits for the key, shows it, and starts the download by itself.
 *  /en/updates/  What's new: every product's release notes, from the shop server.
 */
(() => {
  'use strict';
  const C = window.WITHY_CONFIG || { api: '/api' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* ───── thank you ───── */
  const thx = document.querySelector('[data-thx]');
  if (thx) {
    const $ = (s) => thx.querySelector(s);
    const show = (which) => ['wait', 'ready', 'late'].forEach((w) => { $(`[data-thx-${w}]`).hidden = w !== which; });
    const q = new URLSearchParams(location.search), checkout = q.get('checkout_id') || q.get('checkout') || '';
    let tries = 0;
    const done = (o) => {
      $('[data-thx-title]').textContent = o.title;
      $('[data-thx-key]').textContent = o.key;
      $('[data-thx-email]').textContent = o.email;
      $('[data-thx-order]').textContent = o.order;
      const dl = $('[data-thx-dl]');
      dl.href = o.downloadUrl;
      show('ready');
      // start the download once (not again on a refresh)
      const flag = `withy-dl-${o.order}`;
      let started = false;
      try { started = sessionStorage.getItem(flag) === '1'; sessionStorage.setItem(flag, '1'); } catch (_) {}
      if (!started) setTimeout(() => { const f = document.createElement('iframe'); f.hidden = true; f.src = o.downloadUrl; document.body.appendChild(f); }, 1200);
      else $('[data-thx-auto]').textContent = 'Press Download to get it again.';
    };
    const poll = async () => {
      tries++;
      try {
        const r = await fetch(`${C.api}/thanks?checkout=${encodeURIComponent(checkout)}`);
        const j = await r.json();
        if (j.status === 'paid') return done(j);
      } catch (_) {}
      if (tries < 30) setTimeout(poll, 2000); else show('late'); // about a minute
    };
    $('[data-thx-copy]').addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText($('[data-thx-key]').textContent); e.currentTarget.textContent = 'Copied ✓'; } catch (_) {}
    });
    if (checkout) { show('wait'); poll(); } else show('late');
  }

  /* ───── review ───── */
  const rv = document.querySelector('[data-review]');
  if (rv) {
    const order = (new URLSearchParams(location.search).get('order') || '').slice(0, 20);
    const err = rv.querySelector('[data-rv-error]');
    rv.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(rv), stars = +f.get('stars') || 5;
      const body = { name: String(f.get('name') || '').trim(), email: String(f.get('email') || '').trim(), message: String(f.get('message') || '').trim(),
        order, topic: `Review ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`, website: f.get('website') || '' };
      err.hidden = true;
      if (!body.name || !/^\S+@\S+\.\S+$/.test(body.email) || body.message.length < 3) { err.textContent = 'Please write a few words, your name and your email.'; err.hidden = false; return; }
      const btn = rv.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Sending…';
      try {
        const r = await fetch(`${C.api}/support`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-withy': '1' }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error();
        rv.querySelector('[data-rv-form]').hidden = true; rv.querySelector('[data-rv-done]').hidden = false;
      } catch (_) { err.textContent = 'Couldn’t send it. Please try again in a moment.'; err.hidden = false; btn.disabled = false; btn.textContent = 'Send my review'; }
    });
  }

  /* ───── what's new ───── */
  const news = document.querySelector('[data-news]');
  if (news) {
    const ORDER = ['christmas-edition', 'bundle', 'companion'];
    fetch(`${C.api}/releases`).then((r) => r.json()).then((j) => {
      const P = j.products || {};
      news.innerHTML = ORDER.filter((k) => P[k]).map((k) => {
        const p = P[k], rel = p.releases || [];
        return `<section class="news-prod" id="${k}"><h2>${esc(p.title)}</h2>` + (rel.length
          ? rel.map((r, i) => `<article class="news-rel${i ? '' : ' is-latest'}"><div class="news-ver"><b>Version ${esc(r.version)}</b>${i ? '' : '<span>Latest</span>'}<time>${esc(r.date)}</time></div><ul>${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></article>`).join('')
          : '<p class="news-empty">The first release is on its way.</p>') + '</section>';
      }).join('');
      if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
    }).catch(() => { news.innerHTML = '<p class="news-empty">Couldn’t load the release notes. Please try again later.</p>'; });
  }
})();
