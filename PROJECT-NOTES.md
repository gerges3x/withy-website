# Withy: website + shop, the full handoff

> **For Claude (or anyone) picking this up:** read this file first, then `site/withy-website-runnable/shop/README.md`
> and `shop/UPDATES.md`. Everything below is true as of **2 December 2026**.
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
| `PRIVATE_KEY` | **NOT SET**, see section 6 |
| `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCTS` | not yet (card payments are last) |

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

---

## 4. The buying flow today

### Egypt: InstaPay (LIVE)
1. Buyer picks a plan → checkout → country Egypt (auto-detected) → InstaPay.
2. Pays to **`gerges3x@instapay`** (link `https://ipn.eg/S/gerges3x/instapay/2lx2On`, QR in `dist/img/pay/instapay-qr.png`) and uploads the screenshot.
3. Buyer gets "We got your transfer"; the owner gets an email with a link to the order.
4. Owner opens **https://get-withy.app/admin**, checks the money **really arrived in the bank app** (screenshots can be faked), presses **Approve: send it**.
5. Buyer gets the email with the download link (and the key, once `PRIVATE_KEY` exists).

### Outside Egypt: card (NOT open)
Shows "Opens soon". Plan: **Polar** (owner can register as an individual). Do this **last**.
Steps are in `shop/README.md` (products, success URL `https://get-withy.app/en/thanks/?checkout_id={CHECKOUT_ID}`,
webhook `https://get-withy.app/api/polar-webhook` for `order.paid`, secrets, then fill `cardCheckout` in `withy-config.js`).

### Buy buttons
Every BUY NOW on the site goes to the three plans (`/en/#pricing`); only a plan card goes to checkout.
The apps' buy buttons should open `https://get-withy.app/en/#pricing`.

---

## 5. Admin page: https://get-withy.app/admin
Password: `shop/.admin-password.txt` (keep it in a password manager; never paste it in chat).
Tabs: InstaPay to check · All orders · Messages (support + reviews) · Subscribers (CSV) · Updates · Make a key · Outbox (test only).

---

## 6. OPEN ITEMS, in order

1. **New licence key pair (blocks serials).** The old private key is lost. Make a new ECDSA P-256 pair:
   - public key (base64 SPKI) → app `LicenceStore.cs:27` and `LicenceMaker/Program.cs:28` (**owner edits the app**), and `PUBLIC_KEY` in `shop/wrangler.toml`;
   - private key PEM → `npx.cmd wrangler secret put PRIVATE_KEY` (pipe it from a file; never show it), plus **two offline backups**.
   - Key format the server makes: `WITHY-` + base64url(`1|Name (email)|yyyy-MM-dd`) + `.` + base64url(P1363 signature). See `makeKey` in `shop/worker.js`.
2. **Upload the final program builds** (owner delivers them) over the test builds:
   `npx.cmd wrangler r2 object put withy-files/downloads/Withy.exe --file <path> --content-type application/vnd.microsoft.portable-executable --remote` (also `Snowbuddy.exe`, `WithyPro.exe`).
3. **Send keys to orders that were paid before the key existed:** in /admin those orders say "Key still to send"; press **Send the key email**.
4. Confirm the refund window (14 days now, `tools/legal_en.py`).
5. DMARC record (optional, Cloudflare DNS: TXT `_dmarc` = `v=DMARC1; p=none;`).
6. Gmail "Send mail as" `support@get-withy.app` (optional; uses Resend SMTP `smtp.resend.com:465`, user `resend`, password = an API key).
7. Card payments (Polar), see section 4.
8. Arabic pages (currently redirect to English).
9. Social accounts: the site links to Instagram/TikTok **@withy.app** and YouTube/Facebook/X **@withyapp**. If a handle is taken, change `SOCIAL` in `shop/emails.js` and the footer links.
10. Later: Cloudflare Turnstile if spam appears; code-signing certificate for the Windows warning.

### Security checklist for the owner
2FA (authenticator app) on Cloudflare, Gmail, Resend, Polar · domain auto-renew on · DNSSEC on · admin password in a password manager · backups of this folder (without secrets) · verify every InstaPay transfer in the bank app.

---

## 7. Things to know (decisions already made)
- Keep the site **short and simple**; show core features only.
- **No mixing currencies:** Egypt sees EGP everywhere, others see USD. Prices exist twice: `PRODUCTS` in `shop/worker.js` (the ones that count) and `dist/withy-config.js`; keep them equal.
- Christmas music: Kevin MacLeod "Jingle Bells (Calm)", CC BY 4.0, credited on /en/credits/. **On by default.**
- Emails: design in `shop/emails.js` (logo, app icon, key box, review button, help links, social icons). Images in `dist/img/email/`.
- Share previews (WhatsApp etc.): `dist/img/share/*.jpg`, ~100 KB each (WhatsApp ignores big images). Per-page image via `SHARE_IMG` in `patch_en.py`.
- Updates system for the apps: admin Updates tab + `/api/updates/<product>`; contract in `shop/UPDATES.md`.
- Never put secrets (passwords, API keys, the private key) in chat, git or files that get shared.
