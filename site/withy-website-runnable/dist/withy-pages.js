/* Two small pages:
 *  /en/thanks/   the order page: waits for the payment, shows the serial and the Windows/Mac downloads.
 *  /en/updates/  What's new: every product's release notes, from the shop server.
 */
(() => {
  'use strict';
  const C = window.WITHY_CONFIG || { api: '/api' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* ───── the order page (/en/thanks/?order=<id>&t=<token>): serial + downloads ───── */
  const ord = document.querySelector('[data-ord]');
  if (ord) {
    const $ = (s) => ord.querySelector(s);
    const q = new URLSearchParams(location.search), id = q.get('order') || '', tok = q.get('t') || '';
    const show = (w) => ['loading', 'main', 'problem'].forEach((x) => { $(`[data-ord-${x}]`).hidden = x !== w; });
    let tries = 0, last = '', timer = 0;
    const problem = (title, text, acts) => {
      $('[data-ord-ptitle]').textContent = title; $('[data-ord-ptext]').textContent = text;
      $('[data-ord-pacts]').innerHTML = acts.map(([href, label, main]) => `<a class="btn ${main ? 'btn-primary' : 'btn-secondary'}" href="${esc(href)}">${esc(label)}</a>`).join('');
      show('problem');
    };
    const contact = ['/en/contact/', 'Contact support', false];
    function progress(step) { ord.querySelectorAll('[data-ord-progress] li').forEach((li, i) => { li.classList.toggle('done', i < step); li.classList.toggle('now', i === step); }); }

    function render(j) {
      if (j.status === 'awaiting') { // card: the bank is still answering
        show('loading'); progress(tries > 2 ? 1 : 0);
        if (++tries > 60) return problem('Still waiting for the bank', 'This is taking longer than usual. If you were charged, your serial reaches your email as soon as the bank confirms. You can also refresh this page in a minute.', [[location.href, 'Refresh', true], contact]);
        timer = setTimeout(load, 2000); return;
      }
      if (j.status === 'failed') return problem('The payment didn’t go through', 'Your card was not charged. You can try again, with the same card or another one.', [[`/en/checkout/?product=${encodeURIComponent(j.product)}`, 'Try again', true], contact]);
      if (j.status === 'rejected') return problem('We couldn’t confirm your transfer', (j.reason ? `${j.reason}. ` : '') + 'Reply to our email with a clearer screenshot or the transfer reference, and we will sort it out quickly.', [contact, ['/en/', 'Back to Withy', false]]);
      if (j.status !== 'paid' && j.status !== 'pending') return problem('We couldn’t find this order', 'Please use the link from your email, or write to us with your order number.', [contact]);

      const paid = j.status === 'paid' && j.key;
      $('[data-ord-icon]').src = `/img/icons/${j.icon || 'christmas-edition'}.png`;
      $('[data-ord-chip]').textContent = `Order ${j.id}` + (paid ? ' · Paid' : j.method === 'instapay' ? ' · Checking your transfer' : '');
      $('[data-ord-title]').textContent = paid ? `Thank you${j.name ? `, ${j.name}` : ''}!` : 'We got your receipt';
      $('[data-ord-sub]').innerHTML = paid ? `<b>${esc(j.title)}</b> is yours. Here is your serial and your download.` : `<b>${esc(j.title)}</b> · we’re checking your InstaPay transfer now.`;
      $('[data-ord-hours]').textContent = j.hours || 'a few hours';
      const wasWaiting = !$('[data-ord-keywait]').hidden;
      $('[data-ord-key]').hidden = !paid; $('[data-ord-keywait]').hidden = !!paid;
      if (paid) {
        $('[data-ord-keytext]').textContent = j.key;
        if (wasWaiting && last === 'pending') { $('[data-ord-key]').classList.add('ord-reveal'); $('[data-ord-title]').textContent = 'Your transfer is confirmed!'; }
      }
      const d = j.downloads || {}, win = $('[data-ord-win]'), mac = $('[data-ord-mac]');
      win.href = d.win || '#'; win.classList.toggle('off', !d.win);
      mac.href = d.mac || '#'; mac.classList.toggle('off', !d.mac);
      $('[data-ord-mac-sub]').textContent = d.mac ? 'macOS' : 'Coming soon';
      $('[data-ord-fine]').innerHTML = `We ${paid ? 'emailed your serial and download link' : 'will email your serial'} to <b>${esc(j.email)}</b>. Keep this page’s link: it always shows your order.`;
      show('main');
      last = j.status;
      if (!paid) timer = setTimeout(load, 15000); // InstaPay: the serial appears by itself once the transfer is approved
    }
    async function load() {
      clearTimeout(timer);
      try {
        const r = await fetch(`${C.api}/order?id=${encodeURIComponent(id)}&t=${encodeURIComponent(tok)}`, { cache: 'no-store' });
        const j = await r.json();
        if (!j.ok) return problem('This link doesn’t open an order', 'Please use the link from your email, or write to us with your order number.', [contact]);
        render(j);
      } catch (_) { timer = setTimeout(load, 4000); }
    }
    $('[data-ord-copy]').addEventListener('click', async (e) => {
      const b = e.currentTarget, k = $('[data-ord-keytext]').textContent;
      try { await navigator.clipboard.writeText(k); } catch (_) { const r = document.createRange(); r.selectNodeContents($('[data-ord-keytext]')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      b.textContent = 'Copied ✓'; b.classList.add('ok'); setTimeout(() => { b.textContent = 'Copy serial'; b.classList.remove('ok'); }, 1800);
    });
    ord.querySelectorAll('[data-ord-win],[data-ord-mac]').forEach((a) => a.addEventListener('click', (e) => {
      if (a.classList.contains('off')) { e.preventDefault(); return; }
      const t = $('[data-ord-toast]'); t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 5000);
    }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden && last === 'pending') load(); });
    if (id && tok) load(); else problem('We couldn’t find this order', 'Please use the link from your email, or write to us with your order number.', [contact]);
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
