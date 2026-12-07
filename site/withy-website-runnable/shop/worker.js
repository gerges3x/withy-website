// Withy shop server: one Cloudflare Worker that serves the website (../dist) and the shop.
//
// Public
//   POST /api/instapay      form: product, country, name, email, ref, offers, receipt(file)  -> {ok, order}
//   POST /api/support       json: name, email, order, topic, message                         -> {ok}
//   GET  /api/geo           the visitor's country (Cloudflare knows it from the connection)
//   POST /api/subscribe     json: email, name, country, source                               -> {ok}
//   POST /api/polar-webhook Polar "order.paid": makes the key and emails it at once
//   GET  /download/<token>?os=win|mac   the program for an order (from R2: downloads/<file>)
//   POST /api/card/start    json: product, country, name, email, offers  -> {ok, url} (Paymob card checkout)
//   GET  /api/card/status   is card payment open, and in which currency
//   GET  /api/order?id=&t=  the order page's data: status, serial (once paid), download links
//   POST /api/paymob/webhook  Paymob's transaction callback (HMAC checked): pays the order
//   GET  /pay/return/<id>.<t> Paymob sends the buyer back here (HMAC checked), then on to the order page
//   GET  /api/thanks?checkout=<id>   the thank-you page asks for the key + download of a card order
//   GET  /api/updates/<product>?current=<version>   for the apps: is there an update, and what's new (UPDATES.md)
//   GET  /api/updates/<product>/download            the newest program; needs header "Authorization: Licence <key>"
//   GET  /api/releases      every product's release notes (the What's new page)
//   GET  /unsubscribe?e=&t= stops offer emails
//   POST /api/licence/activate | deactivate | check   the apps' activation (2 computers per key): see licence.js
// Admin (you)
//   GET  /admin             sign in with ADMIN_TOKEN, then: InstaPay transfers, orders, messages, subscribers, updates, make a key
//   /admin/api/*            the admin page's data (cookie session + X-Withy header)
//
// Bindings: SHOP (KV), FILES (R2), ASSETS (the site). Vars: PUBLIC_KEY, SITE_URL, FROM_EMAIL, SELLER_EMAIL, SUPPORT_EMAIL.
// Secrets: PRIVATE_KEY (withy-licence-private.pem), ADMIN_TOKEN, RESEND_API_KEY, PAYMOB_SECRET_KEY, PAYMOB_HMAC.
// Paymob vars: PAYMOB_PUBLIC_KEY, PAYMOB_CARD_ID (EGP card integration), PAYMOB_CARD_ID_USD (optional, USD).
// Local testing only: PAYMOB_MOCK="true" swaps Paymob for a pretend payment page (/pay/mock) that signs like Paymob.
// Without RESEND_API_KEY (local testing) emails are not sent: they are kept in the admin page's Outbox.

import * as mail from './emails.js';
import { ADMIN_HTML } from './admin.js';
// Licence keys (one per product, Pro opens all three) and activation, 2 computers per key: exactly what the apps check.
import { handleLicence, makeKey as makeLicenceKey, verifyKey as verifyLicenceKey, ownerText, opens, SHOP_PRODUCT } from './licence.js';

// The prices that count (the site shows a copy in dist/withy-config.js).
const PRODUCTS = {
  'christmas-edition': { title: 'Withy Christmas Edition', usd: 7.99, egp: 120, file: 'Withy.exe', mac: 'Withy-mac.zip', icon: 'christmas-edition' },
  companion: { title: 'SnowBuddy', usd: 4.99, egp: 75, file: 'Snowbuddy.exe', mac: 'SnowBuddy-mac.zip', icon: 'snowbuddy' },
  bundle: { title: 'Withy Pro', usd: 9.99, egp: 150, file: 'WithyPro.exe', mac: 'WithyPro-mac.zip', icon: 'withy-pro' },
};
const CHECK_HOURS = 'a few hours';
const DOWNLOAD_DAYS = 30;
const MAX_UPLOAD = 8 * 1024 * 1024;

const enc = new TextEncoder();
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const page = (html, status = 200, h = {}) => new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...h } });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f|]/g, ' ').trim().slice(0, n);
const isEmail = (s) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s) && s.length <= 200;
const site = (env) => (env.SITE_URL || 'http://localhost:8787').replace(/\/$/, '');

/* ───── bytes ───── */
const b64url = (b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); };
const fromB64url = (s) => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0)); };
async function hmac512hex(secret, text) { // Paymob signs with HMAC-SHA512, lower-case hex
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(text)))].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function hmac(secret, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
function same(a, b) { // constant-time compare
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* ───── licence keys: made by licence.js (format 2|product|owner|date, the apps' Core/Licensing/Licence.cs) ───── */
const makeKey = (env, product, owner) => makeLicenceKey(env, product, owner);

/* ───── storage ───── */
const getJ = async (env, k) => JSON.parse((await env.SHOP.get(k)) || 'null');
const putJ = (env, k, v) => env.SHOP.put(k, JSON.stringify(v));
async function listJ(env, prefix, limit = 300) {
  const out = []; let cursor;
  do {
    const r = await env.SHOP.list({ prefix, cursor });
    for (const k of r.keys) { const v = await getJ(env, k.name); if (v) out.push(v); if (out.length >= limit) return out; }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return out;
}
// newest first: keys carry an inverted time
const rev = () => String(9e15 - Date.now()).padStart(16, '0');
function orderId() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(6));
  return 'W-' + [...r].map((x) => a[x % a.length]).join('');
}
// Orders live in KV (fast, for lists) and in R2 (orders/<id>.json). KV can serve an old copy for up to a minute after a
// change, somewhere else in the world; R2 is strongly consistent, so anything that decides (pay, download, the order page)
// reads the R2 copy. R2 also gives the one-time locks: a put with onlyIf "doesn't exist yet" succeeds for exactly one caller.
async function saveOrder(env, o) {
  o.updated = new Date().toISOString();
  await putJ(env, `order:${o.id}`, o); await env.SHOP.put(`ix:${o.sort}:${o.id}`, o.id);
  try { await env.FILES.put(`orders/${o.id}.json`, JSON.stringify(o), { httpMetadata: { contentType: 'application/json' } }); } catch (_) {}
}
async function getOrder(env, id) {
  try { const x = await env.FILES.get(`orders/${id}.json`); if (x) return JSON.parse(await x.text()); } catch (_) {}
  return getJ(env, `order:${id}`);
}
async function once(env, name) { // true for the first caller only, everywhere
  try { return !!(await env.FILES.put(`locks/${name}`, String(Date.now()), { onlyIf: { etagDoesNotMatch: '*' } })); }
  catch (_) { if (await env.SHOP.get(`lock:${name}`)) return false; await env.SHOP.put(`lock:${name}`, '1', { expirationTtl: 3600 }); return true; }
}
async function limited(env, req, what, max) {
  const ip = req.headers.get('cf-connecting-ip') || 'local', k = `rl:${what}:${ip}:${Math.floor(Date.now() / 3.6e6)}`;
  const n = +(await env.SHOP.get(k)) || 0;
  if (n >= max) return true;
  await env.SHOP.put(k, String(n + 1), { expirationTtl: 3700 });
  return false;
}

/* ───── email (Resend) ───── */
async function send(env, to, m, extra = {}) {
  const msg = { from: env.FROM_EMAIL || 'Withy <hello@get-withy.app>', to: [to], subject: m.subject, html: m.html, text: m.text, ...extra };
  if (!env.RESEND_API_KEY) { // testing: keep it for the admin Outbox
    await putJ(env, `mail:${rev()}`, { at: new Date().toISOString(), to, subject: m.subject, text: m.text, html: m.html });
    return true;
  }
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(msg) });
  if (!r.ok) console.log('email failed', r.status, await r.text());
  return r.ok;
}

/* ───── the order page: one private link per order (/en/thanks/?order=<id>&t=<token>) ───── */
const orderTok = async (env, id) => (await hmac(env.ADMIN_TOKEN + '|order', id)).slice(0, 22);
const orderPage = async (env, id) => `${site(env)}/en/thanks/?order=${encodeURIComponent(id)}&t=${await orderTok(env, id)}`;
const canDownload = (o) => o && !o.revoked && (o.status === 'paid' || (o.method === 'instapay' && o.status === 'pending'));

/* ───── paying out an order: key + download + email ───── */
async function downloadToken(env, o) {
  const body = `${o.id}|${o.product}|${Date.now() + DOWNLOAD_DAYS * 864e5}`;
  return b64url(enc.encode(body)) + '.' + (await hmac(env.ADMIN_TOKEN + '|dl', body));
}
async function fulfil(env, o) {
  // No signing key on the server yet: the buyer gets the download now and the key later
  // (press "Send the key email" on the order once PRIVATE_KEY is set).
  if (!o.key && env.PRIVATE_KEY) o.key = await makeKey(env, o.product, ownerText(o.name, o.email)); // same owner text as the Licence Maker
  o.keyPending = !o.key;
  o.status = 'paid';
  o.paidAt ||= new Date().toISOString();
  o.downloadUrl = `${site(env)}/download/${await downloadToken(env, o)}`;
  o.pageUrl = await orderPage(env, o.id);
  const m = o.key ? mail.keyEmail(o, site(env)) : mail.downloadFirstEmail(o, site(env));
  o.mailed = await send(env, o.email, m, env.SUPPORT_EMAIL ? { reply_to: env.SUPPORT_EMAIL } : {});
  await saveOrder(env, o);
  return o;
}
async function subscribe(env, email, name, country, source) {
  const k = `sub:${email.toLowerCase()}`, old = await getJ(env, k);
  if (old && !old.unsub) return;
  await putJ(env, k, { email, name: name || old?.name || '', country: country || old?.country || '', source, at: new Date().toISOString() });
}

/* ───── public routes ───── */
async function instapay(req, env) {
  if (env.INSTAPAY_ON !== 'true') return json({ ok: false, error: 'InstaPay is not open yet' }, 503); // switched on in wrangler.toml
  if (await limited(env, req, 'ip', 8)) return json({ ok: false, error: 'rate' }, 429);
  let f; try { f = await req.formData(); } catch { return json({ ok: false, error: 'bad-request' }, 400); }
  if (f.get('website')) return json({ ok: true, order: orderId() }); // a bot filled the hidden field
  const product = PRODUCTS[f.get('product')] ? f.get('product') : null;
  const name = clean(f.get('name'), 80), email = clean(f.get('email'), 200).toLowerCase();
  const file = f.get('receipt');
  if (!product || !name || !isEmail(email)) return json({ ok: false, error: 'missing details' }, 400);
  if (!file || typeof file === 'string' || !file.size) return json({ ok: false, error: 'no receipt' }, 400);
  if (file.size > MAX_UPLOAD || !/^image\/|^application\/pdf$/.test(file.type)) return json({ ok: false, error: 'receipt must be an image or PDF under 8 MB' }, 400);
  const P = PRODUCTS[product], id = orderId();
  const ext = file.type === 'application/pdf' ? 'pdf' : (file.type.split('/')[1] || 'img').replace(/[^a-z0-9]/g, '').slice(0, 5);
  const receipt = `receipts/${id}.${ext}`;
  await env.FILES.put(receipt, file.stream(), { httpMetadata: { contentType: file.type } });
  const o = { id, sort: rev(), method: 'instapay', status: 'pending', product, title: P.title, amount: P.egp, currency: 'EGP', name, email,
    country: clean(f.get('country'), 2).toUpperCase(), ref: clean(f.get('ref'), 60), receipt, created: new Date().toISOString() };
  await saveOrder(env, o);
  if (f.get('offers') === 'yes') await subscribe(env, email, name, o.country, 'checkout');
  o.pageUrl = await orderPage(env, id);
  await saveOrder(env, o);
  await send(env, email, mail.receivedEmail(o, site(env), CHECK_HOURS));
  if (env.SELLER_EMAIL) await send(env, env.SELLER_EMAIL, mail.sellerNewOrder(o, `${site(env)}/admin#${id}`));
  return json({ ok: true, order: id, page: o.pageUrl });
}

async function support(req, env) {
  if (await limited(env, req, 'sp', 6)) return json({ ok: false, error: 'rate' }, 429);
  let b; try { b = await req.json(); } catch { return json({ ok: false, error: 'bad-request' }, 400); }
  if (b.website) return json({ ok: true });
  const m = { id: rev(), name: clean(b.name, 80), email: clean(b.email, 200).toLowerCase(), order: clean(b.order, 20), topic: clean(b.topic, 40), message: String(b.message || '').trim().slice(0, 4000), at: new Date().toISOString(), done: false };
  if (!m.name || !isEmail(m.email) || m.message.length < 3) return json({ ok: false, error: 'missing details' }, 400);
  await putJ(env, `msg:${m.id}`, m);
  const inbox = env.SELLER_EMAIL || env.SUPPORT_EMAIL; // straight to your own inbox; replying answers the customer
  if (inbox) await send(env, inbox, mail.supportToSeller(m), { reply_to: m.email });
  if (!m.topic.startsWith('Review')) await send(env, m.email, mail.supportAutoReply(m, site(env)), env.SUPPORT_EMAIL ? { reply_to: env.SUPPORT_EMAIL } : {}); // reviews get the thank-you on the page
  return json({ ok: true });
}

async function subscribeRoute(req, env) {
  if (await limited(env, req, 'sub', 10)) return json({ ok: false, error: 'rate' }, 429);
  let b; try { b = await req.json(); } catch { return json({ ok: false, error: 'bad-request' }, 400); }
  if (b.website) return json({ ok: true });
  const email = clean(b.email, 200).toLowerCase();
  if (!isEmail(email)) return json({ ok: false, error: 'email' }, 400);
  await subscribe(env, email, clean(b.name, 80), clean(b.country, 2).toUpperCase(), clean(b.source, 20) || 'site');
  return json({ ok: true });
}

async function unsubscribe(url, env) {
  const e = (url.searchParams.get('e') || '').toLowerCase(), t = url.searchParams.get('t') || '';
  if (!e || !same(t, await hmac(env.ADMIN_TOKEN + '|unsub', e))) return page('<p>This link is not valid.</p>', 400);
  const k = `sub:${e}`, s = await getJ(env, k);
  if (s) { s.unsub = new Date().toISOString(); await putJ(env, k, s); }
  return page(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font-family:Segoe UI,Arial;background:#2A0D16;color:#FFF7F0;display:grid;place-items:center;min-height:90vh;text-align:center"><div><h1 style="font-family:Georgia">You're unsubscribed.</h1><p>No more offer emails to ${esc(e)}. <a style="color:#E8BD72" href="/">Back to Withy</a></p></div>`);
}

async function download(path, env, url) {
  const [b, sig] = path.split('.');
  let body = '';
  try { body = new TextDecoder().decode(fromB64url(b || '')); } catch {}
  if (!body || !same(sig || '', await hmac(env.ADMIN_TOKEN + '|dl', body))) return page('<p>This download link is not valid.</p>', 403);
  const [id, product, exp] = body.split('|');
  if (Date.now() > +exp) return page(`<p>This download link has expired. Write to us and we'll send a fresh one (order ${esc(id)}).</p>`, 410);
  const o = await getOrder(env, id);
  if (!canDownload(o)) return page('<p>This order is not active.</p>', 403);
  const mac = url?.searchParams.get('os') === 'mac';
  const file = mac ? PRODUCTS[product]?.mac : PRODUCTS[product]?.file, obj = file && (await env.FILES.get(`downloads/${file}`));
  if (!obj) return page(mac ? '<p>The Mac version is coming very soon. We will email you the moment it is ready.</p>' : '<p>The download is being prepared. Please try again a little later, or reply to your email.</p>', 503);
  return new Response(obj.body, { headers: { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${file}"`, 'content-length': String(obj.size), 'cache-control': 'private, no-store' } });
}

// Polar sends Standard Webhooks: webhook-id, webhook-timestamp, webhook-signature ("v1,<base64 HMAC-SHA256>").
async function polarWebhook(req, env) {
  if (!env.POLAR_WEBHOOK_SECRET) return json({ ok: false, error: 'not configured' }, 503);
  const raw = await req.text(), id = req.headers.get('webhook-id') || '', ts = req.headers.get('webhook-timestamp') || '';
  if (Math.abs(Date.now() / 1000 - +ts) > 300) return json({ ok: false, error: 'stale' }, 400);
  const secret = env.POLAR_WEBHOOK_SECRET.startsWith('whsec_') ? Uint8Array.from(atob(env.POLAR_WEBHOOK_SECRET.slice(6)), (c) => c.charCodeAt(0)) : enc.encode(env.POLAR_WEBHOOK_SECRET);
  const k = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(`${id}.${ts}.${raw}`)))));
  const sigs = (req.headers.get('webhook-signature') || '').split(' ').map((s) => s.split(',')[1]);
  if (!sigs.some((s) => same(s || '', want))) return json({ ok: false, error: 'signature' }, 401);
  const ev = JSON.parse(raw);
  if (ev.type !== 'order.paid') return json({ ok: true, ignored: ev.type });
  const d = ev.data || {}, map = JSON.parse(env.POLAR_PRODUCTS || '{}'), product = map[d.product_id || d.product?.id];
  if (!product) return json({ ok: false, error: 'unknown product' }, 422);
  const oid = `P-${clean(d.id, 40)}`;
  if (await getJ(env, `order:${oid}`)) return json({ ok: true, again: true }); // Polar may send it twice
  const o = { id: oid, sort: rev(), method: 'card', status: 'paid', product, title: PRODUCTS[product].title, amount: (d.total_amount ?? d.amount ?? 0) / 100, currency: String(d.currency || 'usd').toUpperCase(),
    name: clean(d.customer?.name || d.billing_name || '', 80) || clean(d.customer?.email, 80), email: clean(d.customer?.email, 200).toLowerCase(), country: clean(d.customer?.billing_address?.country, 2), created: new Date().toISOString() };
  // the thank-you page finds the order by Polar's checkout id ({CHECKOUT_ID} in the success URL)
  if (d.checkout_id) await env.SHOP.put(`checkout:${clean(d.checkout_id, 80)}`, oid, { expirationTtl: 30 * 864e5 / 1000 });
  await fulfil(env, o);
  return json({ ok: true });
}

/* ───── thank-you page: the key and download, right after a card payment ───── */
async function thanks(url, env, req) {
  if (await limited(env, req, 'thx', 240)) return json({ ok: false, error: 'rate' }, 429);
  const cid = clean(url.searchParams.get('checkout'), 80);
  if (!cid) return json({ ok: false, error: 'missing' }, 400);
  const oid = await env.SHOP.get(`checkout:${cid}`), o = oid && (await getJ(env, `order:${oid}`));
  if (!o || o.status !== 'paid') return json({ ok: true, status: 'waiting' }); // Polar's message may still be on its way
  const [u, dom] = o.email.split('@');
  return json({ ok: true, status: 'paid', order: o.id, title: o.title, key: o.key, downloadUrl: o.downloadUrl, email: `${u.slice(0, 2)}***@${dom}` });
}

/* ───── the order page's data ───── */
async function orderInfo(url, env, req) {
  if (await limited(env, req, 'ord', 600)) return json({ ok: false, error: 'rate' }, 429);
  const id = clean(url.searchParams.get('id'), 24), t = clean(url.searchParams.get('t'), 40);
  if (!id || !t || !same(t, await orderTok(env, id))) return json({ ok: false, error: 'link' }, 403);
  const o = await getOrder(env, id);
  if (!o) return json({ ok: false, error: 'link' }, 404);
  const P = PRODUCTS[o.product] || {}, [u, dom] = String(o.email).split('@');
  const out = { ok: true, id: o.id, method: o.method, status: o.status, product: o.product, title: o.title, icon: P.icon || '',
    name: String(o.name || '').split(/\s+/)[0], email: `${u.slice(0, 2)}***@${dom}`, amount: o.amount, currency: o.currency, hours: CHECK_HOURS };
  if (o.status === 'paid') out.key = o.key || '';
  if (o.status === 'rejected') out.reason = o.reason || '';
  if (canDownload(o)) {
    const tok = await downloadToken(env, o);
    out.downloads = { win: `${site(env)}/download/${tok}?os=win`, mac: (P.mac && (await env.FILES.head(`downloads/${P.mac}`))) ? `${site(env)}/download/${tok}?os=mac` : null };
  }
  return json(out);
}

/* ───── Paymob (card) ─────
 * 1. /api/card/start makes the order and a Paymob "intention", and sends the buyer to Paymob's checkout page.
 * 2. Paymob tells us the result twice: the transaction callback (/api/paymob/webhook) and the buyer's return
 *    (/pay/return/...). Both are signed with HMAC-SHA512; either one pays the order, whichever comes first.
 */
const PM_BASE = 'https://accept.paymob.com';
const pmMock = (env) => env.PAYMOB_MOCK === 'true';
function cardStatus(env) {
  const ready = pmMock(env) || !!(env.PAYMOB_SECRET_KEY && env.PAYMOB_PUBLIC_KEY && env.PAYMOB_HMAC && env.PAYMOB_CARD_ID);
  return { card: ready, usd: ready && (pmMock(env) ? env.PAYMOB_MOCK_USD !== 'false' : !!env.PAYMOB_CARD_ID_USD) };
}
async function cardStart(req, env) {
  const st = cardStatus(env);
  if (!st.card) return json({ ok: false, error: 'Card payment is not open yet' }, 503);
  if (await limited(env, req, 'card', 12)) return json({ ok: false, error: 'rate' }, 429);
  let b; try { b = await req.json(); } catch { return json({ ok: false, error: 'bad-request' }, 400); }
  if (b.website) return json({ ok: false, error: 'bad-request' }, 400);
  const product = PRODUCTS[b.product] ? b.product : null, name = clean(b.name, 80), email = clean(b.email, 200).toLowerCase();
  const country = clean(b.country, 2).toUpperCase();
  if (!product || !name || !isEmail(email) || !country) return json({ ok: false, error: 'missing details' }, 400);
  const P = PRODUCTS[product], usd = country !== 'EG' && st.usd;
  const o = { id: orderId(), sort: rev(), method: 'card', provider: 'paymob', status: 'awaiting', product, title: P.title,
    amount: usd ? P.usd : P.egp, currency: usd ? 'USD' : 'EGP', name, email, country, created: new Date().toISOString() };
  const tok = await orderTok(env, o.id);
  if (b.offers === 'yes') await subscribe(env, email, name, country, 'checkout');
  let url;
  if (pmMock(env)) url = `${site(env)}/pay/mock?order=${o.id}&t=${tok}`;
  else {
    const cents = Math.round(o.amount * 100), [first, ...rest] = name.split(/\s+/);
    const r = await fetch(`${PM_BASE}/v1/intention/`, { method: 'POST', headers: { authorization: `Token ${env.PAYMOB_SECRET_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({
      amount: cents, currency: o.currency, payment_methods: [Number(usd ? env.PAYMOB_CARD_ID_USD : env.PAYMOB_CARD_ID)],
      items: [{ name: P.title, amount: cents, description: `${P.title} licence (2 computers)`, quantity: 1 }],
      billing_data: { first_name: first, last_name: rest.join(' ') || first, email, phone_number: 'NA', country, apartment: 'NA', floor: 'NA', street: 'NA', building: 'NA', city: 'NA', state: 'NA' },
      customer: { first_name: first, last_name: rest.join(' ') || first, email },
      special_reference: o.id,
      notification_url: `${site(env)}/api/paymob/webhook`,
      redirection_url: `${site(env)}/pay/return/${o.id}.${tok}`,
    }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.client_secret) { console.log('paymob intention failed', r.status, JSON.stringify(j).slice(0, 500)); return json({ ok: false, error: 'The payment page could not open. Please try again in a minute.' }, 502); }
    o.paymobOrder = String(j.intention_order_id || '');
    if (o.paymobOrder) await env.SHOP.put(`pm:${o.paymobOrder}`, o.id, { expirationTtl: 90 * 86400 });
    url = `${PM_BASE}/unifiedcheckout/?publicKey=${encodeURIComponent(env.PAYMOB_PUBLIC_KEY)}&clientSecret=${encodeURIComponent(j.client_secret)}`;
  }
  o.pageUrl = await orderPage(env, o.id);
  await saveOrder(env, o);
  return json({ ok: true, url, order: o.id });
}

// Paymob's HMAC: these fields of the transaction, in this order, joined, HMAC-SHA512 with the HMAC secret.
const PM_FIELDS = ['amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id', 'integration_id', 'is_3d_secure',
  'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending', 'source_data.pan',
  'source_data.sub_type', 'source_data.type', 'success'];
const pmGet = (obj, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), obj);
const pmStr = (v) => (v === true ? 'true' : v === false ? 'false' : v == null ? '' : String(v));
async function pmSigned(env, values, given) { // values: field -> value, in PM_FIELDS order
  if (!env.PAYMOB_HMAC || !given) return false;
  return same(String(given).toLowerCase(), await hmac512hex(env.PAYMOB_HMAC, PM_FIELDS.map((f) => pmStr(values[f])).join('')));
}
/** One place that pays (or fails) an order from a Paymob transaction. */
async function pmSettle(env, tx) {
  const id = tx.ref || (tx.pmOrder && (await env.SHOP.get(`pm:${tx.pmOrder}`)));
  const o = id && (await getOrder(env, clean(id, 24)));
  if (!o || o.method !== 'card') return null;
  if (o.status === 'paid') return o;
  const ok = tx.success === true || tx.success === 'true', pending = tx.pending === true || tx.pending === 'true';
  if (ok && !pending) {
    if (+tx.amount_cents !== Math.round(o.amount * 100) || String(tx.currency).toUpperCase() !== o.currency) {
      o.payError = `amount mismatch: ${tx.amount_cents} ${tx.currency}`; await saveOrder(env, o); return o;
    }
    if (!(await once(env, `paid-${o.id}`))) return o; // the callback and the return can arrive together: only one pays
    o.txn = String(tx.id || ''); o.approvedBy = 'paymob';
    return await fulfil(env, o);
  }
  if (!pending && o.status === 'awaiting') { o.status = 'failed'; o.payError = 'declined'; await saveOrder(env, o); }
  return o;
}
async function paymobWebhook(req, url, env) {
  const raw = await req.text();
  let ev; try { ev = JSON.parse(raw); } catch { return json({ ok: false, error: 'bad-request' }, 400); }
  if (ev.type && ev.type !== 'TRANSACTION') return json({ ok: true, ignored: ev.type });
  const obj = ev.obj || {}, values = {};
  for (const f of PM_FIELDS) values[f] = pmGet(obj, f);
  if (!(await pmSigned(env, values, url.searchParams.get('hmac')))) return json({ ok: false, error: 'signature' }, 401);
  await pmSettle(env, { ref: obj.order?.merchant_order_id || obj.special_reference, pmOrder: obj.order?.id, success: obj.success, pending: obj.pending, amount_cents: obj.amount_cents, currency: obj.currency, id: obj.id });
  return json({ ok: true });
}
async function payReturn(rest, url, env) {
  const [id, t] = rest.split('.');
  if (!id || !t || !same(t, await orderTok(env, id))) return page('<p>This link is not valid.</p>', 403);
  const q = url.searchParams, values = {};
  for (const f of PM_FIELDS) values[f] = q.get(f === 'order.id' ? 'order' : f);
  if (q.get('hmac') && (await pmSigned(env, values, q.get('hmac')))) {
    await pmSettle(env, { ref: id, pmOrder: q.get('order'), success: q.get('success'), pending: q.get('pending'), amount_cents: q.get('amount_cents'), currency: q.get('currency'), id: q.get('id') });
  }
  return Response.redirect(await orderPage(env, id), 303);
}

/* Local testing only (PAYMOB_MOCK="true"): a pretend Paymob page. It signs its answers with PAYMOB_HMAC exactly like
   Paymob, then sends them through the real callback and return routes above. */
async function mockPay(req, url, env) {
  if (!pmMock(env)) return page('<p>Not found.</p>', 404);
  const id = clean(url.searchParams.get('order'), 24), t = clean(url.searchParams.get('t'), 40);
  if (!same(t, await orderTok(env, id))) return page('<p>Bad link.</p>', 403);
  const o = await getOrder(env, id);
  if (!o) return page('<p>No order.</p>', 404);
  if (req.method === 'POST') {
    const f = await req.formData(), ok = f.get('result') === 'pay';
    const obj = { id: Math.floor(Math.random() * 1e8), amount_cents: Math.round(o.amount * 100), created_at: new Date().toISOString(), currency: o.currency,
      error_occured: !ok, has_parent_transaction: false, integration_id: 4000001, is_3d_secure: true, is_auth: false, is_capture: false, is_refunded: false,
      is_standalone_payment: true, is_voided: false, order: { id: 900000 + Math.floor(Math.random() * 99999), merchant_order_id: o.id }, owner: 1001, pending: false,
      source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' }, success: ok };
    const values = {}; for (const fl of PM_FIELDS) values[fl] = pmGet(obj, fl);
    const sig = await hmac512hex(env.PAYMOB_HMAC, PM_FIELDS.map((fl) => pmStr(values[fl])).join(''));
    if (f.get('via') !== 'return') { // the callback, as Paymob sends it
      const cb = new Request(`${site(env)}/api/paymob/webhook?hmac=${sig}`, { method: 'POST', body: JSON.stringify({ type: 'TRANSACTION', obj }) });
      await paymobWebhook(cb, new URL(cb.url), env);
    }
    const q = new URLSearchParams(); for (const fl of PM_FIELDS) q.set(fl === 'order.id' ? 'order' : fl, pmStr(values[fl])); q.set('merchant_order_id', o.id); q.set('hmac', sig);
    return Response.redirect(`${site(env)}/pay/return/${o.id}.${t}?${q}`, 303);
  }
  const money = o.currency === 'EGP' ? `EGP ${o.amount}` : `$${o.amount}`;
  return page(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Paymob (test)</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#eef2f7;font-family:Segoe UI,Arial,sans-serif">
<form method="post" style="width:min(380px,92vw);background:#fff;border-radius:16px;padding:26px;box-shadow:0 10px 30px #0002;display:grid;gap:12px">
<div style="font-weight:700;color:#1c3faa;font-size:20px">paymob <span style="font-size:12px;color:#c00;font-weight:600">TEST PAGE · local only</span></div>
<div style="color:#555">${esc(o.title)}</div><div style="font-size:28px;font-weight:700">${money}</div>
<div style="padding:10px 12px;border:1px solid #ddd;border-radius:10px;color:#777;font-family:monospace">5123 4567 8901 2346 · 12/30 · 123</div>
<button name="result" value="pay" style="padding:13px;border:0;border-radius:10px;background:#1c3faa;color:#fff;font-size:16px;font-weight:600;cursor:pointer">Pay ${money}</button>
<button name="result" value="decline" style="padding:11px;border:1px solid #ccc;border-radius:10px;background:#fff;color:#a00;cursor:pointer">Decline (test a failed card)</button>
<label style="font-size:12px;color:#777"><input type="checkbox" name="via" value="return"> skip the callback (test the return only)</label></form></body>`);
}

/* ───── updates: what's new, and the newest program for keys that are valid ───── */
let pubKey;
async function keyOwner(env, key, product) { // the same check as the app: a real key, and one that opens this product
  const info = await verifyLicenceKey(env, key);
  return info && (!product || opens(info.product, SHOP_PRODUCT[product] || product)) ? info.owner : null;
}
const cmpVer = (a, b) => {
  const x = String(a).split('.').map((n) => parseInt(n, 10) || 0), y = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return Math.sign(d); }
  return 0;
};
const releasesOf = async (env, product) => (await getJ(env, `rel:${product}`)) || [];
const publicRelease = (r) => ({ version: r.version, date: r.date, notes: r.notes, size: r.size || 0, sha256: r.sha256 || '', important: !!r.important });

// GET /api/updates/<product>?current=1.2.0  ->  { update, latest, changes:[every newer release], download }
async function updateCheck(product, url, env) {
  if (!PRODUCTS[product]) return json({ ok: false, error: 'product' }, 404);
  const all = await releasesOf(env, product), cur = clean(url.searchParams.get('current'), 20) || '0';
  const latest = all[0];
  const newer = all.filter((r) => cmpVer(r.version, cur) > 0);
  return json({ ok: true, product, current: cur, update: !!latest && newer.length > 0, latest: latest ? publicRelease(latest) : null,
    changes: newer.map(publicRelease), important: newer.some((r) => r.important),
    download: `${site(env)}/api/updates/${product}/download`, whatsNew: `${site(env)}/en/updates/#${product}` }, 200, { 'cache-control': 'public, max-age=300' });
}
// GET /api/updates/<product>/download  with header  Authorization: Licence <WITHY-key>   (or ?key=)
async function updateDownload(product, req, url, env) {
  if (!PRODUCTS[product]) return json({ ok: false, error: 'product' }, 404);
  if (await limited(env, req, 'upd', 30)) return json({ ok: false, error: 'rate' }, 429);
  const key = (req.headers.get('authorization') || '').replace(/^Licence\s+/i, '') || url.searchParams.get('key');
  if (!(await keyOwner(env, key, product))) return json({ ok: false, error: 'licence' }, 403);
  const file = PRODUCTS[product].file, obj = await env.FILES.get(`downloads/${file}`);
  if (!obj) return json({ ok: false, error: 'not-uploaded' }, 503);
  return new Response(obj.body, { headers: { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${file}"`, 'content-length': String(obj.size), 'cache-control': 'private, no-store' } });
}
// GET /api/releases -> every product's history (the "What's new" page)
async function releaseFeed(env) {
  const out = {};
  for (const p of Object.keys(PRODUCTS)) out[p] = { title: PRODUCTS[p].title, releases: (await releasesOf(env, p)).map(publicRelease) };
  return json({ ok: true, products: out }, 200, { 'cache-control': 'public, max-age=300' });
}

/* ───── admin ───── */
const COOKIE = 'withy_admin';
async function session(env, req) {
  const c = (req.headers.get('cookie') || '').split(/;\s*/).find((x) => x.startsWith(COOKIE + '='));
  if (!c || !env.ADMIN_TOKEN) return false;
  const [exp, sig] = c.slice(COOKIE.length + 1).split('.');
  return +exp > Date.now() && same(sig || '', await hmac(env.ADMIN_TOKEN + '|session', exp));
}
async function admin(req, env, url) {
  const p = url.pathname, secure = url.protocol === 'https:' ? '; Secure' : '';
  if (p === '/admin/login' && req.method === 'POST') {
    if (await limited(env, req, 'login', 10)) return page('Too many tries. Wait an hour.', 429);
    const f = await req.formData();
    if (!env.ADMIN_TOKEN || !same(String(f.get('password') || ''), env.ADMIN_TOKEN)) return Response.redirect(`${url.origin}/admin?wrong=1`, 303);
    const exp = String(Date.now() + 7 * 864e5);
    return new Response(null, { status: 303, headers: { location: '/admin', 'set-cookie': `${COOKIE}=${exp}.${await hmac(env.ADMIN_TOKEN + '|session', exp)}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=604800${secure}` } });
  }
  if (p === '/admin/logout') return new Response(null, { status: 303, headers: { location: '/admin', 'set-cookie': `${COOKIE}=; Path=/admin; Max-Age=0` } });
  const ok = await session(env, req);
  if (p === '/admin' || p === '/admin/') return page(ok ? ADMIN_HTML : loginPage(url.searchParams.has('wrong')), 200, { 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex' });
  if (!ok) return json({ ok: false, error: 'signed-out' }, 401);
  if (req.method !== 'GET' && req.headers.get('x-withy') !== '1') return json({ ok: false, error: 'csrf' }, 403);

  const m = p.match(/^\/admin\/api\/(orders|receipt|messages|subscribers|outbox|key|stats|releases)(?:\/([^/]+))?(?:\/([a-z]+))?$/);
  if (!m) return json({ ok: false, error: 'not-found' }, 404);
  const [, what, id, action] = m;
  if (what === 'releases') {
    if (!id) { const out = {}; for (const k of Object.keys(PRODUCTS)) out[k] = { title: PRODUCTS[k].title, file: PRODUCTS[k].file, releases: await releasesOf(env, k), uploaded: !!(await env.FILES.head(`downloads/${PRODUCTS[k].file}`)) }; return json({ ok: true, products: out }); }
    if (!PRODUCTS[id]) return json({ ok: false, error: 'product' }, 404);
    if (action === 'file' && req.method === 'PUT') { // the new program itself, streamed straight into storage
      if (!req.body) return json({ ok: false, error: 'empty' }, 400);
      const obj = await env.FILES.put(`downloads/${PRODUCTS[id].file}`, req.body, { httpMetadata: { contentType: 'application/octet-stream' } });
      return json({ ok: true, size: obj.size });
    }
    const all = await releasesOf(env, id), b = await req.json().catch(() => ({}));
    if (action === 'publish') {
      const version = clean(b.version, 20);
      if (!/^\d+(\.\d+){0,3}$/.test(version)) return json({ ok: false, error: 'Version must look like 2.1 or 2.1.3' }, 400);
      if (all.some((r) => r.version === version)) return json({ ok: false, error: 'That version is already published' }, 400);
      if (all[0] && cmpVer(version, all[0].version) <= 0) return json({ ok: false, error: `Must be newer than ${all[0].version}` }, 400);
      const notes = String(b.notes || '').split('\n').map((l) => clean(l.replace(/^[-•*]\s*/, ''), 200)).filter(Boolean).slice(0, 20);
      if (!notes.length) return json({ ok: false, error: "Write at least one line of what's new" }, 400);
      const head = await env.FILES.head(`downloads/${PRODUCTS[id].file}`);
      all.unshift({ version, notes, date: new Date().toISOString().slice(0, 10), important: !!b.important, size: head?.size || 0, sha256: clean(b.sha256, 64).toLowerCase(), at: new Date().toISOString() });
      await putJ(env, `rel:${id}`, all.slice(0, 50));
      return json({ ok: true, releases: all });
    }
    if (action === 'remove') { const left = all.filter((r) => r.version !== b.version); await putJ(env, `rel:${id}`, left); return json({ ok: true, releases: left }); }
    return json({ ok: false, error: 'action' }, 400);
  }
  if (what === 'stats') {
    const orders = await listJ(env, 'order:', 1000);
    return json({ ok: true, pending: orders.filter((o) => o.status === 'pending').length, paid: orders.filter((o) => o.status === 'paid').length, test: !env.RESEND_API_KEY });
  }
  if (what === 'orders' && !id) {
    const ids = (await env.SHOP.list({ prefix: 'ix:' })).keys.map((k) => k.name.split(':')[2]);
    const out = []; for (const i of ids.slice(0, 300)) { const o = await getJ(env, `order:${i}`); if (o) out.push(o); }
    return json({ ok: true, orders: out });
  }
  if (what === 'receipt') {
    const o = await getOrder(env, id), obj = o?.receipt && (await env.FILES.get(o.receipt));
    return obj ? new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType || 'application/octet-stream', 'cache-control': 'private, no-store' } }) : new Response('not found', { status: 404 });
  }
  if (what === 'orders' && req.method === 'POST') {
    const o = await getOrder(env, id);
    if (!o) return json({ ok: false, error: 'no order' }, 404);
    const b = await req.json().catch(() => ({}));
    if (action === 'approve' || action === 'resend') { // one at a time: a double click never sends two emails
      if (await env.SHOP.get(`lock:${id}`)) return json({ ok: true, order: o });
      await env.SHOP.put(`lock:${id}`, '1', { expirationTtl: 60 });
    }
    if (action === 'approve') {
      if (o.status === 'paid' || !(await once(env, `paid-${o.id}`))) return json({ ok: true, order: await getOrder(env, o.id) });
      o.approvedBy = 'admin'; return json({ ok: true, order: await fulfil(env, o) });
    }
    if (action === 'reject') {
      o.status = 'rejected'; o.reason = clean(b.reason, 300); await saveOrder(env, o);
      if (b.tell !== false) await send(env, o.email, mail.rejectedEmail(o, site(env), o.reason), env.SUPPORT_EMAIL ? { reply_to: env.SUPPORT_EMAIL } : {});
      return json({ ok: true, order: o });
    }
    if (action === 'resend' && o.status === 'paid') return json({ ok: true, order: await fulfil(env, o) });
    if (action === 'note') { o.note = clean(b.note, 500); await saveOrder(env, o); return json({ ok: true, order: o }); }
    return json({ ok: false, error: 'action' }, 400);
  }
  if (what === 'messages') {
    if (req.method === 'POST' && id) { const k = `msg:${id}`, x = await getJ(env, k); if (x) { x.done = !x.done; await putJ(env, k, x); } return json({ ok: true }); }
    return json({ ok: true, messages: await listJ(env, 'msg:', 300) });
  }
  if (what === 'subscribers') {
    const subs = await listJ(env, 'sub:', 5000);
    if (id === 'csv') {
      const rows = [['email', 'name', 'country', 'source', 'joined', 'unsubscribed', 'unsubscribe_link']];
      for (const s of subs) rows.push([s.email, s.name, s.country, s.source, s.at, s.unsub || '', `${site(env)}/unsubscribe?e=${encodeURIComponent(s.email)}&t=${await hmac(env.ADMIN_TOKEN + '|unsub', s.email)}`]);
      const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
      return new Response('﻿' + csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="withy-subscribers.csv"' } });
    }
    return json({ ok: true, subscribers: subs });
  }
  if (what === 'outbox') return json({ ok: true, mails: await listJ(env, 'mail:', 100) });
  if (what === 'key' && req.method === 'POST') { // a key by hand (a gift, a lost email, a sale elsewhere)
    const b = await req.json().catch(() => ({}));
    const name = clean(b.name, 80), email = clean(b.email, 200).toLowerCase();
    if (!name && !email) return json({ ok: false, error: 'name or email' }, 400);
    const product = PRODUCTS[b.product] ? b.product : 'christmas-edition';
    if (b.send && isEmail(email)) {
      const o = { id: orderId(), sort: rev(), method: 'manual', product, title: PRODUCTS[product].title, amount: 0, currency: '', name: name || email, email, created: new Date().toISOString() };
      return json({ ok: true, order: await fulfil(env, o) });
    }
    return json({ ok: true, key: await makeKey(env, product, ownerText(name, email)) });
  }
  return json({ ok: false, error: 'not-found' }, 404);
}
const loginPage = (wrong) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Withy admin</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#1b0a10;font-family:Segoe UI,Arial,sans-serif;color:#FFF7F0">
<form method="post" action="/admin/login" style="display:grid;gap:12px;width:min(320px,90vw);padding:28px;border-radius:18px;background:#2A0D16;border:1px solid rgba(232,189,114,.35)">
<b style="font:600 22px Georgia,serif;color:#F7E2B5">✦ Withy admin</b>
${wrong ? '<span style="color:#ff9aa8;font-size:14px">Wrong password.</span>' : ''}
<input name="password" type="password" placeholder="Password" autofocus required style="padding:12px;border-radius:10px;border:1px solid rgba(232,189,114,.35);background:#1b0a10;color:#FFF7F0;font-size:15px">
<button style="padding:12px;border:0;border-radius:999px;background:#8F1834;color:#FFF7F0;font-weight:600;font-size:15px;cursor:pointer">Sign in</button></form></body></html>`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    // Storage for files (R2) may not be switched on yet: then downloads and receipts simply say "not yet".
    if (!env.FILES) env = { ...env, FILES: { get: async () => null, head: async () => null, put: async () => { throw new Error('File storage (R2) is not on yet'); } } };
    if (url.hostname.startsWith('www.')) return Response.redirect(`https://${url.hostname.slice(4)}${p}${url.search}`, 301);
    if (p === '/') return Response.redirect(`${url.origin}/en/`, 301);
    // The Arabic pages are not updated yet: send visitors to the English page until they are.
    if (p === '/ar' || p.startsWith('/ar/')) return Response.redirect(`${url.origin}/en${p.slice(3) || '/'}${url.search}`, 302);
    try {
      const lic = await handleLicence(req, env);   // /api/licence/*
      if (lic) return lic;
      if (p.startsWith('/admin')) return await admin(req, env, url);
      if (p.startsWith('/download/')) return await download(p.slice(10), env, url);
      if (p.startsWith('/pay/return/')) return await payReturn(p.slice(12), url, env);
      if (p === '/pay/mock') return await mockPay(req, url, env);
      if (p === '/api/order') return await orderInfo(url, env, req);
      if (p === '/api/card/status') return json({ ok: true, ...cardStatus(env) });
      if (p === '/unsubscribe') return await unsubscribe(url, env);
      if (p === '/api/geo') return json({ ok: true, country: req.cf?.country || req.headers.get('cf-ipcountry') || '' }); // the visitor's country, from Cloudflare
      if (p === '/api/thanks') return await thanks(url, env, req);
      if (p === '/api/releases') return await releaseFeed(env);
      const up = p.match(/^\/api\/updates\/([a-z-]+)(\/download)?$/);
      if (up) return up[2] ? await updateDownload(up[1], req, url, env) : await updateCheck(up[1], url, env);
      if (p.startsWith('/api/')) {
        if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
        if (p === '/api/instapay') return await instapay(req, env);
        if (p === '/api/support') return await support(req, env);
        if (p === '/api/subscribe') return await subscribeRoute(req, env);
        if (p === '/api/polar-webhook') return await polarWebhook(req, env);
        if (p === '/api/card/start') return await cardStart(req, env);
        if (p === '/api/paymob/webhook') return await paymobWebhook(req, url, env);
        return json({ ok: false, error: 'not-found' }, 404);
      }
      return env.ASSETS.fetch(req);
    } catch (e) {
      console.log('error', p, e && e.stack);
      return json({ ok: false, error: 'server' }, 500);
    }
  },
};
