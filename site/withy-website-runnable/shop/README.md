# Withy shop server

One Cloudflare Worker serves the website (`../dist`) and the shop:

- **InstaPay (Egypt):** the buyer sends the money, uploads a screenshot. You get an email, open `/admin`, look at the
  screenshot and press **Approve**: the key is made and emailed with the download link, automatically.
- **Card (Polar):** Polar tells the server (`/api/polar-webhook`) and the key + download email go out at once, nobody needed.
- **Support form** (`/en/contact/`) and the optional **offers sign-up** (above every footer, and a box at checkout).
- **Admin** (`/admin`): InstaPay to check, all orders, messages, subscribers (CSV), make a key by hand.
- Emails: words and look in `emails.js` (to be designed). Prices that count: `PRODUCTS` in `worker.js`
  (the site shows a copy in `../dist/withy-config.js`; keep both the same).

## Try it on this computer
`npm install` once, then `npm run dev` and open http://localhost:8787 (admin password: in `.dev.vars`).
`.dev.vars` holds a **throwaway test key**, so keys made here do not open the real apps. Emails are not sent in testing;
read them in the admin Outbox tab.

## Going live (once the domain is bought)
1. `npx wrangler login` (you sign in yourself in the browser).
2. `npx wrangler kv namespace create SHOP` and paste the id into `wrangler.toml`; `npx wrangler r2 bucket create withy-files`.
3. Upload the programs: `npx wrangler r2 object put withy-files/downloads/Withy.exe --file <path>` (also `Snowbuddy.exe`, `WithyPro.exe`).
4. Secrets: `npx wrangler secret put PRIVATE_KEY` (the whole `withy-licence-private.pem`), `ADMIN_TOKEN` (a long password),
   `RESEND_API_KEY` (resend.com, after verifying your domain there), and for cards `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCTS`.
5. Fill the TODOs in `wrangler.toml` (domain, emails) and `../dist/withy-config.js` (EGP prices, InstaPay address/link/QR,
   card checkout links), then `npx wrangler deploy` and add your domain under Workers > Custom domains.
6. Polar: add a webhook to `https://<domain>/api/polar-webhook` for `order.paid`, and set each product's success URL to
   `https://<domain>/en/thanks/?checkout_id={CHECKOUT_ID}` (the thank-you page shows the key and starts the download).
7. Updates: in `/admin` > Updates, choose the new program, write the version and what's new, press Publish.
   The apps learn about it from `/api/updates/<product>` (see `UPDATES.md`).
