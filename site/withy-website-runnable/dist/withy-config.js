/* Withy shop settings: the one file to edit when payment details change.
 * Prices, InstaPay details and the support email. Card payments (Paymob) are switched on from the server.
 */
window.WITHY_CONFIG = {
  // The shop server (shop/worker.js). On the live site the server and the pages share one address, so '/api' is right.
  api: '/api',

  supportEmail: 'support@get-withy.app',

  // Prices. USD for card payments, EGP for InstaPay in Egypt. The server keeps its own copy (shop/worker.js PRICES)
  // and that copy is the one that counts; keep both the same.
  products: {
    'christmas-edition': { title: 'Withy Christmas Edition', usd: 7.99, egp: 120 },
    companion: { title: 'SnowBuddy', usd: 4.99, egp: 75 },
    bundle: { title: 'Withy Pro', usd: 9.99, usdWas: 12.98, egp: 150, egpWas: 195 },
  },

  // InstaPay (Egypt). Placeholders until the real ones are ready.
  instapay: {
    ready: true, // InstaPay is open (the server also needs INSTAPAY_ON = "true")
    address: 'gerges3x@instapay', // the InstaPay address (IPA)
    link: 'https://ipn.eg/S/gerges3x/instapay/2lx2On', // the InstaPay payment link
    qr: '/img/pay/instapay-qr.png', // the InstaPay QR code
    hours: 'a few hours', // how long a check usually takes
  },

  // Card payments go through Paymob. The server says whether they are open (/api/card/status): set the Paymob keys there.
};
