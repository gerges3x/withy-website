// The admin page (only for you, after signing in). Plain HTML + a little JS, served by worker.js at /admin.
export const ADMIN_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Withy admin</title>
<style>
:root{--wine:#2A0D16;--night:#1b0a10;--gold:#E8BD72;--gold2:#F7E2B5;--cream:#FFF7F0;--muted:rgba(255,247,240,.66);--line:rgba(232,189,114,.22);--red:#D52D45;--pine:#2F6B55}
*{box-sizing:border-box}body{margin:0;background:var(--night);color:var(--cream);font:15px/1.5 Segoe UI,Arial,sans-serif}
header{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding:14px 22px;background:rgba(27,10,16,.94);border-bottom:1px solid var(--line);backdrop-filter:blur(8px)}
header b{font:600 20px Georgia,serif;color:var(--gold2)}nav{display:flex;gap:6px;flex-wrap:wrap}
nav button,.btn{all:unset;cursor:pointer;padding:8px 14px;border-radius:999px;border:1px solid var(--line);font-size:14px;white-space:nowrap}
nav button.on{background:var(--gold);color:var(--wine);border-color:var(--gold);font-weight:600}
.count{display:inline-block;min-width:18px;padding:0 6px;margin-left:4px;border-radius:999px;background:var(--red);color:#fff;font-size:12px;text-align:center}
.out{margin-left:auto;color:var(--muted);font-size:13px;text-decoration:none}
main{max-width:1100px;margin:0 auto;padding:22px}
.test{padding:10px 14px;border-radius:12px;background:rgba(232,189,114,.12);border:1px solid var(--line);color:var(--gold2);margin-bottom:16px;font-size:14px}
.list{display:grid;gap:10px}
.row{display:grid;grid-template-columns:110px 1fr auto;gap:14px;align-items:center;padding:14px 16px;border-radius:14px;background:var(--wine);border:1px solid var(--line);cursor:pointer}
.row:hover{border-color:var(--gold)}.row small{color:var(--muted)}
.pill{padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;text-transform:capitalize}
.pending{background:rgba(232,189,114,.2);color:var(--gold2)}.paid{background:rgba(47,107,85,.35);color:#bff0d6}.rejected{background:rgba(213,45,69,.28);color:#ffc4cc}.awaiting{background:rgba(255,255,255,.08);color:#c9a9b2}.failed{background:rgba(213,45,69,.18);color:#ffc4cc}
.detail{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;padding:18px;border-radius:16px;background:var(--wine);border:1px solid var(--gold);margin:4px 0 8px}
@media(max-width:760px){.detail{grid-template-columns:1fr}.row{grid-template-columns:1fr auto}.row .when{display:none}}
.detail img,.detail iframe{width:100%;max-height:520px;object-fit:contain;border-radius:10px;background:#fff;border:0;min-height:200px}
dl{display:grid;grid-template-columns:110px 1fr;gap:6px 12px;margin:0}dt{color:var(--muted)}dd{margin:0;word-break:break-word}
.acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.ok{background:var(--pine);border-color:var(--pine);font-weight:600}.no{border-color:var(--red);color:#ffc4cc}
.key{font:12px Consolas,monospace;word-break:break-all;padding:10px;border-radius:10px;background:var(--night);color:var(--gold2);margin-top:8px}
input,select,textarea{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--night);color:var(--cream);font:inherit}
.form{display:grid;gap:10px;max-width:520px;padding:18px;border-radius:16px;background:var(--wine);border:1px solid var(--line)}
.empty{color:var(--muted);padding:30px;text-align:center}
.msg{padding:14px 16px;border-radius:14px;background:var(--wine);border:1px solid var(--line)}.msg.done{opacity:.55}
.msg p{white-space:pre-wrap;margin:8px 0}
table{width:100%;border-collapse:collapse}td,th{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;font-size:14px}th{color:var(--muted);font-weight:500}
</style></head><body>
<header><b>✦ Withy admin</b><nav id="tabs"></nav><a class="out" href="/admin/logout">Sign out</a></header>
<main><div id="test" class="test" hidden>Test mode: emails are not sent. You can read them in the Outbox tab.</div><div id="view"></div></main>
<script>
const $ = (s) => document.querySelector(s), view = $('#view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const api = async (path, body) => {
  const r = await fetch('/admin/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-withy': '1' }, body: JSON.stringify(body) } : {});
  if (r.status === 401) { location.reload(); throw new Error('signed out'); }
  return r.json();
};
const when = (s) => s ? new Date(s).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
const TABS = [['transfers','InstaPay to check'],['orders','All orders'],['messages','Messages'],['subscribers','Subscribers'],['updates','Updates'],['key','Make a key'],['outbox','Outbox']];
let tab = 'transfers', stats = {};
function tabs() {
  $('#tabs').innerHTML = TABS.filter(([t]) => t !== 'outbox' || stats.test).map(([t, n]) => '<button data-t="' + t + '" class="' + (t === tab ? 'on' : '') + '">' + n + (t === 'transfers' && stats.pending ? '<span class="count">' + stats.pending + '</span>' : '') + '</button>').join('');
}
$('#tabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; show(); } };

function orderRow(o) {
  return '<div class="row" data-id="' + esc(o.id) + '"><span class="pill ' + esc(o.status) + '">' + esc(o.status) + '</span>'
    + '<div><b>' + esc(o.name) + '</b> · ' + esc(o.title) + ' · <b>' + esc(o.currency) + ' ' + esc(o.amount) + '</b><br><small>' + esc(o.email) + ' · ' + esc(o.method) + ' · ' + esc(o.id) + '</small></div>'
    + '<small class="when">' + when(o.created) + '</small></div>';
}
function orderDetail(o) {
  const rec = o.receipt ? (/\\.pdf$/.test(o.receipt) ? '<iframe src="/admin/api/receipt/' + esc(o.id) + '"></iframe>' : '<a href="/admin/api/receipt/' + esc(o.id) + '" target="_blank"><img src="/admin/api/receipt/' + esc(o.id) + '" alt="Receipt"></a>') : '<div class="empty">No receipt (card or manual).</div>';
  return '<div class="detail" data-d="' + esc(o.id) + '"><div>' + rec + '</div><div><dl>'
    + '<dt>Order</dt><dd>' + esc(o.id) + '</dd><dt>Status</dt><dd><span class="pill ' + esc(o.status) + '">' + esc(o.status) + '</span></dd>'
    + '<dt>Product</dt><dd>' + esc(o.title) + '</dd><dt>Amount</dt><dd>' + esc(o.currency) + ' ' + esc(o.amount) + '</dd>'
    + '<dt>Name</dt><dd>' + esc(o.name) + '</dd><dt>Email</dt><dd><a style="color:var(--gold)" href="mailto:' + esc(o.email) + '">' + esc(o.email) + '</a></dd>'
    + '<dt>Country</dt><dd>' + esc(o.country || '-') + '</dd><dt>Reference</dt><dd>' + esc(o.ref || '-') + '</dd><dt>Sent</dt><dd>' + when(o.created) + '</dd>'
    + (o.paidAt ? '<dt>Paid</dt><dd>' + when(o.paidAt) + (o.mailed === false ? ' · <b style="color:#ffc4cc">email failed</b>' : '') + '</dd>' : '')
    + (o.reason ? '<dt>Reason</dt><dd>' + esc(o.reason) + '</dd>' : '') + '</dl>'
    + (o.key ? '<div class="key">' + esc(o.key) + '</div>' : (o.status === 'paid' ? '<div class="key" style="color:#ffc4cc">Key still to send: the download went out. Press “Send the key email” once the new key is on the server.</div>' : ''))
    + '<div class="acts">'
    + (o.status === 'pending' ? '<button class="btn ok" data-a="approve">Approve: send it</button><button class="btn no" data-a="reject">Reject</button>' : '')
    + (o.status === 'paid' ? (o.key ? '<button class="btn" data-a="resend">Send the key email again</button><button class="btn" data-a="copy">Copy key</button>' : '<button class="btn ok" data-a="resend">Send the key email</button>') : '')
    + (o.status === 'rejected' ? '<button class="btn ok" data-a="approve">Approve after all</button>' : '')
    + '</div></div></div>';
}
let orders = [];
async function showOrders(onlyPending) {
  const r = await api('orders'); orders = r.orders || [];
  const list = onlyPending ? orders.filter((o) => o.status === 'pending') : orders;
  view.innerHTML = list.length ? '<div class="list">' + list.map(orderRow).join('') + '</div>' : '<div class="empty">' + (onlyPending ? 'Nothing to check. ✨' : 'No orders yet.') + '</div>';
  const want = location.hash.slice(1); if (want) { const row = view.querySelector('[data-id="' + CSS.escape(want) + '"]'); if (row) { row.click(); row.scrollIntoView({ block: 'center' }); } history.replaceState(null, '', '/admin'); }
}
view.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-a]');
  if (a) {
    const d = a.closest('[data-d]'), id = d.dataset.d, o = orders.find((x) => x.id === id);
    if (a.dataset.a === 'copy') { await navigator.clipboard.writeText(o.key); a.textContent = 'Copied'; return; }
    let body = {};
    if (a.dataset.a === 'reject') { const reason = prompt('Why? (the buyer sees this; leave empty to send a general note)', ''); if (reason === null) return; body = { reason }; }
    if (a.dataset.a === 'approve' && !confirm('Send the key to ' + o.email + '?')) return;
    a.textContent = '…'; a.style.pointerEvents = 'none';
    const r = await api('orders/' + encodeURIComponent(id) + '/' + a.dataset.a, body);
    if (!r.ok) { alert(r.error || 'Failed'); return; }
    Object.assign(o, r.order); d.outerHTML = orderDetail(o);
    const row = view.querySelector('[data-id="' + CSS.escape(id) + '"]'); if (row) row.outerHTML = orderRow(o);
    refreshStats(); return;
  }
  const row = e.target.closest('.row[data-id]');
  if (row) {
    const open = row.nextElementSibling && row.nextElementSibling.matches('.detail');
    view.querySelectorAll('.detail').forEach((x) => x.remove());
    if (!open) row.insertAdjacentHTML('afterend', orderDetail(orders.find((x) => x.id === row.dataset.id)));
  }
  const m = e.target.closest('[data-msg]');
  if (m) { await api('messages/' + encodeURIComponent(m.dataset.msg), {}); show(); }
});
async function showMessages() {
  const r = await api('messages'), ms = r.messages || [];
  view.innerHTML = ms.length ? '<div class="list">' + ms.map((m) => '<div class="msg' + (m.done ? ' done' : '') + '"><b>' + esc(m.name) + '</b> · <a style="color:var(--gold)" href="mailto:' + esc(m.email) + '?subject=' + encodeURIComponent('Re: ' + (m.topic || 'your message')) + '">' + esc(m.email) + '</a> · <small>' + esc(m.topic || '') + (m.order ? ' · ' + esc(m.order) : '') + ' · ' + when(m.at) + '</small><p>' + esc(m.message) + '</p><button class="btn" data-msg="' + esc(m.id) + '">' + (m.done ? 'Mark as open' : 'Mark as answered') + '</button></div>').join('') + '</div>' : '<div class="empty">No messages yet.</div>';
}
async function showSubs() {
  const r = await api('subscribers'), s = r.subscribers || [], live = s.filter((x) => !x.unsub);
  view.innerHTML = '<p>' + live.length + ' subscribed' + (s.length > live.length ? ' · ' + (s.length - live.length) + ' unsubscribed' : '') + ' · <a class="btn" href="/admin/api/subscribers/csv">Download CSV</a></p>'
    + (s.length ? '<table><tr><th>Email</th><th>Name</th><th>Country</th><th>From</th><th>Joined</th></tr>' + s.map((x) => '<tr' + (x.unsub ? ' style="opacity:.45"' : '') + '><td>' + esc(x.email) + '</td><td>' + esc(x.name) + '</td><td>' + esc(x.country) + '</td><td>' + esc(x.source) + '</td><td>' + when(x.at) + (x.unsub ? ' (left)' : '') + '</td></tr>').join('') + '</table>' : '<div class="empty">No subscribers yet.</div>');
}
function showKey() {
  view.innerHTML = '<form class="form" id="kf"><b>Make a key by hand</b><small style="color:var(--muted)">For a gift, a sale outside the site, or someone who lost their email.</small>'
    + '<input name="name" placeholder="Name"><input name="email" type="email" placeholder="Email"><select name="product"><option value="christmas-edition">Withy Christmas Edition</option><option value="companion">SnowBuddy</option><option value="bundle">Withy Pro</option></select>'
    + '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="send" style="width:auto"> Email it with the download link</label><button class="btn ok">Make key</button><div id="kout"></div></form>';
  $('#kf').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    const r = await api('key', { name: f.name.value, email: f.email.value, product: f.product.value, send: f.send.checked });
    $('#kout').innerHTML = r.ok ? '<div class="key">' + esc(r.key || r.order.key) + '</div>' + (r.order ? '<small style="color:var(--muted)">Emailed to ' + esc(r.order.email) + ' (order ' + esc(r.order.id) + ').</small>' : '') : '<span style="color:#ffc4cc">' + esc(r.error) + '</span>';
  };
}
async function showUpdates() {
  const r = await api('releases'), P = r.products || {};
  view.innerHTML = '<p style="color:var(--muted);margin-top:0">Publish an update: the apps see it, show what’s new, and download it with the buyer’s key. The site’s What’s new page shows it too.</p>'
    + Object.entries(P).map(([id, p]) => {
      const last = p.releases[0];
      return '<div class="form" style="max-width:none;margin-bottom:16px" data-rel="' + esc(id) + '"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><b style="font-size:17px">' + esc(p.title) + '</b>'
        + '<small style="color:var(--muted)">' + esc(p.file) + ' · ' + (p.uploaded ? 'uploaded' : '<span style="color:#ffc4cc">no file yet</span>') + (last ? ' · latest <b style="color:var(--gold2)">' + esc(last.version) + '</b> (' + esc(last.date) + ')' : ' · no releases yet') + '</small></div>'
        + '<div style="display:grid;grid-template-columns:160px 1fr;gap:10px"><input name="version" placeholder="Version, e.g. 2.2"><input name="file" type="file" accept=".exe,.zip,.dmg,.msi"></div>'
        + '<textarea name="notes" rows="4" placeholder="What’s new, one line each&#10;Snow is lighter on older PCs&#10;New: Ramadan lanterns"></textarea>'
        + '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="important" style="width:auto"> Important update (the app should insist a little)</label>'
        + '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn ok" data-pub>Publish update</button><span data-st style="color:var(--muted);font-size:14px"></span></div>'
        + (p.releases.length ? '<details><summary style="cursor:pointer;color:var(--muted)">History (' + p.releases.length + ')</summary>' + p.releases.map((x) => '<div style="padding:10px 0;border-bottom:1px solid var(--line)"><b>' + esc(x.version) + '</b> <small style="color:var(--muted)">' + esc(x.date) + (x.important ? ' · important' : '') + (x.size ? ' · ' + (x.size / 1048576).toFixed(1) + ' MB' : '') + '</small> <button class="btn no" style="padding:3px 10px;font-size:12px" data-rm="' + esc(x.version) + '">Remove</button><ul style="margin:6px 0 0">' + x.notes.map((n) => '<li>' + esc(n) + '</li>').join('') + '</ul></div>').join('') + '</details>' : '')
        + '</div>';
    }).join('');
}
view.addEventListener('click', async (e) => {
  const box = e.target.closest('[data-rel]');
  if (!box) return;
  const id = box.dataset.rel, st = box.querySelector('[data-st]');
  const rm = e.target.closest('[data-rm]');
  if (rm) { if (!confirm('Remove version ' + rm.dataset.rm + ' from the list? (The file stays.)')) return; await api('releases/' + id + '/remove', { version: rm.dataset.rm }); showUpdates(); return; }
  if (!e.target.closest('[data-pub]')) return;
  e.preventDefault();
  const version = box.querySelector('[name=version]').value.trim(), notes = box.querySelector('[name=notes]').value, important = box.querySelector('[name=important]').checked;
  const file = box.querySelector('[name=file]').files[0];
  if (!version || !notes.trim()) { st.textContent = 'Write the version and what’s new.'; return; }
  if (!file && !confirm('Publish without a new file? The apps will download the file that is there now.')) return;
  let sha256 = '';
  try {
    if (file) {
      st.textContent = 'Checking the file…';
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
      sha256 = [...h].map((x) => x.toString(16).padStart(2, '0')).join('');
      await new Promise((ok, bad) => {
        const x = new XMLHttpRequest();
        x.open('PUT', '/admin/api/releases/' + id + '/file'); x.setRequestHeader('x-withy', '1');
        x.upload.onprogress = (ev) => { if (ev.lengthComputable) st.textContent = 'Uploading ' + Math.round(ev.loaded / ev.total * 100) + '%'; };
        x.onload = () => (x.status < 300 ? ok() : bad(new Error('upload failed (' + x.status + ')')));
        x.onerror = () => bad(new Error('upload failed'));
        x.send(file);
      });
    }
    st.textContent = 'Publishing…';
    const r = await api('releases/' + id + '/publish', { version, notes, important, sha256 });
    if (!r.ok) { st.textContent = r.error; return; }
    showUpdates();
  } catch (x) { st.textContent = x.message; }
});
async function showOutbox() {
  const r = await api('outbox'), ms = r.mails || [];
  view.innerHTML = ms.length ? '<div class="list">' + ms.map((m) => '<details class="msg"><summary><b>' + esc(m.subject) + '</b> → ' + esc(m.to) + ' · <small>' + when(m.at) + '</small></summary><iframe sandbox style="width:100%;height:520px;border:0;border-radius:10px;margin-top:10px;background:#fff" srcdoc="' + esc(m.html) + '"></iframe></details>').join('') + '</div>' : '<div class="empty">No emails yet.</div>';
}
async function refreshStats() { stats = await api('stats'); $('#test').hidden = !stats.test; tabs(); }
async function show() {
  tabs(); view.innerHTML = '<div class="empty">Loading…</div>';
  if (tab === 'transfers') await showOrders(true);
  else if (tab === 'orders') await showOrders(false);
  else if (tab === 'messages') await showMessages();
  else if (tab === 'subscribers') await showSubs();
  else if (tab === 'updates') await showUpdates();
  else if (tab === 'key') showKey();
  else if (tab === 'outbox') await showOutbox();
}
refreshStats().then(() => { if (location.hash.length > 1 && !stats.pending) tab = 'orders'; show(); });
setInterval(refreshStats, 60000);
</script></body></html>`;
