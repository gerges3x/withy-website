// The shop's emails. Words and look live here only, so they can be redesigned without touching the server.
// Each function returns { subject, html, text }. Email-safe HTML: tables, inline styles, PNG images from the site.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const first = (name) => esc(String(name || '').trim().split(/\s+/)[0] || 'there');
const host = (site) => String(site).replace(/^https?:\/\//, '').replace(/\/$/, '');

const SOCIAL = [
  ['instagram', 'Instagram', 'https://instagram.com/withy.app'],
  ['tiktok', 'TikTok', 'https://tiktok.com/@withy.app'],
  ['youtube', 'YouTube', 'https://youtube.com/@withyapp'],
  ['facebook', 'Facebook', 'https://facebook.com/withyapp'],
  ['x', 'X', 'https://x.com/withyapp'],
];
const ICON = { 'christmas-edition': 'christmas-edition', companion: 'snowbuddy', bundle: 'withy-pro' };

const C = { night: '#1b0a10', wine: '#2A0D16', berry: '#8F1834', gold: '#E8BD72', goldLight: '#F7E2B5', cream: '#FFF7F0', ink: '#3a2a30', muted: '#7a6168', line: '#f0dfd3' };
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "'Segoe UI',Helvetica,Arial,sans-serif";

/* ───── pieces ───── */
const p = (t, extra = '') => `<p style="margin:0 0 14px;font:15px/1.65 ${SANS};color:${C.ink};${extra}">${t}</p>`;
const h1 = (t) => `<h1 style="margin:0 0 6px;font:600 26px/1.25 ${SERIF};color:${C.berry}">${t}</h1>`;
const button = (href, label) => `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px auto 8px"><tr>
<td align="center" bgcolor="${C.berry}" style="border-radius:999px;box-shadow:0 6px 16px rgba(143,24,52,.25)">
<a href="${esc(href)}" style="display:inline-block;padding:15px 34px;font:600 16px ${SANS};color:${C.cream};text-decoration:none;border-radius:999px">${label}</a></td></tr></table>`;
const ghost = (href, label) => `<a href="${esc(href)}" style="display:inline-block;padding:10px 22px;border:1.5px solid ${C.berry};border-radius:999px;font:600 14px ${SANS};color:${C.berry};text-decoration:none">${label}</a>`;
/** The key, easy to select (one tap selects all of it where the mail app allows), and a Copy button: email apps can't
 * run a real copy button, so it opens the key on the site, where one press copies it. */
const keyBox = (key, keyUrl) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:6px 0 4px"><tr><td style="padding:18px 18px 16px;border-radius:14px;background:${C.wine};border:1px solid ${C.gold}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td style="font:600 11px ${SANS};letter-spacing:.14em;text-transform:uppercase;color:${C.gold}">🔑 Your licence key</td>
${keyUrl ? `<td align="right"><a href="${esc(keyUrl)}" style="display:inline-block;padding:7px 16px;border-radius:999px;background:${C.gold};font:700 13px ${SANS};color:${C.wine};text-decoration:none">Copy key</a></td>` : ''}
</tr></table>
<div style="margin-top:10px;padding:12px 14px;border-radius:10px;background:#1b0a10;font:600 14px/1.55 Consolas,'Courier New',monospace;color:${C.goldLight};word-break:break-all;-webkit-user-select:all;user-select:all">${esc(key)}</div>
<div style="margin-top:8px;font:12px/1.5 ${SANS};color:#c9a9b2">Press <b style="color:${C.goldLight}">Copy key</b>, or select the whole key and copy it.</div></td></tr></table>`;
const orderLine = (id) => `<p style="margin:18px 0 0;font:12px ${SANS};color:${C.muted};text-align:center">Order ${esc(id)}</p>`;
const divider = `<tr><td style="padding:0 32px"><div style="height:1px;background:${C.line};line-height:1px;font-size:0">&nbsp;</div></td></tr>`;

/** The product, with its app icon. */
function product(o, site, sub) {
  const icon = ICON[o.product];
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0 8px;background:#fff;border:1px solid ${C.line};border-radius:16px"><tr>
${icon ? `<td width="76" style="padding:14px 0 14px 14px"><img src="${esc(site)}/img/icons/${icon}.png" width="62" height="62" alt="" style="display:block;border-radius:14px"></td>` : ''}
<td style="padding:14px 16px"><div style="font:600 17px ${SERIF};color:${C.wine}">${esc(o.title)}</div>
<div style="font:13px/1.5 ${SANS};color:${C.muted};margin-top:2px">${sub}</div></td></tr></table>`;
}

/** Numbered steps. */
const steps = (items) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:6px 0 4px">${items.map((t, i) => `<tr>
<td width="34" valign="top" style="padding:6px 0"><div style="width:24px;height:24px;border-radius:50%;background:${C.goldLight};color:${C.wine};font:700 12px/24px ${SANS};text-align:center">${i + 1}</div></td>
<td style="padding:6px 0;font:14px/1.6 ${SANS};color:${C.ink}">${t}</td></tr>`).join('')}</table>`;

/** "Enjoying Withy?" with a link to the review page. */
const review = (site, id) => `<tr><td style="padding:26px 32px 8px;text-align:center">
<div style="font:20px/1 ${SANS};color:${C.gold};letter-spacing:4px">★★★★★</div>
<div style="font:600 18px ${SERIF};color:${C.wine};margin:10px 0 4px">Enjoying Withy?</div>
<p style="margin:0 0 14px;font:14px/1.6 ${SANS};color:${C.muted}">A few honest words help other people find it, and help us make it better.</p>
${ghost(`${site}/en/review/${id ? `?order=${encodeURIComponent(id)}` : ''}`, 'Write a review')}</td></tr>`;

/** Help, with the support page. */
const help = (site) => `<tr><td style="padding:22px 32px 30px;text-align:center">
<p style="margin:0;font:14px/1.6 ${SANS};color:${C.muted}">Need a hand? Just reply to this email, or visit
<a href="${esc(site)}/en/support/" style="color:${C.berry};font-weight:600">Help &amp; install guide</a> ·
<a href="${esc(site)}/en/contact/" style="color:${C.berry};font-weight:600">Contact support</a></p></td></tr>`;

/** One frame for every customer email: night wine, the logo, a cream card, links and social icons. */
function frame({ preheader, title, body, site, extras = '' }) {
  const s = esc(site);
  const social = SOCIAL.map(([k, label, href]) => `<td style="padding:0 7px"><a href="${href}" title="${label}"><img src="${s}/img/email/${k}.png" width="24" height="24" alt="${label}" style="display:block;border:0"></a></td>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.night}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${C.night}" style="background:${C.night}"><tr><td align="center" style="padding:28px 12px 36px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px">
<tr><td align="center" style="padding:0 0 18px"><a href="${s}/en/"><img src="${s}/img/email/snow-header.gif" width="600" height="190" alt="Withy" style="display:block;border:0;width:100%;max-width:600px;height:auto;border-radius:18px"></a></td></tr>
<tr><td style="background:${C.cream};border-radius:22px;border-top:4px solid ${C.gold};overflow:hidden">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">
<tr><td style="padding:34px 32px 26px">${h1(title)}${body}</td></tr>
${extras}
</table></td></tr>
<tr><td align="center" style="padding:28px 0 10px"><table role="presentation" cellspacing="0" cellpadding="0"><tr>${social}</tr></table></td></tr>
<tr><td align="center" style="padding:8px 10px 0;font:13px/1.7 ${SANS};color:#c9a9b2">
<a href="${s}/en/" style="color:${C.goldLight};text-decoration:none">${esc(host(site))}</a> &nbsp;·&nbsp;
<a href="${s}/en/support/" style="color:${C.goldLight};text-decoration:none">Help</a> &nbsp;·&nbsp;
<a href="${s}/en/updates/" style="color:${C.goldLight};text-decoration:none">What’s new</a> &nbsp;·&nbsp;
<a href="${s}/en/privacy/" style="color:${C.goldLight};text-decoration:none">Privacy</a></td></tr>
<tr><td align="center" style="padding:10px 20px 0;font:12px/1.6 ${SANS};color:#8f6f78">Withy · Little things happen here.<br>You are getting this email about your Withy order.</td></tr>
</table></td></tr></table></body></html>`;
}

const footText = (site) => `\n\n—\nWithy · ${site}/en/\nHelp: ${site}/en/support/ · Contact: ${site}/en/contact/\nInstagram & TikTok: @withy.app · YouTube, Facebook & X: @withyapp`;

/* ───── the emails ───── */

/** The key and the download: sent after a card payment, or when an InstaPay transfer is approved. */
export function keyEmail(o, site) {
  const body = [
    p(`Hi ${first(o.name)}, thank you for bringing Withy home. Everything you need is right here.`, 'margin-top:8px'),
    product(o, site, 'Yours to keep · works on 2 computers'),
    keyBox(o.key, o.keyUrl),
    button(o.downloadUrl, `Download ${esc(o.title)}`),
    `<div style="margin-top:22px;font:600 13px ${SANS};letter-spacing:.12em;text-transform:uppercase;color:${C.berry}">Getting started</div>`,
    steps([
      'Open the file you downloaded.',
      'Paste your key when Withy asks for it.',
      'Enjoy the snow. Your key works on <b>2 computers</b>.',
    ]),
    p(`<span style="font-size:13px;color:${C.muted}">Windows may say it protected your PC the first time. Press <b>More info</b>, then <b>Run anyway</b>. Keep this email: your key is yours to use again.</span>`, 'margin-top:12px'),
    orderLine(o.id),
  ].join('');
  const html = frame({ preheader: `Your key and download for ${o.title} are inside.`, title: 'Your Withy is ready ✨', body, site, extras: divider + review(site, o.id) + divider + help(site) });
  const text = `Hi ${o.name},\n\nThank you for bringing ${o.title} home.\n\nYour licence key:\n${o.key}\n${o.keyUrl ? `(copy it here: ${o.keyUrl})\n` : ''}\nDownload: ${o.downloadUrl}\n\n1. Open the file you downloaded.\n2. Paste your key when Withy asks for it.\n3. Enjoy. Your key works on 2 computers.\nIf Windows warns you the first time: More info > Run anyway.\n\nEnjoying Withy? Write a review: ${site}/en/review/?order=${o.id}\nNeed a hand? Just reply to this email.\nOrder ${o.id}${footText(site)}`;
  return { subject: `Your Withy key: ${o.title}`, html, text };
}

/** Paid, but the key comes a little later: the download now, the key in a second email. */
export function downloadFirstEmail(o, site) {
  const body = [
    p(`Hi ${first(o.name)}, thank you for bringing Withy home. Your payment is confirmed and your download is ready.`, 'margin-top:8px'),
    product(o, site, 'Payment confirmed · download ready'),
    button(o.downloadUrl, `Download ${esc(o.title)}`),
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0 6px"><tr><td style="padding:14px 16px;border-radius:14px;background:#fff;border:1px dashed ${C.gold}">
<div style="font:600 15px ${SERIF};color:${C.wine}">🎁 Your licence key is on its way</div>
<div style="font:14px/1.6 ${SANS};color:${C.ink};margin-top:4px">It arrives in a second email very soon, together with a fresh update of Withy. You don’t need to do anything.</div></td></tr></table>`,
    p(`<span style="font-size:13px;color:${C.muted}">Windows may say it protected your PC the first time. Press <b>More info</b>, then <b>Run anyway</b>.</span>`, 'margin-top:12px'),
    orderLine(o.id),
  ].join('');
  const html = frame({ preheader: `Your ${o.title} download is ready. Your key follows soon.`, title: 'Your Withy is ready to download ✨', body, site, extras: divider + review(site, o.id) + divider + help(site) });
  const text = `Hi ${o.name},\n\nThank you for bringing ${o.title} home. Your payment is confirmed.\n\nDownload: ${o.downloadUrl}\n\nYour licence key arrives in a second email very soon, together with a fresh update of Withy. You don't need to do anything.\nIf Windows warns you the first time: More info > Run anyway.\n\nEnjoying Withy? Write a review: ${site}/en/review/?order=${o.id}\nNeed a hand? Just reply to this email.\nOrder ${o.id}${footText(site)}`;
  return { subject: `Your Withy download: ${o.title}`, html, text };
}

/** InstaPay: we got the receipt and are checking it. */
export function receivedEmail(o, site, hours) {
  const body = [
    p(`Hi ${first(o.name)}, thank you! We received your InstaPay receipt.`, 'margin-top:8px'),
    product(o, site, `EGP ${esc(o.amount)} · InstaPay`),
    steps([
      '<b>Receipt received</b> ✓',
      `<b>We check the transfer by hand</b>, usually within ${esc(hours)}.`,
      '<b>Your download arrives</b> in a second email, right after.',
    ]),
    orderLine(o.id),
  ].join('');
  const html = frame({ preheader: `We got your receipt for ${o.title}. Your download follows soon.`, title: 'We got your transfer ✓', body, site, extras: divider + help(site) });
  const text = `Hi ${o.name},\n\nThank you! We received your InstaPay receipt for ${o.title} (EGP ${o.amount}).\nWe check every transfer by hand, usually within ${hours}. Your download arrives in a second email right after.\n\nOrder ${o.id}${footText(site)}`;
  return { subject: `We got your transfer (${o.id})`, html, text };
}

/** InstaPay: the transfer could not be confirmed. */
export function rejectedEmail(o, site, reason) {
  const body = [
    p(`Hi ${first(o.name)}, we looked at the receipt for <b>${esc(o.title)}</b> but couldn’t match it to a transfer.`, 'margin-top:8px'),
    reason ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:8px 0 14px"><tr><td style="padding:12px 16px;border-left:3px solid ${C.gold};background:#fff;font:14px/1.6 ${SANS};color:${C.ink}"><b>Note:</b> ${esc(reason)}</td></tr></table>` : '',
    p('No worries: just reply to this email with a clearer screenshot or the transfer reference number, and we will sort it out quickly.'),
    orderLine(o.id),
  ].join('');
  const html = frame({ preheader: 'We need one more detail about your transfer.', title: 'We couldn’t confirm your transfer', body, site, extras: divider + help(site) });
  const text = `Hi ${o.name},\n\nWe couldn't match the receipt for ${o.title} to a transfer.${reason ? `\nNote: ${reason}` : ''}\nReply with a clearer screenshot or the transfer reference and we'll sort it out.\n\nOrder ${o.id}${footText(site)}`;
  return { subject: `About your Withy order (${o.id})`, html, text };
}

/** Support: the copy the customer gets right away. */
export function supportAutoReply(m, site) {
  const body = [
    p(`Hi ${first(m.name)}, thanks for writing. A real person reads every message, and we usually answer within a day.`, 'margin-top:8px'),
    `<div style="margin:10px 0 4px;font:600 12px ${SANS};letter-spacing:.12em;text-transform:uppercase;color:${C.muted}">Your message</div>`,
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:14px 16px;border-left:3px solid ${C.gold};background:#fff;font:14px/1.6 ${SANS};color:#5b4950;white-space:pre-wrap">${esc(m.message)}</td></tr></table>`,
    p(`<span style="font-size:13px;color:${C.muted}">Meanwhile, the <a href="${esc(site)}/en/support/" style="color:${C.berry}">help &amp; install guide</a> answers the most common questions.</span>`, 'margin-top:16px'),
  ].join('');
  const html = frame({ preheader: 'We got your message and will answer soon.', title: 'We got your message', body, site });
  return { subject: 'We got your message', html, text: `Hi ${m.name},\n\nThanks for writing. We usually answer within a day.\n\nYour message:\n${m.message}${footText(site)}` };
}

/* ───── to you (plain and quick to read) ───── */

/** A new InstaPay transfer is waiting. */
export function sellerNewOrder(o, adminUrl) {
  const text = `New InstaPay transfer to check\n\nOrder: ${o.id}\nProduct: ${o.title}\nAmount: EGP ${o.amount}\nName: ${o.name}\nEmail: ${o.email}\nReference: ${o.ref || '-'}\n\nOpen: ${adminUrl}`;
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:15px;line-height:1.6"><b>New InstaPay transfer to check</b><br>
Order: ${esc(o.id)}<br>Product: ${esc(o.title)}<br>Amount: EGP ${esc(o.amount)}<br>Name: ${esc(o.name)}<br>Email: ${esc(o.email)}<br>Reference: ${esc(o.ref || '-')}<br><br>
<a href="${esc(adminUrl)}">Open it in the admin page</a></div>`;
  return { subject: `InstaPay: EGP ${o.amount} from ${o.name} (${o.id})`, html, text };
}

/** Support or a review: the message, to you. Replying answers the customer. */
export function supportToSeller(m) {
  const text = `From: ${m.name} <${m.email}>\nOrder: ${m.order || '-'}\nTopic: ${m.topic || '-'}\n\n${m.message}`;
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:15px;line-height:1.6"><b>${esc(m.name)}</b> &lt;${esc(m.email)}&gt;<br>Order: ${esc(m.order || '-')}<br>Topic: ${esc(m.topic || '-')}<br><br><div style="white-space:pre-wrap">${esc(m.message)}</div></div>`;
  const kind = String(m.topic || '').startsWith('Review') ? m.topic : `Support: ${m.topic || 'message'}`;
  return { subject: `${kind} from ${m.name}`, html, text };
}
