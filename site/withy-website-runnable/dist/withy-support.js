/* The support form (/en/contact/) and the optional "Get Withy offers" sign-up (above the footer). */
(() => {
  'use strict';
  const C = window.WITHY_CONFIG || { api: '/api', supportEmail: '' };
  const post = async (path, body) => {
    const r = await fetch(`${C.api}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
  };
  const okEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

  document.querySelectorAll('[data-support-email]').forEach((a) => {
    if (C.supportEmail) { a.textContent = C.supportEmail; a.href = `mailto:${C.supportEmail}`; }
  });

  // Pricing cards: visitors in Egypt see their price in pounds (InstaPay). The country comes from their own choice at
  // checkout, or from the server (Cloudflare knows it from the connection).
  const cards = document.querySelectorAll('[data-price], [data-price-inline]');
  if (cards.length && C.products) {
    const toEgp = () => {
      cards.forEach((el) => {
        if (!el.dataset.price) return;
        const p = C.products[el.dataset.price];
        if (!p || !p.egp) return;
        el.querySelector('.cur').textContent = 'EGP ';
        el.querySelector('.amt').textContent = String(p.egp);
      });
      document.querySelectorAll('[data-price-inline]').forEach((el) => { const p = C.products[el.dataset.priceInline]; if (p && p.egp) el.textContent = `EGP ${p.egp}`; });
      document.querySelectorAll('[data-was]').forEach((el) => { const p = C.products[el.dataset.was]; if (p && p.egpWas) el.textContent = `EGP ${p.egpWas}`; });
      const note = document.querySelector('[data-egp-note]'); if (note) note.hidden = false;
    };
    let mine = '';
    try { mine = localStorage.getItem('withy-country') || ''; } catch (_) {}
    if (mine === 'EG') toEgp();
    else if (!mine) fetch(`${C.api}/geo`).then((r) => r.json()).then((j) => { if (j.country === 'EG') toEgp(); }).catch(() => {});
  }

  const sp = document.querySelector('[data-support]');
  if (sp) {
    const err = sp.querySelector('[data-sp-error]'), ok = sp.querySelector('[data-sp-ok]'), btn = sp.querySelector('button[type=submit]');
    const want = new URLSearchParams(location.search).get('order');
    if (want) sp.elements.order.value = want.slice(0, 20);
    sp.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = (n) => (sp.elements[n]?.value || '').trim();
      const fail = (t, n) => { err.textContent = t; err.hidden = false; if (n) sp.elements[n].focus(); };
      err.hidden = true;
      if (!v('name')) return fail('Please write your name.', 'name');
      if (!okEmail(v('email'))) return fail('Please check your email address, so we can answer you.', 'email');
      if (v('message').length < 3) return fail('Please write your message.', 'message');
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        await post('support', { name: v('name'), email: v('email'), topic: v('topic'), order: v('order'), message: v('message'), website: v('website') });
        ok.hidden = false; btn.hidden = true; sp.elements.message.value = '';
      } catch (x) {
        fail(/rate/.test(String(x)) ? 'Too many messages. Please wait a little.' : `We couldn't send it. Please email ${C.supportEmail || 'us'} instead.`);
      } finally { btn.disabled = false; btn.textContent = 'Send message'; }
    });
  }

  document.querySelectorAll('[data-subscribe]').forEach((f) => {
    const msg = f.querySelector('[data-join-msg]'), btn = f.querySelector('button');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = f.elements.email.value.trim();
      if (!okEmail(email)) { msg.textContent = 'Please check your email.'; f.elements.email.focus(); return; }
      let country = '';
      try { country = localStorage.getItem('withy-country') || ''; } catch (_) {}
      btn.disabled = true;
      try {
        await post('subscribe', { email, country, source: 'site', website: f.elements.website.value });
        f.classList.add('done'); msg.textContent = "You're in. Watch your inbox for offers ✨"; f.elements.email.value = '';
      } catch (_) { msg.textContent = 'Something went wrong. Please try again.'; }
      finally { btn.disabled = false; }
    });
  });
})();
