# Withy: website + shop, the full handoff

> **For Claude (or anyone) picking this up:** read this file first, then `site/withy-website-runnable/shop/README.md`
> and `shop/UPDATES.md`. Everything below is true as of **7 December 2026**.
> The owner speaks Egyptian Arabic; answer in Arabic, keep code and commands in English.
>
> **Code:** private GitHub repo https://github.com/gerges3x/withy-website (branch `main`).
> On a new PC: `git clone https://github.com/gerges3x/withy-website.git`, then follow section 3.
> **After every change:** publish (`npx.cmd wrangler deploy`), then `git add -A`, `git commit -m "..."`, `git push`,
> so the next PC/Claude account starts from the latest version. Always `git pull` before starting work.

---

## 1. What this is

**Withy** is a set of Windows desktop apps, sold from **https://get-withy.app**.

| Product | Price | Site id | Program file |
|---|---|---|---|
| Withy Christmas Edition (snow, Santa, lights on the desktop) | $7.99 / EGP 120 | `christmas-edition` | `Withy.exe` |
| SnowBuddy (a snowman buddy, formerly "Withy Companion") | $4.99 / EGP 75 | `companion` | `Snowbuddy.exe` |
| Withy Pro (both in one app) | $9.99, was $12.98 / EGP 150, was 195 | `bundle` | `WithyPro.exe` |

- **Seller:** Gerges Magdy, Egypt. Notification email: `gerges3x@gmail.com`.
- **One licence key works on 2 computers.** Pay once, no subscription, **no free trial**.
- **The apps** are in the sibling folder `../2-Apps` (copy of `D:\Ai\Withy-v2-2026-11-30`; `2-Apps/Source` has its own git repo). **The owner edits the apps himself.** Do not change app code unless he asks.
- **Everything together** lives in `D:\Ai\WITHY-ALL-IN-ONE` (1-Website, 2-Apps, 3-Keys + START-HERE.md). Secret keys go in `../3-Keys`, never in this repo.

---

## 2. What is in this folder

```
1-Website/   (this repo)
├─ PROJECT-NOTES.md          ← this file
├─ site/withy-website-runnable/
│   ├─ dist/                 ← THE WEBSITE (built files; this is what goes live)
│   ├─ shop/                 ← THE SERVER (Cloudflare Worker: shop API, admin, emails)
│   ├─ serve-dist.mjs        ← tiny local server to preview dist on http://localhost:4321
│   └─ start-website.bat
├─ site-original/dist/       ← the original site build; patch_en.py reads from here
├─ tools/
│   ├─ patch_en.py           ← rebuilds every English page (run after editing it)
│   ├─ legal_en.py           ← text of Refunds / Terms / Privacy / Credits
│   └─ make-share.ps1        ← makes the WhatsApp/Facebook share images
└─ email-previews/           ← pictures of the email designs
```

### Important: there is no Astro source
The site exists only as a built `dist/`. English pages are **regenerated** by `tools/patch_en.py`
from `site-original/dist`, so do not hand-edit the HTML in `dist/en/`: change `patch_en.py` and run it.

```powershell
python -I tools/patch_en.py site/withy-website-runnable/dist
```

Hand-written JS/CSS in `dist/` that you *do* edit directly:

| File | What it does |
|---|---|
| `withy-config.js` | Site settings: prices (USD/EGP), InstaPay address/link/QR, support email, card links |
| `withy-checkout.js` | Checkout: country, payment method, InstaPay panel + receipt upload |
| `withy-support.js` | Support form, offers sign-up, EGP price switch for Egypt |
| `withy-pages.js` | Thank-you page, What's new page, Review page |
| `withy-music.js` | Christmas music (on by default, starts on first tap, button bottom-right) |
| `withy-desk.js/.css` | The "Play with it" desktop demo in the hero |
| `withy-live.js/.css` | Feature scenes, pricing cards, SnowBuddy demo |
| `withy-buddy.js` | The snowman that follows the pointer |
| `withy-shop.css` | Checkout, InstaPay, support, join strip, legal, thanks, review styles |

---

## 3. How it runs (all on Cloudflare, owner's account)

- **One Worker** called `withy-shop` serves the website (`dist/`) **and** the API. Config: `shop/wrangler.toml`.
- **Domain:** `get-withy.app` (bought on Cloudflare, renews 1 Nov 2027). `/` → `/en/`; `www` → apex; `/ar/*` → `/en/` for now.
- **KV `SHOP`** (orders, messages, subscribers, releases). **R2 bucket `withy-files`** (programs in `downloads/`, receipts in `receipts/`).
- **Email out:** Resend (domain verified). From `Withy <hello@get-withy.app>`.
- **Email in:** Cloudflare Email Routing. `support@`, `hello@` and **any other** `@get-withy.app` address forwards to `gerges3x@gmail.com`.

### Secrets (stored on Cloudflare, never in files or chat)
| Secret | Status |
|---|---|
| `ADMIN_TOKEN` | set (= admin password, copy kept in `shop/.admin-password.txt`, git-ignored) |
| `RESEND_API_KEY` | set |
| `PRIVATE_KEY` | set (new key pair, Dec 2026; serials are made automatically: `shop/licence.js`) |
| `PAYMOB_SECRET_KEY`, `PAYMOB_HMAC` | **not yet**: card payment shows "Opens soon" until they are set (section 4) |

### Publish a change
```powershell
cd site\withy-website-runnable\shop
npm.cmd install            # first time only on a new PC
npx.cmd wrangler login     # first time only: the owner signs in to Cloudflare himself
npx.cmd wrangler deploy
```
> On this Windows setup PowerShell blocks `npx`/`npm` scripts: always use **`npx.cmd` / `npm.cmd`**.

### Test locally
`npm.cmd run dev` in `shop/` → http://localhost:8787 (admin password `test-admin-1234`, throwaway key in `.dev.vars`).
Emails are not sent locally; read them in the admin **Outbox** tab.
`.dev.vars` `PRIVATE_KEY` must stay on **one line** (wrangler 4.170 reads a multi-line value as empty).
`.dev.vars` has `PAYMOB_MOCK="true"`: locally, "Continue to payment" opens a pretend Paymob page (`/pay/mock`) that signs its answer
with `PAYMOB_HMAC` exactly like Paymob, so the whole card flow can be tested without real money. It never exists on the live site.
Local downloads need stand-in files: `npx.cmd wrangler r2 object put withy-files/downloads/Withy.exe --file <any file> --local`.

---

## 4. The buying flow today

Every purchase ends on the buyer's **order page**: `/en/thanks/?order=<id>&t=<token>` (a private link, also in the emails).
It shows the product, the **serial** (with Copy) and **Download for Windows / Download for Mac** buttons (Mac shows
"Coming soon" until a Mac file is uploaded; see section 6). Data: `GET /api/order` in `shop/worker.js`; page: `THANKS_MAIN`
in `tools/patch_en.py` + the order part of `dist/withy-pages.js` + `.ord-*` styles in `dist/withy-shop.css`.

### Egypt: InstaPay (LIVE)
1. Buyer picks a plan → checkout → country Egypt (auto-detected) → InstaPay.
2. Pays to **`gerges3x@instapay`** (link `https://ipn.eg/S/gerges3x/instapay/2lx2On`, QR in `dist/img/pay/instapay-qr.png`) and uploads the screenshot.
3. Buyer lands on the order page: **can download right away**; the serial box says it appears once the transfer is confirmed.
   Buyer gets "We got your transfer" (with the order page link); the owner gets an email with a link to the order.
4. Owner opens **https://get-withy.app/admin**, checks the money **really arrived in the bank app** (screenshots can be faked), presses **Approve: send it**.
5. The serial is made, emailed, and **appears by itself** on the open order page (it checks every 15 s).

### Card: Paymob (built, waiting for the Paymob account)
Visa / Mastercard / Meeza. Egypt pays in EGP; outside Egypt pays in USD if `PAYMOB_CARD_ID_USD` is set, otherwise in EGP (the checkout says so).
1. `POST /api/card/start` makes the order (status `awaiting`) and a Paymob **intention** (`https://accept.paymob.com/v1/intention/`),
   then sends the buyer to Paymob's Unified Checkout.
2. Paymob answers twice: the **transaction callback** (`POST /api/paymob/webhook?hmac=…`) and the buyer's **return**
   (`/pay/return/<id>.<token>?…&hmac=…`). Both are checked with **HMAC-SHA512** (`PAYMOB_HMAC`, fields in `PM_FIELDS`), and the amount
   and currency must match. Whichever comes first pays the order: serial + email + order page. A declined card shows "The payment didn't go through" + Try again.
3. Only one of them can pay: a one-time lock in R2 (`locks/paid-<id>`, a put with `onlyIf: {etagDoesNotMatch: '*'}`), and orders are
   also saved in R2 (`orders/<id>.json`) because KV can serve a stale copy for up to a minute. **Don't remove this**: without it a buyer
   got two different serials in testing.

**To switch Paymob on** (owner, from the Paymob dashboard, after the account is approved):
- `npx.cmd wrangler secret put PAYMOB_SECRET_KEY` and `npx.cmd wrangler secret put PAYMOB_HMAC` (pipe each from a file; never in chat).
- In `shop/wrangler.toml` `[vars]`: `PAYMOB_PUBLIC_KEY = "egy_pk_…"`, `PAYMOB_CARD_ID = "<card integration id>"`, optionally `PAYMOB_CARD_ID_USD`.
- In the Paymob dashboard, set the integration's **transaction processed callback** to `https://get-withy.app/api/paymob/webhook`.
- Deploy, then make one real small purchase and refund it.

### What Paymob asked to see on the site (all done)
Terms, Refund Policy, Privacy (Paymob named as card processor), **Shipping and Delivery Policy** (`/en/shipping/`), About (who makes Withy),
email + Egyptian phone + address (`PHONE`, `ADDRESS` in `tools/legal_en.py`: +20 122 909 2355, 26 Luxor Street, Giza, Egypt),
EGP price table (Terms), checkout page, quick links in every footer, and "Made and sold by Gerges Magdy" on every page.

### Buy buttons
Every BUY NOW on the site goes to the three plans (`/en/#pricing`); only a plan card goes to checkout.
The apps' buy buttons should open `https://get-withy.app/en/#pricing`.

---

## 5. Admin page: https://get-withy.app/admin
Password: `shop/.admin-password.txt` (keep it in a password manager; never paste it in chat).
Tabs: InstaPay to check · All orders · Messages (support + reviews) · Subscribers (CSV) · Updates · Make a key · Outbox (test only).

---

## 6. OPEN ITEMS, in order

1. **Paymob keys** (section 4), then one real test purchase.
2. **Upload the final program builds** over the test builds (Windows):
   `npx.cmd wrangler r2 object put withy-files/downloads/Withy.exe --file <path> --content-type application/vnd.microsoft.portable-executable --remote` (also `Snowbuddy.exe`, `WithyPro.exe`).
   Newer builds were in `D:\Ai\Withy-v2-2026-11-30\Programs` (2 Dec); check which ones are live.
3. **Mac builds** when ready: upload as `downloads/Withy-mac.zip`, `downloads/SnowBuddy-mac.zip`, `downloads/WithyPro-mac.zip`
   (names in `PRODUCTS` in `shop/worker.js`). The Mac buttons switch on by themselves.
4. Orders paid before the key existed: in /admin they say "Key still to send"; press **Send the key email**.
5. Confirm the refund window (14 days now, `tools/legal_en.py`).
6. DMARC record (optional, Cloudflare DNS: TXT `_dmarc` = `v=DMARC1; p=none;`).
7. Gmail "Send mail as" `support@get-withy.app` (optional; uses Resend SMTP `smtp.resend.com:465`, user `resend`, password = an API key).
8. Arabic pages (currently redirect to English).
9. Social accounts: the site links to Instagram/TikTok **@withy.app** and YouTube/Facebook/X **@withyapp**. If a handle is taken, change `SOCIAL` in `shop/emails.js` and the footer links.
10. Later: Cloudflare Turnstile if spam appears; code-signing certificate for the Windows warning.

### Security checklist for the owner
2FA (authenticator app) on Cloudflare, Gmail, Resend, Paymob, GitHub · domain auto-renew on · DNSSEC on · admin password in a password manager · backups of this folder (without secrets) · verify every InstaPay transfer in the bank app.

---

## 7. Things to know (decisions already made)
- Keep the site **short and simple**; show core features only.
- **No mixing currencies:** Egypt sees EGP everywhere, others see USD. Prices exist twice: `PRODUCTS` in `shop/worker.js` (the ones that count) and `dist/withy-config.js`; keep them equal.
- Christmas music: Kevin MacLeod "Jingle Bells (Calm)", CC BY 4.0, credited on /en/credits/. **On by default.**
- Emails: design in `shop/emails.js` (logo, app icon, key box, review button, help links, social icons). Images in `dist/img/email/`.
- Share previews (WhatsApp etc.): `dist/img/share/*.jpg`, ~100 KB each (WhatsApp ignores big images). Per-page image via `SHARE_IMG` in `patch_en.py`.
- Updates system for the apps: admin Updates tab + `/api/updates/<product>`; contract in `shop/UPDATES.md`.
- Never put secrets (passwords, API keys, the private key) in chat, git or files that get shared.
