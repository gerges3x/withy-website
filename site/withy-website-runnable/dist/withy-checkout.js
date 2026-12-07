/* Withy checkout: pick a product and your country; Egypt can pay with InstaPay (send, then upload the receipt),
 * everyone can pay by card through Paymob. After paying, the buyer lands on their order page (/en/thanks/).
 */
(() => {
  'use strict';
  const C = window.WITHY_CONFIG;
  const root = document.querySelector('[data-co]');
  if (!C || !root) return;
  const $ = (s) => root.querySelector(s);
  const form = $('[data-co-form]'), pay = $('[data-co-instapay]'), done = $('[data-co-done]');
  const countrySel = $('[data-co-country]'), methodsWrap = $('[data-co-methods-wrap]'), methodsBox = $('[data-co-methods]');
  const errBox = $('[data-co-error]'), goBtn = $('[data-co-go]');
  const state = { product: 'christmas-edition', country: '', method: '' };
  const card = { ready: false, usd: false }; // from the server (/api/card/status)

  /* ───── countries (names from the browser, Egypt first) ───── */
  const CODES = 'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');
  let names;
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (_) { names = { of: (c) => c }; }
  const list = CODES.map((c) => [c, names.of(c) || c]).sort((a, b) => a[1].localeCompare(b[1]));
  const opt = (c, n) => { const o = document.createElement('option'); o.value = c; o.textContent = n; return o; };
  countrySel.appendChild(opt('EG', names.of('EG') || 'Egypt'));
  const sep = document.createElement('option'); sep.disabled = true; sep.textContent = '──────────'; countrySel.appendChild(sep);
  list.forEach(([c, n]) => { if (c !== 'EG') countrySel.appendChild(opt(c, n)); });
  // a good guess, which the buyer can change
  const guess = (() => {
    try { if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Africa/Cairo') return 'EG'; } catch (_) {}
    const m = /-([A-Z]{2})$/.exec(navigator.language || '');
    return m && CODES.includes(m[1]) ? m[1] : '';
  })();
  const saved = (() => { try { return localStorage.getItem('withy-country') || ''; } catch (_) { return ''; } })();
  state.country = saved || guess;
  countrySel.value = state.country;

  /* ───── money ───── */
  const egypt = () => state.country === 'EG';
  const useEgp = () => egypt() || (state.method === 'card' && card.ready && !card.usd); // card abroad is in USD when the shop has a USD account
  const fmt = (v, egp) => (egp ? `EGP ${Math.round(v).toLocaleString('en-US')}` : `$${v.toFixed(2)}`);
  function summary() {
    const p = C.products[state.product], egp = useEgp();
    const now = egp ? p.egp : p.usd, was = egp ? p.egpWas : p.usdWas;
    $('[data-sum-name]').textContent = p.title;
    $('[data-sum-regular]').textContent = fmt(was || now, egp);
    $('[data-sum-disc-row]').hidden = !was;
    if (was) $('[data-sum-disc]').textContent = `-${fmt(was - now, egp)}`;
    $('[data-sum-total]').textContent = fmt(now, egp);
    root.querySelectorAll('[data-co-product]').forEach((b) => {
      const q = C.products[b.dataset.coProduct], on = b.dataset.coProduct === state.product;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
      const pr = b.querySelector('b');
      if (pr) pr.innerHTML = ((egp ? q.egpWas : q.usdWas) ? `<s>${fmt(egp ? q.egpWas : q.usdWas, egp)}</s> ` : '') + fmt(egp ? q.egp : q.usd, egp);
    });
  }

  /* ───── payment methods for the chosen country ───── */
  const ICON_CARD = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20M6 15h4"/></svg>';
  function methods() {
    const m = [];
    if (egypt()) m.push({ id: 'instapay', title: 'InstaPay', sub: 'Pay in EGP from any Egyptian bank app', logo: '<img class="co-ip-logo" src="/img/pay/instapay-logo.png" alt="" width="54" height="35">', ready: !!C.instapay.ready });
    m.push({ id: 'card', title: 'Card', sub: egypt() ? 'Visa, Mastercard or Meeza · in EGP · by Paymob' : card.usd ? 'Visa or Mastercard · in USD · by Paymob' : 'Visa or Mastercard · charged in EGP · by Paymob', logo: ICON_CARD, ready: card.ready });
    return m;
  }
  function renderMethods() {
    const m = methods();
    methodsWrap.hidden = !state.country;
    if (!m.find((x) => x.id === state.method)) state.method = (m.find((x) => x.ready) || m[0]).id;
    methodsBox.innerHTML = m.map((x) => `<button type="button" class="co-method${x.id === state.method ? ' active' : ''}" data-method="${x.id}" aria-pressed="${x.id === state.method}">
      <span class="co-method-logo">${x.logo}</span><span class="co-method-txt"><b>${x.title}${x.ready ? '' : ' <em class="co-soon">Opens soon</em>'}</b><small>${x.sub}</small></span></button>`).join('');
    const ready = !!m.find((x) => x.id === state.method && x.ready);
    goBtn.disabled = !ready;
    goBtn.textContent = !ready ? 'Opens very soon' : state.method === 'instapay' ? 'Continue to InstaPay' : 'Continue to payment';
    $('[data-co-soon]').hidden = ready;
    summary();
  }
  methodsBox.addEventListener('click', (e) => { const b = e.target.closest('[data-method]'); if (b) { state.method = b.dataset.method; renderMethods(); } });
  countrySel.addEventListener('change', () => {
    state.country = countrySel.value; state.method = '';
    try { localStorage.setItem('withy-country', state.country); } catch (_) {}
    renderMethods();
  });
  root.querySelectorAll('[data-co-product]').forEach((b) => b.addEventListener('click', () => { state.product = b.dataset.coProduct; summary(); }));
  const want = new URLSearchParams(location.search).get('product');
  if (want && C.products[want]) state.product = want;

  /* ───── continue ───── */
  const err = (t) => { errBox.textContent = t || ''; errBox.hidden = !t; };
  const val = (n) => (form.elements[n]?.value || '').trim();
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state.country) { err('Choose your country first.'); countrySel.focus(); return; }
    if (!val('name')) { err('Please write your name.'); form.elements.name.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('email'))) { err('Please check your email address. Your key goes there.'); form.elements.email.focus(); return; }
    err('');
    if (form.elements.offers?.checked) { // optional: never needed to buy
      fetch(`${C.api}/subscribe`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: val('email'), name: val('name'), country: state.country, source: 'checkout' }) }).catch(() => {});
    }
    if (state.method === 'instapay') return openInstapay();
    payByCard();
  });

  /* ───── card: the server makes the order, then we go to Paymob's secure page ───── */
  async function payByCard() {
    if (!card.ready) { err(egypt() ? 'Card payment opens very soon. You can pay with InstaPay now.' : 'Card payment opens very soon. Please check back in a few days.'); return; }
    goBtn.disabled = true; goBtn.innerHTML = '<span class="co-busy" aria-hidden="true"></span> Opening the secure payment page…';
    try {
      const r = await fetch(`${C.api}/card/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        product: state.product, country: state.country, name: val('name'), email: val('email'), offers: form.elements.offers?.checked ? 'yes' : '', website: form.elements.website?.value || '' }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok || !j.url) throw new Error(j.error || `HTTP ${r.status}`);
      location.href = j.url;
    } catch (x) {
      err(/rate/.test(String(x)) ? 'Too many tries. Please wait a little and try again.' : `${x.message}. If it keeps happening, email ${C.supportEmail}.`);
      goBtn.disabled = false; renderMethods();
    }
  }

  /* ───── InstaPay: send, then upload the receipt ───── */
  function openInstapay() {
    const p = C.products[state.product], I = C.instapay;
    $('[data-ip-amount]').textContent = fmt(p.egp, true);
    $('[data-ip-address]').textContent = I.address;
    $('[data-ip-link]').href = I.link;
    $('[data-ip-qr]').src = I.qr;
    $('[data-ip-product]').textContent = p.title;
    form.hidden = true; pay.hidden = false; done.hidden = true;
    pay.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('[data-ip-back]').addEventListener('click', () => { pay.hidden = true; form.hidden = false; });
  $('[data-ip-copy]').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(C.instapay.address); e.currentTarget.textContent = 'Copied'; setTimeout(() => (e.currentTarget.textContent = 'Copy'), 1500); } catch (_) {}
  });
  const file = $('[data-ip-file]'), drop = $('[data-ip-drop]'), prev = $('[data-ip-preview]'), ipErr = $('[data-ip-error]');
  const MAX = 8 * 1024 * 1024;
  let picked = null;
  function pick(f) {
    ipErr.hidden = true;
    if (!f) return;
    if (!/^image\/|^application\/pdf$/.test(f.type)) { ipErr.textContent = 'Please upload a photo or screenshot of the transfer (or a PDF).'; ipErr.hidden = false; return; }
    if (f.size > MAX) { ipErr.textContent = 'That file is over 8 MB. A screenshot is enough.'; ipErr.hidden = false; return; }
    picked = f;
    drop.classList.add('has-file');
    prev.innerHTML = '';
    if (f.type.startsWith('image/')) { const im = document.createElement('img'); im.src = URL.createObjectURL(f); im.alt = 'Your receipt'; prev.appendChild(im); }
    const nm = document.createElement('span'); nm.textContent = f.name; prev.appendChild(nm);
  }
  file.addEventListener('change', () => pick(file.files[0]));
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => pick(e.dataTransfer.files[0]));

  $('[data-ip-send]').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (!picked) { ipErr.textContent = 'Add a screenshot of the transfer first.'; ipErr.hidden = false; return; }
    const fd = new FormData();
    fd.append('product', state.product); fd.append('country', state.country);
    fd.append('name', val('name')); fd.append('email', val('email'));
    fd.append('ref', ($('[data-ip-ref]').value || '').trim());
    fd.append('offers', form.elements.offers?.checked ? 'yes' : '');
    fd.append('website', form.elements.website?.value || ''); // honeypot: people leave it empty
    fd.append('receipt', picked, picked.name);
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const r = await fetch(`${C.api}/instapay`, { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      if (j.page) { location.href = j.page; return; } // the order page: download now, serial after the check
      $('[data-done-email]').textContent = val('email');
      $('[data-done-order]').textContent = j.order;
      $('[data-done-hours]').textContent = C.instapay.hours;
      pay.hidden = true; done.hidden = false;
      done.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (x) {
      ipErr.textContent = /rate/.test(String(x)) ? 'Too many tries. Please wait a little and try again.'
        : `We couldn't send it (${x.message}). Please try again, or email ${C.supportEmail}.`;
      ipErr.hidden = false;
    } finally { btn.disabled = false; btn.textContent = 'Send receipt'; }
  });

  renderMethods();
  fetch(`${C.api}/card/status`).then((r) => r.json()).then((j) => { card.ready = !!j.card; card.usd = !!j.usd; renderMethods(); }).catch(() => {});

  // The server knows the country from the connection (Cloudflare). It wins over the guess, never over the buyer's own choice.
  if (!saved) {
    fetch(`${C.api}/geo`).then((r) => r.json()).then((j) => {
      const c = String(j.country || '').toUpperCase();
      if (!CODES.includes(c) || countrySel.dataset.touched || c === state.country) return;
      state.country = c; countrySel.value = c; state.method = ''; renderMethods();
    }).catch(() => {});
  }
  countrySel.addEventListener('change', () => { countrySel.dataset.touched = '1'; });
})();
